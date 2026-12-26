// Designer of the bilingual booklet: paper, colours, clinic details, every page element, every list and column.
import { useState } from "react";
import { Copy, ImagePlus, Plus, RotateCcw, RotateCw, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Inspector, PartTabs, StyleFields } from "@/components/PartFields";
import { AutoRange, ColorField, MoveButtons, RangeField, moved } from "@/components/DesignFields";
import { LuxeFreePage, LuxeTablePage, PAGE, elementOf, isPicture, tableMargin } from "@/components/LuxeBooklet";
import { PET_PALETTE } from "@/components/PetArt";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { pagePicture, stampDataUrl, type PagePicture } from "@/lib/format";
import { DEFAULT_LUXE, DEFAULT_PAGES, LUXE_SIZES, SOURCES, clinicVars, el, luxeHow, luxeMove, luxeOf, luxeOrder, luxePage, luxePages, newId, type LuxeData } from "@/lib/luxe";
import { cn } from "@/lib/utils";
import type { Clinic, LuxeClinicKey, LuxeCol, LuxeDesign, LuxeEl, LuxePage, LuxePageKey, LuxeRow, LuxeTable, LuxeTableColor, PartStyle } from "@/lib/types";

const PAGES: [LuxePageKey, string][] = [["cover", "الغلاف العربي"], ["cover_en", "الغلاف الإنجليزي"], ["clinic", "صفحة العيادة"], ["animal", "معلومات الحيوان"]];
const CLINIC: [LuxeClinicKey, string][] = [["name", "اسم العيادة"], ["name_en", "الاسم بالإنجليزي"], ["address", "العنوان"], ["address_en", "العنوان بالإنجليزي"], ["whatsapp", "رقم واتساب"], ["phone", "الهاتف"], ["facebook", "حساب الفيسبوك"], ["instagram", "حساب الانستقرام"]];
const KINDS: Record<LuxeEl["kind"], string> = { text: "نص", list: "قائمة معلومات", emblem: "رسم أو شعار", image: "صورة", photo: "صورة الحيوان", qr: "الباركود", plumage: "نقش الريش", rule: "خط", box: "إطار" };
const ELEMENT_NAMES: Record<string, string> = { title: "العنوان", subtitle: "العنوان الفرعي", clinic: "اسم العيادة", name: "اسم العيادة", name_en: "الاسم بالإنجليزي", contact: "معلومات التواصل", title_en: "العنوان بالإنجليزي", pet: "الرسم", qr_note: "النص تحت الباركود", details: "بيانات الحيوان", design: "التصميم المرفوع" };
const FONT_NAMES: Record<LuxeEl["font"], string> = { "": "أريل (تلقائي)", ruqaa: "رقعة فخم", amiri: "نسخ أميري", reem: "كوفي حديث", cormorant: "إنجليزي كلاسيكي" };
const VALUES: [string, string][] = [["", "سطر فارغ للكتابة"], ["{name}", "اسم الحيوان"], ["{code}", "رقم الملف"], ["{species}", "النوع"], ["{breed}", "السلالة"], ["{sex}", "الجنس"], ["{birth}", "تاريخ الميلاد"], ["{age}", "العمر"], ["{color}", "اللون"], ["{weight}", "الوزن"], ["{microchip}", "الشريحة"], ["{owner}", "المربي"], ["{owner_phone}", "هاتف المربي"],
  ["{clinic}", "اسم العيادة"], ["{clinic_en}", "اسم العيادة بالإنجليزي"], ["{address}", "عنوان العيادة"], ["{address_en}", "العنوان بالإنجليزي"], ["{phone}", "هاتف العيادة"], ["{whatsapp}", "واتساب"], ["{facebook}", "فيسبوك"], ["{instagram}", "انستقرام"]];

const elementName = (x: LuxeEl) => ELEMENT_NAMES[x.id] ?? (x.kind === "text" ? x.text || KINDS.text : KINDS[x.kind]);
type ColFace = "head" | "en" | "cell";
type RowFace = "label" | "en" | "value";

const choice = (on: boolean) => cn("rounded-lg border px-2 py-1.5 text-start transition-colors", on ? "border-primary bg-primary font-semibold text-primary-foreground" : "hover:bg-muted");
const Section = ({ title, children, open }: { title: string; children: React.ReactNode; open?: boolean }) => (
  <details open={open} className="rounded-lg border p-3"><summary className="cursor-pointer text-xs font-semibold text-muted-foreground">{title}</summary><div className="mt-3 grid gap-3">{children}</div></details>
);
const fixed = (n: number) => n.toFixed(2).replace(/\.?0+$/, "");
const Num = ({ label, value, min, max, step = 1, onChange, testid }: { label: string; value: number; min: number; max: number; step?: number; onChange: (n: number) => void; testid: string }) => (
  <Label className="grid gap-1 text-[11px]">{label}<Input key={value} type="number" step={step} className="h-8 px-1.5" defaultValue={value} data-testid={testid}
    onBlur={(e) => { const n = e.target.valueAsNumber; if (Number.isNaN(n)) e.target.value = String(value); else { const v = Math.min(max, Math.max(min, n)); e.target.value = String(v); if (v !== value) onChange(v); } }}
    onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} /></Label>
);

/** Reads a picked picture for the booklet, or says why it cannot be added. */
async function readPicture(d: LuxeDesign, f: File): Promise<PagePicture | null> {
  let p: PagePicture;
  try { p = await pagePicture(f); } catch { toast.error("تعذرت قراءة الملف. ارفعه كصورة PNG أو JPG."); return null; }
  if (JSON.stringify(d).length + p.src.length > 3_150_000) { toast.error("وصلت صور الدفتر إلى الحد الأقصى. احذف صورة ثم أعد المحاولة."); return null; }
  return p;
}
const PickImage = ({ label, icon, onPick, testid }: { label: string; icon?: React.ReactNode; onPick: (f: File) => void; testid: string }) => (
  <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed p-2 text-center hover:bg-muted">{icon ?? <Upload className="size-4 shrink-0" />}{label}
    <input type="file" accept="image/*" className="hidden" onChange={(ev) => { const f = ev.target.files?.[0]; ev.target.value = ""; if (f) onPick(f); }} data-testid={testid} /></label>
);

export type LuxeView = LuxePageKey | `t:${string}`;

export function LuxeEditorPanel({ value, clinic, view, onView, sel, onSel, onChange, big }: {
  big?: boolean; value?: LuxeDesign | null; clinic?: Clinic | null; view: LuxeView; onView: (v: LuxeView) => void; sel: string | null; onSel: (id: string | null) => void; onChange: (d: LuxeDesign) => void;
}) {
  const d = luxeOf(value);
  const set = (p: Partial<LuxeDesign>) => onChange({ ...d, ...p });
  const table = view.startsWith("t:") ? d.tables.find((t) => `t:${t.id}` === view) : undefined;
  const count = luxePages(d).length;
  const [custom, setCustom] = useState(false);
  const auto = clinicVars({ ...d, clinic: {} }, clinic);
  if (sel !== null) {
    const close = () => onSel(null), id = `${view}/${sel}`;
    if (table) {
      const c = /^col:(\d+):(head|en|cell)$/.exec(sel), i = c ? Number(c[1]) : -1, whole = { label: "القائمة كلها", go: () => onSel(PAGE) };
      const edit = (p: Partial<LuxeTable>) => set({ tables: d.tables.map((x) => (x === table ? { ...table, ...p } : x)) });
      if (c && table.cols[i]) return <Inspector id={id} title={`خانة ${table.cols[i].label || i + 1}`} onClose={close} up={whole}><ColEditor d={d} t={table} i={i} face={c[2] as ColFace} edit={edit} onSel={onSel} /></Inspector>;
      if (sel === "title:ar" || sel === "title:en" || sel === "foot") return <Inspector id={id} title={sel === "foot" ? "السطر أسفل الجدول" : "العنوان فوق الجدول"} onClose={close} up={whole}><TableLineEditor d={d} set={set} t={table} which={sel} edit={edit} onSel={onSel} /></Inspector>;
      if (table.art && sel === table.art.id) return <Inspector id={id} title="التصميم خلف الجدول" onClose={close} up={whole}><TableArt d={d} t={table} edit={edit} onSel={onSel} /></Inspector>;
      return <Inspector id={id} title={`قائمة ${table.title}`} onClose={close}><TableEditor key={table.id} d={d} t={table} set={set} onView={onView} onSel={onSel} /></Inspector>;
    }
    if (!view.startsWith("t:")) {
      const k = view as LuxePageKey, e = luxePage(d, k).els.find((x) => x.id === elementOf(sel));
      const row = e?.kind === "list" ? /\/row:(\d+):(label|en|value)$/.exec(sel) : null, n = row ? Number(row[1]) : -1, whole = { label: "الصفحة كلها", go: () => onSel(PAGE) };
      if (e && row && e.rows[n]) return <Inspector id={id} title={`خانة ${e.rows[n].label || n + 1}`} onClose={close} up={{ label: "القائمة كلها", go: () => onSel(e.id) }}><RowEditor d={d} k={k} e={e} n={n} face={row[2] as RowFace} set={set} onSel={onSel} /></Inspector>;
      if (e) return <Inspector id={id} title={elementName(e)} onClose={close} up={whole}><ElementEditor d={d} k={k} e={e} onSel={onSel} set={set} /></Inspector>;
      return <Inspector id={id} title={PAGES.find((p) => p[0] === k)![1]} onClose={close}><PageEditor d={d} k={k} sel={sel} onSel={onSel} set={set} clinicLogo={clinic?.logo ?? ""} /></Inspector>;
    }
  }
  return (
    <>
      <Section title="حجم الورق والطباعة" open={!big}>
        <div className="grid grid-cols-2 gap-1.5">{LUXE_SIZES.map((s) => {
          const on = d.page_w === s.w && d.page_h === s.h && d.fold === s.fold;
          return <button key={s.id} type="button" onClick={() => set({ page_w: s.w, page_h: s.h, fold: s.fold })} data-testid={`luxe-size-${s.id}`} className={choice(on)}>{s.label}<span className={cn("block text-[11px] font-normal", on ? "opacity-85" : "text-muted-foreground")}>{s.hint}</span></button>;
        })}</div>
        <label className="flex items-center gap-2"><Checkbox checked={custom} onCheckedChange={(c: boolean) => setCustom(c)} data-testid="luxe-size-custom" />حجم آخر بالمليمتر</label>
        {custom && <div className="grid grid-cols-2 gap-1.5">
          <Num label="عرض الصفحة" value={d.page_w} min={60} max={297} step={0.5} onChange={(page_w) => set({ page_w })} testid="luxe-page-w" />
          <Num label="ارتفاع الصفحة" value={d.page_h} min={80} max={420} step={0.5} onChange={(page_h) => set({ page_h })} testid="luxe-page-h" />
        </div>}
        <label className="flex items-center gap-2"><Checkbox checked={d.fold} onCheckedChange={(c: boolean) => set({ fold: c })} data-testid="luxe-fold" />دفتر مطوي من المنتصف</label>
        <label className="flex items-center gap-2"><Checkbox checked={d.landscape} onCheckedChange={(c: boolean) => set({ landscape: c })} data-testid="luxe-landscape" />الجداول بالعرض</label>
        <p className="text-xs text-muted-foreground" data-testid="luxe-how">{count} صفحة{d.fold && `، ${count / 4} أوراق`}. {luxeHow(d)}</p>
      </Section>
      <Section title="بيانات العيادة في الدفتر" open={!big}>
        {CLINIC.map(([k, l]) => <Label key={k} className="grid gap-1 text-xs">{l}<Input maxLength={160} value={d.clinic[k] ?? ""} placeholder={auto[k]} dir="auto" onChange={(e) => set({ clinic: { ...d.clinic, [k]: e.target.value } })} data-testid={`luxe-clinic-${k}`} /></Label>)}
      </Section>
      <Section title="الألوان والخطوط">
        <div className="grid grid-cols-2 gap-2">
          {([["primary", "الغلاف والعناوين"], ["accent", "الخطوط والإنجليزي"], ["paper", "الورقة"], ["ink", "النص"]] as const).map(([k, l]) => <Label key={k} className="grid gap-1 text-xs">{l}<Input type="color" className="h-9 p-1" value={d[k]} onChange={(e) => set({ [k]: e.target.value })} data-testid={`luxe-color-${k}`} /></Label>)}
        </div>
        <ColorField label="خلفية عناوين الجدول" value={d.head_bg} auto={d.primary} onChange={(head_bg) => set({ head_bg })} testid="luxe-head-bg" />
        <ColorField label="نص عناوين الجدول" value={d.head_color} auto="#ffffff" onChange={(head_color) => set({ head_color })} testid="luxe-head-color" />
        <ColorField label="خطوط الجدول" value={d.line_color} auto={d.accent} onChange={(line_color) => set({ line_color })} testid="luxe-line-color" />
        <Label className="grid gap-1 text-xs">شكل الخطوط<select className="field" value={d.line} onChange={(e) => set({ line: e.target.value as LuxeDesign["line"] })} data-testid="luxe-line"><option value="solid">متصل</option><option value="dashed">متقطع</option><option value="dotted">منقط</option></select></Label>
        <RangeField label={`حجم كل النصوص (${Math.round(d.scale * 100)}%)`} min={0.6} max={1.6} step={0.05} value={d.scale} onChange={(scale) => set({ scale })} testid="luxe-scale" />
        {([["english", "الإنجليزية بجانب العربية"], ["plumage", "نقش الريش"], ["foot", "اسم العيادة ورقم الصفحة أسفل الجداول"]] as const).map(([k, l]) => <label key={k} className="flex items-center gap-2"><Checkbox checked={d[k]} onCheckedChange={(c: boolean) => set({ [k]: c })} data-testid={`luxe-${k}`} />{l}</label>)}
        <Button variant="ghost" size="sm" onClick={() => { onChange({ ...DEFAULT_LUXE, clinic: d.clinic, logo: d.logo }); onView("cover"); onSel(null); }} data-testid="luxe-reset"><RotateCcw className="size-4" />إرجاع الدفتر كله للتصميم الأصلي</Button>
      </Section>
      <div className={cn("rounded-lg border p-3", big && "-order-2")}>
        <p className="mb-2 text-xs font-semibold text-muted-foreground">{big ? "صفحات الدفتر" : "صفحات الدفتر: اختر صفحة لتعديلها"}</p>
        <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1.5">{([["clinic", "إضافة صفحة العيادة"], ["animal", "إضافة معلومات الحيوان"]] as const).map(([k, l]) => (
          <label key={k} className="flex items-center gap-2"><Checkbox checked={!d.hide.includes(k)} onCheckedChange={(c: boolean) => { set({ hide: c ? d.hide.filter((x) => x !== k) : [...d.hide, k] }); onView(c ? k : "cover"); onSel(null); }} data-testid={`luxe-include-${k}`} />{l}</label>
        ))}</div>
        <div className="grid grid-cols-2 gap-1.5">
          {!big && PAGES.filter(([k]) => !(d.hide as string[]).includes(k)).map(([k, l]) => <button key={k} type="button" className={choice(view === k)} onClick={() => { onView(k); onSel(null); }} data-testid={`luxe-view-${k}`}>{l}</button>)}
          {!big && d.tables.map((t) => <button key={t.id} type="button" className={choice(table === t)} onClick={() => { onView(`t:${t.id}`); onSel(null); }} data-testid={`luxe-view-${t.id}`}>{t.title || "قائمة"}<span className="block text-[11px] font-normal opacity-80">{t.pages} صفحات</span></button>)}
          {d.tables.length < 8 && <button type="button" className={cn(choice(false), "flex items-center gap-1 border-dashed")} data-testid="luxe-table-add"
            onClick={() => { const t: LuxeTable = { id: newId(), title: "قائمة جديدة", title_en: "", source: "blank", fill: true, ltr: true, pages: 1, rows: 5, cols: [{ key: "", label: "التاريخ", label_en: "Date", w: 20 }, { key: "", label: "التفاصيل", label_en: "Details", w: 50 }, { key: "", label: "التوقيع", label_en: "Signature", w: 30 }] }; set({ tables: [...d.tables, t] }); onView(`t:${t.id}`); }}><Plus className="size-4" />قائمة جديدة</button>}
        </div>
      </div>
      <div className={cn("grid", big && "-order-2")}><Section title="ترتيب صفحات الدفتر">
        <ol className="grid gap-1" data-testid="luxe-order">{luxeViews(d).map(([k, l], n, all) => {
          const t = d.tables.find((x) => `t:${x.id}` === k);
          return (
            <li key={k} className={cn("flex items-center gap-2 rounded-md px-1.5 py-1", view === k && "bg-sky-50 dark:bg-sky-950")} data-testid={`luxe-order-${k}`}>
              <span className="tnum w-4 text-center text-xs text-muted-foreground">{n + 1}</span>
              <button type="button" className="min-w-0 flex-1 truncate text-start" onClick={() => { onView(k); onSel(null); }}>{l}{t && <span className="text-xs text-muted-foreground"> ({t.pages} صفحات)</span>}</button>
              <MoveButtons index={n} count={all.length} onMove={(by) => set({ order: luxeMove(d, k, by) })} />
            </li>);
        })}</ol>
        <p className="text-xs text-muted-foreground">الأولى هي وجه الدفتر والأخيرة ظهره.</p>
        {!!d.order?.length && <Button variant="ghost" size="sm" onClick={() => set({ order: [] })} data-testid="luxe-order-reset"><RotateCcw className="size-4" />الترتيب الأصلي</Button>}
      </Section></div>
      <div className={cn("grid", big && "-order-1")}>{table ? <TableEditor key={table.id} d={d} t={table} set={set} onView={onView} onSel={onSel} /> : !view.startsWith("t:") && <PageEditor d={d} k={view as LuxePageKey} sel={sel} onSel={onSel} set={set} clinicLogo={clinic?.logo ?? ""} />}</div>
    </>
  );
}

function TableEditor({ d, t, set, onView, onSel }: { onSel: (id: string | null) => void; d: LuxeDesign; t: LuxeTable; set: (p: Partial<LuxeDesign>) => void; onView: (v: LuxeView) => void }) {
  const edit = (p: Partial<LuxeTable>) => set({ tables: d.tables.map((x) => (x === t ? { ...t, ...p } : x)) });
  const margin = tableMargin(d, t);
  const colors = t.colors ?? {}, paper = colors.page || d.paper;
  const palette: [LuxeTableColor, string, string][] = [["page", "خلفية الصفحة", d.paper], ["text", "الكتابة في الخانات", d.ink], ["head_bg", "خلفية العناوين", d.head_bg || d.primary], ["head_text", "نص العناوين", d.head_color || "#ffffff"], ["head_text_en", "العناوين بالإنجليزي", colors.head_text || d.head_color || "#ffffff"],
    ["line", "الخطوط", d.line_color || d.accent], ["row_bg", "خلفية الصفوف", paper], ["row_alt", "الصفوف المتناوبة", colors.row_bg || paper], ...(t.heading ? [["title", "العنوان فوق الجدول", d.primary] as [LuxeTableColor, string, string]] : [])];
  const setColor = (k: LuxeTableColor, v: string) => { const { [k]: _old, ...rest } = colors; void _old; edit({ colors: v ? { ...rest, [k]: v } : rest }); };
  return (
    <div className="grid gap-3 rounded-lg border p-3" data-testid="luxe-table-editor">
      <div className="flex items-center gap-1"><p className="flex-1 font-semibold">{t.title}</p>
        <Button variant="ghost" size="icon-sm" disabled={d.tables.length === 1} aria-label="حذف القائمة" data-testid="luxe-table-remove" onClick={() => { set({ tables: d.tables.filter((x) => x !== t) }); onView("cover"); }}><Trash2 className="size-4" /></Button></div>
      <TableArt d={d} t={t} edit={edit} onSel={onSel} />
      <Section title={`ألوان ${t.title || "القائمة"}`} open>
        <div className="grid grid-cols-2 gap-2" data-testid="luxe-table-colors">{palette.map(([k, l, a]) => <ColorField key={k} label={l} value={colors[k] ?? ""} auto={a} onChange={(v) => setColor(k, v)} testid={`luxe-tc-${k}`} />)}</div>
        <p className="text-xs text-muted-foreground">لكل خانة شكلها أيضاً: اضغط عليها في المعاينة أو في قسم «الخانات» أدناه.</p>
        <Button variant="ghost" size="sm" onClick={() => edit({ colors: {}, cols: t.cols.map((c) => ({ ...c, bg: "", color: "", st: {} })), st: {} })} data-testid="luxe-tc-reset"><RotateCcw className="size-4" />الألوان الأصلية</Button>
      </Section>
      <Label className="grid gap-1 text-xs">العنوان<Input maxLength={60} value={t.title} onChange={(e) => edit({ title: e.target.value })} data-testid="luxe-table-title" /></Label>
      <Label className="grid gap-1 text-xs">العنوان بالإنجليزي<Input dir="ltr" maxLength={60} value={t.title_en} onChange={(e) => edit({ title_en: e.target.value })} data-testid="luxe-table-title-en" /></Label>
      <label className="flex items-center gap-2"><Checkbox checked={!!t.heading} onCheckedChange={(c: boolean) => edit({ heading: c })} data-testid="luxe-table-heading" />طباعة العنوان فوق الجدول</label>
      <Label className="grid gap-1 text-xs">تُملأ من<select className="field" value={t.source} data-testid="luxe-table-source"
        onChange={(e) => { const source = e.target.value as LuxeTable["source"], keys = SOURCES[source].cols.map((c) => c[0]); edit({ source, cols: t.cols.map((c) => (keys.includes(c.key) ? c : { ...c, key: "" })) }); }}>
        {Object.entries(SOURCES).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}</select></Label>
      {t.source !== "blank" && <label className="flex items-center gap-2"><Checkbox checked={t.fill} onCheckedChange={(c: boolean) => edit({ fill: c })} data-testid="luxe-table-fill" />طباعة السجلات الموجودة</label>}
      <label className="flex items-center gap-2"><Checkbox checked={t.ltr} onCheckedChange={(c: boolean) => edit({ ltr: c })} data-testid="luxe-table-ltr" />الخانات من اليسار إلى اليمين</label>
      <RangeField label={`عدد الصفحات (${t.pages})`} min={1} max={20} value={t.pages} onChange={(pages) => edit({ pages })} testid="luxe-table-pages" />
      <RangeField label={`عدد الصفوف في الصفحة (${t.rows})`} min={1} max={14} value={t.rows} onChange={(rows) => edit({ rows })} testid="luxe-table-rows" />
      <p className="text-xs font-semibold text-muted-foreground">بعد الجدول عن أطراف الصفحة (مم)</p>
      <div className="grid grid-cols-4 gap-1.5">{([[1, "يمين"], [3, "يسار"], [0, "أعلى"], [2, "أسفل"]] as const).map(([n, l]) => (
        <Num key={n} label={l} value={margin[n]} step={0.5} min={0} max={40} onChange={(v) => edit({ margin: margin.map((m, q) => (q === n ? v : m)) })} testid={`luxe-margin-${n}`} />
      ))}</div>
      {t.margin?.length === 4 && <Button variant="ghost" size="sm" onClick={() => edit({ margin: [] })} data-testid="luxe-margin-auto"><RotateCcw className="size-4" />الهوامش الأصلية</Button>}
      <AutoRange label="سماكة الخطوط" value={t.line_w} auto={0.18} min={0} max={1.5} step={0.02} show={fixed} onChange={(line_w) => edit({ line_w })} testid="luxe-table-line-w" />
      <AutoRange label="ارتفاع صف العناوين" value={t.head_pad} auto={0.9} min={0} max={5} step={0.1} show={fixed} onChange={(head_pad) => edit({ head_pad })} testid="luxe-table-head-pad" />
      <AutoRange label="المسافة داخل الخانات" value={t.cell_pad} auto={0.8} min={0} max={5} step={0.1} show={fixed} onChange={(cell_pad) => edit({ cell_pad })} testid="luxe-table-cell-pad" />
      <p className="text-xs font-semibold text-muted-foreground">الخانات: اضغط على خانة لتعديلها</p>
      {t.cols.map((c, i) => (
        <div key={i} className="flex items-center gap-1 rounded-md px-1 hover:bg-muted" data-testid={`luxe-col-${i}`}>
          <button type="button" className="min-w-0 flex-1 truncate py-1 text-start" onClick={() => onSel(`col:${i}:head`)} data-testid={`luxe-col-open-${i}`}>{c.label || "بلا اسم"}</button>
          <MoveButtons index={i} count={t.cols.length} onMove={(by) => edit({ cols: moved(t.cols, i, by) })} />
          <Button variant="ghost" size="icon-sm" disabled={t.cols.length === 1} aria-label="حذف الخانة" onClick={() => edit({ cols: t.cols.filter((_, k) => k !== i) })} data-testid={`luxe-col-remove-${i}`}><Trash2 className="size-4" /></Button>
        </div>
      ))}
      {t.cols.length < 10 && <Button variant="outline" size="sm" onClick={() => { edit({ cols: [...t.cols, { key: "", label: "خانة جديدة", label_en: "", w: 15 }] }); onSel(`col:${t.cols.length}:head`); }} data-testid="luxe-col-add"><Plus className="size-4" />خانة جديدة</Button>}
    </div>
  );
}

/** The clinic's own design behind a list's table. */
function TableArt({ d, t, edit, onSel }: { d: LuxeDesign; t: LuxeTable; edit: (p: Partial<LuxeTable>) => void; onSel: (id: string | null) => void }) {
  const art = t.art;
  const editArt = (p: Partial<LuxeEl>) => art && edit({ art: { ...art, ...p } });
  const uploadArt = async (f: File) => {
    const p = await readPicture(d, f);
    if (!p) return;
    // a portrait design is meant for the page as it is held, so it turns with the page and not with the table
    const rot = d.landscape && p.h > p.w * 1.1 ? 270 : 0;
    edit({ art: art ? { ...art, image: p.src, rot } : el("image", 0, 0, 100, 100, { id: "design", image: p.src, fit: "cover", rot }) }); onSel("design");
  };
  return (
    <div className="grid gap-3 border-b pb-3" data-testid="luxe-table-design">
      <PickImage label={art ? "تغيير التصميم" : "رفع تصميم أو صورة لهذه الصفحات"} onPick={(f) => void uploadArt(f)} testid="luxe-table-art-file" />
      {art ? <>
        <label className="flex items-center gap-2"><Checkbox checked={!!t.bare} onCheckedChange={(c: boolean) => edit({ bare: c })} data-testid="luxe-table-bare" />تصميمي فيه خانات، أخفِ جدول التطبيق</label>
        <Section title="موضع التصميم وحجمه وشفافيته" open><PictureFields e={art} edit={editArt} border={art.bc === "primary" || art.bc === "accent" ? d[art.bc] : art.bc ?? ""} auto={d.accent} /><BoxFields W={d.landscape ? d.page_h : d.page_w} H={d.landscape ? d.page_w : d.page_h} e={art} edit={editArt} /></Section>
        <Button variant="ghost" size="sm" onClick={() => { edit({ art: null, bare: false }); onSel(null); }} data-testid="luxe-table-art-remove"><Trash2 className="size-4" />إزالة التصميم</Button>
      </> : <p className="text-xs text-muted-foreground">يظهر خلف الجدول في كل صفحات هذه القائمة.</p>}
    </div>
  );
}

/** One column: its names, what fills it, its width and the look of its heading and its cells. */
function ColEditor({ d, t, i, face, edit, onSel }: { d: LuxeDesign; t: LuxeTable; i: number; face: ColFace; edit: (p: Partial<LuxeTable>) => void; onSel: (id: string | null) => void }) {
  const c = t.cols[i], src = SOURCES[t.source], K = t.colors ?? {}, sides = t.ltr ? ["يسار", "يمين"] as const : ["يمين", "يسار"] as const;
  const setCol = (p: Partial<LuxeCol>) => edit({ cols: t.cols.map((x, q) => (q === i ? { ...x, ...p } : x)) });
  // the cells' two colours are the column's own
  const style: PartStyle = face === "cell" ? { ...c.st?.cell, color: c.color, bg: c.bg } : c.st?.[face] ?? {};
  const styled = (x: LuxeCol, s: PartStyle): LuxeCol => (face === "cell" ? { ...x, color: s.color ?? "", bg: s.bg ?? "", st: { ...x.st, cell: { ...s, color: "", bg: "" } } } : { ...x, st: { ...x.st, [face]: s } });
  const head = K.head_text || d.head_color || "#ffffff";
  return (
    <div className="grid gap-3" data-testid="luxe-col-editor">
      <div className="grid grid-cols-2 gap-1.5">
        <Label className="grid gap-1 text-xs">اسم الخانة<Input maxLength={40} value={c.label} onChange={(e) => setCol({ label: e.target.value })} data-testid="luxe-col-label" /></Label>
        <Label className="grid gap-1 text-xs">بالإنجليزي<Input dir="ltr" maxLength={40} value={c.label_en} onChange={(e) => setCol({ label_en: e.target.value })} data-testid="luxe-col-label-en" /></Label>
      </div>
      {src.cols.length > 0 && <Label className="grid gap-1 text-xs">تُملأ بـ<select className="field" value={c.key} onChange={(e) => setCol({ key: e.target.value })} data-testid="luxe-col-key"><option value="">فارغة للكتابة</option>{src.cols.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Label>}
      <RangeField label={`عرض الخانة (${c.w})`} min={5} max={60} value={c.w} onChange={(w) => setCol({ w })} testid="luxe-col-width" />
      <PartTabs tabs={[["head", "العنوان"], ...(d.english ? [["en", "الإنجليزي"]] as const : []), ["cell", "ما يُكتب فيها"]] as [ColFace, string][]} value={face} onChange={(f) => onSel(`col:${i}:${f}`)} />
      <StyleFields key={`${i}${face}`} value={style} onChange={(s) => edit({ cols: t.cols.map((x, q) => (q === i ? styled(x, s) : x)) })} color={face === "cell" ? K.text || d.ink : face === "en" ? K.head_text_en || head : head} bg={face === "cell" ? K.row_bg || K.page || d.paper : K.head_bg || d.head_bg || d.primary} bold={face !== "cell"}
        align={face === "en" ? undefined : sides} all={{ label: "طبّق هذا الشكل على كل الخانات", apply: () => edit({ cols: t.cols.map((x) => styled(x, style)) }) }} />
      <div className="flex items-center gap-1 border-t pt-2"><span className="flex-1 text-xs text-muted-foreground">ترتيب الخانة</span>
        <MoveButtons index={i} count={t.cols.length} onMove={(by) => { edit({ cols: moved(t.cols, i, by) }); onSel(`col:${i + by}:${face}`); }} />
        <Button variant="ghost" size="icon-sm" disabled={t.cols.length === 1} aria-label="حذف الخانة" onClick={() => { edit({ cols: t.cols.filter((_, q) => q !== i) }); onSel(PAGE); }} data-testid="luxe-col-delete"><Trash2 className="size-4" /></Button></div>
    </div>
  );
}

/** The title above a list's table, or the line under it. */
function TableLineEditor({ d, t, which, edit, set, onSel }: { d: LuxeDesign; t: LuxeTable; which: "title:ar" | "title:en" | "foot"; edit: (p: Partial<LuxeTable>) => void; set: (p: Partial<LuxeDesign>) => void; onSel: (id: string | null) => void }) {
  const key = which === "foot" ? "foot" : which === "title:ar" ? "title" : "title_en";
  return (
    <div className="grid gap-3">
      {key === "foot" ? <label className="flex items-center gap-2"><Checkbox checked={d.foot} onCheckedChange={(c: boolean) => set({ foot: c })} data-testid="luxe-foot-show" />إظهار اسم العيادة واسم الحيوان ورقم الصفحة</label> : <>
        <label className="flex items-center gap-2"><Checkbox checked={!!t.heading} onCheckedChange={(c: boolean) => edit({ heading: c })} data-testid="luxe-title-show" />إظهار</label>
        <Label className="grid gap-1 text-xs">النص<Input dir="auto" maxLength={60} value={t[key]} onChange={(e) => edit({ [key]: e.target.value })} data-testid="luxe-title-text" /></Label>
        <PartTabs tabs={[["title:ar", "العربي"], ["title:en", "الإنجليزي"]] as const} value={which as "title:ar" | "title:en"} onChange={onSel} />
      </>}
      <StyleFields key={which} value={t.st?.[key]} onChange={(s) => edit({ st: { ...t.st, [key]: s } })} color={key === "foot" ? d.accent : t.colors?.title || (key === "title" ? d.primary : d.accent)} bg={t.colors?.page || d.paper} bold={key !== "foot"} />
    </div>
  );
}

/** Size of an element and its distance from each side of the page, in millimetres. Moving one edge leaves the others in place. */
function BoxFields({ W, H, e, edit }: { W: number; H: number; e: LuxeEl; edit: (p: Partial<LuxeEl>) => void }) {
  const minH = e.kind === "rule" ? 0.2 : 1, right = e.x + e.w, bottom = e.y + e.h;
  const mm = (pct: number, side: number) => Math.round((pct * side) / 10) / 10, pct = (n: number, side: number) => (n / side) * 100;
  const fields: [string, string, number, number, number, (n: number) => Partial<LuxeEl>][] = [
    ["right", "يمين", mm(100 - right, W), 0, mm(98 - e.x, W), (n) => ({ w: Math.max(2, 100 - pct(n, W) - e.x) })],
    ["left", "يسار", mm(e.x, W), 0, mm(right - 2, W), (n) => { const x = Math.min(right - 2, pct(n, W)); return { x, w: right - x }; }],
    ["top", "أعلى", mm(e.y, H), 0, mm(bottom - minH, H), (n) => { const y = Math.min(bottom - minH, pct(n, H)); return { y, h: bottom - y }; }],
    ["bottom", "أسفل", mm(100 - bottom, H), 0, mm(100 - e.y - minH, H), (n) => ({ h: Math.max(minH, 100 - pct(n, H) - e.y) })],
  ];
  return (
    <>
      <p className="text-xs font-semibold text-muted-foreground">الأبعاد (مم)</p>
      <div className="grid grid-cols-2 gap-1.5">
        <Num label="العرض" value={mm(e.w, W)} step={0.5} min={mm(2, W)} max={mm(100 - e.x, W)} onChange={(n) => edit({ w: Math.min(100 - e.x, pct(n, W)) })} testid="luxe-el-w" />
        <Num label="الارتفاع" value={mm(e.h, H)} step={0.5} min={mm(minH, H)} max={mm(100 - e.y, H)} onChange={(n) => edit({ h: Math.min(100 - e.y, pct(n, H)) })} testid="luxe-el-h" />
      </div>
      <p className="text-xs font-semibold text-muted-foreground">بعد الحواف عن أطراف الصفحة (مم)</p>
      <div className="grid grid-cols-4 gap-1.5">{fields.map(([k, l, v, lo, hi, to]) => <Num key={k} label={l} value={v} step={0.5} min={lo} max={Math.max(lo, hi)} onChange={(n) => edit(to(n))} testid={`luxe-el-${k}`} />)}</div>
      <div className="flex gap-1.5">
        <Button variant="outline" size="sm" className="flex-1" onClick={() => edit({ x: 0, y: 0, w: 100, h: 100 })} data-testid="luxe-el-full">ملء الصفحة</Button>
        <Button variant="outline" size="sm" className="flex-1" onClick={() => edit({ x: (100 - e.w) / 2 })} data-testid="luxe-el-center">توسيط بالعرض</Button>
      </div>
    </>
  );
}

const FITS: [NonNullable<LuxeEl["fit"]>, string][] = [["", "تلقائي"], ["contain", "كاملة بلا قص"], ["cover", "تملأ المكان ويُقص الزائد"], ["fill", "تتمدد على المكان"]];
/** Corners, inner margin and border of an element. */
function EdgeFields({ e, edit, border, auto }: { e: LuxeEl; edit: (p: Partial<LuxeEl>) => void; border: string; auto: string }) {
  const pad = e.pad ?? 0, radius = e.radius ?? 0, bw = e.bw ?? 0;
  return (
    <>
      <RangeField label={`استدارة الحواف (${radius * 2}%)`} min={0} max={50} value={radius} onChange={(v) => edit({ radius: v })} testid="luxe-pic-radius" />
      <RangeField label={`مسافة داخل الحواف (${pad})`} min={0} max={20} step={0.5} value={pad} onChange={(v) => edit({ pad: v })} testid="luxe-pic-pad" />
      <RangeField label={`سمك الإطار (${bw})`} min={0} max={5} step={0.1} value={bw} onChange={(v) => edit({ bw: v })} testid="luxe-pic-bw" />
      {bw > 0 && <ColorField label="لون الإطار" value={border} auto={auto} onChange={(bc) => edit({ bc })} testid="luxe-pic-bc" />}
    </>
  );
}

function PictureFields({ e, edit, border, auto }: { e: LuxeEl; edit: (p: Partial<LuxeEl>) => void; border: string; auto: string }) {
  const zoom = e.zoom ?? 1, px = e.px ?? 50, py = e.py ?? 50;
  return (
    <div className="grid gap-3" data-testid="luxe-picture">
      <RangeField label={`الشفافية (${Math.round((e.opacity ?? 1) * 100)}% ظاهر)`} min={0.05} max={1} step={0.05} value={e.opacity ?? 1} onChange={(v) => edit({ opacity: v })} testid="luxe-pic-opacity" />
      <Button variant="outline" size="sm" onClick={() => edit({ rot: (((e.rot ?? 0) + 90) % 360) as LuxeEl["rot"] })} data-testid="luxe-pic-rot"><RotateCw className="size-4" />تدوير الصورة</Button>
      <p className="text-xs font-semibold text-muted-foreground">حواف الصورة وقصّها</p>
      <Label className="grid gap-1 text-xs">ملء المكان<select className="field" value={e.fit ?? ""} onChange={(ev) => edit({ fit: ev.target.value as LuxeEl["fit"] })} data-testid="luxe-pic-fit">{FITS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Label>
      <RangeField label={`التكبير وقص الأطراف (${Math.round(zoom * 100)}%)`} min={1} max={4} step={0.05} value={zoom} onChange={(v) => edit({ zoom: v })} testid="luxe-pic-zoom" />
      {(zoom > 1 || e.fit === "cover" || (e.kind === "photo" && !e.fit)) && <div dir="ltr" className="grid grid-cols-2 gap-2">
        <RangeField label="يسار ↔ يمين" min={0} max={100} value={px} onChange={(v) => edit({ px: v })} testid="luxe-pic-px" />
        <RangeField label="أعلى ↔ أسفل" min={0} max={100} value={py} onChange={(v) => edit({ py: v })} testid="luxe-pic-py" />
      </div>}
      <EdgeFields e={e} edit={edit} border={border} auto={auto} />
    </div>
  );
}

function PageEditor({ d, k, sel, onSel, set, clinicLogo }: { clinicLogo: string; d: LuxeDesign; k: LuxePageKey; sel: string | null; onSel: (id: string | null) => void; set: (p: Partial<LuxeDesign>) => void }) {
  const page = luxePage(d, k);
  const setPage = (p: Partial<LuxePage>) => set({ pages: { ...d.pages, [k]: { ...page, ...p } } });
  const cover = k === "cover" || k === "cover_en";
  const shown = (c: string, auto: string) => (c === "primary" || c === "accent" ? d[c] : c || auto);
  const add = (kind: LuxeEl["kind"]) => {
    const n = el(kind, 20, 40, 60, kind === "rule" ? 0.5 : kind === "text" ? 8 : 25, kind === "text" ? { text: "نص جديد", fs: 6 } : kind === "list" ? { rows: [{ label: "خانة جديدة", label_en: "", value: "", show: true }] } : {});
    setPage({ els: [...page.els, n] }); onSel(n.id);
  };
  // the logo takes the place of whatever drawing the page's emblem shows
  const uploadLogo = async (f?: File) => {
    if (!f) return;
    try { const logo = await stampDataUrl(f); set({ logo, pages: { ...d.pages, [k]: { ...page, els: page.els.map((x) => (x.id === "emblem" ? { ...x, art: "logo", show: true } : x)) } } }); } catch { toast.error("تعذرت قراءة الصورة"); }
  };
  // a ready design takes the whole page: the other elements are hidden, and can be shown again over it
  const whole = page.els.find((x) => x.id === "design");
  const uploadDesign = async (f: File) => {
    const p = await readPicture(d, f);
    if (!p) return;
    setPage(whole ? { bg: p.edge, els: page.els.map((x) => (x === whole ? { ...x, image: p.src, show: true } : x)) }
      : { bg: p.edge, els: [el("image", 0, 0, 100, 100, { id: "design", image: p.src, fit: "cover" }), ...page.els.map((x) => ({ ...x, show: false }))] });
    onSel("design");
  };
  const addPicture = async (f: File) => {
    const p = await readPicture(d, f);
    if (!p) return;
    const h = Math.min(60, (50 * d.page_w * p.h) / (p.w * d.page_h)), n = el("image", 25, (100 - h) / 2, 50, h, { image: p.src });
    setPage({ els: [...page.els, n] }); onSel(n.id);
  };
  return (
    <div className="grid gap-3 rounded-lg border p-3" data-testid="luxe-page-editor">
      {k === "clinic" && <div className="grid gap-2 border-b pb-3">
        <p className="text-xs font-semibold text-muted-foreground">شعار العيادة</p>
        <div className="flex items-center gap-2">
          {(d.logo || clinicLogo) && <img src={d.logo || clinicLogo} alt="شعار العيادة" className="size-14 shrink-0 rounded-lg border object-contain" data-testid="luxe-logo-preview" />}
          <label className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed p-2 hover:bg-muted"><Upload className="size-4" />{d.logo || clinicLogo ? "تغيير الشعار" : "رفع شعار العيادة"}
            <input type="file" accept="image/*" className="hidden" onChange={(ev) => { void uploadLogo(ev.target.files?.[0]); ev.target.value = ""; }} data-testid="luxe-logo-file" /></label>
        </div>
        <p className="text-xs text-muted-foreground">{d.logo ? "هذا الشعار خاص بالدفتر." : clinicLogo ? "مأخوذ تلقائياً من صورة العيادة." : "لا توجد صورة في بيانات العيادة. ارفع الشعار هنا."}</p>
        {d.logo && <Button variant="ghost" size="sm" onClick={() => set({ logo: "" })} data-testid="luxe-logo-auto"><RotateCcw className="size-4" />{clinicLogo ? "الرجوع إلى صورة العيادة" : "إزالة الشعار"}</Button>}
      </div>}
      <div className="grid gap-1.5 border-b pb-3">
        <div className="grid grid-cols-2 gap-1.5">
          <PickImage label={whole ? "تغيير التصميم" : "رفع تصميم للصفحة كاملة"} onPick={(f) => void uploadDesign(f)} testid="luxe-design-file" />
          {page.els.length < 30 && <PickImage label="إضافة صورة فوق الصفحة" icon={<ImagePlus className="size-4 shrink-0" />} onPick={(f) => void addPicture(f)} testid="luxe-picture-file" />}
        </div>
        {whole ? <>
          <p className="text-xs text-muted-foreground">العناصر الأصلية مخفية. فعّل ما تريد إظهاره فوق تصميمك من القائمة أدناه.</p>
          <Button variant="ghost" size="sm" onClick={() => { setPage({ bg: DEFAULT_PAGES[k].bg, els: page.els.filter((x) => x !== whole).map((x) => ({ ...x, show: true })) }); onSel(null); }} data-testid="luxe-design-remove"><Trash2 className="size-4" />إزالة التصميم وإظهار العناصر</Button>
        </> : <p className="text-xs text-muted-foreground">صورة PNG أو JPG. مقاس الصفحة {d.page_w} × {d.page_h} مم.</p>}
      </div>
      <ColorField label="لون هذه الصفحة" value={shown(page.bg, "")} auto={cover ? d.primary : d.paper} onChange={(bg) => setPage({ bg })} testid="luxe-page-bg" />
      <p className="text-xs font-semibold text-muted-foreground">عناصر الصفحة</p>
      <div className="grid gap-1">{page.els.map((x) => (
        <div key={x.id} className={cn("flex items-center gap-2 rounded-md px-1.5 py-1", sel === x.id && "bg-sky-50 dark:bg-sky-950")}>
          <Checkbox checked={x.show} aria-label="إظهار العنصر" onCheckedChange={(c: boolean) => setPage({ els: page.els.map((y) => (y === x ? { ...x, show: c } : y)) })} data-testid={`luxe-el-toggle-${x.id}`} />
          <button type="button" className="min-w-0 flex-1 truncate text-start" onClick={() => onSel(x.id)} data-testid={`luxe-el-select-${x.id}`}>{elementName(x)}</button>
        </div>
      ))}</div>
      {page.els.length < 30 && <select className="field" value="" aria-label="إضافة عنصر" onChange={(ev) => ev.target.value && add(ev.target.value as LuxeEl["kind"])} data-testid="luxe-el-add"><option value="">+ إضافة عنصر</option>{Object.entries(KINDS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}
      <p className="text-xs text-muted-foreground">اختر عنصراً، أو اضغط عليه في المعاينة، لتغيير نصه ولونه وحجمه ومكانه.</p>
      <Button variant="ghost" size="sm" onClick={() => { const { [k]: _drop, ...rest } = d.pages; void _drop; set({ pages: rest }); onSel(null); }} data-testid="luxe-page-reset"><RotateCcw className="size-4" />إرجاع هذه الصفحة للأصل</Button>
    </div>
  );
}

/** One element of a page: its wording, look, place and size. */
function ElementEditor({ d, k, e, onSel, set }: { d: LuxeDesign; k: LuxePageKey; e: LuxeEl; onSel: (id: string | null) => void; set: (p: Partial<LuxeDesign>) => void }) {
  const page = luxePage(d, k);
  const setPage = (p: Partial<LuxePage>) => set({ pages: { ...d.pages, [k]: { ...page, ...p } } });
  const edit = (p: Partial<LuxeEl>) => setPage({ els: page.els.map((x) => (x === e ? { ...x, ...p } : x)) });
  const pet = e.kind === "emblem" && (e.art === "cat" || e.art === "dog"), cover = k === "cover" || k === "cover_en";
  const shown = (c: string, auto: string) => (c === "primary" || c === "accent" ? d[c] : c || auto);
  const upload = async (f: File) => { const p = await readPicture(d, f); if (p) edit({ image: p.src }); };
  return (
    <div className="grid gap-3" data-testid="luxe-el-editor">
      <div className="flex items-center gap-1"><span className="flex-1 text-xs text-muted-foreground">الترتيب والنسخ والحذف</span>
        <MoveButtons index={page.els.indexOf(e)} count={page.els.length} onMove={(by) => setPage({ els: moved(page.els, page.els.indexOf(e), by) })} />
        <Button variant="ghost" size="icon-sm" aria-label="نسخ" disabled={page.els.length >= 30} onClick={() => { const n = { ...e, id: newId(), y: Math.min(100 - e.h, e.y + 4) }; setPage({ els: [...page.els, n] }); onSel(n.id); }}><Copy className="size-4" /></Button>
        <Button variant="ghost" size="icon-sm" aria-label="حذف" onClick={() => { setPage({ els: page.els.filter((x) => x !== e) }); onSel(PAGE); }} data-testid="luxe-el-remove"><Trash2 className="size-4" /></Button></div>
      {e.kind === "text" && <>
        <Label className="grid gap-1 text-xs">النص<Textarea dir="auto" maxLength={400} value={e.text} onChange={(ev) => edit({ text: ev.target.value })} data-testid="luxe-el-text" /></Label>
        <select className="field" value="" aria-label="إدراج معلومة" onChange={(ev) => ev.target.value && edit({ text: `${e.text}${ev.target.value}`.slice(0, 400) })}><option value="">إدراج معلومة تلقائية…</option>{VALUES.slice(1).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <div className="flex gap-1">{([["start", k === "cover_en" ? "يسار" : "يمين"], ["center", "وسط"], ["end", k === "cover_en" ? "يمين" : "يسار"]] as const).map(([v, l]) => <button key={v} type="button" onClick={() => edit({ align: v })} className={cn(choice(e.align === v), "flex-1 text-center text-xs")} data-testid={`luxe-el-align-${v}`}>{l}</button>)}</div>
      </>}
      {(e.kind === "text" || e.kind === "list") && <>
        <Label className="grid gap-1 text-xs">الخط<select className="field" value={e.font} onChange={(ev) => edit({ font: ev.target.value as LuxeEl["font"] })} data-testid="luxe-el-font">{Object.entries(FONT_NAMES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Label>
        <RangeField label={`حجم الخط (${e.fs.toFixed(1)})`} min={1.5} max={20} step={0.1} value={e.fs} onChange={(fs) => edit({ fs })} testid="luxe-el-fs" />
        <label className="flex items-center gap-2"><Checkbox checked={e.bold} onCheckedChange={(c: boolean) => edit({ bold: c })} data-testid="luxe-el-bold" />خط عريض</label>
        <AutoRange label="بين الأسطر" value={e.lh} auto={e.kind === "list" ? 1.35 : 1.25} min={0.8} max={3} step={0.05} show={fixed} onChange={(lh) => edit({ lh })} testid="luxe-el-lh" />
        <AutoRange label="بين الحروف الإنجليزية والأرقام" value={e.ls} auto={0} min={-0.1} max={1} step={0.01} show={fixed} onChange={(ls) => edit({ ls })} testid="luxe-el-ls" />
        <AutoRange label="بين الكلمات" value={e.ws} auto={0} min={-0.2} max={3} step={0.05} show={fixed} onChange={(ws) => edit({ ws })} testid="luxe-el-ws" />
      </>}
      {(e.kind === "list" || e.kind === "box") && <AutoRange label="سماكة الخطوط" value={e.lw} auto={e.kind === "box" ? 0.4 : 0.25} min={0} max={3} step={0.05} show={fixed} onChange={(lw) => edit({ lw })} testid="luxe-el-lw" />}
      {e.kind === "emblem" && <Label className="grid gap-1 text-xs">الرسم<select className="field" value={e.art} onChange={(ev) => edit({ art: ev.target.value as LuxeEl["art"] })} data-testid="luxe-el-art"><option value="">تلقائي</option><option value="cat">قطة تشكيلية</option><option value="dog">كلب تشكيلي</option><option value="falcon">صقر</option><option value="paw">أثر قدم</option><option value="logo">شعار العيادة المرفوع</option></select></Label>}
      {pet && <div className="grid gap-1 text-xs">ألوان الرسم
        <div className="flex gap-1">{PET_PALETTE.map((c, n) => <Input key={n} type="color" className="h-9 flex-1 p-1" value={e.palette[n] || c} aria-label={`لون الرسم ${n + 1}`} data-testid={`luxe-pet-color-${n}`} onChange={(ev) => edit({ palette: PET_PALETTE.map((x, q) => (q === n ? ev.target.value : e.palette[q] || x)) })} />)}</div>
        {e.palette.length > 0 && <Button variant="ghost" size="sm" onClick={() => edit({ palette: [] })}><RotateCcw className="size-4" />الألوان الأصلية</Button>}
      </div>}
      {e.kind === "image" && <PickImage label={e.image ? "تغيير الصورة" : "رفع صورة"} onPick={(f) => void upload(f)} testid="luxe-el-image" />}
      {e.kind === "list" && <>
        <div className="flex gap-1">{[1, 2].map((n) => <button key={n} type="button" onClick={() => edit({ cols: n })} className={cn(choice(e.cols === n), "flex-1 text-center text-xs")} data-testid={`luxe-list-cols-${n}`}>{n === 1 ? "عمود واحد" : "عمودان"}</button>)}</div>
        {e.cols > 1 && <AutoRange label="بين العمودين" value={e.gap} auto={6} min={0} max={40} step={0.5} show={fixed} onChange={(gap) => edit({ gap })} testid="luxe-el-gap" />}
        <p className="text-xs font-semibold text-muted-foreground">الخانات: اضغط على خانة لتعديلها</p>
        {e.rows.map((r, n) => (
          <div key={n} className="flex items-center gap-1 rounded-md px-1 hover:bg-muted" data-testid={`luxe-row-${n}`}><Checkbox checked={r.show} aria-label="إظهار" onCheckedChange={(c: boolean) => edit({ rows: e.rows.map((x, q) => (q === n ? { ...x, show: c } : x)) })} data-testid={`luxe-row-show-${n}`} />
            <button type="button" className="min-w-0 flex-1 truncate py-1 text-start" onClick={() => onSel(`${e.id}/row:${n}:label`)} data-testid={`luxe-row-open-${n}`}>{r.label || "بلا اسم"}</button>
            <MoveButtons index={n} count={e.rows.length} onMove={(by) => edit({ rows: moved(e.rows, n, by) })} />
            <Button variant="ghost" size="icon-sm" aria-label="حذف الخانة" onClick={() => edit({ rows: e.rows.filter((_, q) => q !== n) })} data-testid={`luxe-row-remove-${n}`}><Trash2 className="size-4" /></Button></div>
        ))}
        {e.rows.length < 16 && <Button variant="outline" size="sm" onClick={() => { edit({ rows: [...e.rows, { label: "خانة جديدة", label_en: "", value: "", show: true }] }); onSel(`${e.id}/row:${e.rows.length}:label`); }} data-testid="luxe-row-add"><Plus className="size-4" />خانة جديدة</Button>}
      </>}
      {!pet && !["image", "photo", "qr"].includes(e.kind) && <ColorField label="اللون" value={shown(e.color, "")} auto={cover || !["text", "list"].includes(e.kind) ? d.accent : d.ink} onChange={(color) => edit({ color })} testid="luxe-el-color" />}
      <ColorField label="الخلفية" value={shown(e.bg, "")} auto="#ffffff" onChange={(bg) => edit({ bg })} testid="luxe-el-bg" />
      {isPicture(e) ? <PictureFields e={e} edit={edit} border={shown(e.bc ?? "", "")} auto={d.accent} /> : <EdgeFields e={e} edit={edit} border={shown(e.bc ?? "", "")} auto={d.accent} />}
      <BoxFields W={d.page_w} H={d.page_h} e={e} edit={edit} />
    </div>
  );
}

/** One line of a list: its names, what it prints and the look of each. */
function RowEditor({ d, k, e, n, face, set, onSel }: { d: LuxeDesign; k: LuxePageKey; e: LuxeEl; n: number; face: RowFace; set: (p: Partial<LuxeDesign>) => void; onSel: (id: string | null) => void }) {
  const page = luxePage(d, k), r = e.rows[n], known = VALUES.some(([v]) => v === r.value), style = r.st?.[face] ?? {};
  const setRows = (rows: LuxeRow[]) => set({ pages: { ...d.pages, [k]: { ...page, els: page.els.map((x) => (x === e ? { ...x, rows } : x)) } } });
  const setRow = (p: Partial<LuxeRow>) => setRows(e.rows.map((x, q) => (q === n ? { ...x, ...p } : x)));
  return (
    <div className="grid gap-3" data-testid="luxe-row-editor">
      <label className="flex items-center gap-2"><Checkbox checked={r.show} onCheckedChange={(c: boolean) => setRow({ show: c })} data-testid="luxe-row-show" />إظهار</label>
      <div className="grid grid-cols-2 gap-1.5">
        <Label className="grid gap-1 text-xs">اسم الخانة<Input maxLength={60} value={r.label} onChange={(ev) => setRow({ label: ev.target.value })} data-testid="luxe-row-label" /></Label>
        <Label className="grid gap-1 text-xs">بالإنجليزي<Input dir="ltr" maxLength={60} value={r.label_en} onChange={(ev) => setRow({ label_en: ev.target.value })} data-testid="luxe-row-label-en" /></Label>
      </div>
      <Label className="grid gap-1 text-xs">ما يُطبع فيها<select className="field" value={known ? r.value : "own"} onChange={(ev) => setRow({ value: ev.target.value === "own" ? "نص" : ev.target.value })} data-testid="luxe-row-value">{VALUES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}<option value="own">نص أكتبه</option></select></Label>
      {!known && <Input dir="auto" maxLength={200} value={r.value} aria-label="النص" onChange={(ev) => setRow({ value: ev.target.value })} data-testid="luxe-row-own" />}
      <PartTabs tabs={[["label", "شكل الاسم"], ...(d.english ? [["en", "الإنجليزي"]] as const : []), ["value", "شكل المعلومة"]] as [RowFace, string][]} value={face} onChange={(f) => onSel(`${e.id}/row:${n}:${f}`)} />
      <StyleFields key={`${n}${face}`} value={style} onChange={(s) => setRow({ st: { ...r.st, [face]: s } })} color={face === "value" ? (e.color === "primary" || e.color === "accent" ? d[e.color] : e.color || d.ink) : d.accent} bg={d.paper} bold={face === "en" || e.bold}
        align={face === "value" ? ["يمين", "يسار"] : undefined} all={{ label: "طبّق هذا الشكل على كل الخانات", apply: () => setRows(e.rows.map((x) => ({ ...x, st: { ...x.st, [face]: style } }))) }} />
      <div className="flex items-center gap-1 border-t pt-2"><span className="flex-1 text-xs text-muted-foreground">ترتيب الخانة</span>
        <MoveButtons index={n} count={e.rows.length} onMove={(by) => { setRows(moved(e.rows, n, by)); onSel(`${e.id}/row:${n + by}:${face}`); }} />
        <Button variant="ghost" size="icon-sm" aria-label="حذف الخانة" onClick={() => { setRows(e.rows.filter((_, q) => q !== n)); onSel(e.id); }} data-testid="luxe-row-delete"><Trash2 className="size-4" /></Button></div>
    </div>
  );
}

/** Pages in reading order, for stepping through the booklet. */
export function luxeViews(design?: LuxeDesign | null): [LuxeView, string][] {
  const d = luxeOf(design), name = (k: LuxePageKey): [LuxeView, string] => [k, PAGES.find((p) => p[0] === k)![1]];
  return luxeOrder(d).map((k): [LuxeView, string] => { const t = d.tables.find((x) => `t:${x.id}` === k); return t ? [`t:${t.id}`, t.title || "قائمة"] : name(k as LuxePageKey); });
}

/** The page being designed; `zoom` makes it fill the space it is given (1 = the whole page shows). */
export function LuxePreview({ zoom, design, data, view, sel, onSel, onChange }: { design?: LuxeDesign | null; data: (d: LuxeDesign) => LuxeData; view: LuxeView; zoom?: number; sel: string | null; onSel: (id: string) => void; onChange: (f: (d: LuxeDesign) => LuxeDesign) => void }) {
  const d = luxeOf(design), values = data(d);
  const t = view.startsWith("t:") ? d.tables.find((x) => `t:${x.id}` === view) : undefined;
  const k = view as LuxePageKey;
  const wide = !!t && d.landscape, ratio = wide ? d.page_h / d.page_w : d.page_w / d.page_h;
  const fill = zoom ? { width: `calc(min(100cqw, 100cqh * ${ratio}) * ${zoom})` } : undefined;
  if (t) {
    const no = luxePages(d).findIndex((p) => p.kind === "table" && p.table.id === t.id) + 1;
    return <div style={fill} className={cn("mx-auto shadow-lg", !zoom && (wide ? "max-w-[760px]" : "w-[30vh] max-w-[460px] xl:w-auto"))}><LuxeTablePage design={d} table={t} n={0} no={no} data={values} upright style={{ width: "100%", aspectRatio: d.landscape ? `${d.page_h} / ${d.page_w}` : `${d.page_w} / ${d.page_h}` }}
      editor={{ selected: sel, onSelect: onSel, onChange: (_id, p) => onChange((x) => ({ ...x, tables: x.tables.map((q) => (q.id === t.id && q.art ? { ...q, art: { ...q.art, ...p } } : q)) })) }} /></div>;
  }
  if (view.startsWith("t:")) return null;
  return (
    <div style={fill} className={cn("mx-auto shadow-lg", !zoom && "w-[30vh] max-w-[460px] xl:w-auto")}>
      <LuxeFreePage design={d} k={k} data={values} style={{ width: "100%", aspectRatio: `${d.page_w} / ${d.page_h}` }}
        editor={{ selected: sel, onSelect: onSel, onChange: (id, p) => onChange((x) => { const page = luxePage(x, k); return { ...x, pages: { ...x.pages, [k]: { ...page, els: page.els.map((q) => (q.id === id ? { ...q, ...p } : q)) } } }; }) }} />
    </div>
  );
}
