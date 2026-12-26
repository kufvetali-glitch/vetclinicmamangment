// Vaccine card engine: every element is a block positioned in % of the page and sized in cqw (1% of page width),
// so the same design renders identically in the designer preview, on screen and on paper at any size.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import QRCode from "qrcode";
import { PawPrint } from "lucide-react";
import { SEX, SPECIES, ageText, fmtDate, today } from "@/lib/format";
import { cn } from "@/lib/utils";
import { fontCss } from "@/lib/fonts";
import { DRAG_START, partCss, partOf } from "@/lib/parts";
import type { CardBlock, CardColor, VaccineCardDesign } from "@/lib/types";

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
/** Pages a layout is designed for: one-page cards and the two faces of the bank-card-size ID. */
export type LayoutKey = Exclude<CardSize, "card" | "cardA4"> | "idfront" | "idback";
export const PAGE_DIM: Record<LayoutKey, { w: number; h: number }> = { ...CARD_SIZES, idfront: ID, idback: ID };
export type BlockKey = "header" | "title" | "photo" | "animal" | "qr" | "owner" | "vaccines" | "next" | "footer" | "text1" | "text2" | "text3" | "stamp";
export const BLOCKS: Record<BlockKey, string> = {
  header: "رأس العيادة", title: "العنوان", photo: "صورة الحيوان", animal: "بيانات الحيوان", qr: "رمز QR",
  owner: "المربي", vaccines: "جدول اللقاحات", next: "الجرعة القادمة", footer: "التذييل والتوقيع",
  text1: "نص إضافي 1", text2: "نص إضافي 2", text3: "نص إضافي 3", stamp: "ختم أو توقيع",
};
export const ANIMAL_FIELDS: [string, string][] = [["code", "الرقم"], ["species", "النوع"], ["breed", "السلالة"], ["sex", "الجنس"], ["age", "العمر"], ["color", "اللون"], ["weight", "الوزن"], ["microchip", "الشريحة"]];
/** Parts beside the animal's fields that can be left out; a name typed for one is printed before it. */
export const OTHER_FIELDS: [string, string][] = [["name", "اسم الحيوان"], ["phone", "هاتف المربي"]];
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
export const DEFAULT_DESIGN: VaccineCardDesign = { template: "classic", primary: "#0f766e", accent: "#f59e0b", title: "شهادة تطعيم", id_title: "بطاقة تعريف حيوان", footer: "يرجى إحضار هذا الكارت في كل زيارة", show_logo: true, hidden_fields: [], layouts: {}, bg: "", labels: {}, colors: {}, stamp: "", themes: {}, parts: {} };

export function designOf(d?: VaccineCardDesign | null): VaccineCardDesign {
  return { ...DEFAULT_DESIGN, ...(d ?? {}) };
}
export function layoutFor(d: VaccineCardDesign, size: LayoutKey): Record<BlockKey, CardBlock> {
  return { ...DEFAULT_LAYOUTS[size], ...EXTRA, ...((d.layouts?.[size] ?? {}) as Partial<Record<BlockKey, CardBlock>>) };
}

export const themeKey = (size: LayoutKey) => (size === "idfront" || size === "idback" ? "id" as const : null);
/** The design as the ID shows it: its own choices over the card's. */
export function themed(d: VaccineCardDesign, key: "id" | null): VaccineCardDesign {
  if (!key) return d;
  // the ID back is small, so it starts with the two dates only
  const base = key === "id" ? { ...d, colors: {}, parts: {}, font: null, scale: null, lh: null, ls: null, ws: null, frame_w: null, corner: null, mark: null, hidden_fields: [...d.hidden_fields, "col_manufacturer", "col_batch", "col_vet_name"] } : d;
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
  /** Only empty fields to fill in by hand, for no animal in particular. */
  blank?: boolean;
  /** Empty lines in the vaccine table of a blank card. */
  rows?: number;
}

/** A colour laid over white at the given strength. */
const tint = (hex: string, a: number) => `#${[1, 3, 5].map((i) => Math.round(255 + (parseInt(hex.slice(i, i + 2), 16) - 255) * a).toString(16).padStart(2, "0")).join("")}`;
/** Phones read a QR only when it is clearly darker than its white background (contrast of 4.5 or more). */
export function qrReadable(hex: string) {
  const [r, g, bl] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * bl + 0.05) >= 4.5;
}
/** Colours the template gives each part of the card, shown in the designer until the clinic picks its own. */
export function autoColors(d: VaccineCardDesign, size: LayoutKey): Record<CardColor, string> {
  const { primary: P, accent: A, template: T } = d, front = size === "idfront", paper = d.bg || "#ffffff";
  return {
    text: "#0f172a", label: "#64748b", frame: T === "minimal" && !front && size !== "idback" ? paper : P, header_bg: T === "classic" ? P : paper, header_text: T === "classic" ? "#ffffff" : P, header_line: T === "modern" ? A : P, title: T === "modern" ? A : P,
    name: front ? P : "#0f172a", photo_bg: tint(P, 0.08), photo_icon: P, head_bg: T === "classic" ? P : T === "modern" ? tint(P, 0.12) : paper, head_text: T === "classic" ? "#ffffff" : P,
    row_text: "#0f172a", row_bg: paper, row_alt: T === "minimal" ? paper : tint(P, 0.04), line: "#cbd5e1", next_bg: T === "minimal" ? paper : tint(A, 0.15), next_text: "#0f172a", next_line: T === "minimal" ? A : paper,
    footer_bg: front ? tint(P, 0.12) : paper, footer_text: "#0f172a", footer_line: front || T === "modern" ? A : P, qr: "#000000", qr_text: front ? P : "#0f172a",
  };
}
/** Colours an element of one page size may also set for itself; that choice wins over the card's. */
export const BLOCK_COLORS: Partial<Record<CardColor, [BlockKey, "color" | "bg"]>> = {
  header_bg: ["header", "bg"], header_text: ["header", "color"], title: ["title", "color"], row_text: ["vaccines", "color"], row_bg: ["vaccines", "bg"], next_bg: ["next", "bg"], next_text: ["next", "color"],
  footer_bg: ["footer", "bg"], footer_text: ["footer", "color"], qr_text: ["qr", "color"],
};

export function useQr(url: string, color = "") {
  const [qr, setQr] = useState("");
  useEffect(() => { if (!url) setQr(""); else QRCode.toDataURL(url, { margin: 1, width: 360, errorCorrectionLevel: "M", ...(color && qrReadable(color) ? { color: { dark: color, light: "#ffffff" } } : {}) }).then(setQr); }, [url, color]);
  return qr;
}

function animalValue(a: CardData["animal"], k: string): string {
  if (k === "species") return SPECIES[String(a.species)] ?? String(a.species ?? "");
  if (k === "sex") return SEX[String(a.sex)] ?? "";
  if (k === "age") return ageText(a as never);
  if (k === "weight") return a.weight ? `${a.weight} كغ` : "";
  return String(a[k] ?? "");
}

/** Empty lines that suit handwriting at each size, and the most that stay readable. */
export const BLANK_ROWS: Record<CardSize, { start: number; max: number }> = { a4: { start: 12, max: 25 }, a5: { start: 10, max: 20 }, a3: { start: 16, max: 35 }, a6: { start: 9, max: 14 }, card: { start: 5, max: 8 }, cardA4: { start: 5, max: 8 } };
export const blankRows = (size: CardSize, n: number) => Math.min(BLANK_ROWS[size].max, Math.max(1, Math.round(n) || BLANK_ROWS[size].start));

/** A dotted line to write on. */
const WriteLine = () => <span className="min-w-0 flex-1 self-end" style={{ borderBottom: "0.2cqw dotted currentColor", opacity: 0.55, marginBottom: "0.25em" }} />;

/** `selected` names an element, or one part of it as "element/part". */
interface Editor { selected: string | null; onSelect: (k: string | null) => void; onChange: (k: BlockKey, blk: CardBlock) => void }

export function VaccineCardView({ design: whole, size, data, style, editor, testid = "vaccine-card" }: { design: VaccineCardDesign; size: LayoutKey; data: CardData; style?: CSSProperties; editor?: Editor; testid?: string }) {
  const design = themed(whole, themeKey(size));
  const none = !!data.blank;
  let L = layoutFor(design, size);
  // a card for no animal has no QR to open, so its bank-card back carries the empty vaccine table instead
  if (none && size === "idback") L = { ...L, qr: { ...L.qr, show: false }, vaccines: { ...L.vaccines, show: true, x: 4, y: 7, w: 92, h: 86 }, next: { ...L.next, show: false }, footer: { ...L.footer, show: false }, title: { ...L.title, show: false }, header: { ...L.header, show: false }, animal: { ...L.animal, show: false }, owner: { ...L.owner, show: false }, photo: { ...L.photo, show: false } };
  // without a QR the animal's lines run on into its place beside them
  else if (none && L.qr.show && L.qr.x > L.animal.x && Math.abs(L.qr.y - L.animal.y) < 2) L = { ...L, animal: { ...L.animal, w: L.qr.x + L.qr.w - L.animal.x } };
  const S = PAGE_DIM[size];
  const front = size === "idfront", id = front || size === "idback";
  const C = design.colors ?? {};
  const qr = useQr(data.qrUrl, C.qr);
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
  const paint = (k: "header" | "title" | "next" | "footer", base: CSSProperties): CSSProperties => ({
    ...base, ...((k === "title" ? C.title : C[`${k}_text`]) ? { color: k === "title" ? C.title : C[`${k}_text`] } : {}), ...(k !== "title" && C[`${k}_bg`] ? { background: C[`${k}_bg`] } : {}), ...(L[k].color ? { color: L[k].color } : {}), ...(L[k].bg ? { background: L[k].bg } : {}),
  });
  /** border of the empty fields on a card filled in by hand */
  const cell = `0.15cqw solid ${C.line || "#cbd5e1"}`;
  /** field names are a faded shade of the text unless they have a colour */
  const faded: CSSProperties = C.label ? { color: C.label } : { opacity: 0.6 };

  /** marks one part of an element, so that pressing it opens its own controls */
  const at = (part: string) => (editor ? { "data-part": part, "data-picked": editor.selected?.split("/")[1] === part || undefined } : {});
  const own = (part: string, usual?: string) => partCss(design.parts?.[part], usual);

  const drag = (k: BlockKey, mode: "move" | "size") => (e: React.PointerEvent) => {
    if (!editor || !root.current) return;
    e.preventDefault(); e.stopPropagation();
    if (mode === "move") editor.onSelect(partOf(k, e.target));
    const rect = root.current.getBoundingClientRect();
    const start = { x: e.clientX, y: e.clientY, blk: L[k] };
    const target = e.currentTarget as HTMLElement;
    target.setPointerCapture(e.pointerId);
    const r1 = (n: number) => Math.round(n * 2) / 2;
    let moving = false;
    const move = (ev: PointerEvent) => {
      if (!moving && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < DRAG_START) return;
      moving = true;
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

  /** the element's line height, else the whole card's; undefined keeps the element's usual one */
  const lines = (k: BlockKey): CSSProperties => ({ lineHeight: L[k].lh ?? design.lh ?? undefined });
  const em = (n: number | null | undefined, usual: string) => (n === null || n === undefined ? usual : `${n}em`);
  const second = (k: BlockKey, usual: number) => `${L[k].fs2 ?? usual}em`;
  const cellPad: CSSProperties = { paddingBlock: em(L.vaccines.gap, "0.25em") };
  const freeText = (k: "text1" | "text2" | "text3") => <p className="flex h-full items-center whitespace-pre-line leading-snug" style={{ ...lines(k), justifyContent: justify(k, "center"), textAlign: L[k].align || "center" }}>{L[k].text || (editor ? BLOCKS[k] : "")}</p>;
  const content: Record<BlockKey, ReactNode> = {
    header: (
      <div className="flex h-full items-center" style={{ gap: em(L.header.gap, "2%"), padding: L.header.pad == null ? "0 3%" : `0 ${L.header.pad}cqw`, ...paint("header", T === "classic" ? { background: P, color: "#fff", borderBottom: C.header_line ? `0.6cqw solid ${C.header_line}` : undefined } : T === "modern" ? { borderBottom: `0.6cqw solid ${C.header_line || A}`, color: P } : { borderBottom: `0.25cqw solid ${C.header_line || P}`, color: P }), justifyContent: justify("header", "flex-start") }}>
        {design.show_logo && data.clinic.logo && <img src={data.clinic.logo} alt="" className="rounded object-cover" style={{ aspectRatio: "1", height: `${Math.min(100, 70 * (design.parts?.logo?.fs ?? 1))}%` }} {...at("logo")} />}
        <div className="min-w-0">
          <p className="truncate font-bold leading-tight" style={{ fontSize: "1.25em", ...lines("header"), ...own("clinic", "1.25em") }} {...at("clinic")} data-testid={`${testid}-clinic`}>{L.header.text || data.clinic.name}</p>
          {!hide.has("clinic_line") && <p className="truncate leading-tight opacity-85" style={{ fontSize: second("header", 0.75), ...lines("header"), ...own("line", second("header", 0.75)) }} {...at("line")}>{L.header.text2 || <>{data.clinic.address} {data.clinic.phone && <>· <span dir="ltr">{data.clinic.phone}</span></>}</>}</p>}
        </div>
      </div>
    ),
    title: <p className="flex h-full items-center font-bold" style={{ ...lines("title"), ...paint("title", { color: T === "modern" ? A : P }), justifyContent: justify("title", "center") }}>{L.title.text || (id ? design.id_title : design.title)}</p>,
    photo: data.animal.photo ? <img src={data.animal.photo} alt="" className="size-full rounded-[0.8cqw] object-cover" />
      : <div className="grid size-full place-items-center rounded-[0.8cqw]" style={{ background: C.photo_bg || `${P}14`, color: C.photo_icon || P }}><PawPrint className="size-1/2" /></div>,
    // the extra bottom padding keeps truncate from cutting the dots under Arabic letters
    animal: none ? (
      <div className={cn("grid h-full auto-rows-fr", front ? "grid-cols-1" : "grid-cols-2")} style={{ border: cell, borderRadius: "0.6cqw" }}>
        {([["name", "اسم الحيوان"], ...ANIMAL_FIELDS.filter(([k]) => !hide.has(k) && !(front && (k === "code" || k === "microchip")))]).map(([k, l], i) => (
          <p key={k} className={cn("flex items-center overflow-hidden px-[0.5em] leading-none", k === "name" && "col-span-full font-bold")} style={{ borderTop: i ? cell : undefined, borderInlineStart: !front && i && i % 2 === 0 ? cell : undefined, ...(k === "name" ? { color: C.name || (front ? P : undefined) } : faded), ...own(`f:${k}:label`) }} {...at(`f:${k}:label`)} data-testid={`${testid}-blank-${k}`}>{name(k, l)}:</p>
        ))}
      </div>
    ) : front ? (
      <div className="flex h-full flex-col" style={{ rowGap: em(L.animal.gap, "0") }}>
        {!hide.has("name") && <p className="shrink-0 truncate pb-[0.3em] -mb-[0.3em] font-bold leading-tight" style={{ fontSize: second("animal", 1.6), color: C.name || L.animal.color || P, ...lines("animal") }} data-testid={`${testid}-animal-name`}>{design.labels.name && <span {...at("f:name:label")} style={own("f:name:label")}>{design.labels.name}: </span>}<span {...at("f:name:value")} style={own("f:name:value")}>{data.animal.name}</span></p>}
        {ANIMAL_FIELDS.filter(([k]) => !hide.has(k) && k !== "code" && k !== "microchip").map(([k, l]) => { const v = animalValue(data.animal, k); return v && v !== "—" ? <p key={k} className="flex shrink-0 gap-[3%] leading-[1.35]" style={lines("animal")}><span className="shrink-0" style={{ width: `${L.animal.lw ?? 22}%`, ...faded, ...own(`f:${k}:label`) }} {...at(`f:${k}:label`)}>{name(k, l)}</span><b className="min-w-0 truncate pb-[0.3em] -mb-[0.3em] font-semibold" style={own(`f:${k}:value`)} {...at(`f:${k}:value`)}>{v}</b></p> : null; })}
      </div>
    ) : (
      <div className="h-full">
        {!hide.has("name") && <p className="font-bold leading-tight" style={{ fontSize: second("animal", 1.45), color: C.name || undefined, ...lines("animal") }} data-testid={`${testid}-animal-name`}>{design.labels.name && <span {...at("f:name:label")} style={own("f:name:label")}>{design.labels.name}: </span>}<span {...at("f:name:value")} style={own("f:name:value")}>{data.animal.name}</span></p>}
        <div className="mt-[0.4em] grid grid-cols-2 gap-x-[4%] leading-snug" style={{ rowGap: em(L.animal.gap, "0"), ...lines("animal") }}>
          {ANIMAL_FIELDS.filter(([k]) => !hide.has(k)).map(([k, l]) => { const v = animalValue(data.animal, k); return v ? <p key={k} className="truncate pb-[0.3em] -mb-[0.3em]"><span style={{ ...faded, ...own(`f:${k}:label`) }} {...at(`f:${k}:label`)}>{name(k, l)}: </span><span className={k === "code" || k === "microchip" ? "font-mono" : ""} style={own(`f:${k}:value`)} {...at(`f:${k}:value`)}>{v}</span></p> : null; })}
        </div>
      </div>
    ),
    qr: qr && front ? (
      <div className="flex h-full flex-col items-center">
        <img src={qr} alt="QR" className="w-full rounded-[1.5cqw] bg-white object-contain" style={{ aspectRatio: "1", border: `0.4cqw solid ${C.frame || P}` }} data-testid={`${testid}-qr`} />
        <p className="text-center leading-tight" style={{ marginTop: em(L.qr.gap, "0.3em"), ...lines("qr"), color: L.qr.color || C.qr_text || P }}>{L.qr.text || "امسح لعرض المعلومات"}</p>
      </div>
    ) : qr ? (
      <div className="flex h-full flex-col items-center">
        <img src={qr} alt="QR" className="min-h-0 max-w-full flex-1 object-contain" data-testid={`${testid}-qr`} />
        {(L.qr.text || size === "idback") && <p className="shrink-0 text-center leading-tight" style={{ marginTop: em(L.qr.gap, "0.5em"), ...lines("qr"), color: L.qr.color || C.qr_text || undefined }}>{L.qr.text || "امسح الباركود لعرض المعلومات وسجل اللقاحات"}</p>}
      </div>
    ) : null,
    owner: none ? <div className="grid h-full grid-cols-2" style={{ border: cell, borderRadius: "0.6cqw" }}>{[L.owner.text || "المربي", name("phone", "الهاتف")].map((l, i) => <p key={i} className="flex items-center overflow-hidden px-[0.5em] leading-none" style={{ ...faded, borderInlineStart: i ? cell : undefined, ...own(i ? "phone:label" : "owner:label") }}>{l}:</p>)}</div>
      : <p className="flex h-full items-center truncate" style={{ ...lines("owner"), gap: em(L.owner.gap, "0"), justifyContent: justify("owner", "flex-start") }}><span style={{ ...faded, ...own("owner:label") }} {...at("owner:label")}>{L.owner.text || "المربي"}:&nbsp;</span><b style={own("owner:value")} {...at("owner:value")}>{data.ownerName || "—"}</b>{!hide.has("phone") && data.ownerPhone && <>&nbsp;{design.labels.phone && <span style={{ ...faded, ...own("phone:label") }} {...at("phone:label")}>{design.labels.phone}:&nbsp;</span>}<span dir="ltr" style={own("phone:value")} {...at("phone:value")}>{data.ownerPhone}</span></>}</p>,
    vaccines: (
      <table className={cn("w-full border-collapse", none && "h-full table-fixed")} style={{ fontSize: "1em", ...lines("vaccines") }} data-testid={`${testid}-table`}>
        <thead><tr style={{ height: none ? "2em" : undefined, background: C.head_bg || (T === "classic" ? P : T === "modern" ? `${P}1f` : undefined), color: C.head_text || (T === "classic" ? "#fff" : P), borderBottom: T === "minimal" ? `0.2cqw solid ${C.line || P}` : undefined }}>
          {[["vaccine_name", name("vaccine_name", "اللقاح")], ...cols.map(([k, l]) => [k, name(`col_${k}`, l)])].map(([k, l]) => <th key={k} className="px-[0.5em] py-[0.3em] text-start" style={{ ...own(`c:${k}:label`), width: design.parts?.[`c:${k}:label`]?.w ? `${design.parts[`c:${k}:label`].w}%` : undefined }} {...at(`c:${k}:label`)}>{l}</th>)}
        </tr></thead>
        <tbody>{none ? Array.from({ length: data.rows ?? 10 }, (_, i) => (
          <tr key={i} data-testid={`${testid}-blank-row`} style={{ background: (i % 2 ? C.row_alt || (T !== "minimal" ? `${P}0a` : "") : "") || (L.vaccines.bg ? undefined : C.row_bg) || undefined }}>
            {["vaccine_name", ...cols.map(([k]) => k)].map((k) => <td key={k} style={{ border: cell, background: design.parts?.[`c:${k}:value`]?.bg || undefined }} />)}
          </tr>)) : vax.length ? vax.map((v, i) => (
          <tr key={i} style={{ borderBottom: `0.1cqw solid ${C.line || "#cbd5e1"}`, background: (i % 2 ? C.row_alt || (T !== "minimal" ? `${P}0a` : "") : "") || (L.vaccines.bg ? undefined : C.row_bg) || undefined, color: L.vaccines.color || C.row_text || undefined }}>
            <td className="px-[0.5em] font-medium" style={{ ...cellPad, ...own("c:vaccine_name:value") }} {...at("c:vaccine_name:value")}>{v.vaccine_name}</td>
            {cols.map(([k]) => <td key={k} className={cn("px-[0.5em]", k === "batch" && "font-mono")} style={{ ...cellPad, ...own(`c:${k}:value`) }} {...at(`c:${k}:value`)}>{k.endsWith("date") || k === "next_due" ? fmtDate(String(v[k as keyof CardVaccine] ?? "")) : String(v[k as keyof CardVaccine] ?? "")}</td>)}
          </tr>)) : <tr><td colSpan={cols.length + 1} className="py-[0.6em] text-center opacity-60">لا توجد لقاحات مسجلة</td></tr>}</tbody>
      </table>
    ),
    next: (
      <div className="flex h-full items-center rounded-[0.8cqw] px-[0.7em]" style={{ gap: em(L.next.gap, "0.5em"), ...lines("next"), ...paint("next", { background: T === "minimal" ? undefined : `${A}26`, border: T === "minimal" ? `0.15cqw dashed ${C.next_line || A}` : C.next_line ? `0.2cqw solid ${C.next_line}` : undefined }), justifyContent: justify("next", "flex-start") }}>
        <span className="opacity-70" style={own("next:label")} {...at("next:label")}>{L.next.text || "الجرعة القادمة"}:</span>{none ? <span className="flex min-w-0 flex-1"><WriteLine />&nbsp;</span> : <b style={own("next:value")} {...at("next:value")} data-testid={`${testid}-next`}>{upcoming ? `${upcoming.vaccine_name} — ${fmtDate(String(upcoming.next_due))}` : "لا توجد"}</b>}
      </div>
    ),
    footer: front ? (
      <div className="flex h-full items-center justify-between" style={{ gap: em(L.footer.gap, "3%"), padding: L.footer.pad == null ? "0 4%" : `0 ${L.footer.pad}cqw`, ...paint("footer", { background: `${P}1f`, borderTop: `0.5cqw solid ${C.footer_line || A}` }) }}>
        {([["code", "رقم الهوية"], ["microchip", "رقم الشريحة"]] as [string, string][]).map(([k, l]) => !hide.has(k) && none ? <p key={k} className="flex min-w-0 flex-1"><span className="opacity-65" style={{ fontSize: "0.75em", ...own(`f:${k}:label`, "0.75em") }}>{name(k, l)}:&nbsp;</span><WriteLine /></p> : !hide.has(k) && data.animal[k] ? <div key={k} className="leading-tight" style={lines("footer")}><p className="opacity-65" style={{ fontSize: second("footer", 0.65), ...own(`f:${k}:label`, second("footer", 0.65)) }} {...at(`f:${k}:label`)}>{name(k, l)}</p><p className="whitespace-nowrap font-mono font-bold" dir="ltr" style={own(`f:${k}:value`)} {...at(`f:${k}:value`)} data-testid={`${testid}-${k}`}>{String(data.animal[k])}</p></div> : null)}
      </div>
    ) : (
      <div className="flex h-full items-center justify-between gap-[4%] px-[4%]" style={paint("footer", { borderTop: `0.2cqw solid ${C.footer_line || (T === "modern" ? A : P)}` })}>
        <p className="min-w-0 flex-1 truncate opacity-80" style={{ ...lines("footer"), textAlign: L.footer.align || (id ? "center" : "start"), ...own("foot") }} {...at("foot")}>{L.footer.text || design.footer}</p>
        {!id && <p className="shrink-0" style={own("sign")} {...at("sign")}>{name("sign", "توقيع الطبيب")}: ________</p>}
      </div>
    ),
    text1: freeText("text1"), text2: freeText("text2"), text3: freeText("text3"),
    stamp: design.stamp ? <img src={design.stamp} alt="" className="size-full object-contain" /> : editor ? <p className="grid h-full place-items-center border border-dashed text-center text-slate-400">ارفع صورة الختم</p> : null,
  };

  // an ID has the bank card's own corners and a thin frame until the clinic changes them
  /** spacing, inner margin and border an element was given; the full-width bands take their margin inside */
  const spaced = (x: CardBlock): CSSProperties => {
    const ls = x.ls ?? design.ls, ws = x.ws ?? design.ws, band = x === L.header || (x === L.footer && front);
    return { letterSpacing: ls ? `${ls}em` : undefined, wordSpacing: ws ? `${ws}em` : undefined, padding: x.pad && !band ? `${x.pad}cqw` : undefined, borderRadius: x.radius ? `${x.radius}cqw` : undefined, border: x.bw ? `${x.bw}cqw solid ${x.bc || C.frame || P}` : undefined };
  };
  const round: CSSProperties = id && design.corner != null ? { borderRadius: `${design.corner}% / ${(design.corner * S.w) / S.h}%` } : {};
  const frame = design.frame_w ?? (id ? 0.4 : 0.35);
  return (
    <div ref={root} dir="rtl" data-testid={testid} onPointerDown={() => editor?.onSelect(null)}
      className={cn("relative overflow-hidden bg-white text-slate-900", T === "modern" && "rounded-[1.5cqw]", id && "rounded-[3.7%/5.9%]")}
      style={{ containerType: "inline-size", aspectRatio: `${S.w} / ${S.h}`, printColorAdjust: "exact", WebkitPrintColorAdjust: "exact", ...(design.bg ? { background: design.bg } : {}), ...(C.text ? { color: C.text } : {}), fontFamily: fontCss(design.font), ...round, ...style }}>
      {id && <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[3.7%/5.9%]" style={{ background: design.bg ? undefined : `linear-gradient(135deg, ${P}12, #ffffff 45%, ${A}1c)`, border: `${frame}cqw solid ${C.frame || P}`, ...round }}>{design.mark !== false && <PawPrint className="absolute bottom-[12%] left-[38%] h-[65%] w-auto -rotate-12" style={{ color: P, opacity: 0.05 }} />}</div>}
      {(T === "classic" || (T === "minimal" && C.frame)) && !id && <div className="pointer-events-none absolute inset-[1.2%]" style={{ border: `${frame}cqw solid ${C.frame || P}`, borderRadius: `${design.corner ?? 0.6}cqw` }} />}
      {T === "modern" && !id && <div className="pointer-events-none absolute inset-y-0 right-0 w-[1.6%]" style={{ background: C.frame || `linear-gradient(${P}, ${A})` }} />}
      {size === "a6" && <div className="pointer-events-none absolute inset-y-0 left-1/2 border-l border-dashed border-slate-300" />}
      {(Object.keys(L) as BlockKey[]).filter((k) => L[k].show).map((k) => {
        const blk = L[k];
        const sel = editor?.selected?.split("/")[0] === k;
        return (
          <div key={k} data-testid={`${testid}-block-${k}`}
            className={cn("absolute overflow-hidden", k === "header" && T === "classic" && "z-[1]", (k === "stamp" || k.startsWith("text")) && "z-[2]", editor && "cursor-move touch-none outline-1 outline-dashed outline-transparent hover:outline-sky-400", sel && "outline-2 outline-sky-500! z-10")}
            style={{ left: `${blk.x}%`, top: `${blk.y}%`, width: `${blk.w}%`, height: `${blk.h}%`, fontSize: `${blk.fs * (design.scale ?? 1)}cqw`, fontFamily: fontCss(blk.font), ...spaced(blk), color: blk.color || undefined, background: blk.bg || undefined, fontWeight: blk.bold ? 700 : undefined, textAlign: blk.align || undefined }}
            onPointerDown={editor ? drag(k, "move") : undefined}>
            {content[k]}
            {editor?.selected === k && <span className="absolute bottom-0 right-0 size-3 cursor-nwse-resize rounded-sm bg-sky-500" onPointerDown={drag(k, "size")} data-testid={`${testid}-resize-${k}`} />}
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
  return <style data-page-w={w} data-page-h={h}>{`@media print { @page { size: ${w}mm ${h === "auto" ? "auto" : `${h}mm`}; margin: 0; } html, body { background: #fff !important; } }`}</style>;
}
