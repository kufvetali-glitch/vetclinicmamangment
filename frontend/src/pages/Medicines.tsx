// Medicines & vaccines from the inventory, ordered by expiry, with expiry status against the clinic's warning window.
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, BellRing, FileSpreadsheet, Pencil, PillBottle, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DataTable, FormDialog, PageHeader, PendingDot, Pill, StatCard, useDialog, type Column } from "@/components/kit";
import { useData } from "@/lib/hooks";
import { saveRecord } from "@/lib/sync";
import { useSession } from "@/lib/session";
import { PRODUCT_FIELDS } from "@/lib/schema";
import { PRODUCT_CAT, addDays, daysBetween, exportXlsx, fmtDate, iqd, num, today } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Rec } from "@/lib/types";

type Status = "expired" | "soon" | "ok" | "none";
const STATUS: Record<Status, string> = { expired: "منتهي الصلاحية", soon: "قريب الانتهاء", ok: "صالح", none: "بدون تاريخ" };
const STATUS_CLS: Record<Status, string> = {
  expired: "border-rose-400 bg-rose-200 text-rose-950", soon: "border-amber-400 bg-amber-200 text-amber-950",
  ok: "border-emerald-400 bg-emerald-200 text-emerald-950", none: "bg-muted text-muted-foreground",
};
const MED_FIELDS = PRODUCT_FIELDS.map((f) => (f.name === "category" ? { ...f, options: { medicine: PRODUCT_CAT.medicine, vaccine: PRODUCT_CAT.vaccine } } : f));

export default function Medicines() {
  const d = useData();
  const { can, me } = useSession();
  const nav = useNavigate();
  const dlg = useDialog();
  const [status, setStatus] = useState<Status | "">("");
  const days = me.clinic?.expiry?.days ?? 30;
  const t = today();
  const soon = addDays(t, days);
  const st = (p: Rec): Status => (!p.expiry_date ? "none" : p.expiry_date < t ? "expired" : p.expiry_date <= soon ? "soon" : "ok");
  const meds = d.products.filter((p) => p.category === "medicine" || p.category === "vaccine")
    .sort((a, b) => String(a.expiry_date || "9999").localeCompare(String(b.expiry_date || "9999")));
  const rows = meds.filter((p) => !status || st(p) === status);
  const count = (s: Status) => meds.filter((p) => st(p) === s && Number(p.quantity) > 0).length;
  const low = meds.filter((p) => Number(p.quantity) <= Number(p.min_stock || 0)).length;
  const cols: Column[] = [
    { key: "name", label: "الدواء", render: (p) => <span className="flex items-center gap-1.5"><PendingDot rec={p} /><span className="font-medium">{p.name}</span></span> },
    { key: "category", label: "النوع", value: (p) => PRODUCT_CAT[p.category] ?? "", render: (p) => PRODUCT_CAT[p.category] ?? "" },
    { key: "manufacturer", label: "الشركة" },
    { key: "batch", label: "التشغيلة", className: "font-mono text-xs" },
    { key: "quantity", label: "المخزون", value: (p) => Number(p.quantity) || 0, render: (p) => <span className={cn("tnum font-semibold", Number(p.quantity) <= Number(p.min_stock || 0) && "text-rose-600")}>{num(p.quantity)} {p.unit}</span> },
    { key: "sale_price", label: "سعر البيع", value: (p) => Number(p.sale_price) || 0, render: (p) => <span className="tnum">{iqd(p.sale_price)}</span> },
    { key: "expiry_date", label: "تاريخ الانتهاء", value: (p) => p.expiry_date ?? "", render: (p) => <span className="tnum">{fmtDate(p.expiry_date) || "—"}</span> },
    { key: "status", label: "الحالة", value: (p) => STATUS[st(p)], render: (p) => {
      const s = st(p);
      const left = p.expiry_date ? daysBetween(t, p.expiry_date) : 0;
      return <Pill className={STATUS_CLS[s]} testid="medicine-status">{s === "soon" ? `ينتهي بعد ${left} يوم` : s === "expired" ? `منتهي منذ ${-left} يوم` : STATUS[s]}</Pill>;
    } },
    { key: "actions", label: "", render: (p) => can("edit") ? <Button size="icon-sm" variant="ghost" aria-label="تعديل" data-testid="medicine-edit-button" onClick={(e) => { e.stopPropagation(); dlg.show(p); }}><Pencil className="size-4" /></Button> : null },
  ];
  return (
    <div>
      <PageHeader title="الأدوية والصلاحية" subtitle={`مرتبطة بالمخزون — يصل تنبيه قبل ${days} يوماً من انتهاء الصلاحية`} icon={<PillBottle className="size-5" />}
        actions={<>
          <Button variant="outline" data-testid="medicines-export-button" onClick={() => exportXlsx("الأدوية", rows.map((p) => ({ الدواء: p.name, النوع: PRODUCT_CAT[p.category], الشركة: p.manufacturer, التشغيلة: p.batch, الكمية: p.quantity, الوحدة: p.unit, الصلاحية: p.expiry_date, الحالة: STATUS[st(p)] })))}><FileSpreadsheet className="size-4" />Excel</Button>
          {can("settings") && <Button variant="outline" onClick={() => nav("/settings?tab=reminders")} data-testid="medicines-alert-settings"><BellRing className="size-4" />إعدادات التنبيه</Button>}
          {can("create") && <Button onClick={() => dlg.show({ category: "medicine", quantity: 0, min_stock: 5 })} data-testid="medicines-add-button"><Plus className="size-4" />دواء جديد</Button>}
        </>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="أصناف الأدوية واللقاحات" value={meds.length} icon={<PillBottle className="size-5" />} testid="medicines-stat-total" />
        <StatCard label="منتهية الصلاحية (بالمخزون)" value={count("expired")} icon={<AlertTriangle className="size-5" />} testid="medicines-stat-expired" />
        <StatCard label={`تنتهي خلال ${days} يوماً`} value={count("soon")} icon={<BellRing className="size-5" />} testid="medicines-stat-soon" />
        <StatCard label="مخزون منخفض" value={low} icon={<AlertTriangle className="size-5" />} testid="medicines-stat-low" />
      </div>
      <DataTable testid="medicines-table" rows={rows} columns={cols} searchPlaceholder="ابحث باسم الدواء، الشركة، التشغيلة…"
        toolbar={<select className="field w-auto" value={status} onChange={(e) => setStatus(e.target.value as Status | "")} data-testid="medicines-filter-status">
          <option value="">كل الحالات</option>{(Object.keys(STATUS) as Status[]).map((k) => <option key={k} value={k}>{STATUS[k]}</option>)}</select>} />
      <FormDialog testid="medicine-form" title={dlg.initial.id ? "تعديل دواء" : "دواء جديد"} open={dlg.open} onOpenChange={dlg.setOpen} initial={dlg.initial}
        fields={dlg.initial.id ? MED_FIELDS.filter((f) => f.name !== "quantity") : MED_FIELDS}
        onSubmit={async (v) => { await saveRecord("products", { ...v, quantity: dlg.initial.id ? undefined : Number(v.quantity) || 0 }, `دواء: ${v.name}`); toast.success("تم حفظ الدواء"); }} />
    </div>
  );
}
