// Public page an owner opens from the WhatsApp link — no login; the token is the only key. Read-only summary + vaccine card.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, PawPrint, Printer, Syringe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CARD_SIZES, PageSize, VaccineCardView, designOf, type CardSize } from "@/components/VaccineCard";
import { apiGet } from "@/lib/api";
import { SEX, SPECIES, ageText, fmtDate, today } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PublicAnimal } from "@/lib/types";

export default function PublicAnimalPage({ token }: { token: string }) {
  const q = useQuery({ queryKey: ["public-animal", token], queryFn: () => apiGet<PublicAnimal>(`/public/animal/${token}`), retry: false });
  const [size, setSize] = useState<CardSize>("a4");
  const p = q.data;
  if (q.isLoading) return <div className="grid min-h-dvh place-items-center text-muted-foreground">جارٍ التحميل…</div>;
  if (!p) return (
    <div className="grid min-h-dvh place-items-center p-4"><div className="rounded-2xl border bg-card p-6 text-center" data-testid="public-animal-invalid">
      <PawPrint className="mx-auto mb-2 size-8 text-muted-foreground" /><p className="font-semibold">الرابط غير صالح أو أُلغي</p><p className="text-sm text-muted-foreground">تواصل مع العيادة للحصول على رابط جديد.</p></div></div>
  );
  const a = p.animal;
  const design = designOf(p.clinic.vaccine_card);
  const data = { clinic: p.clinic, animal: a as unknown as Record<string, unknown>, ownerName: p.owner_name, ownerPhone: p.owner_phone, vaccines: p.vaccines, qrUrl: window.location.href };
  const t = today();
  const upcoming = [...p.vaccines.filter((v) => v.next_due >= t).map((v) => ({ d: v.next_due, l: `لقاح ${v.vaccine_name}` })), ...p.follow_ups.map((d) => ({ d, l: "مراجعة" }))].sort((x, y) => x.d.localeCompare(y.d));
  const S = CARD_SIZES[size];
  const info: [string, string][] = ([["الرقم", a.code], ["النوع", SPECIES[a.species] ?? a.species], ["السلالة", a.breed], ["الجنس", SEX[a.sex] ?? ""], ["العمر", ageText(a as never)], ["اللون", a.color], ["الوزن", a.weight ? `${a.weight} كغ` : ""], ["الشريحة", a.microchip]] as [string, string][]).filter(([, v]) => v);
  return (
    <div className="min-h-dvh bg-background print:bg-white">
      <PageSize w={S.w} h={S.h} />
      <div className="mx-auto max-w-3xl p-4 sm:p-6 print:hidden" data-testid="public-animal-page">
        <header className="mb-5 flex items-center gap-3">
          {p.clinic.logo ? <img src={p.clinic.logo} alt="" className="size-12 rounded-xl object-cover" /> : <div className="grid size-12 place-items-center rounded-xl bg-primary text-white"><PawPrint className="size-6" /></div>}
          <div><p className="font-heading text-lg font-semibold" data-testid="public-clinic-name">{p.clinic.name}</p><p className="text-xs text-muted-foreground">{p.clinic.address} {p.clinic.phone && <span dir="ltr">· {p.clinic.phone}</span>}</p></div>
        </header>
        <section className="mb-4 overflow-hidden rounded-2xl border bg-card shadow-sm animate-rise">
          <div className="flex items-center gap-4 p-5">
            {a.photo ? <img src={a.photo} alt="" className="size-20 rounded-2xl object-cover" /> : <div className="grid size-20 place-items-center rounded-2xl bg-muted"><PawPrint className="size-8 text-muted-foreground" /></div>}
            <div><h1 className="text-2xl font-semibold" data-testid="public-animal-name">{a.name}</h1><p className="text-sm text-muted-foreground">المربي: {p.owner_name}</p></div>
          </div>
          <dl className="grid grid-cols-2 gap-px border-t bg-border sm:grid-cols-4">
            {info.map(([k, v]) => <div key={k} className="bg-card px-4 py-2.5"><dt className="text-xs text-muted-foreground">{k}</dt><dd className="text-sm font-medium">{v}</dd></div>)}
          </dl>
        </section>
        <div className="mb-4 grid gap-4 sm:grid-cols-2">
          <section className="rounded-2xl border bg-card p-4" data-testid="public-upcoming">
            <p className="mb-2 flex items-center gap-1.5 font-semibold"><CalendarClock className="size-4 text-primary" />المواعيد القادمة</p>
            {upcoming.length ? upcoming.map((u, i) => <p key={i} className="flex justify-between border-b py-1.5 text-sm last:border-0"><span>{u.l}</span><span className="tnum">{fmtDate(u.d)}</span></p>) : <p className="text-sm text-muted-foreground">لا توجد مواعيد قادمة</p>}
          </section>
          <section className="rounded-2xl border bg-card p-4" data-testid="public-vaccines">
            <p className="mb-2 flex items-center gap-1.5 font-semibold"><Syringe className="size-4 text-primary" />اللقاحات ({p.vaccines.length})</p>
            {p.vaccines.length ? p.vaccines.map((v, i) => <p key={i} className="flex justify-between border-b py-1.5 text-sm last:border-0"><span>{v.vaccine_name}</span><span className="tnum text-muted-foreground">{fmtDate(v.given_date)}</span></p>) : <p className="text-sm text-muted-foreground">لا توجد لقاحات مسجلة</p>}
          </section>
        </div>
        <section className="rounded-2xl border bg-card p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">كارت اللقاح</p>
            <Button onClick={() => window.print()} data-testid="public-print-card"><Printer className="size-4" />طباعة / حفظ PDF</Button>
          </div>
          <div className="mb-3 flex flex-wrap gap-1.5">{(Object.keys(CARD_SIZES) as CardSize[]).map((k) => (
            <button key={k} type="button" onClick={() => setSize(k)} data-testid={`public-size-${k}`}
              className={cn("rounded-lg border px-3 py-1.5 text-sm transition-colors", size === k ? "border-primary bg-primary font-semibold text-primary-foreground" : "hover:bg-muted")}>{CARD_SIZES[k].label}</button>
          ))}</div>
          <div className="rounded-xl bg-muted/60 p-3"><div className={cn("mx-auto shadow", size === "a6" ? "max-w-[640px]" : size === "card" ? "max-w-[480px]" : "max-w-[420px]")}>
            <VaccineCardView design={design} size={size} data={data} style={{ width: "100%" }} testid="public-card" />
          </div></div>
        </section>
      </div>
      <div className="hidden print:block"><VaccineCardView design={design} size={size} data={data} style={{ width: `${S.w}mm`, height: `${S.h - 0.5}mm` }} testid="public-card-print" /></div>
    </div>
  );
}
