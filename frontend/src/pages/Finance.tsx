import { useMemo, useState } from "react";
import { Coins, FileSpreadsheet, Pencil, Plus, Trash2, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataTable, FormDialog, PageHeader, StatCard, useDialog, type Column } from "@/components/kit";
import { useData } from "@/lib/hooks";
import { deleteRecord, saveRecord } from "@/lib/sync";
import { useSession } from "@/lib/session";
import { EXPENSE_FIELDS } from "@/lib/schema";
import { EXPENSE_CAT, PAY_METHOD, exportXlsx, fmtDate, iqd, invoiceTotals, today } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Rec } from "@/lib/types";

export function pnl(d: ReturnType<typeof useData>, from: string, to: string) {
  const inRange = (s: string) => { const x = String(s ?? "").slice(0, 10); return (!from || x >= from) && (!to || x <= to); };
  const pm = new Map(d.products.map((p) => [p.id, p]));
  const invs = d.invoices.filter((i) => i.status !== "cancelled" && inRange(i.date));
  const sales = invs.reduce((s, i) => s + invoiceTotals(i, d.payments).total, 0);
  const cogs = invs.reduce((s, i) => s + (i.items ?? []).reduce((x: number, it: Rec) => x + (it.product_id ? (Number(it.qty) || 0) * (Number(pm.get(it.product_id)?.purchase_price) || 0) : 0), 0), 0);
  const collected = d.payments.filter((p) => inRange(p.date)).reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const expenses = d.expenses.filter((e) => inRange(e.date)).reduce((s, e) => s + (Number(e.amount) || 0), 0);
  return { sales, cogs, collected, expenses, profit: sales - cogs - expenses };
}

export default function Finance() {
  const d = useData();
  const { can } = useSession();
  const dlg = useDialog();
  const t = today();
  const [from, setFrom] = useState(t.slice(0, 8) + "01");
  const [to, setTo] = useState(t);
  const [tab, setTab] = useState<"expenses" | "payments">("expenses");
  const p = useMemo(() => pnl(d, from, to), [d, from, to]);
  const im = useMemo(() => new Map(d.invoices.map((i) => [i.id, i])), [d.invoices]);
  const om = useMemo(() => new Map(d.owners.map((o) => [o.id, o])), [d.owners]);
  const expCols: Column[] = [
    { key: "date", label: "التاريخ", render: (e) => <span className="tnum">{fmtDate(e.date)}</span> },
    { key: "description", label: "الوصف" },
    { key: "category", label: "التصنيف", value: (e) => EXPENSE_CAT[e.category] ?? "" },
    { key: "amount", label: "المبلغ", value: (e) => Number(e.amount) || 0, render: (e) => <span className="tnum font-medium">{iqd(e.amount)}</span> },
    { key: "created_by", label: "بواسطة" },
    { key: "actions", label: "", render: (e) => <span className="flex gap-1">
      {can("edit") && <Button size="icon-sm" variant="ghost" aria-label="تعديل" onClick={() => dlg.show(e)} data-testid="expense-edit-button"><Pencil className="size-4" /></Button>}
      {can("delete") && <Button size="icon-sm" variant="ghost" aria-label="حذف" onClick={() => confirm("حذف المصروف؟") && deleteRecord("expenses", e.id)} data-testid="expense-delete-button"><Trash2 className="size-4 text-destructive" /></Button>}
    </span> },
  ];
  const payCols: Column[] = [
    { key: "date", label: "التاريخ", render: (x) => <span className="tnum">{fmtDate(x.date)}</span> },
    { key: "invoice", label: "الفاتورة", value: (x) => im.get(x.invoice_id)?.code ?? "—", className: "font-mono text-xs" },
    { key: "owner", label: "الزبون", value: (x) => om.get(x.owner_id)?.full_name ?? "زبون مباشر" },
    { key: "method", label: "الطريقة", value: (x) => PAY_METHOD[x.method] ?? x.method },
    { key: "amount", label: "المبلغ", value: (x) => Number(x.amount) || 0, render: (x) => <span className="tnum font-medium text-emerald-700">{iqd(x.amount)}</span> },
    { key: "created_by", label: "استلمها" },
  ];
  const inRange = (s: string) => { const x = String(s ?? "").slice(0, 10); return (!from || x >= from) && (!to || x <= to); };
  const expenses = d.expenses.filter((e) => inRange(e.date));
  const payments = d.payments.filter((x) => inRange(x.date));
  return (
    <div>
      <PageHeader title="المالية والمصروفات" subtitle="الإيرادات، المصروفات وصافي الربح" icon={<Wallet className="size-5" />}
        actions={<>
          <div className="flex min-w-0 flex-wrap items-center gap-1 text-xs text-muted-foreground">من<Input type="date" className="w-36 min-w-0" value={from} onChange={(e) => setFrom(e.target.value)} data-testid="finance-from" />إلى<Input type="date" className="w-36 min-w-0" value={to} onChange={(e) => setTo(e.target.value)} data-testid="finance-to" /></div>
          {can("create") && <Button onClick={() => dlg.show({ date: t, category: "other" })} data-testid="finance-add-expense"><Plus className="size-4" />مصروف</Button>}
        </>} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatCard testid="finance-sales" label="المبيعات (فواتير)" value={iqd(p.sales)} icon={<TrendingUp className="size-5" />} tone="sky" />
        <StatCard testid="finance-collected" label="الإيرادات المحصّلة" value={iqd(p.collected)} icon={<Coins className="size-5" />} tone="emerald" />
        <StatCard testid="finance-cogs" label="تكلفة المنتجات المباعة" value={iqd(p.cogs)} icon={<TrendingDown className="size-5" />} tone="slate" />
        <StatCard testid="finance-expenses" label="المصروفات" value={iqd(p.expenses)} icon={<TrendingDown className="size-5" />} tone="amber" />
        <StatCard testid="finance-profit" label="صافي الربح" value={<span className={p.profit < 0 ? "text-rose-600" : "text-emerald-700"}>{iqd(p.profit)}</span>} icon={<Wallet className="size-5" />} />
      </div>
      <div className="mb-3 mt-6 flex flex-wrap items-center gap-2">
        {(["expenses", "payments"] as const).map((k) => (
          <button key={k} type="button" onClick={() => setTab(k)} data-testid={`finance-tab-${k}`} className={cn("rounded-full border px-3 py-1.5 text-sm transition-colors", tab === k ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted")}>
            {k === "expenses" ? `المصروفات (${expenses.length})` : `المدفوعات المستلمة (${payments.length})`}</button>
        ))}
        <Button variant="outline" size="sm" className="ms-auto" data-testid="finance-export" onClick={() => tab === "expenses"
          ? exportXlsx("المصروفات", expenses.map((e) => ({ التاريخ: e.date, الوصف: e.description, التصنيف: EXPENSE_CAT[e.category], المبلغ: e.amount })))
          : exportXlsx("المدفوعات", payments.map((x) => ({ التاريخ: x.date, الفاتورة: im.get(x.invoice_id)?.code, الزبون: om.get(x.owner_id)?.full_name, الطريقة: PAY_METHOD[x.method], المبلغ: x.amount })))}><FileSpreadsheet className="size-4" />Excel</Button>
      </div>
      {tab === "expenses" ? <DataTable testid="expenses-table" rows={expenses} columns={expCols} /> : <DataTable testid="payments-table" rows={payments} columns={payCols} />}
      <FormDialog testid="expense-form" title={dlg.initial.id ? "تعديل مصروف" : "مصروف جديد"} open={dlg.open} onOpenChange={dlg.setOpen} initial={dlg.initial} fields={EXPENSE_FIELDS}
        onSubmit={async (v) => { await saveRecord("expenses", v, "مصروف"); toast.success("تم حفظ المصروف"); }} />
    </div>
  );
}
