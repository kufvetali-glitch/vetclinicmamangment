// Settings → كارت اللقاح (booklet, ID, card, QR page): template, colours, texts and fields, then every element: place, size, colours, alignment, wording.
import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Move, RotateCcw, Save, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ColorField, FieldList, MoveButtons, RangeField, moved } from "@/components/DesignFields";
import { PublicPageEditor, PublicPagePreview } from "@/components/PublicPageDesigner";
import { LuxeEditorPanel, LuxePreview, type LuxeView } from "@/components/LuxeDesigner";
import { Panel } from "@/components/kit";
import { ANIMAL_FIELDS, BLOCKS, CARD_SIZES, isIdCard, TEMPLATES, VAX_COLS, VaccineCardView, designOf, layoutFor, themeKey, themed, type BlockKey, type CardSize, type LayoutKey } from "@/components/VaccineCard";
import { BookletCover, BookletPage, FIELD_NAMES, bookletOf } from "@/components/VaccineBooklet";
import { apiPut, errorText } from "@/lib/api";
import { cardData, sampleCard } from "@/lib/card";
import { luxeData, luxeOf } from "@/lib/luxe";
import { stampDataUrl } from "@/lib/format";
import { useData } from "@/lib/hooks";
import { queryClient } from "@/lib/queryClient";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import type { BookletDesign, BookletField, CardBlock, CardTheme, Clinic, LuxeDesign, Rec, VaccineCardDesign } from "@/lib/types";

const FACES = { idfront: "وجه الهوية", idback: "ظهر الهوية" } as const;
/** Elements whose wording the clinic can replace, and what the text box is called. */
const WORDING: Partial<Record<BlockKey, string>> = {
  header: "اسم العيادة على هذه الصفحة", title: "العنوان على هذه الصفحة", qr: "النص تحت الباركود", owner: "كلمة «المربي»", next: "كلمة «الجرعة القادمة»", footer: "التذييل على هذه الصفحة",
  text1: "النص", text2: "النص", text3: "النص",
};
const ALIGNABLE: BlockKey[] = ["header", "title", "owner", "next", "footer", "text1", "text2", "text3"];
// on phones a portrait page is sized to fit whole above the controls
const PREVIEW_W: Record<LayoutKey, string> = { book: "w-[30vh] xl:w-auto max-w-[460px]", idfront: "max-w-[600px]", idback: "max-w-[600px]", a4: "w-[30vh] xl:w-auto max-w-[520px]", a5: "w-[30vh] xl:w-auto max-w-[520px]", a3: "w-[30vh] xl:w-auto max-w-[520px]", a6: "max-w-[760px]" };

export default function CardDesigner() {
  const { me, offline } = useSession();
  const d = useData();
  const [design, setDesign] = useState<VaccineCardDesign>(() => designOf(me.clinic?.vaccine_card));
  const [size, setSize] = useState<LayoutKey>("book");
  const [mode, setMode] = useState<"card" | "public" | "luxe">("luxe"); // the one-page/booklet/ID blocks, the page behind the QR, or the bilingual booklet
  const pub = mode === "public", luxe = mode === "luxe", card = mode === "card";
  const [luxeView, setLuxeView] = useState<LuxeView>("cover");
  const [luxeSel, setLuxeSel] = useState<string | null>(null);
  const [sel, setSel] = useState<BlockKey | null>(null);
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
  // the booklet and the ID keep their own colours and fields; the one-page card holds the shared ones
  const own = themeKey(size);
  const look = themed(design, own);
  const setLook = (p: CardTheme) => (own ? set({ themes: { ...design.themes, [own]: { ...design.themes[own], ...p } } }) : set(p as Partial<VaccineCardDesign>));
  const booklet = size === "book", id = size === "idfront" || size === "idback";
  const bk = bookletOf(design);
  const setBk = (p: Partial<BookletDesign>) => set({ booklet: { ...bk, ...p } });
  const setField = (i: number, p: Partial<BookletField>) => setBk({ fields: bk.fields.map((f, k) => (k === i ? { ...f, ...p } : f)) });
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
  const resetLayout = () => { const { [size]: _drop, ...rest } = design.layouts; void _drop; set({ layouts: rest }); setSel(null); };

  const fieldProps = { hidden: look.hidden_fields, labels: look.labels, onHidden: (hidden_fields: string[]) => setLook({ hidden_fields }), onLabels: (labels: Record<string, string>) => setLook({ labels }) };

  return (
    <Panel title="تصميم الدفتر والهوية والكارت وصفحة الباركود" testid="settings-card-panel"
      actions={<Button onClick={() => save.mutate(design)} disabled={!dirty || save.isPending || offline} data-testid="card-design-save"><Save className="size-4" />حفظ التصميم</Button>}>
      <div className="grid gap-5 xl:grid-cols-[300px_1fr]">
        <div className="grid content-start gap-4 text-sm">
          <div className="grid grid-cols-2 gap-1.5">
            <button type="button" onClick={() => setMode("luxe")} data-testid="design-kind-luxe" className={cn(choice(luxe), "col-span-2")}>دفتر اللقاحات<span className={hint(luxe)}>غلاف مرسوم عربي وإنجليزي، وخانات عرضية</span></button>
            <button type="button" onClick={() => pick("book")} data-testid="design-kind-booklet" className={choice(booklet && card)}>دفتر اللقاح البسيط<span className={hint(booklet && card)}>واجهة + 7 صفحات</span></button>
            <button type="button" onClick={() => pick("idfront")} data-testid="design-kind-id" className={choice(id && card)}>هوية<span className={hint(id && card)}>بطاقة بنكية</span></button>
            <button type="button" onClick={() => pick("a4")} data-testid="design-kind-card" className={choice(!booklet && !id && card)}>كارت اللقاح<span className={hint(!booklet && !id && card)}>صفحة واحدة</span></button>
            <button type="button" onClick={() => setMode("public")} data-testid="design-kind-public" className={choice(pub)}>صفحة الباركود<span className={hint(pub)}>ما يراه من يمسحه</span></button>
          </div>
          {luxe ? <LuxeEditorPanel value={design.luxe} clinic={me.clinic} view={luxeView} onView={setLuxeView} sel={luxeSel} onSel={setLuxeSel} onChange={(x) => set({ luxe: x })} />
            : pub ? <PublicPageEditor design={design} onChange={(p) => set({ public: p })} /> : <>
          {!booklet && <div>
            <p className="mb-1.5 text-xs font-semibold text-muted-foreground">{id ? "الجهة" : "حجم الطباعة"}</p>
            <div className="grid grid-cols-2 gap-1.5">
              {id ? (Object.keys(FACES) as (keyof typeof FACES)[]).map((k) => (
                <button key={k} type="button" onClick={() => pick(k)} data-testid={`card-size-${k}`} className={choice(size === k)}>{FACES[k]}</button>
              )) : (Object.keys(CARD_SIZES) as CardSize[]).filter((k): k is Exclude<CardSize, "card" | "cardA4"> => !isIdCard(k)).map((k) => (
                <button key={k} type="button" onClick={() => pick(k)} data-testid={`card-size-${k}`} className={choice(size === k)}>{CARD_SIZES[k].label}<span className={hint(size === k)}>{CARD_SIZES[k].hint}</span></button>
              ))}
            </div>
          </div>}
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
          {booklet ? <Label className="grid gap-1 text-xs">عنوان الواجهة<Input maxLength={60} value={bk.cover_title} onChange={(e) => setBk({ cover_title: e.target.value })} data-testid="booklet-cover-title" /></Label>
            : id ? <Label className="grid gap-1 text-xs">عنوان الهوية<Input maxLength={60} value={design.id_title} onChange={(e) => set({ id_title: e.target.value })} data-testid="id-title" /></Label>
            : <Label className="grid gap-1 text-xs">عنوان الكارت<Input value={design.title} onChange={(e) => set({ title: e.target.value })} data-testid="card-title" /></Label>}
          <Label className="grid gap-1 text-xs">نص التذييل<Input value={design.footer} onChange={(e) => set({ footer: e.target.value })} data-testid="card-footer" /></Label>
          <label className="flex items-center gap-2"><Checkbox checked={look.show_logo} onCheckedChange={(c: boolean) => setLook({ show_logo: c })} data-testid="card-show-logo" />إظهار شعار العيادة</label>

          {booklet && (
            <div className="grid gap-3 rounded-lg border p-3" data-testid="booklet-pages-editor">
              <p className="text-xs font-semibold text-muted-foreground">صفحات اللقاح السبع</p>
              <Label className="grid gap-1 text-xs">عنوان الصفحة<Input maxLength={60} value={bk.page_title} onChange={(e) => setBk({ page_title: e.target.value })} data-testid="booklet-page-title" /></Label>
              <Label className="grid gap-1 text-xs">عدد اللقاحات في الصفحة ({bk.rows})
                <input type="range" min={1} max={8} value={bk.rows} onChange={(e) => setBk({ rows: Number(e.target.value) })} className="accent-primary" data-testid="booklet-rows" /></Label>
              <Label className="grid gap-1 text-xs">شكل الخطوط
                <select className="field" value={bk.line} onChange={(e) => setBk({ line: e.target.value as BookletDesign["line"] })} data-testid="booklet-line"><option value="solid">متصل</option><option value="dashed">متقطع</option><option value="dotted">منقط</option></select></Label>
              <label className="flex items-center gap-2"><Checkbox checked={bk.fill} onCheckedChange={(c: boolean) => setBk({ fill: c })} data-testid="booklet-fill" />طباعة اللقاحات المسجلة (ألغِه لدفتر فارغ)</label>
              <RangeField label={`حجم الخط (${Math.round(bk.scale * 100)}%)`} min={0.6} max={1.6} step={0.05} value={bk.scale} onChange={(scale) => setBk({ scale })} testid="booklet-scale" />
              <ColorField label="لون الخطوط" value={bk.line_color} auto={look.primary} onChange={(line_color) => setBk({ line_color })} testid="booklet-line-color" />
              <ColorField label="خلفية عناوين الحقول" value={bk.head_bg} auto={look.primary} onChange={(head_bg) => setBk({ head_bg })} testid="booklet-head-bg" />
              <ColorField label="لون عناوين الحقول" value={bk.head_color} auto={look.template === "classic" ? "#ffffff" : look.primary} onChange={(head_color) => setBk({ head_color })} testid="booklet-head-color" />
              {([["head", "عنوان الصفحة واسم الحيوان"], ["foot", "اسم العيادة ورقم الصفحة"], ["write_lines", "سطور منقطة للكتابة"]] as const).map(([k, l]) => (
                <label key={k} className="flex items-center gap-2"><Checkbox checked={bk[k]} onCheckedChange={(c: boolean) => setBk({ [k]: c })} data-testid={`booklet-${k}`} />{l}</label>
              ))}
              <p className="text-xs font-semibold text-muted-foreground">الحقول: الاسم والعرض والترتيب</p>
              {bk.fields.map((f, i) => (
                <div key={f.key} className="grid gap-1.5 border-t pt-2" data-testid={`booklet-field-${f.key}`}>
                  <div className="flex items-center gap-1.5">
                    <Checkbox checked={f.show} disabled={f.show && bk.fields.filter((x) => x.show).length === 1} onCheckedChange={(c: boolean) => setField(i, { show: c })} aria-label={`إظهار ${FIELD_NAMES[f.key]}`} />
                    <Input className="h-8" maxLength={40} value={f.label} onChange={(e) => setField(i, { label: e.target.value })} aria-label={`اسم حقل ${FIELD_NAMES[f.key]}`} />
                    <MoveButtons index={i} count={bk.fields.length} onMove={(by) => setBk({ fields: moved(bk.fields, i, by) })} />
                  </div>
                  <input type="range" min={10} max={60} value={f.w} onChange={(e) => setField(i, { w: Number(e.target.value) })} className="accent-primary" aria-label={`عرض ${FIELD_NAMES[f.key]}`} data-testid={`booklet-field-width-${f.key}`} />
                </div>
              ))}
            </div>
          )}

          <div className="rounded-lg border p-3">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">{booklet ? "عناصر الواجهة" : id ? `عناصر ${FACES[size]}` : `العناصر (${CARD_SIZES[size].label})`}</p>
            <div className="grid gap-1">{(Object.keys(BLOCKS) as BlockKey[]).map((k) => (
              <div key={k} className={cn("flex items-center gap-2 rounded-md px-1.5 py-1", sel === k && "bg-sky-50 dark:bg-sky-950")}>
                <Checkbox checked={L[k].show} onCheckedChange={(c: boolean) => setBlock(k, { ...L[k], show: c })} data-testid={`card-block-toggle-${k}`} />
                <button type="button" className="flex-1 text-start" onClick={() => setSel(k)} data-testid={`card-block-select-${k}`}>{BLOCKS[k]}</button>
              </div>
            ))}</div>
            {sel ? (
              <div className="mt-3 grid gap-3 border-t pt-3" data-testid="card-block-editor">
                <p className="font-semibold">{BLOCKS[sel]}</p>
                {WORDING[sel] && !(sel === "footer" && size === "idfront") && <Label className="grid gap-1 text-xs">{WORDING[sel]}
                  {sel.startsWith("text") ? <Textarea maxLength={200} value={L[sel].text ?? ""} onChange={(e) => edit({ text: e.target.value })} data-testid="card-block-text" />
                    : <Input maxLength={200} value={L[sel].text ?? ""} placeholder="تلقائي" onChange={(e) => edit({ text: e.target.value })} data-testid="card-block-text" />}</Label>}
                {sel === "stamp" && <div className="flex gap-1.5">
                  <label className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-dashed p-2 hover:bg-muted"><Upload className="size-4" />{design.stamp ? "تغيير الصورة" : "رفع صورة الختم"}
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => uploadStamp(e.target.files?.[0])} data-testid="card-stamp-file" /></label>
                  {design.stamp && <Button variant="ghost" onClick={() => set({ stamp: "" })}>إزالة</Button>}
                </div>}
                {sel !== "photo" && sel !== "stamp" && <>
                  <RangeField label={`حجم الخط (${L[sel].fs.toFixed(1)})`} min={0.8} max={10} step={0.1} value={L[sel].fs} onChange={(fs) => edit({ fs })} testid="card-font-size" />
                  <ColorField label="لون النص" value={L[sel].color ?? ""} auto="#0f172a" onChange={(color) => edit({ color })} testid="card-block-color" />
                  <label className="flex items-center gap-2"><Checkbox checked={!!L[sel].bold} onCheckedChange={(c: boolean) => edit({ bold: c })} data-testid="card-block-bold" />خط عريض</label>
                  {ALIGNABLE.includes(sel) && <div className="flex gap-1">{([["", "تلقائي"], ["start", "يمين"], ["center", "وسط"], ["end", "يسار"]] as const).map(([v, l]) => (
                    <button key={v} type="button" onClick={() => edit({ align: v })} data-testid={`card-block-align-${v || "auto"}`} className={cn(choice((L[sel].align ?? "") === v), "flex-1 text-center text-xs")}>{l}</button>
                  ))}</div>}
                </>}
                <ColorField label="الخلفية" value={L[sel].bg ?? ""} auto="#ffffff" onChange={(bg) => edit({ bg })} testid="card-block-bg" />
                <div className="grid grid-cols-4 gap-1.5">{([["x", "من اليسار"], ["y", "من الأعلى"], ["w", "العرض"], ["h", "الارتفاع"]] as const).map(([k, l]) => (
                  <Label key={k} className="grid gap-1 text-[11px]">{l}<Input type="number" step={0.5} className="h-8 px-1.5" value={L[sel][k]} onChange={(e) => place(k, e.target.valueAsNumber)} data-testid={`card-block-${k}`} /></Label>
                ))}</div>
                <p className="text-[11px] text-muted-foreground">المكان والحجم نسبة مئوية من الصفحة.</p>
              </div>
            ) : <p className="mt-2 text-xs text-muted-foreground">اختر عنصراً لتغيير لونه ونصه ومكانه وحجمه.</p>}
            <Button variant="ghost" size="sm" className="mt-2" onClick={resetLayout} data-testid="card-layout-reset"><RotateCcw className="size-4" />إعادة الترتيب الافتراضي لهذا الحجم</Button>
          </div>

          <div className="rounded-lg border p-3">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">حقول بيانات الحيوان: الإظهار والاسم</p>
            <FieldList fields={ANIMAL_FIELDS} {...fieldProps} testid="card-field" />
            <p className="mb-2 mt-3 text-xs font-semibold text-muted-foreground">أعمدة جدول اللقاحات: الإظهار والاسم</p>
            <FieldList fields={VAX_COLS} prefix="col_" {...fieldProps} testid="card-col" />
          </div>
          </>}
        </div>

        <div className="sticky top-16 z-20 order-first max-h-[45vh] min-w-0 overflow-y-auto bg-card pb-2 xl:top-20 xl:z-0 xl:order-none xl:max-h-none xl:self-start xl:overflow-visible">
          {luxe ? <div className="rounded-xl bg-muted/60 p-4"><LuxePreview design={design.luxe} data={luxeSample} view={luxeView} sel={luxeSel} onSel={setLuxeSel}
            onChange={(f) => { setDesign((s) => ({ ...s, luxe: f(luxeOf(s.luxe)) })); setDirty(true); }} /></div>
            : pub ? <PublicPagePreview design={design} sample={sample} /> : <>
          <p className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground"><Move className="size-3.5" />اسحب أي عنصر لتحريكه، واسحب المربع الأزرق في زاويته لتغيير حجمه. المعاينة ببيانات {sample.animal.name}.</p>
          <div className="rounded-xl bg-muted/60 p-4">
            <div className={cn("mx-auto shadow-lg", PREVIEW_W[size])}>
              {booklet ? <BookletCover design={design} data={sample} style={{ width: "100%" }} testid="card-preview" editor={{ selected: sel, onSelect: setSel, onChange: setBlock }} />
                : <VaccineCardView design={design} size={size} data={sample} style={{ width: "100%" }} testid="card-preview" editor={{ selected: sel, onSelect: setSel, onChange: setBlock }} />}
            </div>
            {booklet && <>
              <p className="mb-2 mt-5 text-center text-xs text-muted-foreground">الصفحة الأولى من صفحات اللقاح السبع</p>
              <div className={cn("mx-auto shadow-lg", PREVIEW_W[size])}><BookletPage design={design} data={sample} n={1} style={{ width: "100%" }} /></div>
            </>}
          </div>
          </>}
          {card && qrCovered && <p className="mt-2 text-xs font-medium text-destructive" data-testid="card-qr-covered">{qrCovered}: فوق الباركود. أبعده حتى تستطيع الهواتف قراءته.</p>}
          {dirty && <p className="mt-2 text-xs text-amber-700" data-testid="card-design-unsaved">لديك تعديلات غير محفوظة</p>}
        </div>
      </div>
    </Panel>
  );
}
