// Vaccine card engine: every element is a block positioned in % of the page and sized in cqw (1% of page width),
// so the same design renders identically in the designer preview, on screen and on paper at any size.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import QRCode from "qrcode";
import { PawPrint } from "lucide-react";
import { SEX, SPECIES, ageText, fmtDate, today } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CardBlock, VaccineCardDesign } from "@/lib/types";

export type CardSize = "a4" | "a5" | "a3" | "a6" | "card";
export const CARD_SIZES: Record<CardSize, { label: string; hint: string; w: number; h: number }> = {
  a4: { label: "صفحة A4", hint: "شهادة تطعيم كاملة", w: 210, h: 297 },
  a5: { label: "صفحة A5", hint: "نصف ورقة A4", w: 148, h: 210 },
  a3: { label: "لوحة A3", hint: "حجم كبير للتعليق", w: 297, h: 420 },
  a6: { label: "دفتر A6 مطوي", hint: "يُطبع على ورقة A5 أفقية ويُطوى من المنتصف", w: 210, h: 148 },
  card: { label: "بطاقة بنكية", hint: "85.6 × 54 مم", w: 85.6, h: 54 },
};
/** Pages a layout is designed for: the card sizes + the booklet covers (one for A4/A5/folded, one for the bank-card size). */
export type LayoutKey = CardSize | "book" | "bookcard";
const PAGE_DIM: Record<LayoutKey, { w: number; h: number }> = { ...CARD_SIZES, book: { w: 210, h: 297 }, bookcard: { w: 85.6, h: 54 } };
export type BlockKey = "header" | "title" | "photo" | "animal" | "qr" | "owner" | "vaccines" | "next" | "footer";
export const BLOCKS: Record<BlockKey, string> = {
  header: "رأس العيادة", title: "العنوان", photo: "صورة الحيوان", animal: "بيانات الحيوان", qr: "رمز QR",
  owner: "المربي", vaccines: "جدول اللقاحات", next: "الجرعة القادمة", footer: "التذييل والتوقيع",
};
export const ANIMAL_FIELDS: [string, string][] = [["code", "الرقم"], ["species", "النوع"], ["breed", "السلالة"], ["sex", "الجنس"], ["age", "العمر"], ["color", "اللون"], ["weight", "الوزن"], ["microchip", "الشريحة"]];
export const VAX_COLS: [string, string][] = [["given_date", "التاريخ"], ["next_due", "الجرعة القادمة"], ["manufacturer", "الشركة"], ["batch", "التشغيلة"], ["vet_name", "الطبيب"]];
export const TEMPLATES: { id: VaccineCardDesign["template"]; label: string }[] = [{ id: "classic", label: "كلاسيكي" }, { id: "modern", label: "عصري" }, { id: "minimal", label: "بسيط" }];

const b = (x: number, y: number, w: number, h: number, fs = 2, show = true): CardBlock => ({ x, y, w, h, fs, show });
const PORTRAIT: Record<BlockKey, CardBlock> = {
  header: b(0, 0, 100, 11, 2.4), title: b(5, 12.5, 90, 5, 3.4), photo: b(5, 19, 18, 13), animal: b(26, 19, 48, 13, 1.7), qr: b(77, 19, 18, 13),
  owner: b(5, 33.5, 90, 5, 1.7), vaccines: b(5, 40, 90, 42, 1.55), next: b(5, 83.5, 90, 6, 1.8), footer: b(0, 91, 100, 9, 1.5),
};
export const DEFAULT_LAYOUTS: Record<LayoutKey, Record<BlockKey, CardBlock>> = {
  a4: PORTRAIT,
  a5: PORTRAIT,
  a3: PORTRAIT,
  a6: {
    header: b(52, 3, 46, 15, 2.1), title: b(52, 20, 46, 8, 2.8), photo: b(53, 31, 15, 22), animal: b(70, 31, 28, 30, 1.45), qr: b(54, 58, 13, 19),
    owner: b(70, 63, 28, 13, 1.4), vaccines: b(2, 3, 46, 72, 1.3), next: b(2, 77, 46, 9, 1.5), footer: b(52, 86, 46, 11, 1.2),
  },
  card: {
    header: b(0, 0, 100, 19, 3.8), title: b(36, 21, 60, 9, 3.6, false), photo: b(76, 21, 20, 30, 2, false), animal: b(36, 21, 61, 27, 3.2), qr: b(3, 22, 28, 44),
    owner: b(36, 49, 61, 9, 3), next: b(36, 58, 61, 9, 3), vaccines: b(3, 68, 94, 21, 2.6), footer: b(0, 90, 100, 10, 2.5),
  },
  book: {
    header: b(0, 0, 100, 13, 3.4), title: b(8, 15.5, 84, 8, 6.5), photo: b(28, 25, 44, 27), animal: b(8, 54.5, 84, 18, 3), qr: b(37, 78, 26, 14),
    owner: b(8, 73, 84, 4.5, 2.9), vaccines: b(5, 40, 90, 30, 1.55, false), next: b(8, 73, 84, 5, 2.4, false), footer: b(5, 92.5, 90, 5.5, 2.3),
  },
  bookcard: {
    header: b(0, 0, 100, 18, 3.8), title: b(32, 20, 65, 11, 5), photo: b(3, 21, 27, 36), animal: b(32, 32, 65, 40, 2.6), qr: b(3, 59, 27, 38),
    owner: b(32, 74, 65, 9, 3), vaccines: b(3, 60, 94, 30, 2.4, false), next: b(32, 74, 65, 9, 3, false), footer: b(32, 86, 65, 10, 2.6),
  },
};
export const DEFAULT_DESIGN: VaccineCardDesign = { template: "classic", primary: "#0f766e", accent: "#f59e0b", title: "شهادة تطعيم", footer: "يرجى إحضار هذا الكارت في كل زيارة", show_logo: true, hidden_fields: [], layouts: {} };

export function designOf(d?: VaccineCardDesign | null): VaccineCardDesign {
  return { ...DEFAULT_DESIGN, ...(d ?? {}) };
}
export function layoutFor(d: VaccineCardDesign, size: LayoutKey): Record<BlockKey, CardBlock> {
  return { ...DEFAULT_LAYOUTS[size], ...((d.layouts?.[size] ?? {}) as Partial<Record<BlockKey, CardBlock>>) };
}

export interface CardVaccine { vaccine_name: string; given_date: string; next_due?: string; batch?: string; manufacturer?: string; vet_name?: string }
export interface CardData {
  clinic: { name: string; logo?: string; phone?: string; address?: string };
  animal: Record<string, unknown> & { name?: string; photo?: string };
  ownerName: string;
  ownerPhone: string;
  vaccines: CardVaccine[];
  qrUrl: string;
}

export function useQr(url: string) {
  const [qr, setQr] = useState("");
  useEffect(() => { if (!url) setQr(""); else QRCode.toDataURL(url, { margin: 1, width: 360, errorCorrectionLevel: "M" }).then(setQr); }, [url]);
  return qr;
}

function animalValue(a: CardData["animal"], k: string): string {
  if (k === "species") return SPECIES[String(a.species)] ?? String(a.species ?? "");
  if (k === "sex") return SEX[String(a.sex)] ?? "";
  if (k === "age") return ageText(a as never);
  if (k === "weight") return a.weight ? `${a.weight} كغ` : "";
  return String(a[k] ?? "");
}

interface Editor { selected: BlockKey | null; onSelect: (k: BlockKey | null) => void; onChange: (k: BlockKey, blk: CardBlock) => void }

export function VaccineCardView({ design, size, data, style, editor, testid = "vaccine-card" }: { design: VaccineCardDesign; size: LayoutKey; data: CardData; style?: CSSProperties; editor?: Editor; testid?: string }) {
  const L = layoutFor(design, size);
  const S = PAGE_DIM[size];
  const cover = size === "book" || size === "bookcard"; // signatures live on the booklet's inner pages
  const qr = useQr(data.qrUrl);
  const root = useRef<HTMLDivElement>(null);
  const hide = new Set(design.hidden_fields);
  const P = design.primary, A = design.accent, T = design.template;
  const vax = [...data.vaccines].sort((x, y) => String(y.given_date).localeCompare(String(x.given_date)));
  const t = today();
  const upcoming = vax.filter((v) => v.next_due && v.next_due >= t).sort((x, y) => String(x.next_due).localeCompare(String(y.next_due)))[0];
  const cols = VAX_COLS.filter(([k]) => !hide.has(`col_${k}`));

  const drag = (k: BlockKey, mode: "move" | "size") => (e: React.PointerEvent) => {
    if (!editor || !root.current) return;
    e.preventDefault(); e.stopPropagation();
    editor.onSelect(k);
    const rect = root.current.getBoundingClientRect();
    const start = { x: e.clientX, y: e.clientY, blk: L[k] };
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const r1 = (n: number) => Math.round(n * 2) / 2;
    const move = (ev: PointerEvent) => {
      const dx = ((ev.clientX - start.x) / rect.width) * 100, dy = ((ev.clientY - start.y) / rect.height) * 100;
      const o = start.blk;
      editor.onChange(k, mode === "move"
        ? { ...o, x: r1(Math.min(100 - o.w, Math.max(0, o.x + dx))), y: r1(Math.min(100 - o.h, Math.max(0, o.y + dy))) }
        : { ...o, w: r1(Math.min(100 - o.x, Math.max(4, o.w + dx))), h: r1(Math.min(100 - o.y, Math.max(3, o.h + dy))) });
    };
    const up = () => { target.removeEventListener("pointermove", move); target.removeEventListener("pointerup", up); };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerup", up);
  };

  const content: Record<BlockKey, ReactNode> = {
    header: (
      <div className="flex h-full items-center gap-[2%] px-[3%]" style={T === "classic" ? { background: P, color: "#fff" } : T === "modern" ? { borderBottom: `0.6cqw solid ${A}`, color: P } : { borderBottom: `0.25cqw solid ${P}`, color: P }}>
        {design.show_logo && data.clinic.logo && <img src={data.clinic.logo} alt="" className="h-[70%] rounded object-cover" style={{ aspectRatio: "1" }} />}
        <div className="min-w-0">
          <p className="truncate font-bold leading-tight" style={{ fontSize: "1.25em" }} data-testid={`${testid}-clinic`}>{data.clinic.name}</p>
          <p className="truncate leading-tight opacity-85" style={{ fontSize: "0.75em" }}>{data.clinic.address} {data.clinic.phone && <span dir="ltr">· {data.clinic.phone}</span>}</p>
        </div>
      </div>
    ),
    title: <p className="flex h-full items-center justify-center font-bold" style={{ color: T === "modern" ? A : P }}>{design.title}</p>,
    photo: data.animal.photo ? <img src={data.animal.photo} alt="" className="size-full rounded-[0.8cqw] object-cover" />
      : <div className="grid size-full place-items-center rounded-[0.8cqw]" style={{ background: `${P}14`, color: P }}><PawPrint className="size-1/2" /></div>,
    animal: (
      <div className="h-full">
        <p className="font-bold leading-tight" style={{ fontSize: "1.45em" }} data-testid={`${testid}-animal-name`}>{data.animal.name}</p>
        <div className="mt-[0.4em] grid grid-cols-2 gap-x-[4%] leading-snug">
          {ANIMAL_FIELDS.filter(([k]) => !hide.has(k)).map(([k, l]) => { const v = animalValue(data.animal, k); return v ? <p key={k} className={cn("truncate", size === "bookcard" && k === "microchip" && "col-span-2")}><span className="opacity-60">{l}: </span><span className={k === "code" || k === "microchip" ? "font-mono" : ""}>{v}</span></p> : null; })}
        </div>
      </div>
    ),
    qr: qr ? <img src={qr} alt="QR" className="mx-auto h-full object-contain" style={{ aspectRatio: "1" }} data-testid={`${testid}-qr`} /> : null,
    owner: <p className="flex h-full items-center truncate"><span className="opacity-60">المربي:&nbsp;</span><b>{data.ownerName || "—"}</b>&nbsp;<span dir="ltr">{data.ownerPhone}</span></p>,
    vaccines: (
      <table className="w-full border-collapse" style={{ fontSize: "1em" }} data-testid={`${testid}-table`}>
        <thead><tr style={T === "classic" ? { background: P, color: "#fff" } : T === "modern" ? { background: `${P}1f`, color: P } : { borderBottom: `0.2cqw solid ${P}`, color: P }}>
          <th className="px-[0.5em] py-[0.3em] text-start">اللقاح</th>{cols.map(([k, l]) => <th key={k} className="px-[0.5em] py-[0.3em] text-start">{l}</th>)}
        </tr></thead>
        <tbody>{vax.length ? vax.map((v, i) => (
          <tr key={i} style={{ borderBottom: "0.1cqw solid #cbd5e1", background: T !== "minimal" && i % 2 ? `${P}0a` : undefined }}>
            <td className="px-[0.5em] py-[0.25em] font-medium">{v.vaccine_name}</td>
            {cols.map(([k]) => <td key={k} className={cn("px-[0.5em] py-[0.25em]", k === "batch" && "font-mono")}>{k.endsWith("date") || k === "next_due" ? fmtDate(String(v[k as keyof CardVaccine] ?? "")) : String(v[k as keyof CardVaccine] ?? "")}</td>)}
          </tr>)) : <tr><td colSpan={cols.length + 1} className="py-[0.6em] text-center opacity-60">لا توجد لقاحات مسجلة</td></tr>}</tbody>
      </table>
    ),
    next: (
      <div className="flex h-full items-center gap-[0.5em] rounded-[0.8cqw] px-[0.7em]" style={{ background: T === "minimal" ? undefined : `${A}26`, border: T === "minimal" ? `0.15cqw dashed ${A}` : undefined }}>
        <span className="opacity-70">الجرعة القادمة:</span><b data-testid={`${testid}-next`}>{upcoming ? `${upcoming.vaccine_name} — ${fmtDate(String(upcoming.next_due))}` : "لا توجد"}</b>
      </div>
    ),
    footer: (
      <div className="flex h-full items-center justify-between gap-[4%] px-[4%]" style={{ borderTop: `0.2cqw solid ${T === "modern" ? A : P}` }}>
        <p className={cn("min-w-0 flex-1 truncate opacity-80", cover && "text-center")}>{design.footer}</p>
        {!cover && <p className="shrink-0">توقيع الطبيب: ________</p>}
      </div>
    ),
  };

  return (
    <div ref={root} dir="rtl" data-testid={testid} onPointerDown={() => editor?.onSelect(null)}
      className={cn("relative overflow-hidden bg-white text-slate-900", T === "modern" && "rounded-[1.5cqw]", size === "card" && "rounded-[3.5cqw]")}
      style={{ containerType: "inline-size", aspectRatio: `${S.w} / ${S.h}`, printColorAdjust: "exact", WebkitPrintColorAdjust: "exact", ...style }}>
      {T === "classic" && <div className="pointer-events-none absolute inset-[1.2%]" style={{ border: `0.35cqw solid ${P}`, borderRadius: size === "card" ? "3cqw" : "0.6cqw" }} />}
      {T === "modern" && <div className="pointer-events-none absolute inset-y-0 right-0 w-[1.6%]" style={{ background: `linear-gradient(${P}, ${A})` }} />}
      {size === "a6" && <div className="pointer-events-none absolute inset-y-0 left-1/2 border-l border-dashed border-slate-300" />}
      {(Object.keys(L) as BlockKey[]).filter((k) => L[k].show).map((k) => {
        const blk = L[k];
        const sel = editor?.selected === k;
        return (
          <div key={k} data-testid={`${testid}-block-${k}`}
            className={cn("absolute overflow-hidden", k === "header" && T === "classic" && "z-[1]", editor && "cursor-move touch-none outline-1 outline-dashed outline-transparent hover:outline-sky-400", sel && "outline-2 outline-sky-500! z-10")}
            style={{ left: `${blk.x}%`, top: `${blk.y}%`, width: `${blk.w}%`, height: `${blk.h}%`, fontSize: `${blk.fs}cqw` }}
            onPointerDown={editor ? drag(k, "move") : undefined}>
            {content[k]}
            {sel && <span className="absolute bottom-0 right-0 size-3 cursor-nwse-resize rounded-sm bg-sky-500" onPointerDown={drag(k, "size")} data-testid={`${testid}-resize-${k}`} />}
          </div>
        );
      })}
    </div>
  );
}

/** Sets the printer page to the card's exact size with no margins. */
export function PageSize({ w, h }: { w: number; h: number | "auto" }) {
  return <style>{`@media print { @page { size: ${w}mm ${h === "auto" ? "auto" : `${h}mm`}; margin: 0; } html, body { background: #fff !important; } }`}</style>;
}
