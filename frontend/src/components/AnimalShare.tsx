// Animal-file actions: vaccine-card print dialog (size picker + live preview) and "send to owner" over WhatsApp.
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { IdCard, Palette, Printer, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CARD_SIZES, VaccineCardView, designOf, type CardSize } from "@/components/VaccineCard";
import { apiPost, errorText } from "@/lib/api";
import { cardData } from "@/lib/card";
import { useData } from "@/lib/hooks";
import { useSession } from "@/lib/session";
import { SPECIES, fmtDate, today, waLink } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Rec, ShareOut } from "@/lib/types";

export function VaxCardButton({ animal }: { animal: Rec }) {
  const { me, can } = useSession();
  const d = useData();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [size, setSize] = useState<CardSize>("a4");
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} data-testid="animal-vaccine-card"><IdCard className="size-4" />كارت اللقاح</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader><DialogTitle>طباعة كارت اللقاح — {animal.name}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">{(Object.keys(CARD_SIZES) as CardSize[]).map((k) => (
            <button key={k} type="button" onClick={() => setSize(k)} data-testid={`vaxcard-size-${k}`}
              className={cn("rounded-lg border px-2 py-1.5 text-start text-sm transition-colors", size === k ? "border-primary bg-primary font-semibold text-primary-foreground" : "hover:bg-muted")}>
              {CARD_SIZES[k].label}<span className="block text-[11px] font-normal text-muted-foreground">{CARD_SIZES[k].hint}</span>
            </button>
          ))}</div>
          <div className="max-h-[55vh] overflow-auto rounded-xl bg-muted/60 p-3">
            <div className={cn("mx-auto shadow", size === "a6" ? "max-w-[600px]" : size === "card" ? "max-w-[440px]" : "max-w-[340px]")}>
              <VaccineCardView design={designOf(me.clinic?.vaccine_card)} size={size} data={cardData(animal, d.owners, d.vaccinations, me.clinic)} style={{ width: "100%" }} testid="vaxcard-preview" />
            </div>
          </div>
          <DialogFooter>
            {can("settings") && <Button variant="ghost" onClick={() => nav("/settings?tab=card")} data-testid="vaxcard-edit-design"><Palette className="size-4" />تعديل التصميم</Button>}
            <Button onClick={() => window.open(`/print/vaxcard/${animal.id}?size=${size}`, "_blank")} data-testid="vaxcard-print"><Printer className="size-4" />طباعة</Button>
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
        `${window.location.origin}/p/${s.token}`,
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
