import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, CalendarClock, Coins, Database, Package, PawPrint, Pin, Receipt, Stethoscope, Syringe, Users, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Empty, PageHeader, Panel, Pill, StatCard } from "@/components/kit";
import { useAlerts, useData } from "@/lib/hooks";
import { useSession } from "@/lib/session";
import { addDays, fmtDate, fmtDateTime, iqd, invoiceTotals, SPECIES, SPECIES_BADGE, today } from "@/lib/format";
import { ALERT_LABEL } from "@/lib/alerts";
import { apiPost, errorText } from "@/lib/api";
import { runSync } from "@/lib/sync";
import { cn } from "@/lib/utils";
import type { Rec } from "@/lib/types";

type Period = "day" | "week" | "month" | "year";
const PERIOD_LABEL: Record<Period, string> = { day: "يومي", week: "أسبوعي", month: "شهري", year: "سنوي" };
const PIE_COLORS = ["#0F766E", "#0284C7", "#D97706", "#E11D48", "#7C3AED", "#059669", "#475569", "#DB2777"];

function series(payments: Rec[], period: Period) {
  const t = today();
  const buckets: { key: string; label: string; value: number }[] = [];
  if (period === "day") for (let i = 13; i >= 0; i--) { const d = addDays(t, -i); buckets.push({ key: d, label: d.slice(5).replace("-", "/"), value: 0 }); }
  if (period === "week") for (let i = 11; i >= 0; i--) { const d = addDays(t, -i * 7); buckets.push({ key: d, label: d.slice(5).replace("-", "/"), value: 0 }); }
  if (period === "month") { const [y, m] = t.split("-").map(Number); for (let i = 11; i >= 0; i--) { const dt = new Date(y, m - 1 - i, 1); const k = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`; buckets.push({ key: k, label: k.replace("-", "/"), value: 0 }); } }
  if (period === "year") { const y = Number(t.slice(0, 4)); for (let i = 4; i >= 0; i--) buckets.push({ key: String(y - i), label: String(y - i), value: 0 }); }
  for (const p of payments) {
    const d = String(p.date ?? "").slice(0, 10);
    if (!d) continue;
    let b;
    if (period === "day") b = buckets.find((x) => x.key === d);
    else if (period === "week") b = buckets.find((x) => d <= x.key && d > addDays(x.key, -7));
    else if (period === "month") b = buckets.find((x) => x.key === d.slice(0, 7));
    else b = buckets.find((x) => x.key === d.slice(0, 4));
    if (b) b.value += Number(p.amount) || 0;
  }
  return buckets;
}

export default function Dashboard() {
  const { me, can } = useSession();
  const d = useData();
  const alerts = useAlerts();
  const nav = useNavigate();
  const [period, setPeriod] = useState<Period>("month");
  const [seeding, setSeeding] = useState(false);
  const t = today();
  const compact = me.member?.prefs?.dashboard === "compact";
  const pinned = me.member?.prefs?.pinned ?? ["vaccine_overdue", "low_stock", "follow_up"];
  const owners = useMemo(() => new Map(d.owners.map((o) => [o.id, o])), [d.owners]);
  const animals = useMemo(() => new Map(d.animals.map((a) => [a.id, a])), [d.animals]);

  const stats = useMemo(() => {
    const sum = (f: (p: Rec) => boolean) => d.payments.filter(f).reduce((s, p) => s + (Number(p.amount) || 0), 0);
    const open = d.invoices.filter((i) => ["unpaid", "partial"].includes(invoiceTotals(i, d.payments).status));
    return {
      todayVisits: d.visits.filter((v) => String(v.visit_at).slice(0, 10) === t).length,
      upcomingVax: alerts.filter((a) => a.kind === "vaccine_due").length,
      overdueVax: alerts.filter((a) => a.kind === "vaccine_overdue").length,
      revToday: sum((p) => String(p.date).slice(0, 10) === t),
      revMonth: sum((p) => String(p.date).slice(0, 7) === t.slice(0, 7)),
      revYear: sum((p) => String(p.date).slice(0, 4) === t.slice(0, 4)),
      openInvoices: open.length,
      lowStock: alerts.filter((a) => a.kind === "low_stock").length,
      expiring: alerts.filter((a) => a.kind === "expiry").length,
    };
  }, [d, alerts, t]);

  const chart = useMemo(() => series(d.payments, period), [d.payments, period]);
  const speciesData = useMemo(() => {
    const m = new Map<string, number>();
    d.animals.forEach((a) => m.set(a.species, (m.get(a.species) ?? 0) + 1));
    return [...m.entries()].map(([k, v]) => ({ name: SPECIES[k] ?? k, value: v }));
  }, [d.animals]);
  const upcoming = useMemo(() => {
    const soon = addDays(t, 7);
    const rows: { id: string; date: string; title: string; who: string; link: string }[] = [];
    d.visits.filter((v) => v.follow_up && v.follow_up >= t && v.follow_up <= soon).forEach((v) => rows.push({ id: v.id, date: v.follow_up, title: "مراجعة", who: animals.get(v.animal_id)?.name ?? "—", link: `/animals/${v.animal_id}` }));
    d.vaccinations.filter((v) => v.next_due && v.next_due >= t && v.next_due <= soon).forEach((v) => rows.push({ id: v.id, date: v.next_due, title: `لقاح: ${v.vaccine_name}`, who: animals.get(v.animal_id)?.name ?? "—", link: `/animals/${v.animal_id}` }));
    return rows.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8);
  }, [d.visits, d.vaccinations, animals, t]);
  const pinnedAlerts = alerts.filter((a) => pinned.includes(a.kind)).slice(0, 6);

  const seed = async () => {
    setSeeding(true);
    try { await apiPost("/demo/seed"); await runSync(); toast.success("تمت إضافة بيانات تجريبية (يمكن حذفها من الإعدادات)"); }
    catch (e) { toast.error(errorText(e)); } finally { setSeeding(false); }
  };

  return (
    <div>
      <PageHeader title={`أهلاً د. ${me.member?.first_name ?? ""}`} subtitle={`ملخص عيادة ${me.clinic?.name} — ${fmtDate(t)}`}
        actions={<>
          <Button variant="outline" onClick={() => nav("/visits?new=1")} data-testid="dashboard-new-visit"><Stethoscope className="size-4" />زيارة جديدة</Button>
          <Button onClick={() => nav("/animals?new=1")} data-testid="dashboard-new-animal"><PawPrint className="size-4" />تسجيل حيوان</Button>
        </>} />

      {d.animals.length === 0 && d.owners.length === 0 && can("settings") && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-primary/40 bg-primary/5 p-4" data-testid="dashboard-empty-banner">
          <div>
            <p className="font-semibold">العيادة جاهزة — ابدأ بتسجيل أول مربٍ وحيوان</p>
            <p className="text-sm text-muted-foreground">أو أضف بيانات تجريبية معلَّمة لاستكشاف النظام، وتُحذف بنقرة واحدة من الإعدادات.</p>
          </div>
          <Button variant="outline" onClick={seed} disabled={seeding} data-testid="dashboard-seed-demo"><Database className="size-4" />إضافة بيانات تجريبية</Button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard testid="kpi-animals" label="إجمالي الحيوانات" value={d.animals.length} icon={<PawPrint className="size-5" />} onClick={() => nav("/animals")} />
        <StatCard testid="kpi-owners" label="إجمالي المربين" value={d.owners.length} icon={<Users className="size-5" />} tone="sky" onClick={() => nav("/owners")} />
        <StatCard testid="kpi-today-visits" label="زيارات اليوم" value={stats.todayVisits} icon={<Stethoscope className="size-5" />} tone="emerald" onClick={() => nav("/visits")} />
        <StatCard testid="kpi-upcoming-vaccines" label="لقاحات قادمة (7 أيام)" value={stats.upcomingVax} icon={<Syringe className="size-5" />} tone="amber" onClick={() => nav("/vaccinations")} />
        <StatCard testid="kpi-overdue-vaccines" label="لقاحات متأخرة" value={stats.overdueVax} icon={<AlertTriangle className="size-5" />} tone="rose" onClick={() => nav("/vaccinations")} />
        <StatCard testid="kpi-low-stock" label="أدوية منخفضة المخزون" value={stats.lowStock} hint={stats.expiring ? `${stats.expiring} قريبة الانتهاء` : undefined} icon={<Package className="size-5" />} tone="slate" onClick={() => nav("/inventory")} />
      </div>
      {can("invoices") && (
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          <StatCard testid="kpi-revenue-today" label="إيرادات اليوم" value={iqd(stats.revToday)} icon={<Coins className="size-5" />} tone="emerald" />
          <StatCard testid="kpi-revenue-month" label="إيرادات الشهر" value={iqd(stats.revMonth)} icon={<Wallet className="size-5" />} />
          <StatCard testid="kpi-revenue-year" label="إيرادات السنة" value={iqd(stats.revYear)} icon={<Wallet className="size-5" />} tone="sky" />
          <StatCard testid="kpi-open-invoices" label="فواتير غير مدفوعة" value={stats.openInvoices} icon={<Receipt className="size-5" />} tone="rose" onClick={() => nav("/invoices")} />
        </div>
      )}

      <div className="mt-6 grid gap-4 xl:grid-cols-3">
        {can("invoices") && (
          <Panel className="xl:col-span-2" testid="revenue-chart-panel" title="الإيرادات المحصّلة"
            actions={<div className="flex rounded-lg border p-0.5">{(Object.keys(PERIOD_LABEL) as Period[]).map((p) => (
              <button key={p} type="button" onClick={() => setPeriod(p)} data-testid={`revenue-period-${p}`}
                className={cn("rounded-md px-2.5 py-1 text-xs transition-colors", period === p ? "bg-primary text-primary-foreground" : "hover:bg-muted")}>{PERIOD_LABEL[p]}</button>
            ))}</div>}>
            <div className="h-64" dir="ltr">
              <ResponsiveContainer>
                <BarChart data={chart}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="label" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis fontSize={11} tickLine={false} axisLine={false} width={60} tickFormatter={(v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v))} />
                  <Tooltip formatter={(v) => iqd(Number(v))} cursor={{ fill: "var(--muted)" }} />
                  <Bar dataKey="value" name="الإيراد" fill="var(--primary)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        )}
        <Panel title="توزيع الحيوانات حسب النوع" testid="species-chart-panel" className={can("invoices") ? "" : "xl:col-span-2"}>
          {speciesData.length ? (
            <div className="h-64" dir="ltr">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={speciesData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85} paddingAngle={2}>
                    {speciesData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : <Empty text="لا توجد حيوانات بعد" />}
          <div className="flex flex-wrap gap-1.5">{speciesData.map((s, i) => <Pill key={s.name} className="border-transparent bg-muted"><span className="size-2 rounded-full" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />{s.name} {s.value}</Pill>)}</div>
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Panel title={<span className="flex items-center gap-1.5"><Pin className="size-4 text-primary" />تنبيهات مثبّتة</span>} testid="pinned-alerts-panel" actions={<Link to="/notifications" className="text-xs text-primary hover:underline">الكل</Link>}>
          {pinnedAlerts.length ? (
            <ul className="space-y-2">{pinnedAlerts.map((a) => (
              <li key={a.id}><Link to={a.link} className="flex items-start gap-2 rounded-lg p-2 transition-colors hover:bg-muted" data-testid="pinned-alert-item">
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", a.severity === "danger" ? "bg-rose-500" : a.severity === "warning" ? "bg-amber-500" : "bg-sky-500")} />
                <span className="min-w-0"><span className="block truncate text-sm font-medium">{a.title}</span><span className="block truncate text-xs text-muted-foreground">{a.detail}</span></span>
              </Link></li>
            ))}</ul>
          ) : <Empty text={`لا تنبيهات (${pinned.map((k) => ALERT_LABEL[k as keyof typeof ALERT_LABEL]).join("، ")})`} />}
        </Panel>
        <Panel title={<span className="flex items-center gap-1.5"><CalendarClock className="size-4 text-primary" />المواعيد القادمة</span>} testid="upcoming-panel">
          {upcoming.length ? (
            <ul className="divide-y">{upcoming.map((u) => (
              <li key={u.id + u.title}><Link to={u.link} className="flex items-center justify-between gap-2 py-2 text-sm hover:text-primary" data-testid="upcoming-item">
                <span><span className="font-medium">{u.who}</span> <span className="text-muted-foreground">· {u.title}</span></span>
                <span className="tnum text-xs text-muted-foreground">{fmtDate(u.date)}</span>
              </Link></li>
            ))}</ul>
          ) : <Empty text="لا مواعيد خلال الأسبوع القادم" />}
        </Panel>
        {!compact && (
          <Panel title="آخر الحيوانات المسجلة" testid="latest-animals-panel" actions={<Link to="/animals" className="text-xs text-primary hover:underline">الكل</Link>}>
            {d.animals.length ? (
              <ul className="divide-y">{d.animals.slice(0, 6).map((a) => (
                <li key={a.id}><Link to={`/animals/${a.id}`} className="flex items-center justify-between gap-2 py-2 text-sm hover:text-primary" data-testid="latest-animal-item">
                  <span className="flex items-center gap-2"><span className="font-mono text-xs text-muted-foreground">{a.code ?? "…"}</span><span className="font-medium">{a.name}</span></span>
                  <Pill className={SPECIES_BADGE[a.species]}>{SPECIES[a.species] ?? a.species}</Pill>
                </Link></li>
              ))}</ul>
            ) : <Empty text="لا توجد حيوانات" />}
          </Panel>
        )}
        {!compact && (
          <Panel title="آخر الزيارات" testid="latest-visits-panel" className="lg:col-span-2 xl:col-span-3" actions={<Link to="/visits" className="text-xs text-primary hover:underline">الكل</Link>}>
            {d.visits.length ? (
              <div className="overflow-x-auto"><table className="w-full text-sm"><tbody>{d.visits.slice(0, 6).map((v) => {
                const a = animals.get(v.animal_id);
                return (
                  <tr key={v.id} className="cursor-pointer border-b last:border-0 hover:bg-muted/50" onClick={() => nav(`/animals/${v.animal_id}`)} data-testid="latest-visit-row">
                    <td className="py-2 tnum text-xs text-muted-foreground">{fmtDateTime(v.visit_at)}</td>
                    <td className="py-2 font-medium">{a?.name ?? "—"}</td>
                    <td className="py-2 text-muted-foreground">{owners.get(a?.owner_id)?.full_name ?? "—"}</td>
                    <td className="py-2">{v.diagnosis || v.complaint}</td>
                  </tr>
                );
              })}</tbody></table></div>
            ) : <Empty text="لا توجد زيارات" />}
          </Panel>
        )}
      </div>
    </div>
  );
}
