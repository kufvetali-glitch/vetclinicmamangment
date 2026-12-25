import { lazy, Suspense, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronLeft, Database, PawPrint, Receipt, Stethoscope, Syringe } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Empty, PageHeader } from "@/components/kit";
import { FlowBoard } from "@/components/FlowBoard";
import { GlobalSearch } from "@/components/AppShell";
import { useAlerts, useData } from "@/lib/hooks";
import { useSession } from "@/lib/session";
import { useLook } from "@/lib/look";
import { apiPost, errorText } from "@/lib/api";
import { runSync } from "@/lib/sync";
import { cn } from "@/lib/utils";
import type { AlertKind } from "@/lib/alerts";

const DashboardStats = lazy(() => import("@/components/DashboardStats"));
const dateText = () => new Date().toLocaleDateString("ar-IQ-u-nu-latn", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export default function Dashboard() {
  const { me, can, has } = useSession();
  const { block, color, shows } = useLook();
  const d = useData();
  const alerts = useAlerts();
  const [seeding, setSeeding] = useState(false);
  const [more, setMore] = useState(() => localStorage.getItem("vet.stats") === "1");
  const owners = useMemo(() => new Map(d.owners.map((o) => [o.id, o])), [d.owners]);
  const animals = useMemo(() => new Map(d.animals.map((a) => [a.id, a])), [d.animals]);
  const doctor = !["receptionist", "accountant"].includes(me.member?.role ?? "");

  const quick = [
    { to: "/visits/new", label: "زيارة جديدة", icon: Stethoscope, section: "visits" as const, testid: "dashboard-new-visit" },
    { to: "/animals?new=1", label: "تسجيل حيوان", icon: PawPrint, section: "animals" as const, testid: "dashboard-new-animal" },
    { to: "/vaccinations?new=1", label: "تسجيل لقاح", icon: Syringe, section: "vax" as const, testid: "dashboard-new-vaccine" },
    { to: "/invoices?new=1", label: "فاتورة جديدة", icon: Receipt, section: "bills" as const, testid: "dashboard-new-invoice" },
  ].filter((b) => can("create") && shows(b.section));

  const count = (k: AlertKind) => alerts.filter((a) => a.kind === k).length;
  const todo = [
    { n: count("vaccine_overdue"), title: "لقاحات متأخرة", text: "ذكّر المربين", to: "/vaccinations?view=overdue", tone: "bg-[#C62828] text-white", show: true, testid: "todo-overdue" },
    { n: count("invoice_due"), title: "فواتير غير مدفوعة", text: "راجع الدفعات", to: "/invoices", tone: "bg-[#C2450F] text-white", show: can("invoices") && has("invoices"), testid: "todo-invoices" },
    { n: count("low_stock"), title: "أصناف قليلة في المخزون", text: "اطلب كمية جديدة", to: "/inventory", tone: "bg-[#FFC21F] text-[#3A2700]", show: has("inventory"), testid: "todo-stock" },
  ].filter((x) => x.show && x.n > 0);

  const seed = async () => {
    setSeeding(true);
    try { await apiPost("/demo/seed"); await runSync(); toast.success("تمت إضافة بيانات تجريبية (يمكن حذفها من الإعدادات)"); }
    catch (e) { toast.error(errorText(e)); } finally { setSeeding(false); }
  };
  const toggle = () => setMore((v) => { localStorage.setItem("vet.stats", v ? "0" : "1"); return !v; });

  return (
    <div>
      <PageHeader title={`أهلاً ${doctor ? "د. " : ""}${me.member?.first_name ?? ""}`} subtitle={dateText()} />
      <GlobalSearch className="mb-5 md:hidden" testid="home-search-input" />

      {d.animals.length === 0 && d.owners.length === 0 && can("settings") && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-primary bg-card p-4" data-testid="dashboard-empty-banner">
          <div>
            <p className="text-lg font-semibold">العيادة جاهزة. ابدأ بتسجيل أول مربٍ وحيوان</p>
            <p className="text-muted-foreground">أو أضف بيانات تجريبية معلَّمة لاستكشاف النظام، وتُحذف بنقرة واحدة من الإعدادات.</p>
          </div>
          <Button variant="outline" onClick={seed} disabled={seeding} data-testid="dashboard-seed-demo"><Database className="size-4" />إضافة بيانات تجريبية</Button>
        </div>
      )}

      {block("quick") && quick.length > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none" data-testid="quick-buttons">
          {quick.map((b) => (
            <Link key={b.to} to={b.to} data-testid={b.testid} style={{ background: color(b.section) }}
              className="flex min-h-18 items-center justify-center gap-2.5 rounded-2xl px-3 text-base font-semibold text-white transition-[filter] hover:brightness-110 sm:text-lg"><b.icon className="size-6 shrink-0" />{b.label}</Link>
          ))}
        </div>
      )}

      {block("flow") && <FlowBoard visits={d.visits} animals={animals} owners={owners} />}

      {block("todo") && (
        <section className="mt-8" data-testid="todo-block">
          <h2 className="mb-3 text-xl font-semibold">يحتاج انتباهك</h2>
          {todo.length ? (
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {todo.map((x) => (
                <li key={x.title}><Link to={x.to} data-testid={x.testid} className="flex items-center gap-4 rounded-2xl border bg-card p-4 transition-colors hover:bg-accent">
                  <span className={cn("tnum grid h-12 min-w-12 place-items-center rounded-xl px-2 text-xl font-bold", x.tone)}>{x.n}</span>
                  <span className="flex-1"><span className="block text-lg font-semibold">{x.title}</span><span className="block text-muted-foreground">{x.text}</span></span>
                  <ChevronLeft className="size-5 text-muted-foreground" />
                </Link></li>
              ))}
            </ul>
          ) : <div className="rounded-2xl border bg-card"><Empty text="لا شيء متأخر الآن" /></div>}
        </section>
      )}

      {block("stats") && (
        <section className="mt-8">
          <Button variant="outline" size="lg" className="w-full justify-between sm:w-auto" aria-expanded={more} onClick={toggle} data-testid="dashboard-stats-toggle">الإحصاءات والقوائم الأخيرة<ChevronDown className={cn("size-5 transition-transform", more && "rotate-180")} /></Button>
          {more && <Suspense fallback={<Empty text="جارٍ التحميل…" />}><DashboardStats /></Suspense>}
        </section>
      )}
    </div>
  );
}
