// Settings → كارت اللقاح (card and booklet): pick a template, colours, texts and fields, then drag/resize every element per paper size.
import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Move, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Panel } from "@/components/kit";
import { ANIMAL_FIELDS, BLOCKS, CARD_SIZES, isIdCard, TEMPLATES, VAX_COLS, VaccineCardView, designOf, layoutFor, type BlockKey, type CardSize, type LayoutKey } from "@/components/VaccineCard";
import { BookletCover, BookletPage, FIELD_NAMES, bookletOf } from "@/components/VaccineBooklet";
import { apiPut, errorText } from "@/lib/api";
import { cardData, sampleCard } from "@/lib/card";
import { useData } from "@/lib/hooks";
import { queryClient } from "@/lib/queryClient";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import type { BookletDesign, BookletField, CardBlock, Clinic, VaccineCardDesign } from "@/lib/types";

const FACES = { idfront: "وجه الهوية", idback: "ظهر الهوية" } as const;
const PREVIEW_W: Record<LayoutKey, string> = { book: "max-w-[460px]", idfront: "max-w-[600px]", idback: "max-w-[600px]", a4: "max-w-[520px]", a5: "max-w-[520px]", a3: "max-w-[520px]", a6: "max-w-[760px]" };

export default function CardDesigner() {
  const { me, offline } = useSession();
  const d = useData();
  const [design, setDesign] = useState<VaccineCardDesign>(() => designOf(me.clinic?.vaccine_card));
  const [size, setSize] = useState<LayoutKey>("book");
  const [sel, setSel] = useState<BlockKey | null>(null);
  const [dirty, setDirty] = useState(false);
  const sample = useMemo(() => {
    const a = d.animals.find((x) => d.vaccinations.some((v) => v.animal_id === x.id));
    return a ? cardData(a, d.owners, d.vaccinations, me.clinic, `${window.location.origin}/p/sample`) : sampleCard(me.clinic);
  }, [d.animals, d.owners, d.vaccinations, me.clinic]);
  const save = useMutation({
    mutationFn: (x: VaccineCardDesign) => apiPut<Clinic>("/clinic/vaccine-card", x as never),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["me"] }); setDirty(false); toast.success("تم حفظ التصميم"); },
    onError: (e) => toast.error(errorText(e)),
  });
  const set = (p: Partial<VaccineCardDesign>) => { setDesign((s) => ({ ...s, ...p })); setDirty(true); };
  const L = layoutFor(design, size);
  const booklet = size === "book", id = size === "idfront" || size === "idback";
  const bk = bookletOf(design);
  const setBk = (p: Partial<BookletDesign>) => set({ booklet: { ...bk, ...p } });
  const setField = (i: number, p: Partial<BookletField>) => setBk({ fields: bk.fields.map((f, k) => (k === i ? { ...f, ...p } : f)) });
  const moveField = (i: number, by: number) => { const fields = [...bk.fields]; [fields[i], fields[i + by]] = [fields[i + by], fields[i]]; setBk({ fields }); };
  const pick = (k: LayoutKey) => { setSize(k); setSel(null); };
  const choice = (on: boolean) => cn("rounded-lg border px-2 py-1.5 text-start transition-colors", on ? "border-primary bg-primary font-semibold text-primary-foreground" : "hover:bg-muted");
  const hint = (on: boolean) => cn("block text-[11px] font-normal", on ? "opacity-85" : "text-muted-foreground");
  const setBlock = (k: BlockKey, blk: CardBlock) => { setDesign((s) => ({ ...s, layouts: { ...s.layouts, [size]: { ...layoutFor(s, size), [k]: blk } } })); setDirty(true); };
  const toggle = (key: string, on: boolean) => set({ hidden_fields: on ? design.hidden_fields.filter((x) => x !== key) : [...design.hidden_fields, key] });
  const resetLayout = () => { const { [size]: _drop, ...rest } = design.layouts; void _drop; set({ layouts: rest }); setSel(null); };

  return (
    <Panel title="تصميم دفتر وكارت اللقاح" testid="settings-card-panel"
      actions={<Button onClick={() => save.mutate(design)} disabled={!dirty || save.isPending || offline} data-testid="card-design-save"><Save className="size-4" />حفظ التصميم</Button>}>
      <div className="grid gap-5 xl:grid-cols-[300px_1fr]">
        <div className="grid content-start gap-4 text-sm">
          <div className="grid grid-cols-3 gap-1.5">
            <button type="button" onClick={() => pick("book")} data-testid="design-kind-booklet" className={choice(booklet)}>دفتر اللقاح<span className={hint(booklet)}>واجهة + 7 صفحات</span></button>
            <button type="button" onClick={() => pick("idfront")} data-testid="design-kind-id" className={choice(id)}>هوية<span className={hint(id)}>بطاقة بنكية</span></button>
            <button type="button" onClick={() => pick("a4")} data-testid="design-kind-card" className={choice(!booklet && !id)}>كارت اللقاح<span className={hint(!booklet && !id)}>صفحة واحدة</span></button>
          </div>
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
              <button key={t.id} type="button" onClick={() => set({ template: t.id })} data-testid={`card-template-${t.id}`}
                className={cn("flex-1 rounded-lg border px-2 py-1.5 transition-colors", design.template === t.id ? "border-primary bg-primary font-semibold text-primary-foreground" : "hover:bg-muted")}>{t.label}</button>
            ))}</div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Label className="grid gap-1 text-xs">اللون الرئيسي<Input type="color" className="h-9 p-1" value={design.primary} onChange={(e) => set({ primary: e.target.value })} data-testid="card-color-primary" /></Label>
            <Label className="grid gap-1 text-xs">لون التمييز<Input type="color" className="h-9 p-1" value={design.accent} onChange={(e) => set({ accent: e.target.value })} data-testid="card-color-accent" /></Label>
          </div>
          {booklet ? <Label className="grid gap-1 text-xs">عنوان الواجهة<Input maxLength={60} value={bk.cover_title} onChange={(e) => setBk({ cover_title: e.target.value })} data-testid="booklet-cover-title" /></Label>
            : id ? <Label className="grid gap-1 text-xs">عنوان الهوية<Input maxLength={60} value={design.id_title} onChange={(e) => set({ id_title: e.target.value })} data-testid="id-title" /></Label>
            : <Label className="grid gap-1 text-xs">عنوان الكارت<Input value={design.title} onChange={(e) => set({ title: e.target.value })} data-testid="card-title" /></Label>}
          <Label className="grid gap-1 text-xs">نص التذييل<Input value={design.footer} onChange={(e) => set({ footer: e.target.value })} data-testid="card-footer" /></Label>
          <label className="flex items-center gap-2"><Checkbox checked={design.show_logo} onCheckedChange={(c: boolean) => set({ show_logo: c })} data-testid="card-show-logo" />إظهار شعار العيادة</label>

          {booklet && (
            <div className="grid gap-3 rounded-lg border p-3" data-testid="booklet-pages-editor">
              <p className="text-xs font-semibold text-muted-foreground">صفحات اللقاح السبع</p>
              <Label className="grid gap-1 text-xs">عنوان الصفحة<Input maxLength={60} value={bk.page_title} onChange={(e) => setBk({ page_title: e.target.value })} data-testid="booklet-page-title" /></Label>
              <Label className="grid gap-1 text-xs">عدد اللقاحات في الصفحة ({bk.rows})
                <input type="range" min={1} max={8} value={bk.rows} onChange={(e) => setBk({ rows: Number(e.target.value) })} className="accent-primary" data-testid="booklet-rows" /></Label>
              <Label className="grid gap-1 text-xs">شكل الخطوط
                <select className="field" value={bk.line} onChange={(e) => setBk({ line: e.target.value as BookletDesign["line"] })} data-testid="booklet-line"><option value="solid">متصل</option><option value="dashed">متقطع</option><option value="dotted">منقط</option></select></Label>
              <label className="flex items-center gap-2"><Checkbox checked={bk.fill} onCheckedChange={(c: boolean) => setBk({ fill: c })} data-testid="booklet-fill" />طباعة اللقاحات المسجلة (ألغِه لدفتر فارغ)</label>
              <p className="text-xs font-semibold text-muted-foreground">الحقول: الاسم والعرض والترتيب</p>
              {bk.fields.map((f, i) => (
                <div key={f.key} className="grid gap-1.5 border-t pt-2" data-testid={`booklet-field-${f.key}`}>
                  <div className="flex items-center gap-1.5">
                    <Checkbox checked={f.show} disabled={f.show && bk.fields.filter((x) => x.show).length === 1} onCheckedChange={(c: boolean) => setField(i, { show: c })} aria-label={`إظهار ${FIELD_NAMES[f.key]}`} />
                    <Input className="h-8" maxLength={40} value={f.label} onChange={(e) => setField(i, { label: e.target.value })} aria-label={`اسم حقل ${FIELD_NAMES[f.key]}`} />
                    <Button variant="ghost" size="icon-sm" disabled={i === 0} onClick={() => moveField(i, -1)} aria-label="تقديم الحقل"><ArrowUp className="size-4" /></Button>
                    <Button variant="ghost" size="icon-sm" disabled={i === bk.fields.length - 1} onClick={() => moveField(i, 1)} aria-label="تأخير الحقل"><ArrowDown className="size-4" /></Button>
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
            {sel && (
              <div className="mt-3 grid gap-1 border-t pt-3" data-testid="card-block-editor">
                <Label className="text-xs">حجم الخط — {BLOCKS[sel]} ({L[sel].fs.toFixed(1)})</Label>
                <input type="range" min={0.8} max={10} step={0.1} value={L[sel].fs} onChange={(e) => setBlock(sel, { ...L[sel], fs: Number(e.target.value) })} className="accent-primary" data-testid="card-font-size" />
              </div>
            )}
            <Button variant="ghost" size="sm" className="mt-2" onClick={resetLayout} data-testid="card-layout-reset"><RotateCcw className="size-4" />إعادة الترتيب الافتراضي لهذا الحجم</Button>
          </div>

          <div className="rounded-lg border p-3">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">حقول بيانات الحيوان</p>
            <div className="grid grid-cols-2 gap-1.5">{ANIMAL_FIELDS.map(([k, l]) => (
              <label key={k} className="flex items-center gap-2"><Checkbox checked={!design.hidden_fields.includes(k)} onCheckedChange={(c: boolean) => toggle(k, c)} data-testid={`card-field-${k}`} />{l}</label>
            ))}</div>
            <p className="mb-2 mt-3 text-xs font-semibold text-muted-foreground">أعمدة جدول اللقاحات</p>
            <div className="grid grid-cols-2 gap-1.5">{VAX_COLS.map(([k, l]) => (
              <label key={k} className="flex items-center gap-2"><Checkbox checked={!design.hidden_fields.includes(`col_${k}`)} onCheckedChange={(c: boolean) => toggle(`col_${k}`, c)} data-testid={`card-col-${k}`} />{l}</label>
            ))}</div>
          </div>
        </div>

        <div className="min-w-0">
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
          {dirty && <p className="mt-2 text-xs text-amber-700" data-testid="card-design-unsaved">لديك تعديلات غير محفوظة</p>}
        </div>
      </div>
    </Panel>
  );
}
