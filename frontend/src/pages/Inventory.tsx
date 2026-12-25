import { useMemo, useState } from "react";
import { ArrowDownToLine, FileSpreadsheet, Package, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DataTable, FormDialog, PageHeader, PendingDot, Pill, useDialog, type Column, type FieldDef } from "@/components/kit";
import { useData } from "@/lib/hooks";
import { saveRecord } from "@/lib/sync";
import { useSession } from "@/lib/session";
import { PRODUCT_FIELDS } from "@/lib/schema";
import { PRODUCT_CAT, addDays, exportXlsx, fmtDate, iqd, num, today } from "@/lib/format";
import { cn } from "@/lib/utils";

const MOVE_LABEL: Record<string, string> = { purchase: "شراء / إضافة", adjust: "تسوية", sale: "بيع", return: "إرجاع (إلغاء فاتورة)", opening: "رصيد افتتاحي" };

export default function Inventory() {
  const d = useData();
  const { can, me } = useSession();
  const expDays = me.clinic?.expiry?.days ?? 30;
  const dlg = useDialog();
  const move = useDialog();
  const [tab, setTab] = useState<"products" | "moves">("products");
  const [cat, setCat] = useState("");
  const t = today();
  const pm = useMemo(() => new Map(d.products.map((p) => [p.id, p])), [d.products]);
  const products = d.products.filter((p) => !cat || p.category === cat);
  const moveFields: FieldDef[] = [
    { name: "product_id", label: "المنتج", type: "select", required: true, options: Object.fromEntries(d.products.map((p) => [p.id, `${p.name} (متوفر ${p.quantity ?? 0})`])) },
    { name: "type", label: "نوع الحركة", type: "select", required: true, options: { purchase: "شراء / إضافة للمخزون", adjust: "تسوية (موجب أو سالب)" } },
    { name: "qty", label: "الكمية (سالبة للخصم في التسوية)", type: "number", required: true },
    { name: "unit_cost", label: "سعر الوحدة (د.ع)", type: "number" },
    { name: "supplier", label: "المورد / السبب" },
    { name: "date", label: "التاريخ", type: "date", required: true },
  ];
  const cols: Column[] = [
    { key: "name", label: "المنتج", render: (p) => <span className="flex items-center gap-1.5"><PendingDot rec={p} /><span className="font-medium">{p.name}</span></span> },
    { key: "category", label: "التصنيف", value: (p) => PRODUCT_CAT[p.category] ?? "", render: (p) => PRODUCT_CAT[p.category] ?? "" },
    { key: "manufacturer", label: "الشركة" },
    { key: "batch", label: "التشغيلة", className: "font-mono text-xs" },
    { key: "quantity", label: "الكمية", value: (p) => Number(p.quantity) || 0, render: (p) => <span className={cn("tnum font-semibold", Number(p.quantity) <= Number(p.min_stock || 0) && "text-rose-600")}>{num(p.quantity)} {p.unit}</span> },
    { key: "min_stock", label: "الحد الأدنى", className: "tnum" },
    { key: "purchase_price", label: "الشراء", value: (p) => Number(p.purchase_price) || 0, render: (p) => <span className="tnum">{iqd(p.purchase_price)}</span> },
    { key: "sale_price", label: "البيع", value: (p) => Number(p.sale_price) || 0, render: (p) => <span className="tnum">{iqd(p.sale_price)}</span> },
    { key: "expiry_date", label: "الصلاحية", value: (p) => p.expiry_date ?? "", render: (p) => (
      <span className="flex items-center gap-1 tnum">{fmtDate(p.expiry_date)}
        {p.expiry_date && p.expiry_date < t && <Pill className="border-rose-400 bg-rose-200 text-rose-950">منتهي</Pill>}
        {p.expiry_date && p.expiry_date >= t && p.expiry_date <= addDays(t, expDays) && <Pill className="border-amber-400 bg-amber-200 text-amber-950">قريب</Pill>}</span>) },
    { key: "actions", label: "", render: (p) => can("edit") ? <Button size="icon-sm" variant="ghost" aria-label="تعديل" data-testid="product-edit-button" onClick={(e) => { e.stopPropagation(); dlg.show(p); }}><Pencil className="size-4" /></Button> : null },
  ];
  const moves = [...d.stock_moves].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
  const moveCols: Column[] = [
    { key: "date", label: "التاريخ", render: (m) => <span className="tnum">{fmtDate(m.date)}</span> },
    { key: "product", label: "المنتج", value: (m) => pm.get(m.product_id)?.name ?? "—" },
    { key: "type", label: "النوع", value: (m) => MOVE_LABEL[m.type] ?? m.type },
    { key: "qty", label: "الكمية", value: (m) => Number(m.qty), render: (m) => <span className={cn("tnum font-medium", Number(m.qty) < 0 ? "text-rose-600" : "text-emerald-700")}>{Number(m.qty) > 0 ? "+" : ""}{num(m.qty)}</span> },
    { key: "ref", label: "المرجع", value: (m) => m.ref || m.supplier || "" },
    { key: "created_by", label: "بواسطة" },
  ];
  const value = d.products.reduce((s, p) => s + (Number(p.quantity) || 0) * (Number(p.purchase_price) || 0), 0);
  return (
    <div>
      <PageHeader title="المخزون" subtitle={`قيمة المخزون بسعر الشراء: ${iqd(value)} — تُخصم الكميات تلقائياً عند البيع`} icon={<Package className="size-5" />}
        actions={<>
          <Button variant="outline" data-testid="inventory-export-button" onClick={() => exportXlsx("المخزون", d.products.map((p) => ({ المنتج: p.name, التصنيف: PRODUCT_CAT[p.category], الشركة: p.manufacturer, التشغيلة: p.batch, الكمية: p.quantity, "الحد الأدنى": p.min_stock, "سعر الشراء": p.purchase_price, "سعر البيع": p.sale_price, الإنتاج: p.production_date, الصلاحية: p.expiry_date })))}><FileSpreadsheet className="size-4" />Excel</Button>
          {can("create") && <Button variant="outline" onClick={() => move.show({ type: "purchase", date: t })} disabled={!d.products.length} data-testid="inventory-add-move"><ArrowDownToLine className="size-4" />حركة مخزون</Button>}
          {can("create") && <Button onClick={() => dlg.show({ category: "medicine", quantity: 0, min_stock: 5 })} data-testid="inventory-add-product"><Plus className="size-4" />منتج جديد</Button>}
        </>} />
      <div className="mb-3 flex gap-2">
        {(["products", "moves"] as const).map((k) => (
          <button key={k} type="button" onClick={() => setTab(k)} data-testid={`inventory-tab-${k}`} className={cn("rounded-full border px-3 py-1.5 text-sm transition-colors", tab === k ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted")}>
            {k === "products" ? `المنتجات (${d.products.length})` : `سجل الحركات (${moves.length})`}</button>
        ))}
      </div>
      {tab === "products" ? (
        <DataTable testid="products-table" rows={products} columns={cols} searchPlaceholder="ابحث باسم المنتج، الشركة، التشغيلة…"
          toolbar={<select className="field w-auto" value={cat} onChange={(e) => setCat(e.target.value)} data-testid="products-filter-category"><option value="">كل التصنيفات</option>{Object.entries(PRODUCT_CAT).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>} />
      ) : <DataTable testid="stock-moves-table" rows={moves} columns={moveCols} />}
      <FormDialog testid="product-form" title={dlg.initial.id ? "تعديل منتج" : "منتج جديد"} open={dlg.open} onOpenChange={dlg.setOpen} initial={dlg.initial}
        fields={dlg.initial.id ? PRODUCT_FIELDS.filter((f) => f.name !== "quantity") : PRODUCT_FIELDS}
        onSubmit={async (v) => { await saveRecord("products", { ...v, quantity: dlg.initial.id ? undefined : Number(v.quantity) || 0 }, `منتج: ${v.name}`); toast.success("تم حفظ المنتج"); }} />
      <FormDialog testid="stock-move-form" title="حركة مخزون" open={move.open} onOpenChange={move.setOpen} initial={move.initial} fields={moveFields}
        onSubmit={async (v) => {
          const qty = Number(v.qty);
          if (v.type === "purchase" && qty <= 0) { toast.error("كمية الشراء يجب أن تكون موجبة"); throw new Error("qty"); }
          await saveRecord("stock_moves", { ...v, qty }, "حركة مخزون");
          toast.success("تم تسجيل الحركة — ستُحدَّث الكمية بعد المزامنة");
        }} />
    </div>
  );
}
