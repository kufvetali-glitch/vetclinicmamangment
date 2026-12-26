// Shared building blocks: page header, stat card, badge, data table, record form dialog.
import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { ArrowDownUp, Camera, Search, X } from "lucide-react";
import { motion } from "motion/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCancelButton, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { useCol } from "@/lib/localdb";
import { fileToDataUrl } from "@/lib/format";
import type { Rec } from "@/lib/types";
import { OwnerCombo, resolveNewOwners } from "@/components/OwnerCombo";

export function PageHeader({ title, subtitle, icon, actions }: { title: string; subtitle?: string; icon?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3 no-print">
      <div className="flex items-center gap-3">
        {icon && <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">{icon}</div>}
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold leading-snug sm:text-3xl" data-testid="page-title">{title}</h1>
          {subtitle && <p className="text-base text-muted-foreground">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, icon, tone = "primary", hint, testid, onClick }: { label: string; value: ReactNode; icon: ReactNode; tone?: "primary" | "sky" | "amber" | "rose" | "emerald" | "slate"; hint?: string; testid: string; onClick?: () => void }) {
  const tones = { primary: "bg-primary text-primary-foreground", sky: "bg-[#2F5FE0] text-white", amber: "bg-[#FFC21F] text-[#3A2700]", rose: "bg-[#C62828] text-white", emerald: "bg-[#1F7A45] text-white", slate: "bg-[#3D4860] text-white" };
  return (
    <motion.button type="button" whileHover={{ y: -2 }} onClick={onClick} data-testid={testid}
      className={cn("flex min-w-0 flex-col justify-between gap-1.5 rounded-xl border bg-card p-3 text-start sm:p-4 shadow-sm transition-shadow hover:shadow-md", !onClick && "cursor-default")}>
      <div className="flex w-full items-start justify-between gap-2">
        <p className="min-w-0 text-sm font-medium text-muted-foreground">{label}</p>
        <div className={cn("grid size-9 shrink-0 place-items-center rounded-lg sm:size-10", tones[tone])}>{icon}</div>
      </div>
      {/* the figure has the card's whole width, so an amount is never cut off */}
      <div className="w-full">
        <p className="tnum text-lg font-bold leading-snug sm:text-xl">{value}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
    </motion.button>
  );
}

/** A table whose rows turn into labelled blocks on phones; the labels are its own column headings. */
export function StackTable({ className, ...props }: ComponentProps<"table">) {
  const ref = useRef<HTMLTableElement>(null);
  // after every render, since rows come and go
  useLayoutEffect(() => {
    const t = ref.current, heads = [...(t?.tHead?.rows[0]?.cells ?? [])].map((h) => h.textContent?.trim() ?? "");
    for (const row of t?.tBodies[0]?.rows ?? []) [...row.cells].forEach((c, i) => { if (heads[i] && c.colSpan === 1) c.dataset.label = heads[i]; else delete c.dataset.label; });
  });
  return <table ref={ref} className={cn("stack-table w-full text-sm", className)} {...props} />;
}

export function Pill({ className, children, testid }: { className?: string; children: ReactNode; testid?: string }) {
  return <span data-testid={testid} className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 sm:whitespace-nowrap text-xs font-medium", className)}>{children}</span>;
}

export function PendingDot({ rec }: { rec: Rec }) {
  if (!rec._pending) return null;
  return <span title="بانتظار المزامنة" className="inline-block size-2 rounded-full bg-amber-500 animate-pulse-dot text-amber-500" />;
}

export function Panel({ title, actions, children, className, testid }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; testid?: string }) {
  return (
    <section data-testid={testid} className={cn("animate-rise rounded-xl border bg-card shadow-sm", className)}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <h2 className="text-sm font-semibold">{title}</h2>
          {actions}
        </div>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Empty({ text, testid }: { text: string; testid?: string }) {
  return <p data-testid={testid} className="py-8 text-center text-sm text-muted-foreground">{text}</p>;
}

export interface Column {
  key: string;
  label: string;
  render?: (r: Rec) => ReactNode;
  value?: (r: Rec) => string | number;
  className?: string;
}

const PHONE = "(max-width: 767px)";
function usePhone() {
  return useSyncExternalStore((cb) => { const m = window.matchMedia(PHONE); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); }, () => window.matchMedia(PHONE).matches);
}

export function DataTable({ rows, columns, onRowClick, testid, searchPlaceholder = "بحث...", toolbar, empty = "لا توجد سجلات" }: { rows: Rec[]; columns: Column[]; onRowClick?: (r: Rec) => void; testid: string; searchPlaceholder?: string; toolbar?: ReactNode; empty?: string }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [limit, setLimit] = useState(100);
  const phone = usePhone();
  const cell = (r: Rec, c: Column) => (c.render ? c.render(r) : String(c.value ? c.value(r) : r[c.key] ?? "—") || "—");
  const val = (r: Rec, c: Column) => (c.value ? c.value(r) : (r[c.key] ?? ""));
  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    let out = term ? rows.filter((r) => columns.some((c) => String(val(r, c)).toLowerCase().includes(term)) || String(r.code ?? "").toLowerCase().includes(term)) : rows;
    if (sort) {
      const c = columns.find((x) => x.key === sort.key)!;
      out = [...out].sort((a, b) => {
        const x = val(a, c), y = val(b, c);
        return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "ar")) * sort.dir;
      });
    }
    return out;
  }, [rows, q, sort, columns]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="rounded-xl border bg-card shadow-sm animate-rise" data-testid={testid}>
      <div className="flex flex-wrap items-center gap-2 border-b p-3 no-print">
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute start-2.5 inset-y-0 my-auto size-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={searchPlaceholder} className="ps-8" data-testid={`${testid}-search`} />
        </div>
        {toolbar}
        {phone && (
          <select className="field w-auto" aria-label="ترتيب" data-testid={`${testid}-sort`} value={sort ? `${sort.key}:${sort.dir}` : ""}
            onChange={(e) => { const [key, dir] = e.target.value.split(":"); setSort(key ? { key, dir: dir === "1" ? 1 : -1 } : null); }}>
            <option value="">الترتيب</option>
            {columns.filter((c) => c.label).flatMap((c) => [<option key={c.key} value={`${c.key}:1`}>{c.label} (تصاعدي)</option>, <option key={`${c.key}-`} value={`${c.key}:-1`}>{c.label} (تنازلي)</option>])}
          </select>
        )}
        <span className="text-sm text-muted-foreground tnum">{shown.length} سجل</span>
      </div>
      <div className="overflow-x-auto">
        {phone ? (
          // On a phone each record is a card, so nothing hides behind a sideways scroll.
          <ul className="divide-y">
            {shown.slice(0, limit).map((r) => (
              <li key={r.id} data-testid={`${testid}-row`} onClick={() => onRowClick?.(r)} className={cn("grid grid-cols-2 gap-x-4 gap-y-2.5 p-4", onRowClick && "cursor-pointer active:bg-accent")}>
                {columns.map((c) => (
                  <div key={c.key} className={cn("min-w-0 break-words", !c.label && "col-span-2")}>
                    {c.label && <span className="block text-xs text-muted-foreground">{c.label}</span>}
                    <span className={cn("block text-base", c.className)}>{cell(r, c)}</span>
                  </div>
                ))}
              </li>
            ))}
          </ul>
        ) : <table className="w-full text-sm">
          <thead className="bg-muted/60 text-xs text-muted-foreground">
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={cn("whitespace-nowrap px-3 py-2.5 text-start font-medium", c.className)}>
                  <button type="button" className="inline-flex items-center gap-1 hover:text-foreground" data-testid={`${testid}-sort-${c.key}`}
                    onClick={() => setSort((s) => (s?.key === c.key ? { key: c.key, dir: s.dir === 1 ? -1 : 1 } : { key: c.key, dir: 1 }))}>
                    {c.label}
                    <ArrowDownUp className={cn("size-3 opacity-40", sort?.key === c.key && "opacity-100 text-primary")} />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.slice(0, limit).map((r) => (
              <tr key={r.id} onClick={() => onRowClick?.(r)} data-testid={`${testid}-row`}
                className={cn("border-t transition-colors", onRowClick && "cursor-pointer hover:bg-accent/60")}>
                {columns.map((c) => (
                  <td key={c.key} className={cn("px-3 py-3 align-middle", c.className)}>{cell(r, c)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>}
        {shown.length === 0 && <Empty text={empty} testid={`${testid}-empty`} />}
        {shown.length > limit && (
          <div className="border-t p-2 text-center no-print">
            <Button variant="ghost" size="sm" onClick={() => setLimit((l) => l + 200)}>عرض المزيد</Button>
          </div>
        )}
      </div>
    </div>
  );
}

export interface FieldDef {
  name: string;
  label: string;
  type?: "text" | "number" | "date" | "datetime" | "textarea" | "select" | "owner" | "animal" | "product" | "image" | "email" | "tel";
  options?: Record<string, string>;
  required?: boolean;
  full?: boolean;
  placeholder?: string;
}

export function OwnerSelect({ value, onChange, testid, allowEmpty }: { value: string; onChange: (v: string) => void; testid: string; allowEmpty?: string }) {
  const owners = useCol("owners");
  return (
    <select className="field" value={value} onChange={(e) => onChange(e.target.value)} data-testid={testid}>
      <option value="">{allowEmpty ?? "— اختر المربي —"}</option>
      {owners.map((o) => <option key={o.id} value={o.id}>{o.full_name} {o.phone ? `· ${o.phone}` : ""}</option>)}
    </select>
  );
}

export function AnimalSelect({ value, onChange, testid, ownerId }: { value: string; onChange: (v: string, a?: Rec) => void; testid: string; ownerId?: string }) {
  const animals = useCol("animals");
  const owners = useCol("owners");
  const om = new Map(owners.map((o) => [o.id, o.full_name]));
  const list = ownerId ? animals.filter((a) => a.owner_id === ownerId) : animals;
  return (
    <select className="field" value={value} onChange={(e) => onChange(e.target.value, animals.find((a) => a.id === e.target.value))} data-testid={testid}>
      <option value="">— اختر الحيوان —</option>
      {list.map((a) => <option key={a.id} value={a.id}>{a.code ?? "جديد"} · {a.name} ({om.get(a.owner_id) ?? "—"})</option>)}
    </select>
  );
}

function ImageField({ value, onChange, testid }: { value: string; onChange: (v: string) => void; testid: string }) {
  return (
    <div className="flex items-center gap-3">
      {value ? <img src={value} alt="" className="size-14 rounded-lg border object-cover" /> : <div className="grid size-14 place-items-center rounded-lg border border-dashed text-muted-foreground"><Camera className="size-5" /></div>}
      <label className="cursor-pointer rounded-md border px-3 py-1.5 text-sm transition-colors hover:bg-muted">
        التقاط / رفع صورة
        <input type="file" accept="image/*" capture="environment" className="hidden" data-testid={testid}
          onChange={async (e) => { const f = e.target.files?.[0]; if (f) onChange(await fileToDataUrl(f)); }} />
      </label>
      {value && <Button type="button" variant="ghost" size="icon-sm" aria-label="إزالة الصورة" onClick={() => onChange("")}><X className="size-4" /></Button>}
    </div>
  );
}

export function FieldInput({ f, value, onChange, testid }: { f: FieldDef; value: unknown; onChange: (v: unknown, extra?: Rec) => void; testid: string }) {
  const v = value === undefined || value === null ? "" : String(value);
  switch (f.type) {
    case "textarea": return <Textarea value={v} onChange={(e) => onChange(e.target.value)} rows={2} data-testid={testid} />;
    case "select": return (
      <select className="field" value={v} onChange={(e) => onChange(e.target.value)} data-testid={testid}>
        <option value="">— اختر —</option>
        {Object.entries(f.options ?? {}).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
    );
    case "owner": return <OwnerCombo value={value} onChange={onChange} testid={testid} />;
    case "animal": return <AnimalSelect value={v} onChange={(id, a) => onChange(id, a)} testid={testid} />;
    case "image": return <ImageField value={v} onChange={onChange} testid={testid} />;
    case "number": return <Input type="number" step="any" inputMode="decimal" value={v} onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))} data-testid={testid} />;
    case "datetime": return <Input type="datetime-local" value={v.slice(0, 16)} onChange={(e) => onChange(e.target.value)} data-testid={testid} />;
    default: return <Input type={f.type ?? "text"} dir={f.type === "email" || f.type === "tel" ? "ltr" : undefined} className={f.type === "tel" || f.type === "email" ? "text-end" : ""} value={v} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} data-testid={testid} />;
  }
}

export function FormDialog({ open, onOpenChange, title, fields, initial, onSubmit, testid, submitLabel = "حفظ" }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; fields: FieldDef[]; initial: Record<string, unknown>; onSubmit: (values: Record<string, unknown>) => Promise<void> | void; testid: string; submitLabel?: string }) {
  const [vals, setVals] = useState<Record<string, unknown>>(initial);
  const [busy, setBusy] = useState(false);
  const [key, setKey] = useState(initial);
  if (key !== initial) { setKey(initial); setVals(initial); }
  const submit = async () => {
    const miss = fields.find((f) => f.required && (vals[f.name] === undefined || vals[f.name] === ""));
    if (miss) return toast.error(`الحقل مطلوب: ${miss.label}`);
    setBusy(true);
    try {
      const r = await resolveNewOwners(fields, vals);
      if (r.problem) return void toast.error(r.problem);
      await onSubmit(r.vals);
      onOpenChange(false);
    } finally { setBusy(false); }
  };
  return (
    <Dialog guarded open={open} onOpenChange={(o: boolean) => onOpenChange(o)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl" data-testid={testid}>
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          {fields.map((f) => (
            <div key={f.name} className={cn("grid gap-1.5", (f.full || f.type === "image") && "sm:col-span-2")}>
              <Label className="text-sm">{f.label}{f.required && <span className="text-destructive"> *</span>}</Label>
              <FieldInput f={f} value={vals[f.name]} testid={`${testid}-${f.name}`}
                onChange={(v, extra) => setVals((s) => ({ ...s, [f.name]: v, ...(f.type === "animal" && extra ? { owner_id: extra.owner_id } : {}) }))} />
            </div>
          ))}
        </div>
        <DialogFooter>
          <DialogCancelButton data-testid={`${testid}-cancel`}>إلغاء</DialogCancelButton>
          <Button onClick={submit} disabled={busy} data-testid={`${testid}-submit`}>{submitLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function useDialog<T = Record<string, unknown>>() {
  const [state, setState] = useState<{ open: boolean; initial: T }>({ open: false, initial: {} as T });
  return { open: state.open, initial: state.initial, show: (initial: T) => setState({ open: true, initial }), setOpen: (o: boolean) => setState((s) => ({ ...s, open: o })) };
}
