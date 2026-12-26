import { openPrint } from "@/lib/print";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Pill as PillIcon, Plus, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCancelButton, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AnimalSelect, DataTable, PageHeader, PendingDot, Pill, type Column } from "@/components/kit";
import { useCol } from "@/lib/localdb";
import { saveRecord } from "@/lib/sync";
import { useSession } from "@/lib/session";
import { ROUTES_ADMIN, addDays, fmtDate, today } from "@/lib/format";
import type { Rec } from "@/lib/types";

interface RxItem { drug: string; active_ingredient: string; concentration: string; dose: string; dose_unit: string; route: string; frequency: string; duration_days: number | ""; start_date: string; end_date: string; instructions: string }
const blank = (): RxItem => ({ drug: "", active_ingredient: "", concentration: "", dose: "", dose_unit: "", route: "PO", frequency: "", duration_days: "", start_date: today(), end_date: "", instructions: "" });

export function PrescriptionDialog({ open, onOpenChange, initial }: { open: boolean; onOpenChange: (o: boolean) => void; initial: Partial<Rec> }) {
  const { me } = useSession();
  const visits = useCol("visits");
  const [v, setV] = useState<Partial<Rec>>({});
  const [items, setItems] = useState<RxItem[]>([blank()]);
  const [seen, setSeen] = useState<Partial<Rec> | null>(null);
  if (open && seen !== initial) {
    setSeen(initial);
    setV({ date: today(), vet_name: `${me.member?.first_name ?? ""} ${me.member?.surname ?? ""}`.trim(), ...initial });
    setItems(initial.items?.length ? initial.items : [blank()]);
  }
  const animalVisits = visits.filter((x) => x.animal_id === v.animal_id);
  const setItem = (i: number, k: keyof RxItem, val: string | number) => setItems((s) => s.map((it, j) => {
    if (j !== i) return it;
    const n = { ...it, [k]: val };
    if ((k === "duration_days" || k === "start_date") && n.start_date && n.duration_days) n.end_date = addDays(n.start_date, Number(n.duration_days) - 1);
    return n;
  }));
  const submit = async () => {
    if (!v.animal_id) return toast.error("اختر الحيوان");
    const good = items.filter((i) => i.drug.trim());
    if (!good.length) return toast.error("أضف دواءً واحداً على الأقل");
    await saveRecord("prescriptions", { ...v, items: good }, "وصفة طبية");
    toast.success("تم حفظ الوصفة");
    onOpenChange(false);
  };
  const inp = (i: number, k: keyof RxItem, label: string, type = "text") => (
    <div className="grid gap-1"><Label className="text-[11px] text-muted-foreground">{label}</Label>
      <Input type={type} value={String(items[i][k] ?? "")} onChange={(e) => setItem(i, k, type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)} data-testid={`rx-item-${i}-${k}`} className="h-8" /></div>
  );
  return (
    <Dialog guarded open={open} onOpenChange={(o: boolean) => onOpenChange(o)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl" data-testid="prescription-form">
        <DialogHeader><DialogTitle>{initial.id ? "تعديل الوصفة" : "وصفة طبية جديدة"}</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="grid gap-1.5 sm:col-span-2"><Label className="text-xs">الحيوان *</Label><AnimalSelect value={v.animal_id ?? ""} onChange={(id, a) => setV((s) => ({ ...s, animal_id: id, owner_id: a?.owner_id }))} testid="prescription-form-animal_id" /></div>
          <div className="grid gap-1.5"><Label className="text-xs">الزيارة المرتبطة</Label>
            <select className="field" value={v.visit_id ?? ""} onChange={(e) => setV((s) => ({ ...s, visit_id: e.target.value }))} data-testid="prescription-form-visit_id">
              <option value="">— بدون —</option>{animalVisits.map((x) => <option key={x.id} value={x.id}>{fmtDate(x.visit_at)} · {x.diagnosis || x.complaint}</option>)}
            </select></div>
          <div className="grid gap-1.5"><Label className="text-xs">التاريخ</Label><Input type="date" value={v.date ?? ""} onChange={(e) => setV((s) => ({ ...s, date: e.target.value }))} data-testid="prescription-form-date" /></div>
          <div className="grid gap-1.5 sm:col-span-2"><Label className="text-xs">الطبيب</Label><Input value={v.vet_name ?? ""} onChange={(e) => setV((s) => ({ ...s, vet_name: e.target.value }))} data-testid="prescription-form-vet_name" /></div>
          <div className="grid gap-1.5 sm:col-span-2"><Label className="text-xs">ملاحظات عامة</Label><Input value={v.notes ?? ""} onChange={(e) => setV((s) => ({ ...s, notes: e.target.value }))} data-testid="prescription-form-notes" /></div>
        </div>
        <div className="space-y-3">
          {items.map((_, i) => (
            <div key={i} className="rounded-xl border bg-muted/30 p-3" data-testid="rx-item">
              <div className="mb-2 flex items-center justify-between"><span className="text-xs font-semibold">الدواء {i + 1}</span>
                {items.length > 1 && <Button variant="ghost" size="icon-sm" onClick={() => setItems((s) => s.filter((_, j) => j !== i))} aria-label="حذف" data-testid={`rx-item-${i}-remove`}><Trash2 className="size-4 text-destructive" /></Button>}</div>
              <div className="grid gap-2 sm:grid-cols-4">
                {inp(i, "drug", "اسم الدواء *")}{inp(i, "active_ingredient", "المادة الفعالة")}{inp(i, "concentration", "التركيز")}
                <div className="grid grid-cols-2 gap-1">{inp(i, "dose", "الجرعة")}{inp(i, "dose_unit", "الوحدة")}</div>
                <div className="grid gap-1"><Label className="text-[11px] text-muted-foreground">طريقة الإعطاء</Label>
                  <select className="field h-8" value={items[i].route} onChange={(e) => setItem(i, "route", e.target.value)} data-testid={`rx-item-${i}-route`}>{Object.entries(ROUTES_ADMIN).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
                {inp(i, "frequency", "عدد المرات يومياً")}{inp(i, "duration_days", "مدة العلاج (أيام)", "number")}{inp(i, "start_date", "تاريخ البدء", "date")}
                {inp(i, "end_date", "تاريخ الانتهاء", "date")}
                <div className="grid gap-1 sm:col-span-3"><Label className="text-[11px] text-muted-foreground">تعليمات الاستخدام</Label>
                  <Textarea rows={1} value={items[i].instructions} onChange={(e) => setItem(i, "instructions", e.target.value)} data-testid={`rx-item-${i}-instructions`} /></div>
              </div>
            </div>
          ))}
          <Button variant="outline" size="sm" onClick={() => setItems((s) => [...s, blank()])} data-testid="rx-add-item"><Plus className="size-4" />إضافة دواء</Button>
        </div>
        <DialogFooter>
          <DialogCancelButton data-testid="prescription-form-cancel">إلغاء</DialogCancelButton>
          <Button onClick={submit} data-testid="prescription-form-submit">حفظ الوصفة</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function Prescriptions() {
  const rx = useCol("prescriptions");
  const animals = useCol("animals");
  const am = useMemo(() => new Map(animals.map((a) => [a.id, a])), [animals]);
  const { can } = useSession();
  const nav = useNavigate();
  const [sp, setSp] = useSearchParams();
  const [dlg, setDlg] = useState<{ open: boolean; initial: Partial<Rec> }>({ open: false, initial: {} });
  useEffect(() => { if (sp.get("new")) { setDlg({ open: true, initial: { animal_id: sp.get("animal") ?? "" } }); setSp({}, { replace: true }); } }, [sp]); // eslint-disable-line react-hooks/exhaustive-deps
  const t = today();
  const cols: Column[] = [
    { key: "code", label: "الرقم", render: (r) => <span className="flex items-center gap-1.5 font-mono text-xs"><PendingDot rec={r} />{r.code ?? "…"}</span> },
    { key: "date", label: "التاريخ", value: (r) => r.date ?? "", render: (r) => <span className="tnum">{fmtDate(r.date)}</span> },
    { key: "animal", label: "الحيوان", value: (r) => am.get(r.animal_id)?.name ?? "—" },
    { key: "drugs", label: "الأدوية", value: (r) => (r.items ?? []).map((i: Rec) => i.drug).join("، ") },
    { key: "status", label: "حالة العلاج", value: (r) => ((r.items ?? []).some((i: Rec) => !i.end_date || i.end_date >= t) ? "جارٍ" : "منتهٍ"),
      render: (r) => (r.items ?? []).some((i: Rec) => !i.end_date || i.end_date >= t) ? <Pill className="border-sky-400 bg-sky-200 text-sky-950">جارٍ</Pill> : <Pill className="bg-muted">منتهٍ</Pill> },
    { key: "vet_name", label: "الطبيب" },
    { key: "actions", label: "", render: (r) => <span className="flex gap-1" onClick={(e) => e.stopPropagation()}>
      <Button size="icon-sm" variant="ghost" onClick={() => openPrint(`/print/prescription/${r.id}`)} aria-label="طباعة" data-testid="prescription-print-button"><Printer className="size-4" /></Button>
      {can("edit") && <Button size="sm" variant="ghost" onClick={() => setDlg({ open: true, initial: r })} data-testid="prescription-edit-button">تعديل</Button>}
    </span> },
  ];
  return (
    <div>
      <PageHeader title="العلاجات والوصفات الطبية" subtitle="الأدوية الموصوفة، الجرعات ومدد العلاج" icon={<PillIcon className="size-5" />}
        actions={can("create") && <Button onClick={() => setDlg({ open: true, initial: {} })} data-testid="prescriptions-add-button"><Plus className="size-4" />وصفة جديدة</Button>} />
      <DataTable testid="prescriptions-table" rows={rx} columns={cols} onRowClick={(r) => nav(`/animals/${r.animal_id}`)} searchPlaceholder="ابحث بالدواء أو الحيوان…" />
      <PrescriptionDialog open={dlg.open} onOpenChange={(o) => setDlg((s) => ({ ...s, open: o }))} initial={dlg.initial} />
    </div>
  );
}
