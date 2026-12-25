// Public page behind every printed QR and the owner's WhatsApp link — no login; the token is the only key.
// Strangers can scan the QR, so it shows the animal and its vaccines, never the owner's phone or address.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, ChevronDown, FileText, PawPrint, Printer, Syringe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CARD_SIZES, PageSize, VaccineCardView, designOf, type CardSize } from "@/components/VaccineCard";
import { ApiError, apiGet } from "@/lib/api";
import { cachedMe } from "@/lib/session";
import { SEX, SPECIES, ageText, fmtDate, today } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PublicAnimal, PublicVaccine } from "@/lib/types";

/** Only the latest dose of each vaccine says whether the animal is covered. */
function vaccineStatus(v: PublicVaccine, all: PublicVaccine[], t: string) {
  if (all.some((x) => x.vaccine_name === v.vaccine_name && x.given_date > v.given_date)) return { label: "جرعة سابقة", cls: "border-border bg-muted text-muted-foreground" };
  if (!v.next_due) return null;
  return v.next_due >= t ? { label: "ساري", cls: "border-emerald-400 bg-emerald-100 text-emerald-950" } : { label: "حان موعد الجرعة", cls: "border-rose-400 bg-rose-100 text-rose-950" };
}

export default function PublicAnimalPage({ token }: { token: string }) {
  const q = useQuery({ queryKey: ["public-animal", token], queryFn: () => apiGet<PublicAnimal>(`/public/animal/${token}`), retry: false });
  const [size, setSize] = useState<CardSize>("a4");
  const [card, setCard] = useState(false);
  const p = q.data;
  if (q.isLoading) return <div className="grid min-h-dvh place-items-center text-muted-foreground">جارٍ التحميل…</div>;
  if (!p) {
    const gone = q.error instanceof ApiError && q.error.status === 404;
    return (
      <div className="grid min-h-dvh place-items-center p-4"><div className="rounded-2xl border bg-card p-6 text-center" data-testid="public-animal-invalid">
        <PawPrint className="mx-auto mb-2 size-8 text-muted-foreground" />
        <p className="font-semibold">{gone ? "الرابط غير صالح أو أُلغي" : "تعذر فتح الصفحة"}</p>
        <p className="text-sm text-muted-foreground">{gone ? "تواصل مع العيادة للحصول على رابط جديد." : "تحقق من الاتصال بالإنترنت ثم أعد المحاولة."}</p>
        {!gone && <Button className="mt-4" onClick={() => q.refetch()}>إعادة المحاولة</Button>}
      </div></div>
    );
  }
  const a = p.animal;
  const design = designOf(p.clinic.vaccine_card);
  const data = { clinic: p.clinic, animal: a as unknown as Record<string, unknown>, ownerName: p.owner_name, ownerPhone: "", vaccines: p.vaccines, qrUrl: window.location.href };
  const t = today();
  const upcoming = [...p.vaccines.filter((v) => v.next_due >= t).map((v) => ({ d: v.next_due, l: `لقاح ${v.vaccine_name}` })), ...p.follow_ups.map((d) => ({ d, l: "مراجعة" }))].sort((x, y) => x.d.localeCompare(y.d));
  const S = CARD_SIZES[size];
  const info = ([
    ["الرقم", a.code], ["النوع", SPECIES[a.species] ?? a.species], ["السلالة", a.breed], ["الجنس", SEX[a.sex] ?? ""], ["العمر", ageText(a as never)],
    ["تاريخ الميلاد", a.birth_date ? fmtDate(a.birth_date) : ""], ["اللون", a.color], ["الوزن", a.weight ? `${a.weight} كغ` : ""], ["الشريحة", a.microchip], ["المربي", p.owner_name],
  ] as [string, string][]).filter(([, v]) => v && v !== "—");
  return (
    <div className="min-h-dvh bg-background print:bg-white">
      <PageSize w={S.w} h={S.h} />
      <div className="mx-auto max-w-2xl p-4 sm:p-6 print:hidden" data-testid="public-animal-page">
        <div className="mb-4 flex items-center gap-3">
          {p.clinic.logo ? <img src={p.clinic.logo} alt="" className="size-11 rounded-xl object-cover" /> : <div className="grid size-11 place-items-center rounded-xl bg-primary text-primary-foreground"><PawPrint className="size-6" /></div>}
          <div className="min-w-0"><p className="font-heading font-semibold" data-testid="public-clinic-name">{p.clinic.name}</p><p className="text-xs text-muted-foreground">{p.clinic.address}</p>
            {p.clinic.phone && <a href={`tel:${p.clinic.phone}`} dir="ltr" className="text-xs font-medium text-primary">{p.clinic.phone}</a>}</div>
        </div>
        <section className="mb-4 overflow-hidden rounded-2xl border bg-card shadow-sm">
          {a.photo ? <img src={a.photo} alt={a.name} className="max-h-96 w-full bg-muted object-contain" data-testid="public-animal-photo" /> : <div className="grid h-40 w-full place-items-center bg-muted"><PawPrint className="size-14 text-muted-foreground" /></div>}
          <h1 className="px-4 py-3 text-2xl font-semibold" data-testid="public-animal-name">{a.name}</h1>
          <dl className="grid grid-cols-2 border-t sm:grid-cols-3" data-testid="public-animal-info">
            {info.map(([k, v]) => <div key={k} className="border-b px-4 py-2.5"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="break-words text-sm font-medium">{v}</dd></div>)}
          </dl>
        </section>
        {upcoming.length > 0 && (
          <section className="mb-4 rounded-2xl border bg-card p-4" data-testid="public-upcoming">
            <h2 className="mb-2 flex items-center gap-1.5 font-semibold"><CalendarClock className="size-4 text-primary" />المواعيد القادمة</h2>
            {upcoming.map((u, i) => <p key={i} className="flex justify-between gap-3 border-b py-1.5 text-sm last:border-0"><span>{u.l}</span><span className="tnum font-medium">{fmtDate(u.d)}</span></p>)}
          </section>
        )}
        <section className="mb-4 rounded-2xl border bg-card p-4" data-testid="public-vaccines">
          <h2 className="mb-1 flex items-center gap-1.5 font-semibold"><Syringe className="size-4 text-primary" />اللقاحات ({p.vaccines.length})</h2>
          {p.vaccines.length ? p.vaccines.map((v, i) => {
            const st = vaccineStatus(v, p.vaccines, t);
            const extra = [v.manufacturer && `الشركة: ${v.manufacturer}`, v.batch && `التشغيلة: ${v.batch}`, v.vet_name && `الطبيب: ${v.vet_name}`].filter(Boolean).join(" · ");
            return (
              <div key={i} className="border-b py-3 last:border-0 last:pb-0" data-testid="public-vaccine">
                <div className="flex items-center justify-between gap-2"><p className="font-medium">{v.vaccine_name}</p>{st && <span className={cn("shrink-0 rounded-full border px-2 py-0.5 text-xs", st.cls)}>{st.label}</span>}</div>
                <p className="mt-1 flex flex-wrap gap-x-5 text-sm"><span><span className="text-muted-foreground">أُعطي: </span><span className="tnum">{fmtDate(v.given_date)}</span></span>{v.next_due && <span><span className="text-muted-foreground">الجرعة القادمة: </span><span className="tnum">{fmtDate(v.next_due)}</span></span>}</p>
                {extra && <p className="mt-0.5 text-xs text-muted-foreground">{extra}</p>}
              </div>
            );
          }) : <p className="text-sm text-muted-foreground">لا توجد لقاحات مسجلة</p>}
        </section>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setCard((x) => !x)} aria-expanded={card} data-testid="public-card-toggle"><Printer className="size-4" />طباعة كارت اللقاح<ChevronDown className={cn("size-4 transition-transform", card && "rotate-180")} /></Button>
          {/* staff who scan the QR on a signed-in device still reach the medical file; the file itself requires the account */}
          {cachedMe() && <Button variant="outline" onClick={() => window.location.assign(`/animals/${a.id}`)} data-testid="public-staff-file"><FileText className="size-4" />الملف الطبي (للعيادة)</Button>}
        </div>
        {card && (
          <section className="mt-3 rounded-2xl border bg-card p-4">
            <div className="mb-3 flex flex-wrap gap-1.5">{(Object.keys(CARD_SIZES) as CardSize[]).map((k) => (
              <button key={k} type="button" onClick={() => setSize(k)} data-testid={`public-size-${k}`}
                className={cn("rounded-lg border px-3 py-1.5 text-sm transition-colors", size === k ? "border-primary bg-primary font-semibold text-primary-foreground" : "hover:bg-muted")}>{CARD_SIZES[k].label}</button>
            ))}</div>
            <div className="mb-3 rounded-xl bg-muted/60 p-3"><div className={cn("mx-auto shadow", size === "a6" ? "max-w-[640px]" : size === "card" ? "max-w-[480px]" : "max-w-[420px]")}>
              <VaccineCardView design={design} size={size} data={data} style={{ width: "100%" }} testid="public-card" />
            </div></div>
            <Button onClick={() => window.print()} data-testid="public-print-card"><Printer className="size-4" />طباعة / حفظ PDF</Button>
          </section>
        )}
      </div>
      <div className="hidden print:block"><VaccineCardView design={design} size={size} data={data} style={{ width: `${S.w}mm`, height: `${S.h - 0.5}mm` }} testid="public-card-print" /></div>
    </div>
  );
}
