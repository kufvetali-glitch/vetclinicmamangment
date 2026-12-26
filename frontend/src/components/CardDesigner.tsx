// Settings → كارت اللقاح (booklet, ID, card, QR page): template, colours, texts and fields, then every element: place, size, colours, alignment, wording.
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { Maximize2, Move, RotateCcw, Save, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AutoRange, ColorField, FieldList, FontField, RangeField } from "@/components/DesignFields";
import { PublicPageEditor, PublicPagePreview } from "@/components/PublicPageDesigner";
import { LuxeEditorPanel, LuxePreview, luxeViews, type LuxeView } from "@/components/LuxeDesigner";
import { DesignStudio } from "@/components/DesignStudio";
import { CardPartEditor, CardPartList, cardPartName } from "@/components/CardParts";
import { Inspector } from "@/components/PartFields";
import { BlankBookletButton } from "@/components/BlankPrint";
import { Panel } from "@/components/kit";
import { ANIMAL_FIELDS, OTHER_FIELDS, PAGE_DIM, BLOCK_COLORS, BLOCKS, autoColors, qrReadable, CARD_SIZES, isIdCard, TEMPLATES, VAX_COLS, VaccineCardView, designOf, layoutFor, themeKey, themed, type BlockKey, type CardSize, type LayoutKey } from "@/components/VaccineCard";
import { apiPut, errorText } from "@/lib/api";
import { cardData, sampleCard } from "@/lib/card";
import { luxeData, luxeOf } from "@/lib/luxe";
import { stampDataUrl } from "@/lib/format";
import { useData } from "@/lib/hooks";
import { queryClient } from "@/lib/queryClient";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import type { CardBlock, CardColor, CardTheme, Clinic, LuxeDesign, Rec, VaccineCardDesign } from "@/lib/types";

const FACES = { idfront: "وجه الهوية", idback: "ظهر الهوية" } as const;
/** Every colour of the card, by the part it paints. */
const COLOR_GROUPS: [string, [CardColor, string][]][] = [
  ["النصوص والإطار", [["text", "كل النصوص"], ["label", "أسماء الحقول"], ["name", "اسم الحيوان"], ["title", "العنوان"], ["frame", "إطار الصفحة"]]],
  ["رأس العيادة", [["header_bg", "الخلفية"], ["header_text", "النص"], ["header_line", "الخط تحته"]]],
  ["جدول اللقاحات", [["head_bg", "خلفية العناوين"], ["head_text", "نص العناوين"], ["row_text", "نص الصفوف"], ["row_bg", "خلفية الصفوف"], ["row_alt", "الصفوف المتناوبة"], ["line", "الخطوط"]]],
  ["الجرعة القادمة", [["next_bg", "الخلفية"], ["next_text", "النص"], ["next_line", "الإطار"]]],
  ["التذييل والتوقيع", [["footer_bg", "الخلفية"], ["footer_text", "النص"], ["footer_line", "الخط فوقه"]]],
  ["الباركود ومكان الصورة", [["qr", "الباركود"], ["qr_text", "النص تحت الباركود"], ["photo_bg", "خلفية مكان الصورة"], ["photo_icon", "رسم مكان الصورة"]]],
];
/** Elements whose wording the clinic can replace, and what the text box is called. */
const WORDING: Partial<Record<BlockKey, string>> = {
  header: "اسم العيادة على هذه الصفحة", title: "العنوان على هذه الصفحة", qr: "النص تحت الباركود", owner: "كلمة «المربي»", next: "كلمة «الجرعة القادمة»", footer: "التذييل على هذه الصفحة",
  text1: "النص", text2: "النص", text3: "النص",
};
/** The other text size inside an element: what it is called and the usual multiple. */
const SECOND: Partial<Record<BlockKey, [string, number]>> = { header: ["حجم سطر العنوان والهاتف", 0.75], animal: ["حجم اسم الحيوان", 1.6], footer: ["حجم أسماء الأرقام", 0.65] };
/** What the space between an element's parts separates, and its usual size in em. */
const GAPS: Partial<Record<BlockKey, [string, number]>> = { header: ["بين الشعار والنص", 0.5], animal: ["بين أسطر البيانات", 0], qr: ["بين الباركود والنص", 0.5], owner: ["بين الكلمة والاسم", 0], next: ["بين الكلمة والتاريخ", 0.5], footer: ["بين الأرقام", 1], vaccines: ["ارتفاع الصفوف", 0.25] };
/** Colours of an element beside its text and background. */
const MORE_COLORS: Partial<Record<BlockKey, [CardColor, string][]>> = {
  header: [["header_line", "الخط تحته"]], animal: [["name", "اسم الحيوان"], ["label", "أسماء الحقول"]], owner: [["label", "أسماء الحقول"]], qr: [["qr", "الباركود"], ["frame", "الإطار"]], photo: [["photo_bg", "خلفية مكان الصورة"], ["photo_icon", "رسم مكان الصورة"]],
  vaccines: [["head_bg", "خلفية العناوين"], ["head_text", "نص العناوين"], ["row_alt", "الصفوف المتناوبة"], ["line", "الخطوط"]], next: [["next_line", "الإطار"]], footer: [["footer_line", "الخط فوقه"]],
};
const pct = (n: number) => `${Math.round(n * 100)}%`;
const fixed = (n: number) => n.toFixed(2).replace(/\.?0+$/, "");
const ALIGNABLE: BlockKey[] = ["header", "title", "owner", "next", "footer", "text1", "text2", "text3"];
// on phones a portrait page is sized to fit whole above the controls
const PREVIEW_W: Record<LayoutKey, string> = { idfront: "max-w-[600px]", idback: "max-w-[600px]", a4: "w-[30vh] xl:w-auto max-w-[520px]", a5: "w-[30vh] xl:w-auto max-w-[520px]", a3: "w-[30vh] xl:w-auto max-w-[520px]", a6: "max-w-[760px]" };

export default function CardDesigner() {
  const { me, offline } = useSession();
  const d = useData();
  const [design, setDesign] = useState<VaccineCardDesign>(() => designOf(me.clinic?.vaccine_card));
  const [size, setSize] = useState<LayoutKey>("idfront");
  const [mode, setMode] = useState<"card" | "public" | "luxe">("luxe"); // the one-page/booklet/ID blocks, the page behind the QR, or the bilingual booklet
  const pub = mode === "public", luxe = mode === "luxe", card = mode === "card";
  const [luxeView, setLuxeView] = useState<LuxeView>("cover");
  const [luxeSel, setLuxeSel] = useState<string | null>(null);
  const [at, setSel] = useState<string | null>(null); // an element, or "element/part"
  const sel = (at?.split("/")[0] ?? null) as BlockKey | null, part = at?.split("/")[1];
  // the full-page designer is part of the address, so the phone's back button closes it and keeps the edits
  const [params, setParams] = useSearchParams(), navigate = useNavigate();
  const [opened, setOpened] = useState(false);
  const studio = !pub && params.get("design") === "full";
  const openStudio = () => { setOpened(true); setParams({ tab: "card", design: "full" }); };
  const closeStudio = () => { if (opened) navigate(-1); else setParams({ tab: "card" }, { replace: true }); };
  const [dirty, setDirty] = useState(false);
  const sample = useMemo(() => {
    const a = d.animals.find((x) => d.vaccinations.some((v) => v.animal_id === x.id));
    return a ? cardData(a, d.owners, d.vaccinations, me.clinic, `${window.location.origin}/p/sample`) : sampleCard(me.clinic);
  }, [d.animals, d.owners, d.vaccinations, me.clinic]);
  const luxeSample = (x: LuxeDesign) => {
    const a = d.animals.find((q) => q.id === sample.animal.id);
    return a ? luxeData(x, me.clinic, a, { ...d, qrUrl: sample.qrUrl }) : luxeData(x, me.clinic, { ...sample.animal, id: "sample" } as Rec, { owners: [], visits: [], vaccinations: sample.vaccines.map((v) => ({ ...v, animal_id: "sample" })) as unknown as Rec[], qrUrl: sample.qrUrl });
  };
  const save = useMutation({
    mutationFn: (x: VaccineCardDesign) => apiPut<Clinic>("/clinic/vaccine-card", x as never),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["me"] }); setDirty(false); toast.success("تم حفظ التصميم"); },
    onError: (e) => toast.error(errorText(e)),
  });
  const set = (p: Partial<VaccineCardDesign>) => { setDesign((s) => ({ ...s, ...p })); setDirty(true); };
  const L = layoutFor(design, size);
  // the ID keeps its own colours and fields; the one-page card holds the shared ones
  const own = themeKey(size);
  const look = themed(design, own);
  const setLook = (p: CardTheme) => (own ? set({ themes: { ...design.themes, [own]: { ...design.themes[own], ...p } } }) : set(p as Partial<VaccineCardDesign>));
  const colors = look.colors ?? {}, auto = autoColors(look, size);
  const setColor = (k: CardColor, v: string) => {
    const { [k]: _old, ...rest } = colors; void _old;
    setLook({ colors: v ? { ...rest, [k]: v } : rest });
    // a colour given to the element alone on this page would hide this choice
    const at = BLOCK_COLORS[k];
    if (at && L[at[0]][at[1]]) setBlock(at[0], { ...L[at[0]], [at[1]]: "" });
  };
  const resetColors = () => {
    setLook({ colors: {} });
    for (const at of Object.values(BLOCK_COLORS)) setDesign((x) => { const l = layoutFor(x, size); return l[at[0]][at[1]] ? { ...x, layouts: { ...x.layouts, [size]: { ...l, [at[0]]: { ...l[at[0]], [at[1]]: "" } } } } : x; });
  };
  const colorOf = (k: CardColor) => { const at = BLOCK_COLORS[k]; return (at && L[at[0]][at[1]]) || colors[k] || ""; };
  const id = size === "idfront" || size === "idback";
  const pick = (k: LayoutKey) => { setSize(k); setSel(null); setMode("card"); };
  const choice = (on: boolean) => cn("rounded-lg border px-2 py-1.5 text-start transition-colors", on ? "border-primary bg-primary font-semibold text-primary-foreground" : "hover:bg-muted");
  const hint = (on: boolean) => cn("block text-[11px] font-normal", on ? "opacity-85" : "text-muted-foreground");
  const setBlock = (k: BlockKey, blk: CardBlock) => { setDesign((s) => ({ ...s, layouts: { ...s.layouts, [size]: { ...layoutFor(s, size), [k]: blk } } })); setDirty(true); };
  const edit = (p: Partial<CardBlock>) => sel && setBlock(sel, { ...L[sel], ...p });
  const place = (k: "x" | "y" | "w" | "h", v: number) => {
    if (!sel || Number.isNaN(v)) return;
    const c = L[sel], fit = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
    edit({ [k]: k === "x" ? fit(v, 0, 100 - c.w) : k === "y" ? fit(v, 0, 100 - c.h) : k === "w" ? fit(v, 4, 100 - c.x) : fit(v, 3, 100 - c.y) });
  };
  const uploadStamp = async (f?: File) => {
    if (!f) return;
    try { set({ stamp: await stampDataUrl(f) }); setBlock("stamp", { ...L.stamp, show: true }); } catch { toast.error("تعذرت قراءة الصورة"); }
  };
  // anything lying on the QR may stop phones from reading it
  const qrCovered = L.qr.show && (Object.keys(L) as BlockKey[]).filter((k) => k !== "qr" && L[k].show && (k === "stamp" || k.startsWith("text") || L[k].bg)
    && L[k].x < L.qr.x + L.qr.w && L.qr.x < L[k].x + L[k].w && L[k].y < L.qr.y + L.qr.h && L.qr.y < L[k].y + L[k].h).map((k) => BLOCKS[k]).join("، ");
  // text that no longer fits its element is cut off in print
  const preview = useRef<HTMLDivElement>(null), [cut, setCut] = useState("");
  useEffect(() => {
    const over = [...(preview.current?.querySelectorAll<HTMLElement>("[data-testid^=card-preview-block-]") ?? [])].filter((e) => e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2)
      .map((e) => BLOCKS[e.dataset.testid!.replace("card-preview-block-", "") as BlockKey]).join("، ");
    setCut(over);
  }, [design, size, mode, sample, studio]);
  const resetLayout = () => { const { [size]: _drop, ...rest } = design.layouts; void _drop; set({ layouts: rest }); setSel(null); };

  const fieldProps = { hidden: look.hidden_fields, labels: look.labels, onHidden: (hidden_fields: string[]) => setLook({ hidden_fields }), onLabels: (labels: Record<string, string>) => setLook({ labels }) };

  const luxePanel = <LuxeEditorPanel big={studio} value={design.luxe} clinic={me.clinic} view={luxeView} onView={setLuxeView} sel={luxeSel} onSel={setLuxeSel} onChange={(x) => set({ luxe: x })} />;
  const luxePreview = (zoom?: number) => <LuxePreview zoom={zoom} design={design.luxe} data={luxeSample} view={luxeView} sel={luxeSel} onSel={setLuxeSel}
    onChange={(f) => { setDesign((s) => ({ ...s, luxe: f(luxeOf(s.luxe)) })); setDirty(true); }} />;
  const usual: Partial<Record<BlockKey, string>> = { header: sample.clinic.name, title: id ? design.id_title : design.title, footer: design.footer, owner: "المربي", next: "الجرعة القادمة" };
  const cardWarnings = card && <>
          {cut && <p className="mt-2 text-xs font-medium text-destructive" data-testid="card-cut">{cut}: المحتوى أكبر من المكان وسيُقص عند الطباعة. كبّر العنصر أو صغّر الخط أو التباعد.</p>}
          {qrCovered && <p className="mt-2 text-xs font-medium text-destructive" data-testid="card-qr-covered">{qrCovered}: فوق الباركود. أبعده حتى تستطيع الهواتف قراءته.</p>}
  </>;
  const cardView = <VaccineCardView design={design} size={size} data={sample} style={{ width: "100%" }} testid="card-preview" editor={{ selected: at, onSelect: setSel, onChange: setBlock }} />;
  const cardGeneral = <>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-muted-foreground">{id ? "الجهة" : "حجم الطباعة"}</p>
            <div className="grid grid-cols-2 gap-1.5">
              {id ? (Object.keys(FACES) as (keyof typeof FACES)[]).map((k) => (
                <button key={k} type="button" onClick={() => pick(k)} data-testid={`card-size-${k}`} className={choice(size === k)}>{FACES[k]}</button>
              )) : (Object.keys(CARD_SIZES) as CardSize[]).filter((k): k is Exclude<CardSize, "card" | "cardA4"> => !isIdCard(k)).map((k) => (
                <button key={k} type="button" onClick={() => pick(k)} data-testid={`card-size-${k}`} className={choice(size === k)}>{CARD_SIZES[k].label}<span className={hint(size === k)}>{CARD_SIZES[k].hint}</span></button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-semibold text-muted-foreground">القالب</p>
            <div className="flex gap-1.5">{TEMPLATES.map((t) => (
              <button key={t.id} type="button" onClick={() => setLook({ template: t.id })} data-testid={`card-template-${t.id}`}
                className={cn("flex-1 rounded-lg border px-2 py-1.5 transition-colors", look.template === t.id ? "border-primary bg-primary font-semibold text-primary-foreground" : "hover:bg-muted")}>{t.label}</button>
            ))}</div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Label className="grid gap-1 text-xs">اللون الرئيسي<Input type="color" className="h-9 p-1" value={look.primary} onChange={(e) => setLook({ primary: e.target.value })} data-testid="card-color-primary" /></Label>
            <Label className="grid gap-1 text-xs">لون التمييز<Input type="color" className="h-9 p-1" value={look.accent} onChange={(e) => setLook({ accent: e.target.value })} data-testid="card-color-accent" /></Label>
            <ColorField label="لون الورقة" value={look.bg} auto="#ffffff" onChange={(bg) => setLook({ bg })} testid="card-color-bg" />
          </div>
          <details className="rounded-lg border p-3" data-testid="card-colors"><summary className="cursor-pointer font-semibold">كل ألوان {id ? "الهوية" : "الكارت"}</summary>
            <p className="mt-2 text-xs text-muted-foreground">ما تتركه «تلقائي» يتبع اللون الرئيسي ولون التمييز.</p>
            {COLOR_GROUPS.map(([g, items]) => (
              <div key={g} className="mt-3 border-t pt-2"><p className="mb-2 text-xs font-semibold text-muted-foreground">{g}</p>
                <div className="grid grid-cols-2 gap-2">{items.map(([k, l]) => <ColorField key={k} label={l} value={colorOf(k)} auto={auto[k]} onChange={(v) => setColor(k, v)} testid={`card-color-${k}`} />)}</div></div>
            ))}
            {colors.qr && !qrReadable(colors.qr) && <p className="mt-2 text-xs font-medium text-destructive" data-testid="card-qr-pale">لون الباركود فاتح ولن تقرأه الهواتف، لذلك يُطبع أسود. اختر لوناً أغمق.</p>}
            <Button variant="ghost" size="sm" className="mt-2" onClick={resetColors} data-testid="card-colors-reset"><RotateCcw className="size-4" />إرجاع كل الألوان للتلقائي</Button>
          </details>
          {id ? <Label className="grid gap-1 text-xs">عنوان الهوية<Input maxLength={60} value={design.id_title} onChange={(e) => set({ id_title: e.target.value })} data-testid="id-title" /></Label>
            : <Label className="grid gap-1 text-xs">عنوان الكارت<Input value={design.title} onChange={(e) => set({ title: e.target.value })} data-testid="card-title" /></Label>}
          <Label className="grid gap-1 text-xs">نص التذييل<Input value={design.footer} onChange={(e) => set({ footer: e.target.value })} data-testid="card-footer" /></Label>
          <details className="rounded-lg border p-3" data-testid="card-type"><summary className="cursor-pointer font-semibold">خط {id ? "الهوية" : "الكارت"} والتباعد والإطار</summary>
            <p className="mt-2 text-xs text-muted-foreground">تسري على {id ? "وجه الهوية وظهرها" : "الكارت كله"}. ولتغيير عنصر واحد، اختره من قائمة العناصر.</p>
            <div className="mt-3 grid gap-3">
              <FontField value={look.font ?? ""} auto="خط التطبيق" onChange={(font) => setLook({ font: font || null })} testid="card-font" />
              <AutoRange label="حجم كل النصوص" value={look.scale} auto={1} min={0.5} max={2} step={0.05} show={pct} onChange={(scale) => setLook({ scale })} testid="card-scale" />
              <AutoRange label="بين الأسطر" value={look.lh} auto={1.3} min={0.8} max={3} step={0.05} show={fixed} onChange={(lh) => setLook({ lh })} testid="card-lh" />
              <AutoRange label="بين الحروف الإنجليزية والأرقام" value={look.ls} auto={0} min={-0.1} max={1} step={0.01} show={fixed} onChange={(ls) => setLook({ ls })} testid="card-ls" />
              <AutoRange label="بين الكلمات" value={look.ws} auto={0} min={-0.2} max={3} step={0.05} show={fixed} onChange={(ws) => setLook({ ws })} testid="card-ws" />
              <AutoRange label="سماكة الإطار" value={look.frame_w} auto={0.4} min={0} max={3} step={0.1} show={fixed} onChange={(frame_w) => setLook({ frame_w })} testid="card-frame-w" />
              <AutoRange label="استدارة الزوايا" value={look.corner} auto={id ? 3.7 : 0.6} min={0} max={12} step={0.1} show={fixed} onChange={(corner) => setLook({ corner })} testid="card-corner" />
              {id && <label className="flex items-center gap-2 text-xs"><Checkbox checked={look.mark !== false} onCheckedChange={(c: boolean) => setLook({ mark: c ? null : false })} data-testid="card-mark" />رسم المخلب الباهت في الخلفية</label>}
            </div>
          </details>
          <label className="flex items-center gap-2"><Checkbox checked={look.show_logo} onCheckedChange={(c: boolean) => setLook({ show_logo: c })} data-testid="card-show-logo" />إظهار شعار العيادة</label>

          <div className="rounded-lg border p-3">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">{id ? `عناصر ${FACES[size]}` : `العناصر (${CARD_SIZES[size].label})`}</p>
            <div className="grid gap-1">{(Object.keys(BLOCKS) as BlockKey[]).map((k) => (
              <div key={k} className={cn("flex items-center gap-2 rounded-md px-1.5 py-1", sel === k && "bg-sky-50 dark:bg-sky-950")}>
                <Checkbox checked={L[k].show} onCheckedChange={(c: boolean) => setBlock(k, { ...L[k], show: c })} data-testid={`card-block-toggle-${k}`} />
                <button type="button" className="flex-1 text-start" onClick={() => setSel(k)} data-testid={`card-block-select-${k}`}>{BLOCKS[k]}</button>
              </div>
            ))}</div>
            <p className="mt-2 text-xs text-muted-foreground">اختر عنصراً، أو اضغط عليه في المعاينة، لتغيير نصه ولونه وخطه وحجمه ومكانه.</p>
            <Button variant="ghost" size="sm" className="mt-2" onClick={resetLayout} data-testid="card-layout-reset"><RotateCcw className="size-4" />إعادة الترتيب الافتراضي لهذا الحجم</Button>
          </div>

          <div className="rounded-lg border p-3">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">حقول بيانات الحيوان: الإظهار والاسم</p>
            <FieldList fields={[...OTHER_FIELDS, ...ANIMAL_FIELDS]} {...fieldProps} testid="card-field" />
            <p className="mb-2 mt-3 text-xs font-semibold text-muted-foreground">أعمدة جدول اللقاحات: الإظهار والاسم</p>
            <div className="mb-1.5 grid grid-cols-2 gap-1.5">{([["vaccine_name", "اللقاح"], ["sign", "توقيع الطبيب"]] as const).filter(([k]) => k !== "sign" || !id).map(([k, l]) => (
              <Input key={k} className="h-8" maxLength={40} value={look.labels[k] ?? ""} placeholder={l} aria-label={`اسم ${l}`} data-testid={`card-word-${k}`}
                onChange={(e) => { const { [k]: _old, ...rest } = look.labels; void _old; setLook({ labels: e.target.value ? { ...rest, [k]: e.target.value } : rest }); }} />
            ))}</div>
            <FieldList fields={VAX_COLS} prefix="col_" {...fieldProps} testid="card-col" />
          </div>
          </>;
  const cardPanel = sel ? (
    <Inspector id={at!} title={part ? cardPartName(part) : BLOCKS[sel]} onClose={() => setSel(null)} up={part ? { label: `كل ${BLOCKS[sel]}`, go: () => setSel(sel) } : undefined}>
      {part ? <CardPartEditor part={part} block={sel} L={L} look={look} design={design} size={size} data={sample} setLook={setLook} setDesign={set} edit={edit} onPart={(p) => setSel(`${sel}/${p}`)} /> : (
      <div className="grid gap-3" data-testid="card-block-editor">
        <CardPartList block={sel} look={look} size={size} setLook={setLook} onPart={(p) => setSel(`${sel}/${p}`)} />
        {WORDING[sel] && !(sel === "footer" && size === "idfront") && <Label className="grid gap-1 text-xs">{WORDING[sel]}
          {sel.startsWith("text") ? <Textarea maxLength={200} value={L[sel].text ?? ""} onChange={(e) => edit({ text: e.target.value })} data-testid="card-block-text" />
            : <Input maxLength={200} value={L[sel].text ?? ""} placeholder={usual[sel] || "تلقائي"} onChange={(e) => edit({ text: e.target.value })} data-testid="card-block-text" />}</Label>}
        {sel === "stamp" && <div className="flex gap-1.5">
          <label className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed p-2 hover:bg-muted"><Upload className="size-4" />{design.stamp ? "تغيير الصورة" : "رفع صورة الختم"}
            <input type="file" accept="image/*" className="hidden" onChange={(e) => uploadStamp(e.target.files?.[0])} data-testid="card-stamp-file" /></label>
          {design.stamp && <Button variant="ghost" onClick={() => set({ stamp: "" })}>إزالة</Button>}
        </div>}
        {sel !== "photo" && sel !== "stamp" && <>
          <FontField value={L[sel].font ?? ""} auto={id ? "خط الهوية" : "خط الكارت"} onChange={(font) => edit({ font })} testid="card-block-font" />
          <RangeField label={`حجم الخط (${L[sel].fs.toFixed(1)})`} min={0.8} max={14} step={0.1} value={L[sel].fs} onChange={(fs) => edit({ fs })} testid="card-font-size" />
          {SECOND[sel] && !(sel === "footer" && size !== "idfront") && <AutoRange label={SECOND[sel][0]} value={L[sel].fs2} auto={SECOND[sel][1]} min={0.3} max={3} step={0.05} show={pct} onChange={(fs2) => edit({ fs2 })} testid="card-block-fs2" />}
          <ColorField label="لون النص" value={L[sel].color ?? ""} auto={auto.text} onChange={(color) => edit({ color })} testid="card-block-color" />
          <label className="flex items-center gap-2"><Checkbox checked={!!L[sel].bold} onCheckedChange={(c: boolean) => edit({ bold: c })} data-testid="card-block-bold" />خط عريض</label>
          {ALIGNABLE.includes(sel) && <div className="flex gap-1">{([["", "تلقائي"], ["start", "يمين"], ["center", "وسط"], ["end", "يسار"]] as const).map(([v, l]) => (
            <button key={v} type="button" onClick={() => edit({ align: v })} data-testid={`card-block-align-${v || "auto"}`} className={cn(choice((L[sel].align ?? "") === v), "flex-1 text-center text-xs")}>{l}</button>
          ))}</div>}
        </>}
        <div className="grid gap-3 border-t pt-3" data-testid="card-block-spacing">
          <p className="text-xs font-semibold text-muted-foreground">التباعد</p>
          {sel !== "photo" && sel !== "stamp" && <>
            <AutoRange label="بين الأسطر" value={L[sel].lh} auto={look.lh ?? 1.3} min={0.8} max={3} step={0.05} show={fixed} onChange={(lh) => edit({ lh })} testid="card-block-lh" />
            <AutoRange label="بين الحروف الإنجليزية والأرقام" value={L[sel].ls} auto={look.ls ?? 0} min={-0.1} max={1} step={0.01} show={fixed} onChange={(ls) => edit({ ls })} testid="card-block-ls" />
            <AutoRange label="بين الكلمات" value={L[sel].ws} auto={look.ws ?? 0} min={-0.2} max={3} step={0.05} show={fixed} onChange={(ws) => edit({ ws })} testid="card-block-ws" />
            {GAPS[sel] && <AutoRange label={GAPS[sel][0]} value={L[sel].gap} auto={GAPS[sel][1]} min={0} max={5} step={0.05} show={fixed} onChange={(gap) => edit({ gap })} testid="card-block-gap" />}
            {sel === "animal" && size === "idfront" && <AutoRange label="عرض أسماء الحقول" value={L.animal.lw} auto={22} min={5} max={80} step={1} show={(n) => `${n}%`} onChange={(lw) => edit({ lw })} testid="card-block-lw" />}
          </>}
          <AutoRange label="الهامش الداخلي من الحواف" value={L[sel].pad} auto={0} min={0} max={15} step={0.1} show={fixed} onChange={(pad) => edit({ pad })} testid="card-block-pad" />
          <p className="text-xs font-semibold text-muted-foreground">الإطار</p>
          <AutoRange label="السماكة" value={L[sel].bw} auto={0} min={0} max={5} step={0.1} show={fixed} onChange={(bw) => edit({ bw })} testid="card-block-bw" />
          {!!L[sel].bw && <ColorField label="لون الإطار" value={L[sel].bc ?? ""} auto={auto.frame} onChange={(bc) => edit({ bc })} testid="card-block-bc" />}
          <AutoRange label="استدارة الزوايا" value={L[sel].radius} auto={0} min={0} max={50} step={0.5} show={fixed} onChange={(radius) => edit({ radius })} testid="card-block-radius" />
        </div>
        {MORE_COLORS[sel] && <div className="grid grid-cols-2 gap-2">{MORE_COLORS[sel].map(([k, l]) => <ColorField key={k} label={l} value={colors[k] ?? ""} auto={auto[k]} onChange={(v) => setColor(k, v)} testid={`card-more-${k}`} />)}</div>}
        <ColorField label="الخلفية" value={L[sel].bg ?? ""} auto="#ffffff" onChange={(bg) => edit({ bg })} testid="card-block-bg" />
        <div className="grid grid-cols-4 gap-1.5">{([["x", "من اليسار"], ["y", "من الأعلى"], ["w", "العرض"], ["h", "الارتفاع"]] as const).map(([k, l]) => (
          <Label key={k} className="grid gap-1 text-[11px]">{l}<Input type="number" step={0.5} className="h-8 px-1.5" value={L[sel][k]} onChange={(e) => place(k, e.target.valueAsNumber)} data-testid={`card-block-${k}`} /></Label>
        ))}</div>
        <p className="text-[11px] text-muted-foreground">المكان والحجم نسبة مئوية من الصفحة.</p>
      </div>
      )}
    </Inspector>
  ) : cardGeneral;
  const inspecting = (luxe && luxeSel !== null) || (card && sel !== null);
  const saveButton = <Button onClick={() => save.mutate(design)} disabled={!dirty || save.isPending || offline} data-testid="card-design-save"><Save className="size-4" />{studio ? "حفظ" : "حفظ التصميم"}</Button>;
  if (studio && luxe) return <DesignStudio title="الدفتر" tabs={luxeViews(design.luxe)} view={luxeView} onView={(v) => { setLuxeView(v as LuxeView); setLuxeSel(null); }} dirty={dirty} onClose={closeStudio} save={saveButton} panel={luxePanel} preview={luxePreview} />;
  if (studio) {
    const S = PAGE_DIM[size];
    return <DesignStudio title={id ? "الهوية" : "كارت اللقاح"} view={size} onView={(v) => pick(v as LayoutKey)} dirty={dirty} onClose={closeStudio} save={saveButton} panel={<>{cardWarnings}{cardPanel}</>}
      tabs={id ? Object.entries(FACES) : (Object.keys(CARD_SIZES) as CardSize[]).filter((k) => !isIdCard(k)).map((k): [string, string] => [k, CARD_SIZES[k].label])}
      preview={(zoom) => <div ref={preview} className="shadow-lg" style={{ width: `calc(min(100cqw, 100cqh * ${S.w / S.h}) * ${zoom})` }}>{cardView}</div>} />;
  }

  return (
    <Panel title="تصميم الدفتر والهوية والكارت وصفحة الباركود" testid="settings-card-panel"
      actions={saveButton}>
      <div className="grid gap-5 xl:grid-cols-[300px_1fr]">
        <div className="grid content-start gap-4 text-sm">
          {!inspecting && <div className="grid grid-cols-2 gap-1.5">
            <button type="button" onClick={() => setMode("luxe")} data-testid="design-kind-luxe" className={cn(choice(luxe), "col-span-2")}>دفتر اللقاحات<span className={hint(luxe)}>غلاف مرسوم عربي وإنجليزي، وخانات عرضية</span></button>
            <button type="button" onClick={() => pick("idfront")} data-testid="design-kind-id" className={choice(id && card)}>هوية<span className={hint(id && card)}>بطاقة بنكية</span></button>
            <button type="button" onClick={() => pick("a4")} data-testid="design-kind-card" className={choice(!id && card)}>كارت اللقاح<span className={hint(!id && card)}>صفحة واحدة</span></button>
            <button type="button" onClick={() => setMode("public")} data-testid="design-kind-public" className={choice(pub)}>صفحة الباركود<span className={hint(pub)}>ما يراه من يمسحه</span></button>
          </div>}
          {luxe ? <>{!inspecting && <BlankBookletButton />}{!inspecting && dirty && <p className="text-xs text-muted-foreground">يُطبع بآخر تصميم محفوظ، فاحفظ تعديلاتك أولاً.</p>}{luxePanel}</>
            : pub ? <PublicPageEditor design={design} onChange={(p) => set({ public: p })} /> : cardPanel}
        </div>

        <div className="sticky top-16 z-20 order-first max-h-[45vh] min-w-0 overflow-y-auto bg-card pb-2 xl:top-20 xl:z-0 xl:order-none xl:max-h-none xl:self-start xl:overflow-visible">
          {!pub && <Button variant="outline" className="mb-2 w-full" onClick={openStudio} data-testid="luxe-studio-open"><Maximize2 className="size-4" />فتح التصميم في صفحة كبيرة</Button>}
          {luxe ? <><div className="rounded-xl bg-muted/60 p-4">{luxePreview()}</div></>
            : pub ? <PublicPagePreview design={design} sample={sample} /> : <>
          <p className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground"><Move className="size-3.5" />اضغط على أي خانة لتعديلها، واسحبها لتحريكها. المعاينة ببيانات {sample.animal.name}.</p>
          <div className="rounded-xl bg-muted/60 p-4">
            <div ref={preview} className={cn("mx-auto shadow-lg", PREVIEW_W[size])}>
              {cardView}
            </div>
          </div>
          </>}
          {cardWarnings}
          {dirty && <p className="mt-2 text-xs text-amber-700" data-testid="card-design-unsaved">لديك تعديلات غير محفوظة</p>}
        </div>
      </div>
    </Panel>
  );
}
