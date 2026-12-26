// The controls that open when something in a design's preview is pressed.
import { useEffect, useRef, type ReactNode } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import { AutoRange, ColorField, FontField } from "@/components/DesignFields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import type { PartStyle } from "@/lib/types";

const pct = (n: number) => `${Math.round(n * 100)}%`;
const fixed = (n: number) => n.toFixed(2).replace(/\.?0+$/, "");
const pill = (on: boolean) => cn("flex-1 rounded-lg border px-2 py-1.5 text-center text-xs transition-colors", on ? "border-primary bg-primary font-semibold text-primary-foreground" : "hover:bg-muted");

/** Takes the place of the settings while something is selected; `up` leads to the element or page it belongs to. */
export function Inspector({ id, title, onClose, up, children }: { id: string; title: string; onClose: () => void; up?: { label: string; go: () => void }; children: ReactNode }) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = box.current, aside = el?.closest("aside");
    if (aside) { aside.scrollTop = 0; return; }
    // under the preview on phones, beside it on wide screens
    const frame = requestAnimationFrame(() => { const r = el?.getBoundingClientRect(), top = parseFloat(el ? getComputedStyle(el).scrollMarginTop : "0"); if (r && (r.top < top - 4 || r.top > window.innerHeight * 0.75)) el!.scrollIntoView({ block: "start" }); });
    return () => cancelAnimationFrame(frame);
  }, [id]);
  return (
    <section ref={box} className="grid scroll-mt-[calc(45vh+5rem)] content-start gap-3 rounded-lg border-2 border-sky-400 p-3 text-sm xl:scroll-mt-24" data-testid="inspector">
      <div className="flex items-center gap-1.5">
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="كل الإعدادات" title="كل الإعدادات" data-testid="inspector-close"><ArrowRight className="size-4" /></Button>
        <h3 className="min-w-0 flex-1 truncate font-semibold" data-testid="inspector-title">{title}</h3>
        {up && <Button variant="outline" size="sm" onClick={up.go} data-testid="inspector-up">{up.label}</Button>}
      </div>
      {children}
    </section>
  );
}

/** Which side of a field is being changed: its name or what is printed in it. */
export function PartTabs<T extends string>({ tabs, value, onChange }: { tabs: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return <div className="flex gap-1" role="tablist">{tabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={value === k} onClick={() => onChange(k)} className={pill(value === k)} data-testid={`part-face-${k}`}>{l}</button>)}</div>;
}

/** Every choice of one part. `align` names its two sides when the text can be aligned; `all` copies the look to the parts like it. */
export function StyleFields({ value: s = {}, onChange, color, bg = "#ffffff", bold = false, align, all }: {
  value?: PartStyle; onChange: (p: PartStyle) => void; color: string; bg?: string; bold?: boolean; align?: readonly [string, string]; all?: { label: string; apply: () => void };
}) {
  const set = (p: Partial<PartStyle>) => onChange({ ...s, ...p });
  const own = Object.entries(s).some(([k, v]) => k !== "w" && v !== null && v !== undefined && v !== "");
  return (
    <div className="grid gap-3" data-testid="part-style">
      <AutoRange label="الحجم" value={s.fs} auto={1} min={0.3} max={4} step={0.05} show={pct} onChange={(fs) => set({ fs })} testid="part-fs" />
      <div className="grid grid-cols-2 gap-2">
        <ColorField label="اللون" value={s.color ?? ""} auto={color} onChange={(v) => set({ color: v })} testid="part-color" />
        <ColorField label="الخلفية" value={s.bg ?? ""} auto={bg} onChange={(v) => set({ bg: v })} testid="part-bg" />
      </div>
      <FontField value={s.font ?? ""} auto="خط العنصر" onChange={(font) => set({ font })} testid="part-font" />
      <label className="flex items-center gap-2"><Checkbox checked={s.bold ?? bold} onCheckedChange={(c: boolean) => set({ bold: c })} data-testid="part-bold" />خط عريض</label>
      {align && <div className="flex gap-1">{([["", "تلقائي"], ["start", align[0]], ["center", "وسط"], ["end", align[1]]] as const).map(([v, l]) => <button key={v} type="button" onClick={() => set({ align: v })} className={pill((s.align ?? "") === v)} data-testid={`part-align-${v || "auto"}`}>{l}</button>)}</div>}
      <details className="rounded-lg border p-2.5"><summary className="cursor-pointer text-xs font-semibold text-muted-foreground">التباعد</summary><div className="mt-2 grid gap-3">
        <AutoRange label="بين الأسطر" value={s.lh} auto={1.3} min={0.8} max={3} step={0.05} show={fixed} onChange={(lh) => set({ lh })} testid="part-lh" />
        <AutoRange label="بين الحروف الإنجليزية والأرقام" value={s.ls} auto={0} min={-0.1} max={1} step={0.01} show={fixed} onChange={(ls) => set({ ls })} testid="part-ls" />
        <AutoRange label="بين الكلمات" value={s.ws} auto={0} min={-0.2} max={3} step={0.05} show={fixed} onChange={(ws) => set({ ws })} testid="part-ws" />
      </div></details>
      <div className="flex flex-wrap gap-1.5">
        {all && <Button variant="outline" size="sm" onClick={all.apply} data-testid="part-all">{all.label}</Button>}
        {own && <Button variant="ghost" size="sm" onClick={() => onChange(s.w ? { w: s.w } : {})} data-testid="part-reset"><RotateCcw className="size-4" />الشكل الأصلي</Button>}
      </div>
    </div>
  );
}
