// Animal-file actions: vaccine card / booklet print dialog (size picker + live preview) and "send to owner" over WhatsApp.
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { IdCard, Palette, Printer, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CARD_SIZES, PrintableCard, designOf, isIdCard, type CardSize } from "@/components/VaccineCard";
import { LuxeSheets } from "@/components/LuxeBooklet";
import { luxeData, luxeHow, luxeOf } from "@/lib/luxe";
import { BOOKLET_FORMATS, BookletSheets, type BookletFormat } from "@/components/VaccineBooklet";
import { apiPost, errorText } from "@/lib/api";
import { cardData } from "@/lib/card";
import { useData } from "@/lib/hooks";
import { publicUrl, useShareUrls } from "@/lib/share";
import { useSession } from "@/lib/session";
import { SPECIES, fmtDate, today, waLink } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Rec, ShareOut } from "@/lib/types";

export function VaxCardButton({ animal }: { animal: Rec }) {
  const { me, can } = useSession();
  const d = useData();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"luxe" | "booklet" | "id" | "card">("luxe");
  const [size, setSize] = useState<CardSize>("a4");
  const [format, setFormat] = useState<BookletFormat>("fold5");
  const ids = useMemo(() => (open ? [animal.id] : []), [open, animal.id]);
  const share = useShareUrls(ids);
  const design = designOf(me.clinic?.vaccine_card), luxe = luxeOf(design.luxe);
  const data = cardData(animal, d.owners, d.vaccinations, me.clinic, share.url(animal.id));
  const choice = (on: boolean) => cn("rounded-lg border px-2 py-1.5 text-start text-sm transition-colors", on ? "border-primary bg-primary font-semibold text-primary-foreground" : "hover:bg-muted");
  const hint = (on: boolean) => cn("block text-[11px] font-normal", on ? "opacity-85" : "text-muted-foreground");
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} data-testid="animal-vaccine-card"><IdCard className="size-4" />دفتر وكارت اللقاح</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader><DialogTitle>طباعة دفتر أو كارت اللقاح — {animal.name}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-1.5">{([["luxe", "دفتر لقاحات وكشوفات"], ["booklet", "دفتر اللقاح (واجهة + 7 صفحات)"], ["id", "هوية (بطاقة بنكية)"], ["card", "كارت بصفحة واحدة"]] as const).map(([k, l]) => (
            <button key={k} type="button" onClick={() => { setKind(k); if (k === "id" || k === "card") setSize(k === "id" ? "card" : "a4"); }} data-testid={`vaxcard-kind-${k}`} className={cn(choice(kind === k), "flex-1 text-center")}>{l}</button>
          ))}</div>
          {kind === "luxe" ? <p className="text-xs text-muted-foreground" data-testid="luxe-dialog-how">{luxeHow(luxe)}</p> : kind === "booklet" ? (
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">{(Object.keys(BOOKLET_FORMATS) as BookletFormat[]).map((k) => (
              <button key={k} type="button" onClick={() => setFormat(k)} data-testid={`booklet-format-${k}`} className={choice(format === k)}>
                {BOOKLET_FORMATS[k].label}<span className={hint(format === k)}>{BOOKLET_FORMATS[k].hint}</span>
              </button>
            ))}</div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">{(Object.keys(CARD_SIZES) as CardSize[]).filter((k) => isIdCard(k) === (kind === "id")).map((k) => (
              <button key={k} type="button" onClick={() => setSize(k)} data-testid={`vaxcard-size-${k}`} className={choice(size === k)}>
                {CARD_SIZES[k].label}<span className={hint(size === k)}>{CARD_SIZES[k].hint}</span>
              </button>
            ))}</div>
          )}
          {kind === "booklet" && <p className="text-xs text-muted-foreground" data-testid="booklet-how">{BOOKLET_FORMATS[format].how}</p>}
          {share.problem && <p className="text-xs text-destructive" data-testid="vaxcard-qr-problem">{share.problem}</p>}
          <div className="max-h-[45vh] overflow-auto rounded-xl bg-muted/60 p-3">
            {kind === "luxe" ? <LuxeSheets design={luxe} data={luxeData(luxe, me.clinic, animal, { ...d, qrUrl: share.url(animal.id) })} /> : kind === "booklet" ? (
              <div className={cn("mx-auto", BOOKLET_FORMATS[format].arrange === "fold" ? "max-w-[560px]" : "max-w-[340px]")}><BookletSheets design={design} format={format} data={data} /></div>
            ) : (
              <div className={cn("mx-auto", size !== "card" && "shadow", size === "a6" ? "max-w-[600px]" : size === "card" ? "max-w-[440px]" : "max-w-[340px]")}>
                <PrintableCard design={design} size={size} data={data} testid="vaxcard-preview" />
              </div>
            )}
          </div>
          <DialogFooter>
            {can("settings") && <Button variant="ghost" onClick={() => nav("/settings?tab=card")} data-testid="vaxcard-edit-design"><Palette className="size-4" />تعديل التصميم</Button>}
            <Button onClick={() => window.open(kind === "luxe" ? `/print/luxe/${animal.id}` : kind === "booklet" ? `/print/booklet/${animal.id}?size=${format}` : `/print/vaxcard/${animal.id}?size=${size}`, "_blank")} data-testid="vaxcard-print"><Printer className="size-4" />طباعة</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function ShareWhatsAppButton({ animal, owner }: { animal: Rec; owner?: Rec }) {
  const { me, offline } = useSession();
  const d = useData();
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!owner?.phone) return toast.error("لا يوجد رقم هاتف للمربي");
    if (offline) return toast.error("إرسال الرابط يحتاج اتصالاً بالإنترنت");
    const w = window.open("", "_blank"); // opened synchronously so the browser does not block it
    setBusy(true);
    try {
      const s = await apiPost<ShareOut>(`/animals/${animal.id}/share`);
      const vax = d.vaccinations.filter((v) => v.animal_id === animal.id).sort((x, y) => String(y.given_date).localeCompare(String(x.given_date)));
      const next = vax.filter((v) => v.next_due && v.next_due >= today()).sort((x, y) => String(x.next_due).localeCompare(String(y.next_due)))[0];
      const text = [
        `مرحباً ${owner.full_name}،`,
        `معلومات ${animal.name} (${animal.code ?? ""}) من ${me.clinic?.name ?? ""}:`,
        `النوع: ${SPECIES[animal.species] ?? animal.species ?? ""}${animal.breed ? ` — ${animal.breed}` : ""}`,
        vax[0] ? `آخر لقاح: ${vax[0].vaccine_name} بتاريخ ${fmtDate(vax[0].given_date)}` : "",
        next ? `الجرعة القادمة: ${next.vaccine_name} بتاريخ ${fmtDate(next.next_due)}` : "",
        `لعرض الملف وطباعة كارت اللقاح:`,
        publicUrl(s.token),
      ].filter(Boolean).join("\n");
      const url = waLink(owner.phone, text);
      if (w) w.location.href = url; else window.location.href = url;
      toast.success("تم تجهيز الرسالة في واتساب");
    } catch (e) {
      w?.close();
      toast.error(errorText(e));
    } finally { setBusy(false); }
  };
  return <Button variant="outline" onClick={send} disabled={busy} data-testid="animal-share-whatsapp"><Send className="size-4" />إرسال للمربي</Button>;
}

export function FamilyShareButton({ owner }: { owner: Rec }) {
  const { me, offline } = useSession();
  const d = useData();
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!owner.phone) return toast.error("لا يوجد رقم هاتف للمربي");
    if (offline) return toast.error("إرسال الرابط يحتاج اتصالاً بالإنترنت");
    const w = window.open("", "_blank");
    setBusy(true);
    try {
      const s = await apiPost<ShareOut>(`/owners/${owner.id}/share`);
      const animals = d.animals.filter((a) => a.owner_id === owner.id && a.status !== "archived");
      const t = today();
      const lines = animals.map((a) => {
        const next = d.vaccinations.filter((v) => v.animal_id === a.id && v.next_due && v.next_due >= t).sort((x, y) => String(x.next_due).localeCompare(String(y.next_due)))[0];
        return `• ${a.name}${next ? ` — الجرعة القادمة: ${next.vaccine_name} ${fmtDate(next.next_due)}` : ""}`;
      });
      const text = [`مرحباً ${owner.full_name}،`, `الكارت العائلي للقاحات حيواناتك (${animals.length}) من ${me.clinic?.name ?? ""}:`, ...lines,
        "لعرض الكارت وطباعته:", `${window.location.origin}/f/${s.token}`].join("\n");
      const url = waLink(owner.phone, text);
      if (w) w.location.href = url; else window.location.href = url;
      toast.success("تم تجهيز الرسالة في واتساب");
    } catch (e) {
      w?.close();
      toast.error(errorText(e));
    } finally { setBusy(false); }
  };
  return <Button variant="outline" onClick={send} disabled={busy} data-testid="owner-family-share-whatsapp"><Send className="size-4" />إرسال الكارت العائلي</Button>;
}
