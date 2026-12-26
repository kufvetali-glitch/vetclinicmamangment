import { printPage } from "@/lib/print";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { BarChart3, FileSpreadsheet, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Empty, PageHeader, StatCard } from "@/components/kit";
import { useData } from "@/lib/hooks";
import { useSession } from "@/lib/session";
import { apiGet } from "@/lib/api";
import { pnl } from "@/pages/Finance";
import { ANIMAL_STATUS, EXPENSE_CAT, INVOICE_STATUS, PERM_LABEL, PRODUCT_CAT, ROLE_LABEL, SEX, SPECIES, ageText, exportXlsx, iqd, invoiceTotals, today } from "@/lib/format";
import type { Member, Rec } from "@/lib/types";
import { cn } from "@/lib/utils";

type RType = "animals" | "owners" | "vaccinations" | "visits" | "diagnoses" | "treatments" | "medicines" | "sales" | "pnl" | "expenses" | "inventory" | "staff";
const R_LABEL: Record<RType, string> = {
  animals: "تقرير الحيوانات", owners: "تقرير المربين", vaccinations: "تقرير اللقاحات", visits: "تقرير الزيارات", diagnoses: "تقرير الأمراض",
  treatments: "تقرير العلاجات", medicines: "تقرير الأدوية المباعة", sales: "تقرير المبيعات", pnl: "الأرباح والخسائر", expenses: "تقرير المصروفات",
  inventory: "تقرير المخزون", staff: "تقرير الموظفين",
};
const FIN: RType[] = ["sales", "pnl", "expenses", "medicines"];

export default function Reports() {
  const d = useData();
  const { can, me, offline } = useSession();
  const t = today();
  const [type, setType] = useState<RType>("animals");
  const [from, setFrom] = useState(t.slice(0, 5) + "01-01");
  const [to, setTo] = useState(t);
  const staff = useQuery({ queryKey: ["staff"], queryFn: () => apiGet<Member[]>("/staff"), enabled: type === "staff" && can("staff") && !offline });
  const am = useMemo(() => new Map(d.animals.map((a) => [a.id, a])), [d.animals]);
  const om = useMemo(() => new Map(d.owners.map((o) => [o.id, o])), [d.owners]);
  const pm = useMemo(() => new Map(d.products.map((p) => [p.id, p])), [d.products]);
  const inR = (s: unknown) => { const x = String(s ?? "").slice(0, 10); return (!from || x >= from) && (!to || x <= to); };

  const rows: Record<string, unknown>[] = useMemo(() => {
    switch (type) {
      case "animals": return d.animals.filter((a) => inR(a.created_at)).map((a) => ({ الرقم: a.code, الاسم: a.name, النوع: SPECIES[a.species], السلالة: a.breed, الجنس: SEX[a.sex], العمر: ageText(a), الحالة: ANIMAL_STATUS[a.status], المربي: om.get(a.owner_id)?.full_name, "تاريخ التسجيل": String(a.created_at).slice(0, 10) }));
      case "owners": return d.owners.filter((o) => inR(o.created_at)).map((o) => ({ الرقم: o.code, الاسم: o.full_name, الهاتف: o.phone, المحافظة: o.governorate, القضاء: o.district, "عدد الحيوانات": d.animals.filter((a) => a.owner_id === o.id).length }));
      case "vaccinations": return d.vaccinations.filter((v) => inR(v.given_date)).map((v) => ({ التاريخ: v.given_date, الحيوان: am.get(v.animal_id)?.name, النوع: SPECIES[am.get(v.animal_id)?.species], اللقاح: v.vaccine_name, الشركة: v.manufacturer, التشغيلة: v.batch, "الجرعة القادمة": v.next_due, الحالة: v.next_due && v.next_due < t ? "متأخر" : "منتظم" }));
      case "visits": return d.visits.filter((v) => inR(v.visit_at)).map((v) => ({ التاريخ: String(v.visit_at).replace("T", " "), الحيوان: am.get(v.animal_id)?.name, المربي: om.get(am.get(v.animal_id)?.owner_id)?.full_name, الشكوى: v.complaint, التشخيص: v.diagnosis, العلاج: v.treatment, "بواسطة": v.created_by }));
      case "diagnoses": {
        const m = new Map<string, { n: number; sp: Set<string> }>();
        d.visits.filter((v) => inR(v.visit_at) && v.diagnosis).forEach((v) => { const k = String(v.diagnosis).trim(); const e = m.get(k) ?? { n: 0, sp: new Set() }; e.n++; e.sp.add(SPECIES[am.get(v.animal_id)?.species] ?? ""); m.set(k, e); });
        return [...m.entries()].sort((a, b) => b[1].n - a[1].n).map(([k, e]) => ({ التشخيص: k, "عدد الحالات": e.n, "الأنواع المصابة": [...e.sp].filter(Boolean).join("، ") }));
      }
      case "treatments": return d.prescriptions.filter((r) => inR(r.date)).flatMap((r) => (r.items ?? []).map((i: Rec) => ({ التاريخ: r.date, الحيوان: am.get(r.animal_id)?.name, الدواء: i.drug, "المادة الفعالة": i.active_ingredient, الجرعة: `${i.dose ?? ""} ${i.dose_unit ?? ""}`, "المدة (أيام)": i.duration_days, الطبيب: r.vet_name })));
      case "medicines": {
        const m = new Map<string, { qty: number; total: number; cost: number }>();
        d.invoices.filter((i) => i.status !== "cancelled" && inR(i.date)).forEach((i) => (i.items ?? []).filter((x: Rec) => x.product_id).forEach((x: Rec) => { const e = m.get(x.product_id) ?? { qty: 0, total: 0, cost: 0 }; e.qty += Number(x.qty); e.total += x.qty * x.unit_price; e.cost += x.qty * (Number(pm.get(x.product_id)?.purchase_price) || 0); m.set(x.product_id, e); }));
        return [...m.entries()].sort((a, b) => b[1].qty - a[1].qty).map(([id, e]) => ({ المنتج: pm.get(id)?.name ?? "—", التصنيف: PRODUCT_CAT[pm.get(id)?.category], "الكمية المباعة": e.qty, "قيمة المبيعات": e.total, التكلفة: e.cost, الربح: e.total - e.cost }));
      }
      case "sales": return d.invoices.filter((i) => inR(i.date)).map((i) => { const x = invoiceTotals(i, d.payments); return { الرقم: i.code, التاريخ: i.date, الزبون: om.get(i.owner_id)?.full_name ?? "زبون مباشر", الإجمالي: x.total, المدفوع: x.paid, المتبقي: x.remaining, الحالة: INVOICE_STATUS[x.status] }; });
      case "pnl": {
        const months: string[] = [];
        const start = new Date((from || t.slice(0, 4) + "-01-01") + "T00:00:00");
        const end = new Date((to || t) + "T00:00:00");
        for (let dt = new Date(start.getFullYear(), start.getMonth(), 1); dt <= end; dt.setMonth(dt.getMonth() + 1)) months.push(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`);
        return months.map((m) => { const p = pnl(d, `${m}-01`, `${m}-31`); return { الشهر: m, المبيعات: p.sales, المحصّل: p.collected, "تكلفة المنتجات": p.cogs, المصروفات: p.expenses, "صافي الربح": p.profit }; });
      }
      case "expenses": return d.expenses.filter((e) => inR(e.date)).map((e) => ({ التاريخ: e.date, الوصف: e.description, التصنيف: EXPENSE_CAT[e.category], المبلغ: e.amount }));
      case "inventory": return d.products.map((p) => ({ المنتج: p.name, التصنيف: PRODUCT_CAT[p.category], الكمية: p.quantity, "الحد الأدنى": p.min_stock, "سعر الشراء": p.purchase_price, "سعر البيع": p.sale_price, "قيمة المخزون": (Number(p.quantity) || 0) * (Number(p.purchase_price) || 0), الصلاحية: p.expiry_date, التنبيه: Number(p.quantity) <= Number(p.min_stock || 0) ? "منخفض" : p.expiry_date && p.expiry_date < t ? "منتهي" : "" }));
      case "staff": return (staff.data ?? []).map((m) => ({ الاسم: `${m.first_name} ${m.surname}`, البريد: m.email, الدور: ROLE_LABEL[m.role], الحالة: m.status === "active" ? "نشط" : m.status === "invited" ? "مدعو" : "معطل", الصلاحيات: m.permissions.map((p) => PERM_LABEL[p]).join("، ") }));
    }
  }, [type, d, from, to, staff.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const p = useMemo(() => pnl(d, from, to), [d, from, to]);
  const types = (Object.keys(R_LABEL) as RType[]).filter((k) => (!FIN.includes(k) || can("invoices")) && (k !== "staff" || can("staff")));
  const cols = rows.length ? Object.keys(rows[0]) : [];
  const isNum = (v: unknown) => typeof v === "number";
  const money = ["الإجمالي", "المدفوع", "المتبقي", "المبيعات", "المحصّل", "تكلفة المنتجات", "المصروفات", "صافي الربح", "المبلغ", "قيمة المبيعات", "التكلفة", "الربح", "سعر الشراء", "سعر البيع", "قيمة المخزون"];
  return (
    <div>
      <PageHeader title="التقارير" subtitle="تقارير قابلة للطباعة والتصدير إلى Excel و PDF" icon={<BarChart3 className="size-5" />}
        actions={<>
          <Button variant="outline" onClick={() => exportXlsx(R_LABEL[type], rows)} disabled={!rows.length} data-testid="report-export-excel"><FileSpreadsheet className="size-4" />Excel</Button>
          <Button variant="outline" onClick={() => printPage()} data-testid="report-print"><Printer className="size-4" />طباعة / PDF</Button>
        </>} />
      <div className="mb-4 flex flex-wrap gap-2 no-print">
        {types.map((k) => (
          <button key={k} type="button" onClick={() => setType(k)} data-testid={`report-type-${k}`} className={cn("rounded-full border px-3 py-1.5 text-sm transition-colors", type === k ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted")}>{R_LABEL[k]}</button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-muted-foreground no-print">
        الفترة من<Input type="date" className="w-40" value={from} onChange={(e) => setFrom(e.target.value)} data-testid="report-from" />إلى<Input type="date" className="w-40" value={to} onChange={(e) => setTo(e.target.value)} data-testid="report-to" />
      </div>
      <div className="print-only mb-4"><p className="text-lg font-bold">{me.clinic?.name}</p><p>{R_LABEL[type]} — {from} إلى {to}</p></div>
      {type === "pnl" && (
        <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard testid="report-pnl-sales" label="المبيعات" value={iqd(p.sales)} icon={<BarChart3 className="size-5" />} tone="sky" />
          <StatCard testid="report-pnl-cogs" label="تكلفة المنتجات" value={iqd(p.cogs)} icon={<BarChart3 className="size-5" />} tone="slate" />
          <StatCard testid="report-pnl-expenses" label="المصروفات" value={iqd(p.expenses)} icon={<BarChart3 className="size-5" />} tone="amber" />
          <StatCard testid="report-pnl-profit" label="صافي الربح" value={iqd(p.profit)} icon={<BarChart3 className="size-5" />} tone={p.profit < 0 ? "rose" : "emerald"} />
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border bg-card shadow-sm" data-testid="report-table">
        {type === "staff" && offline ? <Empty text="تقرير الموظفين يحتاج اتصالاً بالإنترنت" /> : rows.length ? (
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-xs text-muted-foreground"><tr>{cols.map((c) => <th key={c} className="whitespace-nowrap p-2.5 text-start font-medium">{c}</th>)}</tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i} className="border-t" data-testid="report-row">{cols.map((c) => <td key={c} className={cn("p-2.5", isNum(r[c]) && "tnum")}>{isNum(r[c]) && money.includes(c) ? iqd(r[c] as number) : String(r[c] ?? "—")}</td>)}</tr>)}</tbody>
          </table>
        ) : <Empty text="لا توجد بيانات لهذه الفترة" testid="report-empty" />}
      </div>
      <p className="mt-2 text-xs text-muted-foreground" data-testid="report-count">{rows.length} سطر</p>
    </div>
  );
}
