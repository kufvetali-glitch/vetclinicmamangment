import { Fragment, useState } from "react";
import { Logo } from "@/components/Logo";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, Bell, CheckCircle2, CloudOff, LogOut, Plus, RefreshCw, Search, Settings, UserCircle, UserCog } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useSession } from "@/lib/session";
import { useSyncState, runSync } from "@/lib/sync";
import { useOutbox } from "@/lib/localdb";
import { useAlerts } from "@/lib/hooks";
import { ROLE_LABEL } from "@/lib/format";
import { RenewBanner } from "@/components/Renewal";
import { sectionOf, useLook } from "@/lib/look";

type Menu = ReturnType<typeof useLook>["sections"][number];

/** Solid tile in the menu's own colour, with a white icon. */
function MenuTile({ i, className }: { i: Menu; className?: string }) {
  return <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl text-white", className)} style={{ background: i.color }}><i.icon className="size-5" /></span>;
}

function NavList({ compact }: { compact: boolean }) {
  const { sections } = useLook();
  const here = sectionOf(useLocation().pathname);
  return (
    <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="القوائم الرئيسية">
      <ul className="space-y-1.5">
        {sections.map((i) => {
          const active = i.section === here;
          return (
            <li key={i.id}>
              <Link to={i.to} data-testid={`nav-${i.id}`} title={i.label} aria-current={active ? "page" : undefined}
                className={cn("flex items-center gap-3 rounded-xl p-1.5 text-base font-medium text-sidebar-foreground transition-colors duration-150",
                  compact && "justify-center", active ? "font-semibold text-white" : "hover:bg-sidebar-accent")}
                style={active ? { background: i.color } : undefined}>
                <MenuTile i={i} />
                {!compact && <span className="truncate">{i.label}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Brand({ compact, testid }: { compact: boolean; testid: string }) {
  const { me } = useSession();
  const c = me.clinic!;
  const name = me.member?.prefs?.display_name || c.name;
  return (
    <div className={cn("flex min-w-0 items-center gap-3", compact && "justify-center")}>
      {c.logo ? <img src={c.logo} alt="" className="size-10 shrink-0 rounded-xl bg-white object-cover" /> : <Logo className="size-10" />}
      {!compact && <p className="line-clamp-2 font-heading text-sm font-semibold leading-tight sm:line-clamp-1 sm:text-base" data-testid={testid}>{name}</p>}
    </div>
  );
}

export function GlobalSearch({ className, testid = "global-search-input" }: { className?: string; testid?: string }) {
  const [q, setQ] = useState("");
  const nav = useNavigate();
  return (
    <form role="search" className={cn("relative", className)} onSubmit={(e) => { e.preventDefault(); nav(`/search?q=${encodeURIComponent(q)}`); }}>
      <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-5 text-muted-foreground" />
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث بالاسم أو الهاتف أو رقم الملف" aria-label="بحث" className="ps-10" data-testid={testid} />
    </form>
  );
}

export function SyncPill() {
  const s = useSyncState();
  const { offline } = useSession();
  const online = s.online && !offline;
  const outbox = useOutbox();
  const nav = useNavigate();
  const failed = outbox.filter((o) => o.status === "failed").length;
  let cls = "bg-[#1F7A45] text-white";
  let icon = <CheckCircle2 className="size-3.5" />;
  let text = "متزامن";
  if (!online) { cls = "bg-[#FFC21F] text-[#3A2700]"; icon = <CloudOff className="size-3.5" />; text = outbox.length ? `غير متصل · ${outbox.length} بانتظار` : "غير متصل"; }
  else if (s.syncing) { cls = "bg-[#2F5FE0] text-white"; icon = <RefreshCw className="size-3.5 animate-spin" />; text = "جارٍ المزامنة"; }
  else if (failed || s.conflicts) { cls = "bg-[#C62828] text-white"; icon = <AlertTriangle className="size-3.5" />; text = s.conflicts ? `${s.conflicts} تعارض` : `${failed} فشل`; }
  else if (outbox.length) { cls = "bg-[#FFC21F] text-[#3A2700]"; icon = <RefreshCw className="size-3.5" />; text = `${outbox.length} بانتظار المزامنة`; }
  return (
    <button type="button" data-testid="sync-status-pill" aria-label={text} title={text} onClick={() => { void runSync(true); nav("/sync"); }}
      className={cn("inline-flex min-h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors", cls)}>
      {icon}<span className="hidden sm:inline">{text}</span>
    </button>
  );
}

export default function AppShell() {
  const { me, signOut, offline, openAccount, can } = useSession();
  const compact = me.member?.prefs?.sidebar === "compact";
  const [menu, setMenu] = useState(false);
  const nav = useNavigate();
  const alerts = useAlerts();
  const m = me.member!;
  const here = sectionOf(useLocation().pathname);
  const { sections, shows } = useLook();
  const manager = sections.find((i) => i.section === "admin");
  const bottom = sections.filter((i) => ["home", "animals", "visits", "more"].includes(i.section));
  const visits = shows("visits") && can("create") ? sections.find((i) => i.section === "visits") : undefined;
  const urgent = alerts.filter((a) => a.severity !== "info").length;
  return (
    <div className="flex min-h-dvh bg-background">
      <aside className={cn("sticky top-0 hidden h-dvh shrink-0 flex-col border-e bg-sidebar text-sidebar-foreground lg:flex no-print", compact ? "w-[76px]" : "w-64")} data-testid="sidebar">
        <div className={cn("px-4 pt-5 pb-1", compact && "px-2")}><Brand compact={compact} testid="sidebar-clinic-name" /></div>
        <NavList compact={compact} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-sidebar px-3 text-sidebar-foreground sm:gap-3 sm:px-6 no-print">
          <div className="min-w-0 lg:hidden"><Brand compact={false} testid="header-clinic-name" /></div>
          <GlobalSearch className="hidden max-w-xl flex-1 md:block" />
          <div className="ms-auto flex shrink-0 items-center gap-1 sm:gap-2">
            {manager && (
              <Link to={manager.to} data-testid="header-manager-button" className="inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-white lg:hidden" style={{ background: manager.color }}>
                <manager.icon className="size-5" /><span className="max-w-20 truncate">{manager.label}</span>
              </Link>
            )}
            {offline && <span className="hidden rounded-full bg-amber-100 px-2 py-1 text-[11px] text-amber-800 md:inline" data-testid="offline-mode-badge">وضع عدم الاتصال</span>}
            <SyncPill />
            <button type="button" onClick={() => nav("/notifications")} className="relative grid size-11 place-items-center rounded-full transition-colors hover:bg-muted" aria-label="الإشعارات" data-testid="header-notifications-button">
              <Bell className="size-5" />
              {urgent > 0 && <span className="absolute top-0.5 left-0.5 grid min-w-4 place-items-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white tnum" data-testid="header-notifications-count">{urgent}</span>}
            </button>
            <div className="relative">
              <button type="button" onClick={() => setMenu((v) => !v)} className="flex min-h-11 items-center gap-2 rounded-full p-1 transition-colors hover:bg-muted" aria-label="حسابي" data-testid="user-menu-button">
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
        <main className="mx-auto w-full max-w-[1400px] flex-1 px-3 py-6 pb-28 sm:px-6 lg:pb-8 print-area">
          <RenewBanner me={me} />
          <Outlet />
        </main>
        <nav className="fixed inset-x-0 bottom-0 z-30 flex items-end justify-around border-t bg-sidebar px-1 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] lg:hidden no-print" data-testid="bottom-nav" aria-label="القوائم">
          {bottom.map((i) => {
            const active = i.section === here;
            return (
              <Fragment key={i.id}>
                {/* the «new visit» button sits before the visits menu, in the middle of the bar */}
                {i.section === "visits" && visits && (
                  <Link to="/visits/new" aria-label="زيارة جديدة" data-testid="bottom-nav-new-visit" className="grid size-14 place-items-center rounded-2xl text-white" style={{ background: visits.color }}><Plus className="size-7" /></Link>
                )}
                <Link to={i.to} aria-current={active ? "page" : undefined} data-testid={`bottom-nav-${i.section}`} className={cn("flex min-w-14 flex-col items-center gap-0.5 text-xs font-medium", active && "font-bold")}>
                  <MenuTile i={i} className="h-9 w-12" />
                  <span className="max-w-18 truncate border-b-2" style={{ borderColor: active ? i.color : "transparent" }}>{i.label}</span>
                </Link>
              </Fragment>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
