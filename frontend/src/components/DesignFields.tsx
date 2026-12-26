// Small inputs shared by the card, booklet, ID and QR-page designers.
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CARD_FONTS, type CardFont } from "@/lib/fonts";

/** A colour that may be left to the template ("" = automatic). */
export function ColorField({ label, value, auto, onChange, testid }: { label: string; value: string; auto: string; onChange: (v: string) => void; testid: string }) {
  return (
    <div className="grid gap-1">
      <Label className="text-xs">{label}</Label>
      <div className="flex items-center gap-1">
        <Input type="color" className="h-9 flex-1 p-1" value={value || auto} onChange={(e) => onChange(e.target.value)} aria-label={label} data-testid={testid} />
        {value ? <Button variant="ghost" size="icon-sm" onClick={() => onChange("")} aria-label={`${label}: تلقائي`} title="تلقائي"><X className="size-4" /></Button> : <span className="px-1 text-[11px] text-muted-foreground">تلقائي</span>}
      </div>
    </div>
  );
}

export function RangeField({ label, value, min, max, step = 1, onChange, testid }: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; testid: string }) {
  return (
    <Label className="grid gap-1 text-xs">{label}
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="accent-primary" data-testid={testid} /></Label>
  );
}

/** A slider that may be left to the template (null = automatic). */
export function AutoRange({ label, value, auto, min, max, step, show, onChange, testid }: { label: string; value?: number | null; auto: number; min: number; max: number; step: number; show: (n: number) => string; onChange: (v: number | null) => void; testid: string }) {
  const own = value !== null && value !== undefined;
  return (
    <div className="flex items-end gap-1">
      <div className="grid flex-1"><RangeField label={`${label} (${own ? show(value) : "تلقائي"})`} min={min} max={max} step={step} value={own ? value : auto} onChange={onChange} testid={testid} /></div>
      {own && <Button variant="ghost" size="icon-sm" onClick={() => onChange(null)} aria-label={`${label}: تلقائي`} title="تلقائي" data-testid={`${testid}-auto`}><X className="size-4" /></Button>}
    </div>
  );
}

export function FontField({ value, auto, onChange, testid }: { value: CardFont; auto: string; onChange: (v: CardFont) => void; testid: string }) {
  return (
    <Label className="grid gap-1 text-xs">نوع الخط
      <select className="field" value={value} onChange={(e) => onChange(e.target.value as CardFont)} data-testid={testid}>
        <option value="">تلقائي ({auto})</option>
        {Object.entries(CARD_FONTS).map(([k, f]) => <option key={k} value={k} style={{ fontFamily: f.css }}>{f.label}</option>)}
      </select></Label>
  );
}

/** Show/hide and rename a list of fields. */
export function FieldList({ fields, hidden, labels, onHidden, onLabels, prefix = "", testid }: {
  fields: [string, string][]; hidden: string[]; labels: Record<string, string>; onHidden: (v: string[]) => void; onLabels: (v: Record<string, string>) => void; prefix?: string; testid: string;
}) {
  return (
    <div className="grid gap-1.5">{fields.map(([k0, l]) => {
      const k = prefix + k0;
      return (
        <div key={k} className="flex items-center gap-2">
          <Checkbox checked={!hidden.includes(k)} onCheckedChange={(c: boolean) => onHidden(c ? hidden.filter((x) => x !== k) : [...hidden, k])} aria-label={`إظهار ${l}`} data-testid={`${testid}-${k0}`} />
          <Input className="h-8" maxLength={40} value={labels[k] ?? ""} placeholder={l} aria-label={`اسم ${l}`} data-testid={`${testid}-name-${k0}`}
            onChange={(e) => { const next = { ...labels }; if (e.target.value) next[k] = e.target.value; else delete next[k]; onLabels(next); }} />
        </div>
      );
    })}</div>
  );
}

export function MoveButtons({ index, count, onMove }: { index: number; count: number; onMove: (by: number) => void }) {
  return (
    <>
      <Button variant="ghost" size="icon-sm" disabled={index === 0} onClick={() => onMove(-1)} aria-label="تقديم"><ArrowUp className="size-4" /></Button>
      <Button variant="ghost" size="icon-sm" disabled={index === count - 1} onClick={() => onMove(1)} aria-label="تأخير"><ArrowDown className="size-4" /></Button>
    </>
  );
}
export function moved<T>(list: T[], i: number, by: number): T[] {
  const out = [...list];
  [out[i], out[i + by]] = [out[i + by], out[i]];
  return out;
}
