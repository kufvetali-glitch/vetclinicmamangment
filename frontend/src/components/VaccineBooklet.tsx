// Printable vaccine booklet: a fixed cover (VaccineCardView) + 7 ruled vaccine pages, arranged on the chosen paper.
// Like the card, a page is sized in cqw, so the designer, the preview and every paper size show the same design.
import type { CSSProperties } from "react";
import { VaccineCardView, themed, type CardData, type CardVaccine } from "@/components/VaccineCard";
import { fmtDate } from "@/lib/format";
import type { BookletDesign, BookletField, BookletFieldKey, VaccineCardDesign } from "@/lib/types";

export const VACCINE_PAGES = 7;
export const FIELD_NAMES: Record<BookletFieldKey, string> = { date: "التاريخ", label: "ليبل اللقاح", next: "الجرعة القادمة", sign: "توقيع الطبيب" };
const DEFAULT_FIELDS: BookletField[] = [
  { key: "date", label: FIELD_NAMES.date, w: 18, show: true },
  { key: "label", label: FIELD_NAMES.label, w: 34, show: true },
  { key: "next", label: FIELD_NAMES.next, w: 18, show: true },
  { key: "sign", label: FIELD_NAMES.sign, w: 30, show: true },
];
export const DEFAULT_BOOKLET: BookletDesign = { cover_title: "دفتر اللقاح", page_title: "سجل اللقاحات", rows: 4, line: "solid", scale: 1, head: true, foot: true, write_lines: true, line_color: "", head_bg: "", head_color: "", fill: true, fields: DEFAULT_FIELDS };

export function bookletOf(d: VaccineCardDesign): BookletDesign {
  const b = { ...DEFAULT_BOOKLET, ...(d.booklet ?? {}) };
  return b.fields.length ? b : { ...b, fields: DEFAULT_FIELDS };
}

export type BookletFormat = "a4" | "a5" | "fold5" | "fold6";
type Arrange = "single" | "fold";
export const BOOKLET_FORMATS: Record<BookletFormat, { label: string; hint: string; w: number; h: number; arrange: Arrange; how: string }> = {
  a4: { label: "صفحات A4", hint: "8 صفحات كاملة", w: 210, h: 297, arrange: "single", how: "اختر ورق A4 وحجم 100%." },
  a5: { label: "صفحات A5", hint: "8 صفحات على ورق A5", w: 148, h: 210, arrange: "single", how: "اختر ورق A5 وحجم 100%." },
  fold5: { label: "دفتر مطوي A5", hint: "ورقتان A4 على الوجهين", w: 297, h: 210, arrange: "fold", how: "ورق A4 أفقي، طباعة على الوجهين مع القلب على الحافة القصيرة، ثم ضع الورقة الثانية داخل الأولى واطوهما من المنتصف." },
  fold6: { label: "دفتر مطوي صغير A6", hint: "ورقتان A5 على الوجهين", w: 210, h: 148, arrange: "fold", how: "ورق A5 أفقي، طباعة على الوجهين مع القلب على الحافة القصيرة، ثم ضع الورقة الثانية داخل الأولى واطوهما من المنتصف." },
};
export const isBookletFormat = (s: string): s is BookletFormat => s in BOOKLET_FORMATS;

// [left, right] page of each printed side. Arabic binding: the spine is on the cover's right.
const FOLD: [number, number][] = [[0, 7], [6, 1], [2, 5], [4, 3]];

const FILL: CSSProperties = { width: "100%", height: "100%" };

export function BookletCover({ design, data, style, ...rest }: { design: VaccineCardDesign; data: CardData; style?: CSSProperties } & Pick<Parameters<typeof VaccineCardView>[0], "editor" | "testid">) {
  return <VaccineCardView design={{ ...design, title: bookletOf(design).cover_title }} size="book" data={data} style={style} {...rest} />;
}

/** One inner page; n is 1..7 */
export function BookletPage({ design: whole, data, n, style }: { design: VaccineCardDesign; data: CardData; n: number; style?: CSSProperties }) {
  const design = themed(whole, "book");
  const bk = bookletOf(design);
  const rows = bk.rows;
  const fields = bk.fields.filter((f) => f.show);
  const P = design.primary, solid = design.template === "classic";
  const line = `0.25cqw ${bk.line} ${bk.line_color || P}`;
  const all = bk.fill ? [...data.vaccines].sort((x, y) => String(x.given_date).localeCompare(String(y.given_date))).slice(-rows * VACCINE_PAGES) : [];
  const total = fields.reduce((n, f) => n + f.w, 0);
  // a date is about six letters wide: shrink it rather than cut it when the column is narrow
  const dateSize = (k: BookletFieldKey) => `min(1em, ${((90 * fields.find((f) => f.key === k)!.w) / total - 2.8) / 6}cqw)`;
  const cell = (k: BookletFieldKey, v?: CardVaccine) => {
    const write = bk.write_lines && <span className="mt-auto block w-full" style={{ borderBottom: `0.2cqw dotted #64748b`, marginBottom: "1.6cqw" }} />;
    if (k === "label") return v && <><b className="leading-tight">{v.vaccine_name}</b><span className="leading-tight opacity-70" style={{ fontSize: "0.8em" }}>{[v.manufacturer, v.batch].filter(Boolean).join(" · ")}</span></>;
    if (k === "sign") return <>{v?.vet_name && <span className="leading-tight opacity-80" style={{ fontSize: "0.85em" }}>{v.vet_name}</span>}{write}</>;
    const date = k === "date" ? v?.given_date : v?.next_due;
    return date ? <b className="tnum m-auto whitespace-nowrap" dir="ltr" style={{ fontSize: dateSize(k) }}>{fmtDate(date)}</b> : write;
  };
  return (
    <div dir="rtl" className="relative overflow-hidden bg-white text-slate-900" data-testid={`booklet-page-${n}`}
      style={{ containerType: "inline-size", aspectRatio: "210 / 297", printColorAdjust: "exact", WebkitPrintColorAdjust: "exact", ...(design.bg ? { background: design.bg } : {}), ...style }}>
      <div className="absolute inset-0 flex flex-col" style={{ padding: "4.5cqw 5cqw", fontSize: `${2.4 * bk.scale}cqw`, gap: "1.8cqw" }}>
        {bk.head && <div className="flex shrink-0 items-baseline justify-between gap-[3%]" style={{ color: P }}>
          <b className="shrink-0" style={{ fontSize: "1.5em" }}>{bk.page_title}</b>
          <span className="min-w-0 truncate">{data.animal.name} <span className="font-mono opacity-70" dir="ltr">{String(data.animal.code ?? "")}</span></span>
        </div>}
        <div className="flex min-h-0 flex-1 flex-col" style={{ borderTop: line, borderInlineStart: line }}>
          <div className="flex shrink-0" style={{ background: bk.head_bg || (solid ? P : `${P}1a`), color: bk.head_color || (solid ? "#fff" : P) }}>
            {fields.map((f) => <div key={f.key} className="grid min-w-0 place-items-center overflow-hidden text-center font-bold leading-tight" style={{ flex: `${f.w} 1 0`, padding: "1.1cqw 0.6cqw", borderInlineEnd: line, borderBottom: line }}>{f.label}</div>)}
          </div>
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="flex min-h-0 flex-1" data-testid="booklet-row">
              {fields.map((f) => <div key={f.key} className="flex min-w-0 flex-col overflow-hidden" style={{ flex: `${f.w} 1 0`, padding: "1.2cqw", borderInlineEnd: line, borderBottom: line }}>{cell(f.key, all[(n - 1) * rows + i])}</div>)}
            </div>
          ))}
        </div>
        {bk.foot && <div className="flex shrink-0 justify-between opacity-70" style={{ fontSize: "0.8em" }}><span className="truncate">{data.clinic.name}</span><span dir="ltr">{n} / {VACCINE_PAGES}</span></div>}
      </div>
    </div>
  );
}

/** Every printed side, in print order. Without `print` each side fills its parent's width. */
export function BookletSheets({ design, format, data, print }: { design: VaccineCardDesign; format: BookletFormat; data: CardData; print?: boolean }) {
  const F = BOOKLET_FORMATS[format];
  // 0 = cover, 1..7 = vaccine pages
  const page = (i: number) => i === 0
    ? <BookletCover design={design} data={data} style={FILL} testid="booklet-cover" />
    : <BookletPage design={design} data={data} n={i} style={FILL} />;
  const sides: React.ReactNode[] = F.arrange === "single" ? Array.from({ length: VACCINE_PAGES + 1 }, (_, i) => page(i))
    : FOLD.map(([l, r]) => <div key={l} dir="ltr" className="flex size-full"><div className="h-full w-1/2">{page(l)}</div><div className="h-full w-1/2">{page(r)}</div></div>);
  // half a millimetre short, so rounding never spills onto an extra blank sheet
  const box: CSSProperties = print ? { width: `${F.w}mm`, height: `${F.h - 0.5}mm` } : { width: "100%", aspectRatio: `${F.w} / ${F.h}` };
  return (
    <div className="grid gap-4 print:block" data-testid="booklet-sheets">
      {sides.map((s, i) => <div key={i} className="overflow-hidden bg-white shadow print:shadow-none print:[&:not(:last-child)]:break-after-page" style={box} data-testid="booklet-side">{s}</div>)}
    </div>
  );
}
