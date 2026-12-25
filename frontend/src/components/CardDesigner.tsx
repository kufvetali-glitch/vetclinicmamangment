// Settings → كارت اللقاح: pick a template, colours, texts and fields, then drag/resize every element per paper size.
import { useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Move, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Panel } from "@/components/kit";
import { ANIMAL_FIELDS, BLOCKS, CARD_SIZES, TEMPLATES, VAX_COLS, VaccineCardView, designOf, layoutFor, type BlockKey, type CardSize } from "@/components/VaccineCard";
import { apiPut, errorText } from "@/lib/api";
import { cardData, sampleCard } from "@/lib/card";
import { useData } from "@/lib/hooks";
import { queryClient } from "@/lib/queryClient";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import type { CardBlock, Clinic, VaccineCardDesign } from "@/lib/types";

const PREVIEW_W: Record<CardSize, string> = { a4: "max-w-[520px]", a3: "max-w-[520px]", a6: "max-w-[760px]", card: "max-w-[600px]" };

export default function CardDesigner() {
  const { me, offline } = useSession();
  const d = useData();
  const [design, setDesign] = useState<VaccineCardDesign>(() => designOf(me.clinic?.vaccine_card));
  const [size, setSize] = useState<CardSize>("a4");
  const [sel, setSel] = useState<BlockKey | null>(null);
  const [dirty, setDirty] = useState(false);
  const sample = useMemo(() => {
    const a = d.animals.find((x) => d.vaccinations.some((v) => v.animal_id === x.id));
    return a ? cardData(a, d.owners, d.vaccinations, me.clinic) : sampleCard(me.clinic);
  }, [d.animals, d.owners, d.vaccinations, me.clinic]);
  const save = useMutation({
    mutationFn: (x: VaccineCardDesign) => apiPut<Clinic>("/clinic/vaccine-card", x as never),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["me"] }); setDirty(false); toast.success("تم حفظ تصميم كارت اللقاح"); },
    onError: (e) => toast.error(errorText(e)),
  });
  const set = (p: Partial<VaccineCardDesign>) => { setDesign((s) => ({ ...s, ...p })); setDirty(true); };
  const L = layoutFor(design, size);
  const setBlock = (k: BlockKey, blk: CardBlock) => { setDesign((s) => ({ ...s, layouts: { ...s.layouts, [size]: { ...layoutFor(s, size), [k]: blk } } })); setDirty(true); };
  const toggle = (key: string, on: boolean) => set({ hidden_fields: on ? design.hidden_fields.filter((x) => x !== key) : [...design.hidden_fields, key] });
  const resetLayout = () => { const { [size]: _drop, ...rest } = design.layouts; void _drop; set({ layouts: rest }); setSel(null); };

  return (
    <Panel title="تصميم كارت اللقاح" testid="settings-card-panel"
      actions={<Button onClick={() => save.mutate(design)} disabled={!dirty || save.isPending || offline} data-testid="card-design-save"><Save className="size-4" />حفظ التصميم</Button>}>
      <div className="grid gap-5 xl:grid-cols-[300px_1fr]">
        <div className="grid content-start gap-4 text-sm">
          <div>
            <p className="mb-1.5 text-xs font-semibold text-muted-foreground">حجم الطباعة</p>
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(CARD_SIZES) as CardSize[]).map((k) => (
                <button key={k} type="button" onClick={() => { setSize(k); setSel(null); }} data-testid={`card-size-${k}`}
                  className={cn("rounded-lg border px-2 py-1.5 text-start transition-colors", size === k ? "border-primary bg-primary font-semibold text-primary-foreground" : "hover:bg-muted")}>
                  {CARD_SIZES[k].label}<span className="block text-[11px] font-normal text-muted-foreground">{CARD_SIZES[k].hint}</span>
                </button>
              ))}
            </div>
          </div>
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
          <Label className="grid gap-1 text-xs">عنوان الكارت<Input value={design.title} onChange={(e) => set({ title: e.target.value })} data-testid="card-title" /></Label>
          <Label className="grid gap-1 text-xs">نص التذييل<Input value={design.footer} onChange={(e) => set({ footer: e.target.value })} data-testid="card-footer" /></Label>
          <label className="flex items-center gap-2"><Checkbox checked={design.show_logo} onCheckedChange={(c: boolean) => set({ show_logo: c })} data-testid="card-show-logo" />إظهار شعار العيادة</label>

          <div className="rounded-lg border p-3">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">العناصر ({CARD_SIZES[size].label})</p>
            <div className="grid gap-1">{(Object.keys(BLOCKS) as BlockKey[]).map((k) => (
              <div key={k} className={cn("flex items-center gap-2 rounded-md px-1.5 py-1", sel === k && "bg-sky-50 dark:bg-sky-950")}>
                <Checkbox checked={L[k].show} onCheckedChange={(c: boolean) => setBlock(k, { ...L[k], show: c })} data-testid={`card-block-toggle-${k}`} />
                <button type="button" className="flex-1 text-start" onClick={() => setSel(k)} data-testid={`card-block-select-${k}`}>{BLOCKS[k]}</button>
              </div>
            ))}</div>
            {sel && (
              <div className="mt-3 grid gap-1 border-t pt-3" data-testid="card-block-editor">
                <Label className="text-xs">حجم الخط — {BLOCKS[sel]} ({L[sel].fs.toFixed(1)})</Label>
                <input type="range" min={0.8} max={7} step={0.1} value={L[sel].fs} onChange={(e) => setBlock(sel, { ...L[sel], fs: Number(e.target.value) })} className="accent-primary" data-testid="card-font-size" />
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
              <VaccineCardView design={design} size={size} data={sample} style={{ width: "100%" }} testid="card-preview" editor={{ selected: sel, onSelect: setSel, onChange: setBlock }} />
            </div>
          </div>
          {dirty && <p className="mt-2 text-xs text-amber-700" data-testid="card-design-unsaved">لديك تعديلات غير محفوظة</p>}
        </div>
      </div>
    </Panel>
  );
}
