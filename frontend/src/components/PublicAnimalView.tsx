// What anyone sees after scanning an animal's QR. Shared by the page itself and its designer preview.
import { printPage } from "@/lib/print";
import { useState, type CSSProperties, type ReactNode } from "react";
import { CalendarClock, ChevronDown, PawPrint, Printer, Syringe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CARD_SIZES, PrintableCard, designOf, type CardSize } from "@/components/VaccineCard";
import { PUBLIC_FIELDS, PUBLIC_SECTIONS, PUBLIC_VAX_FIELDS, inkOn, publicOf } from "@/lib/publicPage";
import { SEX, SPECIES, ageText, fmtDate, today } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PublicAnimal, PublicSectionKey, PublicVaccine } from "@/lib/types";

/** Only the latest dose of each vaccine says whether the animal is covered. */
function vaccineStatus(v: PublicVaccine, all: PublicVaccine[], t: string) {
  if (all.some((x) => x.vaccine_name === v.vaccine_name && x.given_date > v.given_date)) return { label: "جرعة سابقة", cls: "border-slate-300 bg-slate-100 text-slate-700" };
  if (!v.next_due) return null;
  return v.next_due >= t ? { label: "ساري", cls: "border-emerald-400 bg-emerald-100 text-emerald-950" } : { label: "حان موعد الجرعة", cls: "border-rose-400 bg-rose-100 text-rose-950" };
}

export function PublicAnimalView({ p, size, onSize, extra }: { p: PublicAnimal; size: CardSize; onSize: (s: CardSize) => void; extra?: ReactNode }) {
  const [card, setCard] = useState(false);
  const design = designOf(p.clinic.vaccine_card);
  const D = publicOf(p.clinic.vaccine_card);
  const a = p.animal, t = today();
  const show = (k: string) => !D.hidden_fields.includes(k);
  const name = (k: string) => D.labels[k] || [...PUBLIC_FIELDS, ...PUBLIC_VAX_FIELDS].find(([x]) => x === k)![1];
  const title = (k: PublicSectionKey) => D.sections.find((s) => s.key === k)?.label || PUBLIC_SECTIONS[k];
  const value: Record<string, string> = {
    code: a.code, species: SPECIES[a.species] ?? a.species, breed: a.breed, sex: SEX[a.sex] ?? "", age: ageText(a as never), birth_date: a.birth_date ? fmtDate(a.birth_date) : "",
    color: a.color, weight: a.weight ? `${a.weight} كغ` : "", microchip: a.microchip, owner: p.owner_name,
  };
  const info = PUBLIC_FIELDS.filter(([k]) => show(k) && value[k] && value[k] !== "—");
  const upcoming = [...p.vaccines.filter((v) => v.next_due >= t).map((v) => ({ d: v.next_due, l: `لقاح ${v.vaccine_name}` })), ...p.follow_ups.map((d) => ({ d, l: "مراجعة" }))].sort((x, y) => x.d.localeCompare(y.d));
  const data = { clinic: p.clinic, animal: a as unknown as Record<string, unknown>, ownerName: p.owner_name, ownerPhone: p.owner_phone, vaccines: p.vaccines, qrUrl: window.location.href };
  // each colour the clinic sets brings a readable text colour with it
  const vars = {
    ...(D.primary ? { "--primary": D.primary, "--primary-foreground": inkOn(D.primary) } : {}),
    ...(D.bg ? { "--background": D.bg, "--foreground": inkOn(D.bg) } : {}),
    ...(D.card ? { "--card": D.card, "--card-foreground": inkOn(D.card), "--muted-foreground": `color-mix(in srgb, ${inkOn(D.card)} 72%, ${D.card})` } : {}),
    zoom: D.scale,
  } as CSSProperties;
  const box = "rounded-2xl border bg-card text-card-foreground";

  const section: Record<PublicSectionKey, ReactNode> = {
    clinic: (
      <div className="flex items-center gap-3 text-foreground">
        {p.clinic.logo ? <img src={p.clinic.logo} alt="" className="size-11 rounded-xl object-cover" /> : <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><PawPrint className="size-6" /></div>}
        <div className="min-w-0"><p className="font-heading font-semibold" data-testid="public-clinic-name">{D.sections.find((s) => s.key === "clinic")?.label || p.clinic.name}</p><p className="text-xs opacity-75">{p.clinic.address}</p>
          {p.clinic.phone && <a href={`tel:${p.clinic.phone}`} dir="ltr" className="text-xs font-medium underline">{p.clinic.phone}</a>}</div>
      </div>
    ),
    photo: a.photo ? <img src={a.photo} alt={a.name} className={cn(box, "w-full object-contain")} style={{ maxHeight: D.photo_h }} data-testid="public-animal-photo" />
      : <div className={cn(box, "grid h-36 w-full place-items-center")}><PawPrint className="size-14 text-muted-foreground" /></div>,
    info: (
      <section className={cn(box, "overflow-hidden")}>
        <h1 className="px-4 py-3 text-2xl font-semibold" data-testid="public-animal-name">{a.name}</h1>
        <dl className="grid grid-cols-2 border-t" data-testid="public-animal-info">
          {info.map(([k]) => <div key={k} className="border-b px-4 py-2.5"><dt className="text-xs text-muted-foreground">{name(k)}</dt><dd className="break-words text-sm font-medium">{value[k]}</dd></div>)}
          {D.show_owner_phone && p.owner_phone && <div className="border-b px-4 py-2.5"><dt className="text-xs text-muted-foreground">هاتف المربي</dt><dd className="text-sm font-medium"><a href={`tel:${p.owner_phone}`} dir="ltr" className="text-primary underline" data-testid="public-owner-phone">{p.owner_phone}</a></dd></div>}
        </dl>
      </section>
    ),
    upcoming: upcoming.length > 0 && (
      <section className={cn(box, "p-4")} data-testid="public-upcoming">
        <h2 className="mb-2 flex items-center gap-1.5 font-semibold"><CalendarClock className="size-4 text-primary" />{title("upcoming")}</h2>
        {upcoming.map((u, i) => <p key={i} className="flex justify-between gap-3 border-b py-1.5 text-sm last:border-0"><span>{u.l}</span><span className="tnum font-medium">{fmtDate(u.d)}</span></p>)}
      </section>
    ),
    vaccines: (
      <section className={cn(box, "p-4")} data-testid="public-vaccines">
        <h2 className="mb-1 flex items-center gap-1.5 font-semibold"><Syringe className="size-4 text-primary" />{title("vaccines")} ({p.vaccines.length})</h2>
        {p.vaccines.length ? p.vaccines.map((v, i) => {
          const st = show("status") && vaccineStatus(v, p.vaccines, t);
          const more = (["manufacturer", "batch", "vet_name"] as const).filter((k) => show(k) && v[k]).map((k) => `${name(k)}: ${v[k]}`).join(" · ");
          return (
            <div key={i} className="border-b py-3 last:border-0 last:pb-0" data-testid="public-vaccine">
              <div className="flex items-center justify-between gap-2"><p className="font-medium">{v.vaccine_name}</p>{st && <span className={cn("shrink-0 rounded-full border px-2 py-0.5 text-xs", st.cls)}>{st.label}</span>}</div>
              <p className="mt-1 flex flex-wrap gap-x-5 text-sm">{(["given_date", "next_due"] as const).filter((k) => show(k) && v[k]).map((k) => <span key={k}><span className="text-muted-foreground">{name(k)}: </span><span className="tnum">{fmtDate(v[k])}</span></span>)}</p>
              {more && <p className="mt-0.5 text-xs text-muted-foreground">{more}</p>}
            </div>
          );
        }) : <p className="text-sm text-muted-foreground">لا توجد لقاحات مسجلة</p>}
      </section>
    ),
    note: D.note && <p className={cn(box, "whitespace-pre-line p-4 text-sm")} data-testid="public-note">{D.note}</p>,
    print: (
      <div>
        <Button variant="outline" className="bg-card text-card-foreground" onClick={() => setCard((x) => !x)} aria-expanded={card} data-testid="public-card-toggle"><Printer className="size-4" />{title("print")}<ChevronDown className={cn("size-4 transition-transform", card && "rotate-180")} /></Button>
        {card && (
          <section className={cn(box, "mt-3 p-4")}>
            <div className="mb-3 flex flex-wrap gap-1.5">{(Object.keys(CARD_SIZES) as CardSize[]).map((k) => (
              <button key={k} type="button" onClick={() => onSize(k)} data-testid={`public-size-${k}`}
                className={cn("rounded-lg border px-3 py-1.5 text-sm transition-colors", size === k ? "border-primary bg-primary font-semibold text-primary-foreground" : "hover:bg-muted")}>{CARD_SIZES[k].label}</button>
            ))}</div>
            <div className="mb-3 rounded-xl bg-muted/60 p-3"><div className={cn("mx-auto shadow", size === "a6" ? "max-w-[640px]" : size === "card" ? "max-w-[480px]" : "max-w-[420px]")}>
              <PrintableCard design={design} size={size} data={data} testid="public-card" />
            </div></div>
            <Button onClick={() => printPage()} data-testid="public-print-card"><Printer className="size-4" />طباعة / حفظ PDF</Button>
          </section>
        )}
      </div>
    ),
  };
  return (
    <div className="min-h-full bg-background text-foreground print:hidden" style={vars} data-testid="public-animal-page">
      <div className="mx-auto grid max-w-2xl grid-cols-1 gap-4 p-4 sm:p-6">
        {D.sections.filter((s) => s.show).map((s) => section[s.key] && <div key={s.key} data-testid={`public-section-${s.key}`}>{section[s.key]}</div>)}
        {extra}
      </div>
    </div>
  );
}
