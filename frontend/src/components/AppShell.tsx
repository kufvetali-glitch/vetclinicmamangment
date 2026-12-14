import { useState, type ReactNode } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  BarChart3, Bell, CloudOff, LayoutDashboard, LogOut, Menu, Package, PawPrint, Pill, PillBottle, Receipt, RefreshCw,
  Search, Settings, ShieldCheck, Stethoscope, Syringe, UserCog, Users, Wallet, X, AlertTriangle, CheckCircle2, UserCircle,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useSession } from "@/lib/session";
import { useSyncState, runSync } from "@/lib/sync";
import { useOutbox } from "@/lib/localdb";
import { useAlerts } from "@/lib/hooks";
import { ROLE_LABEL } from "@/lib/format";
import { RenewBanner } from "@/components/Renewal";
import type { Perm } from "@/lib/types";

interface NavItem { to: string; label: string; icon: ReactNode; perm?: Perm; id: string; feature?: string; admin?: boolean }
const NAV: { group: string; items: NavItem[] }[] = [
  { group: "الرئيسية", items: [{ to: "/", label: "لوحة التحكم", icon: <LayoutDashboard />, id: "dashboard" }] },
  { group: "السجلات الطبية", items: [
    { to: "/animals", label: "الحيوانات", icon: <PawPrint />, id: "animals" },
    { to: "/owners", label: "المربون", icon: <Users />, id: "owners" },
    { to: "/visits", label: "الزيارات والفحوصات", icon: <Stethoscope />, id: "visits" },
    { to: "/vaccinations", label: "اللقاحات", icon: <Syringe />, id: "vaccinations" },
    { to: "/prescriptions", label: "العلاجات والوصفات", icon: <Pill />, id: "prescriptions" },
  ] },
  { group: "المالية والمخزون", items: [
    { to: "/invoices", feature: "invoices", label: "المبيعات والفواتير", icon: <Receipt />, perm: "invoices", id: "invoices" },
    { to: "/finance", feature: "finance", label: "المالية والمصروفات", icon: <Wallet />, perm: "invoices", id: "finance" },
    { to: "/inventory", feature: "inventory", label: "المخزون", icon: <Package />, id: "inventory" },
    { to: "/medicines", feature: "inventory", label: "الأدوية والصلاحية", icon: <PillBottle />, id: "medicines" },
  ] },
  { group: "الإدارة", items: [
    { to: "/search", label: "البحث المتقدم", icon: <Search />, id: "search" },
    { to: "/reports", feature: "reports", label: "التقارير", icon: <BarChart3 />, perm: "reports", id: "reports" },
    { to: "/notifications", label: "الإشعارات", icon: <Bell />, id: "notifications" },
    { to: "/staff", feature: "staff", label: "الموظفون والصلاحيات", icon: <UserCog />, perm: "staff", id: "staff" },
    { to: "/sync", label: "مركز المزامنة", icon: <RefreshCw />, id: "sync" },
    { to: "/settings", label: "الإعدادات", icon: <Settings />, id: "settings" },
    { to: "/admin", label: "لوحة الأدمن", icon: <ShieldCheck />, id: "admin", admin: true },
  ] },
];

function NavList({ compact, onNavigate }: { compact: boolean; onNavigate?: () => void }) {
  const { can, has, me } = useSession();
  return (
    <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {NAV.map((g) => {
        const items = g.items.filter((i) => (!i.perm || can(i.perm)) && (!i.feature || has(i.feature)) && (!i.admin || me.platform_admin));
        if (!items.length) return null;
        return (
          <div key={g.group}>
            {!compact && <p className="mb-1.5 px-2 text-[11px] font-medium tracking-wide text-slate-400">{g.group}</p>}
            <ul className="space-y-0.5">
              {items.map((i) => (
                <li key={i.to}>
                  <NavLink to={i.to} end={i.to === "/"} onClick={onNavigate} data-testid={`nav-${i.id}`} title={i.label}
                    className={({ isActive }) => cn(
                      "flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm text-slate-300 transition-colors duration-150 hover:bg-white/5 hover:text-white [&_svg]:size-[18px] [&_svg]:shrink-0",
                      compact && "justify-center",
                      isActive && "bg-primary text-white shadow-sm hover:bg-primary",
                    )}>
                    {i.icon}
                    {!compact && <span className="truncate">{i.label}</span>}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function Brand({ compact }: { compact: boolean }) {
  const { me } = useSession();
  const c = me.clinic!;
  const name = me.member?.prefs?.display_name || c.name;
  return (
    <div className={cn("flex items-center gap-3 border-b border-white/10 px-4 py-4", compact && "justify-center px-2")}>
      {c.logo ? <img src={c.logo} alt="" className="size-10 rounded-lg bg-white object-cover" /> : (
        <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary text-white"><PawPrint className="size-5" /></div>
      )}
      {!compact && (
        <div className="min-w-0">
          <p className="truncate font-heading text-sm font-semibold text-white" data-testid="sidebar-clinic-name">{name}</p>
          <p className="truncate text-[11px] text-slate-400">إدارة العيادة البيطرية الذكي</p>
        </div>
      )}
    </div>
  );
}

export function SyncPill() {
  const s = useSyncState();
  const { offline } = useSession();
  const online = s.online && !offline;
  const outbox = useOutbox();
  const nav = useNavigate();
  const failed = outbox.filter((o) => o.status === "failed").length;
  let cls = "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300";
  let icon = <CheckCircle2 className="size-3.5" />;
  let text = "متزامن";
  if (!online) { cls = "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300"; icon = <CloudOff className="size-3.5" />; text = outbox.length ? `غير متصل · ${outbox.length} بانتظار` : "غير متصل"; }
  else if (s.syncing) { cls = "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-900 dark:bg-sky-950 dark:text-sky-300"; icon = <RefreshCw className="size-3.5 animate-spin" />; text = "جارٍ المزامنة"; }
  else if (failed || s.conflicts) { cls = "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950 dark:text-rose-300"; icon = <AlertTriangle className="size-3.5" />; text = s.conflicts ? `${s.conflicts} تعارض` : `${failed} فشل`; }
  else if (outbox.length) { cls = "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300"; icon = <RefreshCw className="size-3.5" />; text = `${outbox.length} بانتظار المزامنة`; }
  return (
    <button type="button" data-testid="sync-status-pill" onClick={() => { void runSync(true); nav("/sync"); }}
      className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors", cls)}>
      {icon}<span className="hidden sm:inline">{text}</span>
    </button>
  );
}

export default function AppShell() {
  const { me, signOut, offline, openAccount } = useSession();
  const compact = me.member?.prefs?.sidebar === "compact";
  const [mobile, setMobile] = useState(false);
  const [menu, setMenu] = useState(false);
  const [q, setQ] = useState("");
  const nav = useNavigate();
  const alerts = useAlerts();
  const m = me.member!;
  const urgent = alerts.filter((a) => a.severity !== "info").length;
  return (
    <div className="flex min-h-dvh bg-background">
      <aside className={cn("sticky top-0 hidden h-dvh shrink-0 flex-col bg-sidebar lg:flex no-print", compact ? "w-[76px]" : "w-64")} data-testid="sidebar">
        <Brand compact={compact} />
        <NavList compact={compact} />
      </aside>
      <AnimatePresence>
        {mobile && (
          <div className="fixed inset-0 z-50 lg:hidden no-print">
            <motion.div className="absolute inset-0 bg-slate-950/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobile(false)} />
            <motion.aside initial={{ x: 300 }} animate={{ x: 0 }} exit={{ x: 300 }} transition={{ type: "spring", damping: 28, stiffness: 260 }}
              className="absolute inset-y-0 right-0 flex w-72 flex-col bg-sidebar" data-testid="mobile-sidebar">
              <button type="button" className="absolute left-3 top-4 text-slate-300" onClick={() => setMobile(false)} aria-label="إغلاق" data-testid="mobile-sidebar-close"><X className="size-5" /></button>
              <Brand compact={false} />
              <NavList compact={false} onNavigate={() => setMobile(false)} />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass sticky top-0 z-30 flex h-16 items-center gap-3 border-b px-3 sm:px-6 no-print">
          <button type="button" className="rounded-md p-2 hover:bg-muted lg:hidden" onClick={() => setMobile(true)} aria-label="القائمة" data-testid="mobile-menu-button"><Menu className="size-5" /></button>
          <form className="relative max-w-md flex-1" onSubmit={(e) => { e.preventDefault(); nav(`/search?q=${encodeURIComponent(q)}`); }}>
            <Search className="pointer-events-none absolute start-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث برقم الحيوان، الاسم، الهاتف، الشريحة…" className="ps-8" data-testid="global-search-input" />
          </form>
          <div className="ms-auto flex items-center gap-2">
            {offline && <span className="hidden rounded-full bg-amber-100 px-2 py-1 text-[11px] text-amber-800 md:inline" data-testid="offline-mode-badge">وضع عدم الاتصال</span>}
            <SyncPill />
            <button type="button" onClick={() => nav("/notifications")} className="relative rounded-full p-2 transition-colors hover:bg-muted" aria-label="الإشعارات" data-testid="header-notifications-button">
              <Bell className="size-5" />
              {urgent > 0 && <span className="absolute -top-0.5 -left-0.5 grid min-w-4 place-items-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white tnum" data-testid="header-notifications-count">{urgent}</span>}
            </button>
            <div className="relative">
              <button type="button" onClick={() => setMenu((v) => !v)} className="flex items-center gap-2 rounded-full p-1 transition-colors hover:bg-muted" data-testid="user-menu-button">
                {m.avatar ? <img src={m.avatar} alt="" className="size-8 rounded-full object-cover" /> : <UserCircle className="size-8 text-muted-foreground" />}
                <span className="hidden text-start md:block">
                  <span className="block text-xs font-semibold leading-tight" data-testid="user-menu-name">{m.first_name} {m.surname}</span>
                  <span className="block text-[11px] text-muted-foreground">{ROLE_LABEL[m.role]}</span>
                </span>
              </button>
              <AnimatePresence>
                {menu && (
                  <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
                    className="absolute left-0 top-12 z-40 w-56 rounded-xl border bg-popover p-1.5 shadow-lg" data-testid="user-menu">
                    <p className="truncate px-2.5 py-2 text-xs text-muted-foreground" dir="ltr">{me.email}</p>
                    <button type="button" className="menu-item" onClick={() => { setMenu(false); nav("/settings"); }} data-testid="user-menu-settings"><Settings className="size-4" />الملف الشخصي والإعدادات</button>
                    {openAccount && <button type="button" className="menu-item" onClick={() => { setMenu(false); openAccount(); }} data-testid="user-menu-account"><UserCog className="size-4" />الأمان وكلمة المرور</button>}
                    <button type="button" className="menu-item text-destructive" onClick={() => void signOut()} data-testid="user-menu-signout"><LogOut className="size-4" />تسجيل الخروج</button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-3 py-6 pb-24 sm:px-6 lg:pb-8 print-area">
          <RenewBanner me={me} />
          <Outlet />
        </main>
        <nav className="glass fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t lg:hidden no-print" data-testid="bottom-nav">
          {[
            { to: "/", label: "الرئيسية", icon: <LayoutDashboard />, id: "home" },
            { to: "/animals", label: "الحيوانات", icon: <PawPrint />, id: "animals" },
            { to: "/visits", label: "الزيارات", icon: <Stethoscope />, id: "visits" },
            { to: "/vaccinations", label: "اللقاحات", icon: <Syringe />, id: "vaccinations" },
            { to: "/notifications", label: "التنبيهات", icon: <Bell />, id: "alerts" },
          ].map((i) => (
            <NavLink key={i.to} to={i.to} end={i.to === "/"} data-testid={`bottom-nav-${i.id}`}
              className={({ isActive }) => cn("flex flex-col items-center gap-0.5 py-2 text-[11px] text-muted-foreground [&_svg]:size-5", isActive && "text-primary")}>
              {i.icon}{i.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
}
