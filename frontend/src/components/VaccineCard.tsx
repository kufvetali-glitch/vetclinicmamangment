// Vaccine card engine: every element is a block positioned in % of the page and sized in cqw (1% of page width),
// so the same design renders identically in the designer preview, on screen and on paper at any size.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import QRCode from "qrcode";
import { PawPrint } from "lucide-react";
import { SEX, SPECIES, ageText, fmtDate, today } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CardBlock, VaccineCardDesign } from "@/lib/types";

export type CardSize = "a4" | "a5" | "a3" | "a6" | "card" | "cardA4";
export const CARD_SIZES: Record<CardSize, { label: string; hint: string; w: number; h: number }> = {
  a4: { label: "صفحة A4", hint: "شهادة تطعيم كاملة", w: 210, h: 297 },
  a5: { label: "صفحة A5", hint: "نصف ورقة A4", w: 148, h: 210 },
  a3: { label: "لوحة A3", hint: "حجم كبير للتعليق", w: 297, h: 420 },
  a6: { label: "دفتر A6 مطوي", hint: "يُطبع على ورقة A5 أفقية ويُطوى من المنتصف", w: 210, h: 148 },
  card: { label: "هوية بحجم البطاقة البنكية", hint: "وجه وظهر 85.6 × 54 مم، لطابعة البطاقات", w: 85.6, h: 54 },
  cardA4: { label: "هوية على ورقة A4", hint: "الوجه والظهر متجاوران بخطوط قص وطي", w: 210, h: 297 },
};
const ID = { w: 85.6, h: 54 };
export const isIdCard = (s: CardSize) => s === "card" || s === "cardA4";
/** Pages a layout is designed for: one-page cards, the two faces of the bank-card-size ID, and the booklet cover. */
export type LayoutKey = Exclude<CardSize, "card" | "cardA4"> | "idfront" | "idback" | "book";
const PAGE_DIM: Record<LayoutKey, { w: number; h: number }> = { ...CARD_SIZES, idfront: ID, idback: ID, book: { w: 210, h: 297 } };
export type BlockKey = "header" | "title" | "photo" | "animal" | "qr" | "owner" | "vaccines" | "next" | "footer" | "text1" | "text2" | "text3" | "stamp";
export const BLOCKS: Record<BlockKey, string> = {
  header: "رأس العيادة", title: "العنوان", photo: "صورة الحيوان", animal: "بيانات الحيوان", qr: "رمز QR",
  owner: "المربي", vaccines: "جدول اللقاحات", next: "الجرعة القادمة", footer: "التذييل والتوقيع",
  text1: "نص إضافي 1", text2: "نص إضافي 2", text3: "نص إضافي 3", stamp: "ختم أو توقيع",
};
export const ANIMAL_FIELDS: [string, string][] = [["code", "الرقم"], ["species", "النوع"], ["breed", "السلالة"], ["sex", "الجنس"], ["age", "العمر"], ["color", "اللون"], ["weight", "الوزن"], ["microchip", "الشريحة"]];
export const VAX_COLS: [string, string][] = [["given_date", "التاريخ"], ["next_due", "الجرعة القادمة"], ["manufacturer", "الشركة"], ["batch", "التشغيلة"], ["vet_name", "الطبيب"]];
export const TEMPLATES: { id: VaccineCardDesign["template"]; label: string }[] = [{ id: "classic", label: "كلاسيكي" }, { id: "modern", label: "عصري" }, { id: "minimal", label: "بسيط" }];

const b = (x: number, y: number, w: number, h: number, fs = 2, show = true): CardBlock => ({ x, y, w, h, fs, show });
type Extra = "text1" | "text2" | "text3" | "stamp";
/** Free elements, off until the clinic turns them on. */
const EXTRA: Record<Extra, CardBlock> = { text1: b(20, 30, 60, 8, 3, false), text2: b(20, 42, 60, 8, 3, false), text3: b(20, 54, 60, 8, 3, false), stamp: b(38, 66, 24, 20, 2, false) };
type OwnLayout = Record<Exclude<BlockKey, Extra>, CardBlock>;
const PORTRAIT: OwnLayout = {
  header: b(0, 0, 100, 11, 2.4), title: b(5, 12.5, 90, 5, 3.4), photo: b(5, 19, 18, 13), animal: b(26, 19, 48, 13, 1.7), qr: b(77, 19, 18, 13),
  owner: b(5, 33.5, 90, 5, 1.7), vaccines: b(5, 40, 90, 42, 1.55), next: b(5, 83.5, 90, 6, 1.8), footer: b(0, 91, 100, 9, 1.5),
};
const DEFAULT_LAYOUTS: Record<LayoutKey, OwnLayout> = {
  a4: PORTRAIT,
  a5: PORTRAIT,
  a3: PORTRAIT,
  a6: {
    header: b(52, 3, 46, 15, 2.1), title: b(52, 20, 46, 8, 2.8), photo: b(53, 31, 15, 22), animal: b(70, 31, 28, 30, 1.45), qr: b(54, 58, 13, 19),
    owner: b(70, 63, 28, 13, 1.4), vaccines: b(2, 3, 46, 72, 1.3), next: b(2, 77, 46, 9, 1.5), footer: b(52, 86, 46, 11, 1.2),
  },
  book: {
    header: b(0, 0, 100, 13, 3.4), title: b(8, 15.5, 84, 8, 6.5), photo: b(28, 25, 44, 27), animal: b(8, 54.5, 84, 18, 3), qr: b(37, 78, 26, 14),
    owner: b(8, 73, 84, 4.5, 2.9), vaccines: b(5, 40, 90, 30, 1.55, false), next: b(8, 73, 84, 5, 2.4, false), footer: b(5, 92.5, 90, 5.5, 2.3),
  },
  // the ID's face is the animal's information only; its back is only the QR that opens the information and the vaccine record
  idfront: {
    header: b(0, 0, 100, 18, 3.8), title: b(4, 19, 65, 7, 3), photo: b(72, 22, 25, 57), animal: b(4, 26, 65, 48, 2.8), qr: b(4, 28, 26, 50, 2.3, false),
    owner: b(4, 74, 65, 8, 2.9), next: b(4, 74, 65, 8, 2.6, false), vaccines: b(3, 60, 94, 20, 2.4, false), footer: b(0, 83, 100, 17, 3.2),
  },
  idback: {
    header: b(0, 0, 100, 16, 3.2, false), title: b(4, 17, 92, 7, 3, false), photo: b(80, 60, 16, 25, 2, false), animal: b(4, 50, 92, 25, 2.6, false), qr: b(18, 6, 64, 88, 3.4),
    owner: b(4, 78, 92, 8, 2.9, false), next: b(4, 68, 92, 9, 2.9, false), vaccines: b(4, 18, 92, 49, 2.7, false), footer: b(4, 88, 92, 9, 2.4, false),
  },
};
export const DEFAULT_DESIGN: VaccineCardDesign = { template: "classic", primary: "#0f766e", accent: "#f59e0b", title: "شهادة تطعيم", id_title: "بطاقة تعريف حيوان", footer: "يرجى إحضار هذا الكارت في كل زيارة", show_logo: true, hidden_fields: [], layouts: {}, bg: "", labels: {}, stamp: "", themes: {} };

export function designOf(d?: VaccineCardDesign | null): VaccineCardDesign {
  return { ...DEFAULT_DESIGN, ...(d ?? {}) };
}
export function layoutFor(d: VaccineCardDesign, size: LayoutKey): Record<BlockKey, CardBlock> {
  return { ...DEFAULT_LAYOUTS[size], ...EXTRA, ...((d.layouts?.[size] ?? {}) as Partial<Record<BlockKey, CardBlock>>) };
}

export const themeKey = (size: LayoutKey) => (size === "book" ? "book" as const : size === "idfront" || size === "idback" ? "id" as const : null);
/** The design as the booklet or the ID shows it: its own choices over the card's. */
export function themed(d: VaccineCardDesign, key: "book" | "id" | null): VaccineCardDesign {
  if (!key) return d;
  // the ID back is small, so it starts with the two dates only
  const base = key === "id" ? { ...d, hidden_fields: [...d.hidden_fields, "col_manufacturer", "col_batch", "col_vet_name"] } : d;
  const own = Object.fromEntries(Object.entries(d.themes?.[key] ?? {}).filter(([, v]) => v !== null && v !== undefined));
  return { ...base, ...own };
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

export function VaccineCardView({ design: whole, size, data, style, editor, testid = "vaccine-card" }: { design: VaccineCardDesign; size: LayoutKey; data: CardData; style?: CSSProperties; editor?: Editor; testid?: string }) {
  const design = themed(whole, themeKey(size));
  const L = layoutFor(design, size);
  const S = PAGE_DIM[size];
  const front = size === "idfront", id = front || size === "idback";
  const unsigned = id || size === "book"; // the booklet is signed on its inner pages, the ID not at all
  const qr = useQr(data.qrUrl);
  const root = useRef<HTMLDivElement>(null);
  const hide = new Set(design.hidden_fields);
  const P = design.primary, A = design.accent, T = design.template;
  const allVax = [...data.vaccines].sort((x, y) => String(y.given_date).localeCompare(String(x.given_date)));
  const t = today();
  // the ID back has room for the latest dose of each vaccine only
  const vax = id ? allVax.filter((v, i) => allVax.findIndex((x) => x.vaccine_name === v.vaccine_name) === i).slice(0, 5) : allVax;
  const upcoming = allVax.filter((v) => v.next_due && v.next_due >= t).sort((x, y) => String(x.next_due).localeCompare(String(y.next_due)))[0];
  const cols = VAX_COLS.filter(([k]) => !hide.has(`col_${k}`));
  const name = (k: string, l: string) => design.labels[k] || l;
  const justify = (k: BlockKey, d: string) => ({ start: "flex-start", center: "center", end: "flex-end", "": d })[L[k].align || ""];
  /** the element's own colours, else the template's */
  const paint = (k: BlockKey, base: CSSProperties): CSSProperties => ({ ...base, ...(L[k].color ? { color: L[k].color } : {}), ...(L[k].bg ? { background: L[k].bg } : {}) });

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

  const freeText = (k: "text1" | "text2" | "text3") => <p className="flex h-full items-center whitespace-pre-line leading-snug" style={{ justifyContent: justify(k, "center"), textAlign: L[k].align || "center" }}>{L[k].text || (editor ? BLOCKS[k] : "")}</p>;
  const content: Record<BlockKey, ReactNode> = {
    header: (
      <div className="flex h-full items-center gap-[2%] px-[3%]" style={{ ...paint("header", T === "classic" ? { background: P, color: "#fff" } : T === "modern" ? { borderBottom: `0.6cqw solid ${A}`, color: P } : { borderBottom: `0.25cqw solid ${P}`, color: P }), justifyContent: justify("header", "flex-start") }}>
        {design.show_logo && data.clinic.logo && <img src={data.clinic.logo} alt="" className="h-[70%] rounded object-cover" style={{ aspectRatio: "1" }} />}
        <div className="min-w-0">
          <p className="truncate font-bold leading-tight" style={{ fontSize: "1.25em" }} data-testid={`${testid}-clinic`}>{L.header.text || data.clinic.name}</p>
          <p className="truncate leading-tight opacity-85" style={{ fontSize: "0.75em" }}>{data.clinic.address} {data.clinic.phone && <>· <span dir="ltr">{data.clinic.phone}</span></>}</p>
        </div>
      </div>
    ),
    title: <p className="flex h-full items-center font-bold" style={{ ...paint("title", { color: T === "modern" ? A : P }), justifyContent: justify("title", "center") }}>{L.title.text || (id ? design.id_title : design.title)}</p>,
    photo: data.animal.photo ? <img src={data.animal.photo} alt="" className="size-full rounded-[0.8cqw] object-cover" />
      : <div className="grid size-full place-items-center rounded-[0.8cqw]" style={{ background: `${P}14`, color: P }}><PawPrint className="size-1/2" /></div>,
    // the extra bottom padding keeps truncate from cutting the dots under Arabic letters
    animal: front ? (
      <div className="flex h-full flex-col">
        <p className="shrink-0 truncate pb-[0.3em] -mb-[0.3em] font-bold leading-tight" style={{ fontSize: "1.6em", color: L.animal.color || P }} data-testid={`${testid}-animal-name`}>{data.animal.name}</p>
        {ANIMAL_FIELDS.filter(([k]) => !hide.has(k) && k !== "code" && k !== "microchip").map(([k, l]) => { const v = animalValue(data.animal, k); return v && v !== "—" ? <p key={k} className="flex shrink-0 gap-[3%] leading-[1.35]"><span className="w-[22%] shrink-0 opacity-60">{name(k, l)}</span><b className="min-w-0 truncate pb-[0.3em] -mb-[0.3em] font-semibold">{v}</b></p> : null; })}
      </div>
    ) : (
      <div className="h-full">
        <p className="font-bold leading-tight" style={{ fontSize: "1.45em" }} data-testid={`${testid}-animal-name`}>{data.animal.name}</p>
        <div className="mt-[0.4em] grid grid-cols-2 gap-x-[4%] leading-snug">
          {ANIMAL_FIELDS.filter(([k]) => !hide.has(k)).map(([k, l]) => { const v = animalValue(data.animal, k); return v ? <p key={k} className="truncate pb-[0.3em] -mb-[0.3em]"><span className="opacity-60">{name(k, l)}: </span><span className={k === "code" || k === "microchip" ? "font-mono" : ""}>{v}</span></p> : null; })}
        </div>
      </div>
    ),
    qr: qr && front ? (
      <div className="flex h-full flex-col items-center">
        <img src={qr} alt="QR" className="w-full rounded-[1.5cqw] bg-white object-contain" style={{ aspectRatio: "1", border: `0.4cqw solid ${P}` }} data-testid={`${testid}-qr`} />
        <p className="mt-[0.3em] text-center leading-tight" style={{ color: L.qr.color || P }}>{L.qr.text || "امسح لعرض المعلومات"}</p>
      </div>
    ) : qr ? (
      <div className="flex h-full flex-col items-center">
        <img src={qr} alt="QR" className="min-h-0 max-w-full flex-1 object-contain" data-testid={`${testid}-qr`} />
        {(L.qr.text || size === "idback") && <p className="mt-[0.5em] shrink-0 text-center leading-tight">{L.qr.text || "امسح الباركود لعرض المعلومات وسجل اللقاحات"}</p>}
      </div>
    ) : null,
    owner: <p className="flex h-full items-center truncate" style={{ justifyContent: justify("owner", "flex-start") }}><span className="opacity-60">{L.owner.text || "المربي"}:&nbsp;</span><b>{data.ownerName || "—"}</b>&nbsp;<span dir="ltr">{data.ownerPhone}</span></p>,
    vaccines: (
      <table className="w-full border-collapse" style={{ fontSize: "1em" }} data-testid={`${testid}-table`}>
        <thead><tr style={T === "classic" ? { background: P, color: "#fff" } : T === "modern" ? { background: `${P}1f`, color: P } : { borderBottom: `0.2cqw solid ${P}`, color: P }}>
          <th className="px-[0.5em] py-[0.3em] text-start">{name("vaccine_name", "اللقاح")}</th>{cols.map(([k, l]) => <th key={k} className="px-[0.5em] py-[0.3em] text-start">{name(`col_${k}`, l)}</th>)}
        </tr></thead>
        <tbody>{vax.length ? vax.map((v, i) => (
          <tr key={i} style={{ borderBottom: "0.1cqw solid #cbd5e1", background: T !== "minimal" && i % 2 ? `${P}0a` : undefined }}>
            <td className="px-[0.5em] py-[0.25em] font-medium">{v.vaccine_name}</td>
            {cols.map(([k]) => <td key={k} className={cn("px-[0.5em] py-[0.25em]", k === "batch" && "font-mono")}>{k.endsWith("date") || k === "next_due" ? fmtDate(String(v[k as keyof CardVaccine] ?? "")) : String(v[k as keyof CardVaccine] ?? "")}</td>)}
          </tr>)) : <tr><td colSpan={cols.length + 1} className="py-[0.6em] text-center opacity-60">لا توجد لقاحات مسجلة</td></tr>}</tbody>
      </table>
    ),
    next: (
      <div className="flex h-full items-center gap-[0.5em] rounded-[0.8cqw] px-[0.7em]" style={{ ...paint("next", { background: T === "minimal" ? undefined : `${A}26`, border: T === "minimal" ? `0.15cqw dashed ${A}` : undefined }), justifyContent: justify("next", "flex-start") }}>
        <span className="opacity-70">{L.next.text || "الجرعة القادمة"}:</span><b data-testid={`${testid}-next`}>{upcoming ? `${upcoming.vaccine_name} — ${fmtDate(String(upcoming.next_due))}` : "لا توجد"}</b>
      </div>
    ),
    footer: front ? (
      <div className="flex h-full items-center justify-between gap-[3%] px-[4%]" style={paint("footer", { background: `${P}1f`, borderTop: `0.5cqw solid ${A}` })}>
        {([["code", "رقم الهوية"], ["microchip", "رقم الشريحة"]] as [string, string][]).map(([k, l]) => !hide.has(k) && data.animal[k] ? <div key={k} className="leading-tight"><p className="opacity-65" style={{ fontSize: "0.65em" }}>{name(k, l)}</p><p className="whitespace-nowrap font-mono font-bold" dir="ltr" data-testid={`${testid}-${k}`}>{String(data.animal[k])}</p></div> : null)}
      </div>
    ) : (
      <div className="flex h-full items-center justify-between gap-[4%] px-[4%]" style={paint("footer", { borderTop: `0.2cqw solid ${T === "modern" ? A : P}` })}>
        <p className="min-w-0 flex-1 truncate opacity-80" style={{ textAlign: L.footer.align || (unsigned ? "center" : "start") }}>{L.footer.text || design.footer}</p>
        {!unsigned && <p className="shrink-0">{name("sign", "توقيع الطبيب")}: ________</p>}
      </div>
    ),
    text1: freeText("text1"), text2: freeText("text2"), text3: freeText("text3"),
    stamp: design.stamp ? <img src={design.stamp} alt="" className="size-full object-contain" /> : editor ? <p className="grid h-full place-items-center border border-dashed text-center text-slate-400">ارفع صورة الختم</p> : null,
  };

  return (
    <div ref={root} dir="rtl" data-testid={testid} onPointerDown={() => editor?.onSelect(null)}
      className={cn("relative overflow-hidden bg-white text-slate-900", T === "modern" && "rounded-[1.5cqw]", id && "rounded-[3.7%/5.9%]")}
      style={{ containerType: "inline-size", aspectRatio: `${S.w} / ${S.h}`, printColorAdjust: "exact", WebkitPrintColorAdjust: "exact", ...(design.bg ? { background: design.bg } : {}), ...style }}>
      {id && <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[3.7%/5.9%]" style={{ background: design.bg ? undefined : `linear-gradient(135deg, ${P}12, #ffffff 45%, ${A}1c)`, border: `0.4cqw solid ${P}` }}><PawPrint className="absolute bottom-[12%] left-[38%] h-[65%] w-auto -rotate-12" style={{ color: P, opacity: 0.05 }} /></div>}
      {T === "classic" && !id && <div className="pointer-events-none absolute inset-[1.2%]" style={{ border: `0.35cqw solid ${P}`, borderRadius: "0.6cqw" }} />}
      {T === "modern" && !id && <div className="pointer-events-none absolute inset-y-0 right-0 w-[1.6%]" style={{ background: `linear-gradient(${P}, ${A})` }} />}
      {size === "a6" && <div className="pointer-events-none absolute inset-y-0 left-1/2 border-l border-dashed border-slate-300" />}
      {(Object.keys(L) as BlockKey[]).filter((k) => L[k].show).map((k) => {
        const blk = L[k];
        const sel = editor?.selected === k;
        return (
          <div key={k} data-testid={`${testid}-block-${k}`}
            className={cn("absolute overflow-hidden", k === "header" && T === "classic" && "z-[1]", (k === "stamp" || k.startsWith("text")) && "z-[2]", editor && "cursor-move touch-none outline-1 outline-dashed outline-transparent hover:outline-sky-400", sel && "outline-2 outline-sky-500! z-10")}
            style={{ left: `${blk.x}%`, top: `${blk.y}%`, width: `${blk.w}%`, height: `${blk.h}%`, fontSize: `${blk.fs}cqw`, color: blk.color || undefined, background: blk.bg || undefined, fontWeight: blk.bold ? 700 : undefined, textAlign: blk.align || undefined }}
            onPointerDown={editor ? drag(k, "move") : undefined}>
            {content[k]}
            {sel && <span className="absolute bottom-0 right-0 size-3 cursor-nwse-resize rounded-sm bg-sky-500" onPointerDown={drag(k, "size")} data-testid={`${testid}-resize-${k}`} />}
          </div>
        );
      })}
    </div>
  );
}

/** A printable card of any size; the bank-card ID has two faces. `print` renders millimetres instead of filling the parent. */
export function PrintableCard({ design, size, data, print, testid }: { design: VaccineCardDesign; size: CardSize; data: CardData; print?: boolean; testid: string }) {
  const S = CARD_SIZES[size];
  // half a millimetre short, so rounding never spills onto an extra blank page
  const box: CSSProperties = print ? { width: `${S.w}mm`, height: `${S.h - 0.5}mm` } : { width: "100%" };
  if (size !== "card" && size !== "cardA4") return <VaccineCardView design={design} size={size} data={data} style={box} testid={testid} />;
  const front = <VaccineCardView design={design} size="idfront" data={data} style={size === "card" ? box : { width: "100%", height: "100%" }} testid={testid} />;
  const back = <VaccineCardView design={design} size="idback" data={data} style={size === "card" ? box : { width: "100%", height: "100%" }} testid={`${testid}-back`} />;
  if (size === "card") return <div className="grid gap-3 print:block"><div className="print:break-after-page">{front}</div>{back}</div>;
  const face = (x: number): CSSProperties => ({ width: `${(ID.w / S.w) * 100}%`, height: `${(ID.h / S.h) * 100}%`, top: "5%", right: `${(x / S.w) * 100}%` });
  const x0 = (S.w - 2 * ID.w) / 2;
  return (
    <div className="relative bg-white" style={{ aspectRatio: `${S.w} / ${S.h}`, ...box }}>
      <div className="absolute outline-1 outline-dashed outline-slate-400" style={face(x0)}>{front}</div>
      <div className="absolute outline-1 outline-dashed outline-slate-400" style={face(x0 + ID.w)}>{back}</div>
    </div>
  );
}

/** Sets the printer page to the card's exact size with no margins. */
export function PageSize({ w, h }: { w: number; h: number | "auto" }) {
  return <style>{`@media print { @page { size: ${w}mm ${h === "auto" ? "auto" : `${h}mm`}; margin: 0; } html, body { background: #fff !important; } }`}</style>;
}
