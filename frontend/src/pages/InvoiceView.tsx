import { openPrint } from "@/lib/print";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Ban, MessageCircle, Plus, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Empty, PendingDot, Pill } from "@/components/kit";
import { INVOICE_TYPE, customerOf, invCode } from "@/components/Receipt";
import { useRec } from "@/lib/localdb";
import { useData } from "@/lib/hooks";
import { saveRecord } from "@/lib/sync";
import { useSession } from "@/lib/session";
import { INVOICE_BADGE, INVOICE_STATUS, PAY_METHOD, fmtDate, iqd, invoiceTotals, today, waLink } from "@/lib/format";
import type { Rec } from "@/lib/types";

export function InvoiceDoc({ inv, d }: { inv: Rec; d: ReturnType<typeof useData> }) {
  const { me } = useSession();
  const c = me.clinic!;
  const cust = customerOf(inv, d.owners);
  const animal = d.animals.find((a) => a.id === inv.animal_id);
  const t = invoiceTotals(inv, d.payments);
  const pays = d.payments.filter((p) => p.invoice_id === inv.id);
  return (
    <div className="rounded-2xl border bg-card p-6 shadow-sm print:border-0 print:shadow-none" data-testid="invoice-document">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
        <div className="flex items-center gap-3">
          {c.logo && <img src={c.logo} alt="" className="size-14 rounded-lg object-cover" />}
          <div><p className="font-heading text-lg font-semibold">{c.name}</p><p className="text-xs text-muted-foreground">{[c.governorate, c.district, c.address].filter(Boolean).join(" — ")}</p><p className="text-xs text-muted-foreground" dir="ltr">{c.phone}</p></div>
        </div>
        <div className="text-end">
          <p className="text-xl font-bold" data-testid="invoice-type">{INVOICE_TYPE[inv.type ?? "clinic"] ?? "فاتورة"}</p>
          <p className="font-mono text-sm" data-testid="invoice-code">{invCode(inv)}</p>
          <p className="text-sm text-muted-foreground">{fmtDate(inv.date)}</p>
          <Pill className={INVOICE_BADGE[t.status]} testid="invoice-view-status">{INVOICE_STATUS[t.status]}</Pill>
        </div>
      </div>
      <div className="grid gap-2 py-4 text-sm sm:grid-cols-2">
        <p><span className="text-muted-foreground">الزبون: </span><span data-testid="invoice-customer">{cust.name}</span> {cust.phone && <span dir="ltr">({cust.phone})</span>}</p>
        {animal && <p><span className="text-muted-foreground">الحيوان: </span>{animal.name} <span className="font-mono text-xs">{animal.code}</span></p>}
      </div>
      <table className="w-full text-sm">
        <thead className="bg-muted/60 text-xs"><tr><th className="p-2 text-start">البند</th><th className="p-2 text-start">الكمية</th><th className="p-2 text-start">السعر</th><th className="p-2 text-start">المجموع</th></tr></thead>
        <tbody>{(inv.items ?? []).map((it: Rec, i: number) => (
          <tr key={i} className="border-b"><td className="p-2">{it.description} {it.kind === "product" && <span className="text-xs text-muted-foreground">(منتج)</span>}</td><td className="p-2 tnum">{it.qty}</td><td className="p-2 tnum">{iqd(it.unit_price)}</td><td className="p-2 tnum">{iqd(it.qty * it.unit_price)}</td></tr>
        ))}</tbody>
      </table>
      <div className="ms-auto mt-4 max-w-xs space-y-1 text-sm">
        <div className="flex justify-between"><span>المجموع</span><span className="tnum">{iqd(t.subtotal)}</span></div>
        {Number(inv.discount) > 0 && <div className="flex justify-between"><span>الخصم</span><span className="tnum">- {iqd(inv.discount)}</span></div>}
        <div className="flex justify-between border-t pt-1 text-base font-bold"><span>الإجمالي</span><span className="tnum" data-testid="invoice-view-total">{iqd(t.total)}</span></div>
        <div className="flex justify-between text-emerald-700"><span>المدفوع</span><span className="tnum" data-testid="invoice-view-paid">{iqd(t.paid)}</span></div>
        <div className="flex justify-between font-semibold text-rose-600"><span>المتبقي</span><span className="tnum" data-testid="invoice-view-remaining">{iqd(t.remaining)}</span></div>
      </div>
      {pays.length > 0 && (
        <div className="mt-4"><p className="mb-1 text-xs font-semibold text-muted-foreground">سجل الدفعات</p>
          <ul className="text-sm">{pays.map((p) => <li key={p.id} className="flex justify-between border-b py-1" data-testid="invoice-payment-item"><span>{fmtDate(p.date)} · {PAY_METHOD[p.method] ?? p.method}</span><span className="tnum">{iqd(p.amount)}</span></li>)}</ul></div>
      )}
      {inv.status === "cancelled" && <p className="mt-4 rounded-lg bg-muted p-2 text-sm">ملغاة: {inv.cancel_reason}</p>}
      {inv.notes && <p className="mt-4 text-sm text-muted-foreground">{inv.notes}</p>}
    </div>
  );
}

export default function InvoiceView() {
  const { id } = useParams();
  const inv = useRec("invoices", id);
  const d = useData();
  const { can, me } = useSession();
  const [pay, setPay] = useState(false);
  const [amount, setAmount] = useState<number | "">("");
  const [method, setMethod] = useState("cash");
  if (inv === undefined) return null;
  if (!inv) return <Empty text="الفاتورة غير موجودة" testid="invoice-not-found" />;
  const t = invoiceTotals(inv, d.payments);
  const addPayment = async () => {
    const a = Number(amount);
    if (!a || a <= 0) return toast.error("أدخل مبلغاً صحيحاً");
    if (a > t.remaining) return toast.error("المبلغ أكبر من المتبقي");
    await saveRecord("payments", { invoice_id: inv.id, owner_id: inv.owner_id ?? "", amount: a, date: today(), method }, "دفعة");
    toast.success("تم تسجيل الدفعة");
    setPay(false); setAmount("");
  };
  const cancel = async () => {
    const reason = prompt("سبب إلغاء الفاتورة (ستعاد كميات المنتجات للمخزون):");
    if (!reason) return;
    await saveRecord("invoices", { id: inv.id, status: "cancelled", cancel_reason: reason }, "إلغاء فاتورة");
    toast.success("تم إلغاء الفاتورة");
  };
  const cust = customerOf(inv, d.owners);
  const share = `${INVOICE_TYPE[inv.type ?? "clinic"]} ${invCode(inv)} من ${me.clinic?.name}\nالإجمالي: ${iqd(t.total)}\nالمدفوع: ${iqd(t.paid)}\nالمتبقي: ${iqd(t.remaining)}`;
  const print = (s: string) => openPrint(`/print/invoice/${inv.id}?size=${s}`);
  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 no-print">
        <Link to="/invoices" className="text-sm text-primary hover:underline">← الفواتير</Link>
        <div className="flex flex-wrap gap-2">
          <PendingDot rec={inv} />
          {can("invoices") && t.remaining > 0 && inv.status !== "cancelled" && <Button onClick={() => { setAmount(t.remaining); setPay(true); }} data-testid="invoice-add-payment"><Plus className="size-4" />تسجيل دفعة</Button>}
          <div className="flex overflow-hidden rounded-lg border" title="تعمل الطباعة بدون إنترنت">
            <Button variant="ghost" className="rounded-none" onClick={() => print("a4")} data-testid="invoice-print-button"><Printer className="size-4" />A4</Button>
            <Button variant="ghost" className="rounded-none border-s" onClick={() => print("80")} data-testid="invoice-print-80">إيصال 80مم</Button>
            <Button variant="ghost" className="rounded-none border-s" onClick={() => print("58")} data-testid="invoice-print-58">58مم</Button>
          </div>
          {cust.phone && <Button variant="outline" render={<a href={waLink(cust.phone, share)} target="_blank" rel="noreferrer" />} data-testid="invoice-share-whatsapp"><MessageCircle className="size-4" />مشاركة</Button>}
          {can("invoices") && can("edit") && inv.status !== "cancelled" && <Button variant="outline" className="text-destructive" onClick={cancel} data-testid="invoice-cancel-button"><Ban className="size-4" />إلغاء</Button>}
        </div>
      </div>
      <InvoiceDoc inv={inv} d={d} />
      <Dialog guarded open={pay} onOpenChange={(o: boolean) => setPay(o)}>
        <DialogContent data-testid="payment-form">
          <DialogHeader><DialogTitle>تسجيل دفعة — المتبقي {iqd(t.remaining)}</DialogTitle></DialogHeader>
          <div className="grid gap-3">
            <div className="grid gap-1.5"><Label className="text-xs">المبلغ (د.ع)</Label><Input type="number" value={amount} onChange={(e) => setAmount(e.target.value === "" ? "" : Number(e.target.value))} data-testid="payment-form-amount" /></div>
            <div className="grid gap-1.5"><Label className="text-xs">طريقة الدفع</Label><select className="field" value={method} onChange={(e) => setMethod(e.target.value)} data-testid="payment-form-method">{Object.entries(PAY_METHOD).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          </div>
          <DialogFooter><Button onClick={addPayment} data-testid="payment-form-submit">حفظ الدفعة</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
