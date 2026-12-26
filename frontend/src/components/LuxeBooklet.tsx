// Bilingual vaccine and check-up booklet. Everything is sized in % and cqw, so every paper size prints the same design.
import { useRef, type CSSProperties, type PointerEvent, type ReactNode, type RefObject } from "react";
import "@fontsource/aref-ruqaa/400.css";
import "@fontsource/aref-ruqaa/700.css";
import "@fontsource/amiri/400.css";
import "@fontsource/amiri/700.css";
import "@fontsource/reem-kufi/400.css";
import "@fontsource/reem-kufi/700.css";
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/700.css";
import { PetArt } from "@/components/PetArt";
import { useQr } from "@/components/VaccineCard";
import { fmtDate } from "@/lib/format";
import { fillVars, foldOrder, luxePage, luxePages, type LuxeData, type LuxeSheetPage } from "@/lib/luxe";
import { DRAG_START, partAt, partCss, partOf } from "@/lib/parts";
import type { LuxeDesign, LuxeEl, LuxePageKey, LuxeTable, Rec } from "@/lib/types";

const FONTS: Record<LuxeEl["font"], string> = {
  "": "Arial, 'IBM Plex Sans Arabic', sans-serif", ruqaa: "'Aref Ruqaa', serif", amiri: "Amiri, serif", reem: "'Reem Kufi', sans-serif", cormorant: "'Cormorant Garamond', 'Aref Ruqaa', serif",
};
const BODY = FONTS[""];
const EXACT: CSSProperties = { printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" };

/** A falcon's head in profile, the eye under a heavy brow. */
function Falcon({ color, hole, fit }: { color: string; hole: string; fit?: string }) {
  return (
    <svg viewBox="4 14 192 172" preserveAspectRatio={fit} className="size-full" aria-hidden>
      <path fill={color} d="M36 60C48 36 82 20 118 27 148 33 168 54 178 84 172 80 166 78 160 78 174 96 182 114 184 136 178 128 172 123 165 121 171 138 172 154 167 172 162 160 156 152 148 147 146 160 138 170 124 177 128 158 122 142 108 132 94 123 78 119 64 111 56 104 48 100 41 100 33 100 28 107 28 120 14 102 14 74 36 60Z"/>
      <path fill={hole} d="M98 86C122 84 142 98 150 124 138 118 126 120 112 125 114 110 110 97 98 86Z"/>
      <circle cx="82" cy="72" r="16" fill={hole}/><circle cx="82" cy="72" r="12.5" fill={color}/><circle cx="82" cy="72" r="7.5" fill={hole}/>
      <path fill={color} d="M48 62L62 50 108 52 116 66C100 60 84 61 70 70Z"/>
      <path fill={hole} d="M46 66C54 68 62 70 69 74 82 62 100 60 124 70 104 52 78 54 68 65 60 63 52 63 46 66Z"/>
      <circle cx="78" cy="71.5" r="2.2" fill={color}/>
      <path fill={hole} d="M24 84C36 80 50 82 66 92 52 88 38 86 24 88Z"/>
    </svg>
  );
}
function Paw({ color, fit }: { color: string; fit?: string }) {
  return (
    <svg viewBox="0 0 200 180" preserveAspectRatio={fit} className="size-full" aria-hidden fill={color}>
      <ellipse cx="46" cy="82" rx="17" ry="24" transform="rotate(-22 46 82)" /><ellipse cx="81" cy="46" rx="18" ry="27" transform="rotate(-6 81 46)" />
      <ellipse cx="119" cy="46" rx="18" ry="27" transform="rotate(6 119 46)" /><ellipse cx="154" cy="82" rx="17" ry="24" transform="rotate(22 154 82)" />
      <path d="M100 84c28 0 50 32 50 54 0 20-20 24-50 18-30 6-50 2-50-18 0-22 22-54 50-54Z" />
    </svg>
  );
}

/** Rows of a falcon's breast markings, finer and fainter towards the top. */
function Plumage({ color, ratio, fade = true }: { color: string; ratio: number; fade?: boolean }) {
  const W = 400, H = Math.max(6, W * ratio), step = 13, rows = Math.ceil(H / step) + 1;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="size-full" aria-hidden>
      {Array.from({ length: rows }, (_, r) => {
        const t = fade ? (r + 1) / rows : 0.75, w = 3 + 6.5 * t, h = 2 + 5.5 * t, y = r * step + 3;
        let p = "";
        for (let x = r % 2 ? 0 : 11; x <= W + 11; x += 22) p += `M${(x - w).toFixed(1)} ${y}L${x} ${(y + h).toFixed(1)} ${(x + w).toFixed(1)} ${y}V${(y + h * 0.3).toFixed(1)}L${x} ${(y + h * 1.6).toFixed(1)} ${(x - w).toFixed(1)} ${(y + h * 0.3).toFixed(1)}Z`;
        return <path key={r} d={p} fill={color} opacity={(0.12 + 0.75 * t).toFixed(2)} />;
      })}
    </svg>
  );
}

const paint = (d: LuxeDesign, c: string) => (c === "primary" || c === "accent" ? d[c] : c);
const artOf = (e: LuxeEl, data: LuxeData) => e.art || (data.logo ? "logo" : data.vars.clinic.includes("الصقر") ? "falcon" : "paw");

function Qr({ url }: { url: string }) {
  const qr = useQr(url);
  return qr ? <img src={qr} alt="QR" className="size-full object-contain" /> : null;
}

function List({ e, d, data, at }: { at: At; e: LuxeEl; d: LuxeDesign; data: LuxeData }) {
  return (
    <div className="grid size-full" style={{ gridTemplateColumns: `repeat(${e.cols}, minmax(0, 1fr))`, gridAutoRows: "minmax(0, 1fr)", columnGap: `${e.gap ?? 6}%`, fontFamily: FONTS[e.font], fontWeight: e.bold ? 700 : 400 }}>
      {e.rows.map((r, i) => {
        if (!r.show) return null;
        const v = fillVars(r.value, data.vars);
        return (
          <div key={i} className="flex min-w-0 flex-col justify-between overflow-hidden" {...at(`row:${i}:value`)} style={{ borderBottom: `${e.lw ?? 0.25}cqw solid ${paint(d, d.line_color) || d.accent}`, paddingBottom: "0.6cqw", paddingTop: "1cqw" }}>
            <span className="flex items-baseline justify-between gap-[4%] whitespace-nowrap leading-none" style={{ fontSize: "0.82em", color: d.accent }}>
              <span {...at(`row:${i}:label`)} style={partCss(r.st?.label)}>{r.label}</span>{d.english && <span dir="ltr" {...at(`row:${i}:en`)} style={{ fontWeight: 700, ...partCss(r.st?.en) }}>{r.label_en}</span>}
            </span>
            <span dir="auto" className="overflow-hidden text-start leading-[1.35]" style={{ fontSize: "1.08em", textAlign: "right", lineHeight: e.lh ?? undefined, ...partCss(r.st?.value, "1.08em"), ...(r.st?.value?.align ? { textAlign: ({ start: "right", center: "center", end: "left" } as const)[r.st.value.align] } : {}) }}>{v}</span>
          </div>
        );
      })}
    </div>
  );
}

/** Where the visible part of a picture sits, for a picture file and for a drawing. */
const third = (n: number) => (n < 34 ? "Min" : n > 66 ? "Max" : "Mid");
const imgFit = (e: LuxeEl, auto: "contain" | "cover"): CSSProperties => ({ objectFit: e.fit || auto, objectPosition: `${e.px ?? 50}% ${e.py ?? 50}%` });
const svgFit = (e: LuxeEl) => (!e.fit ? undefined : e.fit === "fill" ? "none" : `x${third(e.px ?? 50)}Y${third(e.py ?? 50)} ${e.fit === "cover" ? "slice" : "meet"}`);
export const isPicture = (e: LuxeEl) => e.kind === "emblem" || e.kind === "image" || e.kind === "photo";
/** Radius of a picture's corners: 50 rounds its shorter side fully. */
const radiusOf = (e: LuxeEl, ratio: number) => `${(((e.radius ?? 0) / 100) * Math.min(e.w, e.h * ratio)).toFixed(3)}cqw`;

/** A picture's border, inner space and rounded corners; zooming crops it to the frame. */
function Frame({ e, d, ratio, children }: { e: LuxeEl; d: LuxeDesign; ratio: number; children: ReactNode }) {
  const r = radiusOf(e, ratio), bw = e.bw ?? 0, pad = e.pad ?? 0, zoom = e.zoom ?? 1, rot = e.rot ?? 0, opacity = e.opacity ?? 1;
  if (!e.radius && !bw && !pad && zoom === 1 && !rot && opacity === 1) return children;
  const side = rot === 90 || rot === 270;
  return (
    <div className="size-full overflow-hidden" style={{ borderRadius: r, border: bw ? `${bw}cqw solid ${paint(d, e.bc ?? "") || d.accent}` : undefined, padding: `${pad}cqw`, opacity }}>
      <div className="size-full overflow-hidden" style={{ borderRadius: `max(0px, ${r} - ${bw + pad}cqw)` }}>
        <div className="size-full" style={zoom === 1 ? undefined : { transform: `scale(${zoom})`, transformOrigin: `${e.px ?? 50}% ${e.py ?? 50}%` }}>
          {rot ? <div className="relative size-full" style={{ containerType: "size" }}><div className="absolute left-1/2 top-1/2" style={{ width: side ? "100cqh" : "100cqw", height: side ? "100cqw" : "100cqh", transform: `translate(-50%, -50%) rotate(${rot}deg)` }}>{children}</div></div> : children}
        </div>
      </div>
    </div>
  );
}

function Element({ e, d, data, ratio, dark, ltr, at }: { at: At; ltr: boolean; e: LuxeEl; d: LuxeDesign; data: LuxeData; ratio: number; dark: string }) {
  const c = paint(d, e.color);
  switch (e.kind) {
    case "plumage": return d.plumage ? <Plumage color={c || d.accent} ratio={(e.h * ratio) / e.w} /> : null;
    case "emblem": { const a = artOf(e, data); if (a === "cat" || a === "dog") return <PetArt pet={a} palette={e.palette} fit={svgFit(e)} />; return a === "logo" ? (data.logo ? <img src={data.logo} alt="" className="size-full" style={imgFit(e, "contain")} /> : null) : a === "paw" ? <Paw color={c || d.accent} fit={svgFit(e)} /> : <Falcon color={c || d.accent} hole={dark} fit={svgFit(e)} />; }
    case "rule": return <div className="size-full" style={{ background: c || d.accent }} />;
    case "box": return <div className="size-full" style={{ border: `${e.lw ?? 0.4}cqw solid ${c || d.accent}` }} />;
    case "image": return e.image ? <img src={e.image} alt="" className="size-full" style={imgFit(e, "contain")} /> : null;
    case "qr": return data.qrUrl ? <Qr url={data.qrUrl} /> : <div className="grid size-full place-items-center text-center" style={{ border: `0.3cqw dashed ${d.accent}`, color: d.accent, fontSize: "3cqw" }}>ليبل الباركود</div>;
    case "photo": return data.photo ? <img src={data.photo} alt="" className="size-full" style={imgFit(e, "cover")} />
      : <div className="grid size-full place-items-center" style={{ border: `0.3cqw solid ${d.accent}`, color: d.accent, fontSize: "3cqw", fontFamily: BODY }}>صورة الحيوان</div>;
    case "list": return <List e={e} d={d} data={data} at={at} />;
    default: return (
      <div className="flex size-full items-center" style={{ fontFamily: FONTS[e.font], fontWeight: e.bold ? 700 : e.font === "cormorant" ? 500 : 400 }}>
        <span dir="auto" className="w-full whitespace-pre-line leading-[1.25]" style={{ lineHeight: e.lh ?? undefined, textAlign: e.align === "center" ? "center" : (e.align === "start") === ltr ? "left" : "right" }}>{fillVars(e.text, data.vars)}</span>
      </div>
    );
  }
}

/** What is selected: an element's id, one of its parts as "id/part", a table's part, or "~page" for the page itself. */
export const PAGE = "~page";
export const elementOf = (sel: string | null | undefined) => sel?.split("/")[0];
/** Marks a part, so that pressing it opens its own controls. */
type At = (part: string) => { "data-part"?: string; "data-picked"?: boolean };
const marker = (editor: LuxeEditor | undefined, of?: string): At => (part) => (editor ? { "data-part": part, "data-picked": editor.selected === (of ? `${of}/${part}` : part) || undefined } : {});

export interface LuxeEditor { selected: string | null; onSelect: (id: string) => void; onChange: (id: string, p: Partial<LuxeEl>) => void }

/** Moving and resizing an element of the page in `box` with the pointer. */
const dragger = (box: RefObject<HTMLDivElement | null>, editor?: LuxeEditor) => (e: LuxeEl, resize: boolean, onTap?: (x: number, y: number) => void) => (ev: PointerEvent) => {
  if (!editor || !box.current) return;
  ev.preventDefault(); ev.stopPropagation(); if (!resize) editor.onSelect(partOf(e.id, ev.target));
  const r = box.current.getBoundingClientRect(), x0 = ev.clientX, y0 = ev.clientY;
  const fit = (n: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, n)) * 2) / 2;
  let moving = false;
  const move = (m: globalThis.PointerEvent) => {
    if (!moving && Math.hypot(m.clientX - x0, m.clientY - y0) < DRAG_START) return;
    moving = true;
    const dx = ((m.clientX - x0) / r.width) * 100, dy = ((m.clientY - y0) / r.height) * 100;
    editor.onChange(e.id, resize ? { w: fit(e.w + dx, 2, 100 - e.x), h: fit(e.h + dy, 0.5, 100 - e.y) } : { x: fit(e.x + dx, 0, 100 - e.w), y: fit(e.y + dy, 0, 100 - e.h) });
  };
  const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); if (!moving) onTap?.(x0, y0); };
  window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
};
const Handle = ({ onPointerDown }: { onPointerDown: (ev: PointerEvent) => void }) => <span onPointerDown={onPointerDown} className="absolute bottom-0 right-0 size-4 cursor-nwse-resize touch-none rounded-sm bg-sky-500" data-testid="luxe-handle" />;
const held = (editor: LuxeEditor | undefined, id: string) => (editor ? `absolute cursor-move touch-none ${elementOf(editor.selected) === id ? "outline-2 outline-sky-500" : "hover:outline hover:outline-sky-300"}` : "absolute");

/** A freely designed page: covers, clinic and animal. */
export function LuxeFreePage({ design: d, k, data, style, editor }: { design: LuxeDesign; k: LuxePageKey; data: LuxeData; style?: CSSProperties; editor?: LuxeEditor }) {
  const box = useRef<HTMLDivElement>(null);
  const page = luxePage(d, k);
  const bg = paint(d, page.bg) || (k === "cover" || k === "cover_en" ? d.primary : d.paper);
  const drag = dragger(box, editor);
  return (
    <div ref={box} dir={k === "cover_en" ? "ltr" : "rtl"} onPointerDown={() => editor?.onSelect(PAGE)} className="relative overflow-hidden" data-testid={`luxe-page-${k}`} style={{ containerType: "inline-size", background: bg, color: d.ink, ...EXACT, ...style }}>
      {page.els.filter((e) => e.show && (editor || data.qrUrl || e.id !== "qr_note")).map((e) => (
        <div key={e.id} data-testid={`luxe-el-${e.id}`} onPointerDown={editor && drag(e, false)}
          className={held(editor, e.id)}
          style={{ left: `${e.x}%`, top: `${e.y}%`, width: `${e.w}%`, height: `${e.h}%`, fontSize: `${e.fs * d.scale}cqw`, color: paint(d, e.color) || (k === "cover" || k === "cover_en" ? d.accent : d.ink), background: paint(d, e.bg) || undefined, borderRadius: e.radius ? radiusOf(e, d.page_h / d.page_w) : undefined, letterSpacing: e.ls ? `${e.ls}em` : undefined, wordSpacing: e.ws ? `${e.ws}em` : undefined, ...(isPicture(e) ? {} : { padding: e.pad ? `${e.pad}cqw` : undefined, border: e.bw ? `${e.bw}cqw solid ${paint(d, e.bc ?? "") || d.accent}` : undefined }) }}>
          {(() => { const x = <Element e={e} d={d} data={data} ratio={d.page_h / d.page_w} dark={paint(d, e.bg) || bg} ltr={k === "cover_en"} at={marker(editor, e.id)} />; return isPicture(e) ? <Frame e={e} d={d} ratio={d.page_h / d.page_w}>{x}</Frame> : x; })()}
          {editor?.selected === e.id && <Handle onPointerDown={drag(e, true)} />}
        </div>
      ))}
    </div>
  );
}

/** Space around a list in mm: top, right, bottom, left, as the list is read. */
export function tableMargin(d: LuxeDesign, t: LuxeTable): number[] {
  const w = d.landscape ? d.page_h : d.page_w;
  return t.margin?.length === 4 ? t.margin : [3.4, 4, 2.4, 4].map((n) => Math.round(n * w) / 100);
}

const SIDE = { start: "flex-start", center: "center", end: "flex-end" } as const;
const DATES = ["given_date", "next_due", "visit_at", "follow_up"];
function Cell({ k, rec }: { k: string; rec?: Rec }) {
  if (!rec || !k) return null;
  if (k === "label") return <><b className="leading-tight"><bdi>{rec.vaccine_name}</bdi></b><span className="leading-tight opacity-70" style={{ fontSize: "0.82em" }}>{[rec.manufacturer, rec.batch].filter(Boolean).join(" · ")}</span></>;
  const v = rec[k];
  if (v === null || v === undefined || v === "") return null;
  if (DATES.includes(k)) return <span className="tnum m-auto whitespace-nowrap" dir="ltr">{fmtDate(String(v))}</span>;
  if (k === "weight") return <span className="m-auto whitespace-nowrap">{v} كغ</span>;
  if (k === "temperature") return <span className="m-auto whitespace-nowrap" dir="ltr">{v}°</span>;
  return <span className="leading-tight"><bdi>{String(v)}</bdi></span>;
}

/** One ruled page. Wide tables are laid out on the page turned a quarter, so they keep the page's long side. */
export function LuxeTablePage({ design: d, table: t, n, no, data, upright, style, editor }: { editor?: LuxeEditor; design: LuxeDesign; table: LuxeTable; n: number; no: number; data: LuxeData; upright?: boolean; style?: CSSProperties }) {
  const recs = t.fill && t.source !== "blank" ? data[t.source].slice(-t.rows * t.pages).slice(n * t.rows, (n + 1) * t.rows) : [];
  const K = t.colors ?? {}, line = `${t.line_w ?? 0.18}cqw ${d.line} ${K.line || d.line_color || d.accent}`;
  const total = t.cols.reduce((s, c) => s + c.w, 0) || 1;
  const wide = d.landscape, turn = wide && !upright;
  const grid: CSSProperties = { display: "grid", gridTemplateColumns: t.cols.map((c) => `minmax(0, ${c.w}fr)`).join(" ") };
  const fs = (wide ? 2.6 : 2.9) * d.scale;
  const box = useRef<HTMLDivElement>(null), art = t.art?.image ? t.art : null, drag = dragger(box, editor);
  const ratio = wide ? d.page_w / d.page_h : d.page_h / d.page_w;
  const at = marker(editor), onArt = !!art && editor?.selected === art.id;
  const press = (ev: PointerEvent) => { ev.stopPropagation(); const part = partOf("", ev.target).slice(1); editor?.onSelect(part || (art ? art.id : PAGE)); };
  // pressing the design where the table covers it chooses the table's part, so the design never blocks the table
  const under = (x: number, y: number) => { const part = onArt && !t.bare && box.current && partAt(box.current, x, y); if (part) editor?.onSelect(part); };
  const inner = (
    <div ref={box} onPointerDown={editor && press} dir={t.ltr ? "ltr" : "rtl"} className="relative flex size-full flex-col overflow-hidden" style={{ containerType: "inline-size" }}>
      {art && <div data-testid="luxe-table-art" className={held(editor, art.id)} onPointerDown={editor && drag(art, false, under)} style={{ left: `${art.x}%`, top: `${art.y}%`, width: `${art.w}%`, height: `${art.h}%` }}>
        <Frame e={art} d={d} ratio={ratio}><img src={art.image} alt="" className="size-full" style={imgFit(art, "contain")} /></Frame>
        {editor?.selected === art.id && <Handle onPointerDown={drag(art, true)} />}
      </div>}
      {!(t.bare && art) && <div className={`relative flex min-h-0 flex-1 flex-col ${onArt ? "pointer-events-none" : ""}`} style={{ padding: tableMargin(d, t).map((n) => `${((n / (wide ? d.page_h : d.page_w)) * 100).toFixed(3)}cqw`).join(" "), fontSize: `${fs}cqw`, fontFamily: BODY, gap: "1.6cqw" }}>
        {(t.heading || d.plumage) && <div className="flex shrink-0 items-end justify-between gap-[3%]">
          {t.heading && <span className="shrink-0 leading-none" {...at("title:ar")} style={{ fontWeight: 700, fontSize: "1.75em", color: K.title || d.primary, ...partCss(t.st?.title, "1.75em") }}>{t.title}</span>}
          {d.plumage && <span className="min-w-0 flex-1 self-center" style={{ height: "3.1cqw" }}><Plumage color={d.accent} ratio={0.055} fade={false} /></span>}
          {t.heading && d.english && <span dir="ltr" className="shrink-0 leading-none" {...at("title:en")} style={{ fontWeight: 700, fontSize: "1.35em", color: K.title || d.accent, ...partCss(t.st?.title_en, "1.35em") }}>{t.title_en}</span>}
        </div>}
        <div className="flex min-h-0 flex-1 flex-col" style={{ borderTop: line, borderInlineStart: line }}>
          <div className="shrink-0" style={{ ...grid, background: K.head_bg || d.head_bg || d.primary, color: K.head_text || d.head_color || "#ffffff" }}>
            {t.cols.map((c, i) => { const headFs = (text: string, k: number, most: number) => `min(${most}em, ${(c.w / total) * 92 / Math.max(5, text.length) * k}cqw)`; return (
              <div key={i} className="flex min-w-0 flex-col items-center justify-center overflow-hidden whitespace-nowrap text-center font-bold leading-tight" {...at(`col:${i}:head`)} style={{ padding: `${t.head_pad ?? 0.9}cqw 0.3cqw`, borderInlineEnd: line, background: c.st?.head?.bg || undefined, alignItems: SIDE[c.st?.head?.align || "center"] }}>
                <span style={{ fontSize: headFs(c.label, 1.85, 1), ...partCss({ ...c.st?.head, bg: "" }, headFs(c.label, 1.85, 1)) }}>{c.label}</span>
                {d.english && <span dir="ltr" {...at(`col:${i}:en`)} style={{ fontWeight: 700, fontSize: headFs(c.label_en, 1.9, 0.88), ...(K.head_text_en ? { color: K.head_text_en } : { opacity: 0.85 }), ...partCss(c.st?.en, headFs(c.label_en, 1.9, 0.88)) }}>{c.label_en}</span>}
              </div>
            ); })}
          </div>
          {Array.from({ length: t.rows }, (_, r) => (
            <div key={r} className="min-h-0 flex-1" style={{ ...grid, background: (r % 2 ? K.row_alt : "") || K.row_bg || undefined }} data-testid="luxe-row">
              {t.cols.map((c, i) => {
                const fit = DATES.includes(c.key) ? `min(1em, ${((c.w / total) * 92 - 1.8) / 5.4}cqw)` : undefined, st = c.st?.cell;
                return <div key={i} {...at(`col:${i}:cell`)} className={`flex min-h-0 min-w-0 flex-col overflow-hidden ${st?.align ? "[&>*]:mx-0!" : ""}`} style={{ padding: `${t.cell_pad ?? 0.8}cqw`, background: c.bg || undefined, color: c.color || undefined, borderInlineEnd: line, borderBottom: line, fontSize: fit, ...partCss(st, fit), alignItems: st?.align ? SIDE[st.align] : undefined }}><Cell k={c.key} rec={recs[r]} /></div>;
              })}
            </div>
          ))}
        </div>
        {d.foot && <div className="flex shrink-0 justify-between leading-none" {...at("foot")} style={{ fontSize: "0.85em", color: d.accent, ...partCss(t.st?.foot, "0.85em") }}><span>{data.vars.clinic}</span><span>{data.vars.name}</span><span dir="ltr">{no}</span></div>}
      </div>}
    </div>
  );
  return (
    <div className="relative overflow-hidden" data-testid={`luxe-table-${t.id}-${n}`} style={{ containerType: "size", background: K.page || d.paper, color: K.text || d.ink, ...EXACT, ...style }}>
      {turn ? <div className="absolute left-1/2 top-1/2" style={{ width: "100cqh", height: "100cqw", transform: "translate(-50%, -50%) rotate(90deg)" }}>{inner}</div> : <div className="absolute inset-0">{inner}</div>}
    </div>
  );
}

/** Every printed side, in print order. */
export function LuxeSheets({ design: d, data, print }: { design: LuxeDesign; data: LuxeData; print?: boolean }) {
  const pages = luxePages(d), full: CSSProperties = { width: "100%", height: "100%" };
  const draw = (i: number): ReactNode => {
    const p: LuxeSheetPage = pages[i];
    if (p.kind === "table") return <LuxeTablePage design={d} table={p.table} n={p.n} no={i + 1} data={data} style={full} />;
    return <LuxeFreePage design={d} k={p.kind} data={data} style={full} />;
  };
  const w = d.fold ? d.page_w * 2 : d.page_w;
  const sides = d.fold ? foldOrder(pages.length).map(([l, r]) => <div key={l} dir="ltr" className="flex size-full"><div className="h-full w-1/2">{draw(l)}</div><div className="h-full w-1/2">{draw(r)}</div></div>) : pages.map((_, i) => draw(i));
  // half a millimetre short, so rounding never spills onto an extra blank sheet
  const box: CSSProperties = print ? { width: `${w}mm`, height: `${d.page_h - 0.5}mm` } : { width: "100%", aspectRatio: `${w} / ${d.page_h}` };
  // the covers' colour also fills the hairline between them and that half millimetre
  const paper = (p: LuxeSheetPage) => (p.kind === "table" ? "" : paint(d, luxePage(d, p.kind).bg) || (p.kind.startsWith("cover") ? d.primary : ""));
  const bleed = (i: number): CSSProperties => {
    const c = i === 0 || (!d.fold && i === pages.length - 1) ? paper(pages[i]) : "", back = d.fold ? paper(pages[pages.length - 1]) : c;
    if (i > 0 && !c) return {};
    // two different covers side by side: each half keeps its own colour
    if (back !== c) return i === 0 ? { background: `linear-gradient(to right, ${c || "#ffffff"} 50%, ${back || "#ffffff"} 50%)`, ...EXACT } : {};
    return c ? { background: c, ...EXACT, ...(print ? { boxShadow: `0 1mm 0 ${c}` } : {}) } : {};
  };
  return (
    <div className="grid gap-4 print:block" data-testid="luxe-sheets" data-print-duplex={(print && d.fold) || undefined}>
      {sides.map((s, i) => <div key={i} className={`overflow-hidden bg-white print:[&:not(:last-child)]:break-after-page ${print ? "" : "shadow"}`} style={{ ...box, ...bleed(i) }} data-testid="luxe-side">{s}</div>)}
    </div>
  );
}
