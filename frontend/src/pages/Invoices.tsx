import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FileSpreadsheet, Package, Plus, Receipt, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogCancelButton, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AnimalSelect, DataTable, OwnerSelect, PageHeader, PendingDot, Pill, type Column } from "@/components/kit";
import { INVOICE_TYPE, customerOf, invCode } from "@/components/Receipt";
import { cn } from "@/lib/utils";
import { useData } from "@/lib/hooks";
import { saveRecord } from "@/lib/sync";
import { useSession } from "@/lib/session";
import { useLook } from "@/lib/look";
import { INVOICE_BADGE, INVOICE_STATUS, PAY_METHOD, exportXlsx, fmtDate, iqd, invoiceTotals, today } from "@/lib/format";
import type { Rec } from "@/lib/types";

interface Line { kind: "service" | "product"; product_id: string; description: string; qty: number; unit_price: number; add_stock?: boolean }
const blankLine = (products = false): Line => ({ kind: products ? "product" : "service", product_id: "", description: "", qty: 1, unit_price: 0 });

export function InvoiceDialog({ open, onOpenChange, initial, mode = "clinic" }: { open: boolean; onOpenChange: (o: boolean) => void; initial: Partial<Rec>; mode?: "clinic" | "products" }) {
  const isP = mode === "products";
  const d = useData();
  const nav = useNavigate();
  const [v, setV] = useState<Partial<Rec>>({});
  const [lines, setLines] = useState<Line[]>([]);
  const [paid, setPaid] = useState<number | "">("");
  const [seen, setSeen] = useState<Partial<Rec> | null>(null);
  const [busy, setBusy] = useState(false);
  const fromRx = (rxId: string) => {
    const rx = d.prescriptions.find((r) => r.id === rxId);
    if (!rx) return;
    const add: Line[] = (rx.items ?? []).map((it: Rec) => {
      const p = d.products.find((x) => x.name.trim() === String(it.drug).trim());
      return p ? { kind: "product", product_id: p.id, description: p.name, qty: 1, unit_price: Number(p.sale_price) || 0 } : { kind: "service", product_id: "", description: it.drug, qty: 1, unit_price: 0 };
    });
    setLines((s) => [...s.filter((l) => l.description), ...add]);
  };
  if (open && seen !== initial) {
    setSeen(initial);
    setV({ date: today(), discount: 0, payment_method: "cash", status: "active", type: mode, ...initial });
    setLines([isP ? blankLine(true) : { kind: "service", product_id: "", description: "كشف طبي", qty: 1, unit_price: 0 }]);
    setPaid("");
    if (initial.prescription_id) setTimeout(() => fromRx(initial.prescription_id), 0);
  }
  const subtotal = lines.reduce((s, l) => s + l.qty * l.unit_price, 0);
  const total = Math.max(0, subtotal - (Number(v.discount) || 0));
  const setLine = (i: number, p: Partial<Line>) => setLines((s) => s.map((l, j) => (j === i ? { ...l, ...p } : l)));
  const submit = async () => {
    const items = lines.filter((l) => l.description.trim() && l.qty > 0);
    if (!items.length) return toast.error("أضف بنداً واحداً على الأقل");
    for (const l of items) {
      const p = l.product_id && d.products.find((x) => x.id === l.product_id);
      if (p && l.qty > Number(p.quantity || 0)) return toast.error(`الكمية المطلوبة من "${p.name}" أكبر من المتوفر (${p.quantity ?? 0})`);
    }
    if (Number(paid) > total) return toast.error("المبلغ المدفوع أكبر من الإجمالي");
    setBusy(true);
    try {
      const saved: Line[] = [];
      for (const { add_stock, ...l } of items) {
        let pid = l.product_id;
        if (isP && !pid && add_stock) // manual line → new inventory product, opening stock = sold qty, then sold from it
          pid = await saveRecord("products", { name: l.description.trim(), category: "other", sale_price: l.unit_price, purchase_price: 0, quantity: l.qty, min_stock: 0 }, `منتج: ${l.description}`);
        saved.push({ ...l, product_id: pid, kind: pid ? "product" : "service" } as Line);
      }
      const id = await saveRecord("invoices", { ...v, items: saved }, "فاتورة");
      if (Number(paid) > 0) await saveRecord("payments", { invoice_id: id, owner_id: v.owner_id ?? "", amount: Number(paid), date: v.date, method: v.payment_method }, "دفعة");
      toast.success("تم إنشاء الفاتورة");
      onOpenChange(false);
      nav(`/invoices/${id}`);
    } finally { setBusy(false); }
  };
  const ownerRx = d.prescriptions.filter((r) => !v.animal_id || r.animal_id === v.animal_id);
  return (
    <Dialog guarded open={open} onOpenChange={(o: boolean) => onOpenChange(o)}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl" data-testid="invoice-form">
        <DialogHeader><DialogTitle>{isP ? "فاتورة منتجات — بيع مباشر من المخزون" : "فاتورة / عملية بيع جديدة"}</DialogTitle></DialogHeader>
        {isP ? (
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="grid gap-1.5"><Label className="text-xs">اسم الزبون (اختياري)</Label><Input value={v.customer_name ?? ""} onChange={(e) => setV((s) => ({ ...s, customer_name: e.target.value }))} placeholder="زبون عابر" data-testid="invoice-form-customer_name" /></div>
            <div className="grid gap-1.5"><Label className="text-xs">هاتف الزبون (اختياري)</Label><Input dir="ltr" value={v.customer_phone ?? ""} onChange={(e) => setV((s) => ({ ...s, customer_phone: e.target.value }))} placeholder="07XXXXXXXXX" data-testid="invoice-form-customer_phone" /></div>
            <div className="grid gap-1.5"><Label className="text-xs">أو مربٍ مسجل</Label><OwnerSelect value={v.owner_id ?? ""} onChange={(id) => setV((s) => ({ ...s, owner_id: id }))} testid="invoice-form-owner_id" allowEmpty="— بدون —" /></div>
            <div className="grid gap-1.5"><Label className="text-xs">التاريخ</Label><Input type="date" value={v.date ?? ""} onChange={(e) => setV((s) => ({ ...s, date: e.target.value }))} data-testid="invoice-form-date" /></div>
          </div>
        ) : (
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="grid gap-1.5"><Label className="text-xs">المربي (اختياري للبيع المباشر)</Label><OwnerSelect value={v.owner_id ?? ""} onChange={(id) => setV((s) => ({ ...s, owner_id: id, animal_id: "" }))} testid="invoice-form-owner_id" allowEmpty="— زبون مباشر —" /></div>
          <div className="grid gap-1.5"><Label className="text-xs">الحيوان</Label><AnimalSelect value={v.animal_id ?? ""} ownerId={v.owner_id || undefined} onChange={(id, a) => setV((s) => ({ ...s, animal_id: id, owner_id: a?.owner_id ?? s.owner_id }))} testid="invoice-form-animal_id" /></div>
          <div className="grid gap-1.5"><Label className="text-xs">ربط بوصفة طبية</Label>
            <select className="field" value={v.prescription_id ?? ""} data-testid="invoice-form-prescription_id" onChange={(e) => { setV((s) => ({ ...s, prescription_id: e.target.value })); if (e.target.value) fromRx(e.target.value); }}>
              <option value="">— بدون —</option>{ownerRx.map((r) => <option key={r.id} value={r.id}>{r.code ?? "وصفة"} · {fmtDate(r.date)}</option>)}
            </select></div>
          <div className="grid gap-1.5"><Label className="text-xs">التاريخ</Label><Input type="date" value={v.date ?? ""} onChange={(e) => setV((s) => ({ ...s, date: e.target.value }))} data-testid="invoice-form-date" /></div>
        </div>
        )}
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-xs text-muted-foreground"><tr><th className="p-2 text-start">النوع</th><th className="p-2 text-start">البند</th><th className="w-20 p-2 text-start">الكمية</th><th className="w-32 p-2 text-start">السعر</th><th className="w-32 p-2 text-start">المجموع</th><th className="w-10" /></tr></thead>
            <tbody>{lines.map((l, i) => (
              <tr key={i} className="border-t" data-testid="invoice-line">
                <td className="p-1.5">{isP ? <span className={cn("text-xs", l.product_id ? "text-emerald-700" : "text-muted-foreground")} data-testid={`invoice-line-${i}-source`}>{l.product_id ? "من المخزون" : "يدوي"}</span> : <select className="field h-8" value={l.kind} onChange={(e) => setLine(i, { kind: e.target.value as Line["kind"], product_id: "", description: "" })} data-testid={`invoice-line-${i}-kind`}><option value="service">خدمة</option><option value="product">منتج / دواء</option></select>}</td>
                <td className="p-1.5">{isP ? (
                  <div className="grid gap-1">
                    <Input className="h-8" list="invoice-products-list" value={l.description} placeholder="اكتب اسم المنتج أو اختره من المخزون" data-testid={`invoice-line-${i}-name`}
                      onChange={(e) => { const name = e.target.value; const p = d.products.find((x) => x.name.trim() === name.trim()); setLine(i, p ? { description: p.name, product_id: p.id, kind: "product", unit_price: Number(p.sale_price) || l.unit_price, add_stock: false } : { description: name, product_id: "", kind: "service" }); }} />
                    {l.product_id ? <span className="text-[11px] text-emerald-700">متوفر {d.products.find((x) => x.id === l.product_id)?.quantity ?? 0} {d.products.find((x) => x.id === l.product_id)?.unit ?? ""} — يُخصم من المخزون</span>
                      : l.description.trim() ? <label className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><input type="checkbox" className="accent-primary" checked={!!l.add_stock} onChange={(e) => setLine(i, { add_stock: e.target.checked })} data-testid={`invoice-line-${i}-add-stock`} />بند يدوي لا يمس المخزون — أو أضفه كمنتج جديد في المخزون</label> : null}
                  </div>
                ) : l.kind === "product" ? (
                  <select className="field h-8" value={l.product_id} data-testid={`invoice-line-${i}-product`} onChange={(e) => { const p = d.products.find((x) => x.id === e.target.value); setLine(i, { product_id: e.target.value, description: p?.name ?? "", unit_price: Number(p?.sale_price) || 0 }); }}>
                    <option value="">— اختر منتجاً —</option>{d.products.map((p) => <option key={p.id} value={p.id}>{p.name} (متوفر {p.quantity ?? 0})</option>)}
                  </select>) : <Input className="h-8" value={l.description} onChange={(e) => setLine(i, { description: e.target.value })} placeholder="مثال: كشف، عملية، تحليل" data-testid={`invoice-line-${i}-description`} />}</td>
                <td className="p-1.5"><Input className="h-8" type="number" min={1} value={l.qty} onChange={(e) => setLine(i, { qty: Number(e.target.value) || 0 })} data-testid={`invoice-line-${i}-qty`} /></td>
                <td className="p-1.5"><Input className="h-8" type="number" min={0} value={l.unit_price} onChange={(e) => setLine(i, { unit_price: Number(e.target.value) || 0 })} data-testid={`invoice-line-${i}-price`} /></td>
                <td className="p-1.5 tnum">{iqd(l.qty * l.unit_price)}</td>
                <td className="p-1.5"><Button variant="ghost" size="icon-sm" onClick={() => setLines((s) => s.filter((_, j) => j !== i))} aria-label="حذف البند" data-testid={`invoice-line-${i}-remove`}><Trash2 className="size-4 text-destructive" /></Button></td>
              </tr>
            ))}</tbody>
          </table>
          <datalist id="invoice-products-list">{d.products.map((p) => <option key={p.id} value={p.name}>{`متوفر ${p.quantity ?? 0} · ${iqd(p.sale_price)}`}</option>)}</datalist>
          <div className="border-t p-2"><Button variant="ghost" size="sm" onClick={() => setLines((s) => [...s, blankLine(isP)])} data-testid="invoice-add-line"><Plus className="size-4" />إضافة بند</Button></div>
        </div>
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="grid gap-1.5"><Label className="text-xs">الخصم (د.ع)</Label><Input type="number" min={0} value={v.discount ?? 0} onChange={(e) => setV((s) => ({ ...s, discount: Number(e.target.value) || 0 }))} data-testid="invoice-form-discount" /></div>
          <div className="grid gap-1.5"><Label className="text-xs">طريقة الدفع</Label><select className="field" value={v.payment_method} onChange={(e) => setV((s) => ({ ...s, payment_method: e.target.value }))} data-testid="invoice-form-payment_method">{Object.entries(PAY_METHOD).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="grid gap-1.5"><Label className="text-xs">المبلغ المدفوع الآن</Label><Input type="number" min={0} value={paid} placeholder="0" onChange={(e) => setPaid(e.target.value === "" ? "" : Number(e.target.value))} data-testid="invoice-form-paid" /></div>
          <div className="rounded-xl bg-primary/15 p-3 text-sm">
            <div className="flex justify-between"><span>المجموع</span><span className="tnum">{iqd(subtotal)}</span></div>
            <div className="flex justify-between font-bold text-primary"><span>الإجمالي</span><span className="tnum" data-testid="invoice-form-total">{iqd(total)}</span></div>
            <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => setPaid(total)} data-testid="invoice-form-pay-full">دفع كامل المبلغ</Button>
          </div>
        </div>
        <Input placeholder="ملاحظات" value={v.notes ?? ""} onChange={(e) => setV((s) => ({ ...s, notes: e.target.value }))} data-testid="invoice-form-notes" />
        <DialogFooter>
          <DialogCancelButton data-testid="invoice-form-cancel">إلغاء</DialogCancelButton>
          <Button onClick={submit} disabled={busy} data-testid="invoice-form-submit">إنشاء الفاتورة</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function Invoices() {
  const d = useData();
  const nav = useNavigate();
  const { name } = useLook();
  const { can } = useSession();
  const [sp, setSp] = useSearchParams();
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [dlg, setDlg] = useState<{ open: boolean; initial: Partial<Rec>; mode?: "clinic" | "products" }>({ open: false, initial: {} });
  useEffect(() => {
    if (sp.get("new")) { setDlg({ open: true, initial: { owner_id: sp.get("owner") ?? "", animal_id: sp.get("animal") ?? "", prescription_id: sp.get("prescription") ?? "" } }); setSp({}, { replace: true }); }
  }, [sp]); // eslint-disable-line react-hooks/exhaustive-deps
  const tot = (i: Rec) => invoiceTotals(i, d.payments);
  const rows = d.invoices.filter((i) => (!status || tot(i).status === status) && (!type || (i.type ?? "clinic") === type));
  const custName = (i: Rec) => customerOf(i, d.owners).name;
  const cols: Column[] = [
    { key: "code", label: "رقم الفاتورة", render: (i) => <span className="flex items-center gap-1.5 font-mono text-xs"><PendingDot rec={i} />{invCode(i)}</span> },
    { key: "type", label: "النوع", value: (i) => INVOICE_TYPE[i.type ?? "clinic"], render: (i) => <Pill className={i.type === "products" ? "border-sky-400 bg-sky-200 text-sky-950" : "bg-muted"} testid="invoice-type-badge">{INVOICE_TYPE[i.type ?? "clinic"]}</Pill> },
    { key: "date", label: "التاريخ", render: (i) => <span className="tnum">{fmtDate(i.date)}</span> },
    { key: "owner", label: "الزبون", value: custName },
    { key: "total", label: "الإجمالي", value: (i) => tot(i).total, render: (i) => <span className="tnum font-medium">{iqd(tot(i).total)}</span> },
    { key: "paid", label: "المدفوع", value: (i) => tot(i).paid, render: (i) => <span className="tnum">{iqd(tot(i).paid)}</span> },
    { key: "remaining", label: "المتبقي", value: (i) => tot(i).remaining, render: (i) => <span className="tnum text-rose-600">{iqd(tot(i).remaining)}</span> },
    { key: "status", label: "الحالة", value: (i) => INVOICE_STATUS[tot(i).status], render: (i) => <Pill className={INVOICE_BADGE[tot(i).status]} testid="invoice-status-badge">{INVOICE_STATUS[tot(i).status]}</Pill> },
  ];
  return (
    <div>
      <PageHeader title={name("bills", "المبيعات والفواتير")} subtitle="فواتير الخدمات والأدوية والدفعات" icon={<Receipt className="size-5" />}
        actions={<>
          <Button variant="outline" data-testid="invoices-export-button" onClick={() => exportXlsx("الفواتير", rows.map((i) => ({ الرقم: invCode(i), النوع: INVOICE_TYPE[i.type ?? "clinic"], التاريخ: i.date, الزبون: custName(i), الإجمالي: tot(i).total, المدفوع: tot(i).paid, المتبقي: tot(i).remaining, الحالة: INVOICE_STATUS[tot(i).status] })))}><FileSpreadsheet className="size-4" />Excel</Button>
          {can("invoices") && can("create") && <Button variant="outline" onClick={() => setDlg({ open: true, initial: {}, mode: "products" })} data-testid="invoices-add-products-button"><Package className="size-4" />فاتورة منتجات</Button>}
          {can("invoices") && can("create") && <Button onClick={() => setDlg({ open: true, initial: {}, mode: "clinic" })} data-testid="invoices-add-button"><Plus className="size-4" />فاتورة جديدة</Button>}
        </>} />
      <DataTable testid="invoices-table" rows={rows} columns={cols} onRowClick={(i) => nav(`/invoices/${i.id}`)} searchPlaceholder="ابحث برقم الفاتورة أو اسم الزبون…"
        toolbar={<div className="flex gap-2">
          <select className="field w-auto" value={type} onChange={(e) => setType(e.target.value)} data-testid="invoices-filter-type"><option value="">كل الأنواع</option>{Object.entries(INVOICE_TYPE).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <select className="field w-auto" value={status} onChange={(e) => setStatus(e.target.value)} data-testid="invoices-filter-status"><option value="">كل الحالات</option>{Object.entries(INVOICE_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </div>} />
      <InvoiceDialog open={dlg.open} onOpenChange={(o) => setDlg((s) => ({ ...s, open: o }))} initial={dlg.initial} mode={dlg.mode} />
    </div>
  );
}
