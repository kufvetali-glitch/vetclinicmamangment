// Owner field for forms: type a name or phone; an existing owner is picked automatically,
// otherwise the owner is registered as new when the form is saved (see resolveNewOwners).
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Phone, UserPlus, UserRound, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ldb, useCol } from "@/lib/localdb";
import { saveRecord } from "@/lib/sync";
import { cn } from "@/lib/utils";
import type { Rec } from "@/lib/types";

/** Form value of an owner field when the owner does not exist yet. */
export interface NewOwner { __new: true; full_name: string; phone: string }
export const isNewOwner = (v: unknown): v is NewOwner => !!v && typeof v === "object" && (v as NewOwner).__new === true;

/** Arabic-insensitive comparison: drops diacritics/tatweel/spaces and unifies alef, yaa and taa marbuta. */
export function normName(s: unknown): string {
  return String(s ?? "")
    .normalize("NFKC")
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}
const normPhone = (s: unknown) => {
  const d = String(s ?? "").replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).replace(/\D/g, "");
  return d.replace(/^00964|^964/, "0"); // +964 7xx… → 07xx…
};

/** Before saving: match typed owners to existing ones, or register the new ones and put their ids in place.
 *  Returns an error message instead (and saves nothing) when a new owner is incomplete. */
export async function resolveNewOwners(fields: { name: string; type?: string }[], vals: Record<string, unknown>): Promise<{ vals: Record<string, unknown>; problem?: string }> {
  const out = { ...vals };
  const all = (await ldb().col("owners").toArray()).filter((o) => !o.deleted);
  const pending: [string, NewOwner][] = [];
  for (const f of fields) {
    const v = out[f.name];
    if (f.type !== "owner" || !isNewOwner(v)) continue;
    const p = normPhone(v.phone);
    const byPhone = p.length >= 7 ? all.filter((o) => normPhone(o.phone) === p) : [];
    const byName = all.filter((o) => normName(o.full_name) === normName(v.full_name));
    const same = byPhone.length === 1 ? byPhone[0] : byName.length === 1 && (!p || normPhone(byName[0].phone) === p) ? byName[0] : undefined;
    if (same) { out[f.name] = same.id; continue; }
    if (byName.length > 1 && !p) return { vals, problem: `يوجد أكثر من مربي باسم «${v.full_name.trim()}» — اختر الصحيح من القائمة` };
    if (!v.full_name.trim()) return { vals, problem: "اكتب اسم المربي" };
    if (p.length < 7) return { vals, problem: "اكتب رقم هاتف المربي الجديد" };
    pending.push([f.name, v]);
  }
  for (const [name, v] of pending) {
    out[name] = await saveRecord("owners", { full_name: v.full_name.trim(), phone: v.phone.trim() }, `مربي: ${v.full_name.trim()}`);
  }
  return { vals: out };
}

export function OwnerCombo({ value, onChange, testid }: { value: unknown; onChange: (v: string | NewOwner) => void; testid: string }) {
  const owners = useCol("owners");
  const picked = typeof value === "string" && value ? owners.find((o) => o.id === value) : undefined;
  const fresh = isNewOwner(value) ? value : null;
  const [text, setText] = useState(fresh?.full_name ?? "");
  const [phone, setPhone] = useState(fresh?.phone ?? "");
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const q = normName(text);
  const qPhone = normPhone(text);
  const matches = useMemo(() => {
    if (!q && !qPhone) return [];
    return owners
      .filter((o) => !o.deleted)
      .map((o) => {
        const n = normName(o.full_name);
        const p = normPhone(o.phone);
        const score = n === q ? 0 : (qPhone.length >= 4 && p.includes(qPhone)) ? 1 : n.startsWith(q) ? 2 : n.includes(q) ? 3 : 9;
        return { o, score };
      })
      .filter((m) => m.score < 9)
      .sort((a, b) => a.score - b.score || String(a.o.full_name).localeCompare(String(b.o.full_name), "ar"))
      .slice(0, 8)
      .map((m) => m.o);
  }, [owners, q, qPhone]);
  const exact = owners.filter((o) => !o.deleted && q && normName(o.full_name) === q);
  const exactPhone = qPhone.length >= 7 ? owners.filter((o) => !o.deleted && normPhone(o.phone) === qPhone) : [];

  const choose = (o: Rec) => { onChange(o.id); setOpen(false); setText(""); setPhone(""); };
  const typeName = (t: string) => {
    setText(t);
    setOpen(true);
    setHi(0);
    // A full phone number that belongs to one owner picks them at once; a name is matched on leaving the field.
    const p = normPhone(t);
    const byPhone = p.length >= 7 && p.length === t.replace(/[\s+-]/g, "").length ? owners.filter((o) => !o.deleted && normPhone(o.phone) === p) : [];
    if (byPhone.length === 1) { choose(byPhone[0]); return; }
    onChange(t.trim() ? { __new: true, full_name: t, phone } : "");
  };

  if (picked) {
    return (
      <div className="flex items-center gap-2 rounded-md border border-primary/40 bg-primary/15 px-3 py-1.5 text-sm" data-testid={`${testid}-picked`}>
        <UserRound className="size-4 shrink-0 text-primary" />
        <span className="min-w-0 flex-1 truncate">
          <span className="font-medium">{picked.full_name}</span>
          {picked.phone && <span className="text-muted-foreground" dir="ltr"> · {picked.phone}</span>}
        </span>
        <span className="hidden items-center gap-1 text-xs text-primary sm:flex"><Check className="size-3.5" />مسجّل</span>
        <button type="button" className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="تغيير المربي"
          onClick={() => { onChange(""); setText(""); setOpen(true); }} data-testid={`${testid}-clear`}><X className="size-4" /></button>
      </div>
    );
  }

  const showNew = !!text.trim() && !exact.length && !exactPhone.length && !(open && matches.length > 0);
  return (
    <div ref={box} className="relative grid gap-1.5">
      <Input value={text} placeholder="اكتب اسم المربي أو رقم هاتفه…" autoComplete="off" data-testid={testid}
        onChange={(e) => typeName(e.target.value)} onFocus={() => setOpen(true)}
        onBlur={() => { if (exact.length === 1) choose(exact[0]); }}
        onKeyDown={(e) => {
          if (!open || !matches.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, matches.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          else if (e.key === "Enter") { e.preventDefault(); choose(matches[hi]); }
          else if (e.key === "Escape") setOpen(false);
        }} />
      {open && matches.length > 0 && (
        <div className="absolute inset-x-0 top-10 z-50 max-h-60 overflow-y-auto rounded-md border bg-popover p-1 shadow-lg" data-testid={`${testid}-list`}>
          {matches.map((o, i) => (
            <button key={o.id} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => choose(o)} onMouseEnter={() => setHi(i)}
              className={cn("flex w-full items-center gap-2 rounded px-2 py-1.5 text-start text-sm", i === hi && "bg-muted")}>
              <UserRound className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{o.full_name}</span>
              {o.phone && <span className="text-xs text-muted-foreground" dir="ltr">{o.phone}</span>}
            </button>
          ))}
        </div>
      )}
      {exact.length > 1 && (
        <p className="text-xs text-amber-600">يوجد {exact.length} مربين بهذا الاسم — اختر الصحيح من القائمة.</p>
      )}
      {showNew && (
        <div className="grid gap-1.5 rounded-md border border-dashed border-primary/40 bg-primary/15 p-2" data-testid={`${testid}-new`}>
          <p className="flex items-center gap-1.5 text-xs font-medium text-primary"><UserPlus className="size-3.5" />مربي جديد — سيُسجَّل تلقائياً عند الحفظ</p>
          <div className="relative">
            <Phone className="pointer-events-none absolute inset-y-0 left-2.5 my-auto size-3.5 text-muted-foreground" />
            <Input type="tel" dir="ltr" inputMode="tel" className="pl-8 text-end" placeholder="07XXXXXXXXX" value={phone} data-testid={`${testid}-new-phone`}
              onChange={(e) => {
                const p = e.target.value;
                setPhone(p);
                const hit = normPhone(p).length >= 7 ? owners.filter((o) => !o.deleted && normPhone(o.phone) === normPhone(p)) : [];
                if (hit.length === 1) { choose(hit[0]); return; } // the phone belongs to an existing owner
                onChange({ __new: true, full_name: text, phone: p });
              }} />
          </div>
        </div>
      )}
    </div>
  );
}
