import { useEffect, useMemo, type ReactElement, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { SignIn, SignUp, useAuth, useClerk } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/sonner";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import AppShell from "@/components/AppShell";
import { apiGet, hasToken, setTokenGetter } from "@/lib/api";
import { openLocal } from "@/lib/localdb";
import { startSyncLoop } from "@/lib/sync";
import { Session, applyPrefs, cacheMe, cachedMe, clearSession, type SessionCtx } from "@/lib/session";
import type { MeOut } from "@/lib/types";
import { AuthLayout, AuthSwitch, Onboarding, Splash, Blocked } from "@/pages/Auth";
import Dashboard from "@/pages/Dashboard";
import Animals from "@/pages/Animals";
import AnimalFile from "@/pages/AnimalFile";
import Owners from "@/pages/Owners";
import OwnerFile from "@/pages/OwnerFile";
import Visits from "@/pages/Visits";
import Vaccinations from "@/pages/Vaccinations";
import Prescriptions from "@/pages/Prescriptions";
import Invoices from "@/pages/Invoices";
import InvoiceView from "@/pages/InvoiceView";
import Inventory from "@/pages/Inventory";
import Finance from "@/pages/Finance";
import SearchPage from "@/pages/Search";
import Reports from "@/pages/Reports";
import Notifications from "@/pages/Notifications";
import Staff from "@/pages/Staff";
import Settings from "@/pages/Settings";
import SyncCenter from "@/pages/SyncCenter";
import PrintPage from "@/pages/Print";
import ConfirmPage from "@/pages/Confirm";
import PublicAnimalPage from "@/pages/PublicAnimal";
import PublicFamilyPage from "@/pages/PublicFamily";
import AdminPage, { AdminStandalone } from "@/pages/Admin";
import RenewPage, { RenewButton } from "@/components/Renewal";
import { FeatureOff, STATE_TEXT, STATE_TITLE } from "@/pages/Auth";
import Medicines from "@/pages/Medicines";
import More from "@/pages/More";
import NewVisit from "@/pages/NewVisit";
import Manager from "@/pages/Manager";
import { applySectionColor, sectionColor, sectionOf } from "@/lib/look";

function ClinicApp({ me, offline, signOut, openAccount }: { me: MeOut; offline: boolean; signOut: () => Promise<void>; openAccount?: () => void }) {
  useMemo(() => openLocal(me.clinic!.id), [me.clinic]);
  useEffect(() => applyPrefs(me.member?.prefs), [me.member?.prefs]);
  const color = sectionColor(me.clinic?.look, sectionOf(useLocation().pathname));
  const dark = !!me.member?.prefs?.dark;
  useEffect(() => applySectionColor(color, dark), [color, dark]);
  useEffect(() => {
    if (!offline) startSyncLoop();
    else {
      // reconnect the session (Clerk), then the normal sync loop uploads the outbox
      const back = () => window.location.reload();
      const probe = setInterval(() => {
        if (navigator.onLine) fetch("/api/clerk/config", { cache: "no-store" }).then((r) => r.ok && back()).catch(() => null);
      }, 8000);
      window.addEventListener("online", back);
      return () => { clearInterval(probe); window.removeEventListener("online", back); };
    }
  }, [offline]);
  const ctx: SessionCtx = { me, offline, signOut, openAccount, can: (p) => me.permissions.includes(p), has: (f) => me.features?.[f] ?? true };
  const F = (f: string, el: ReactElement) => (ctx.has(f) ? el : <FeatureOff />);
  return (
    <Session.Provider value={ctx}>
      <Routes>
        <Route path="/print/:kind/:id" element={<PrintPage />} />
        <Route element={<AppShell />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/animals" element={<Animals />} />
          <Route path="/animals/:id" element={<AnimalFile />} />
          <Route path="/owners" element={<Owners />} />
          <Route path="/owners/:id" element={<OwnerFile />} />
          <Route path="/visits" element={<Visits />} />
          <Route path="/visits/new" element={<NewVisit />} />
          <Route path="/vaccinations" element={<Vaccinations />} />
          <Route path="/prescriptions" element={<Prescriptions />} />
          <Route path="/invoices" element={F("invoices", <Invoices />)} />
          <Route path="/invoices/:id" element={F("invoices", <InvoiceView />)} />
          <Route path="/inventory" element={F("inventory", <Inventory />)} />
          <Route path="/medicines" element={F("inventory", <Medicines />)} />
          <Route path="/finance" element={F("finance", <Finance />)} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/reports" element={F("reports", <Reports />)} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/staff" element={F("staff", <Staff />)} />
          <Route path="/more" element={<More />} />
          <Route path="/manager" element={<Manager />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/sync" element={<SyncCenter />} />
          {me.platform_admin && <Route path="/admin" element={<AdminPage />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </Session.Provider>
  );
}

const offlineSignOut = async () => {
  clearSession();
  window.location.assign("/");
};

function SignedInGate() {
  const { getToken, signOut } = useAuth();
  const clerk = useClerk();
  const navigate = useNavigate();
  if (!hasToken()) setTokenGetter(() => getToken());
  const cached = cachedMe();
  const q = useQuery({ queryKey: ["me"], queryFn: () => apiGet<MeOut>("/me"), retry: 1 });
  useEffect(() => {
    if (q.data?.member && q.data.clinic) {
      cacheMe(q.data);
      const next = sessionStorage.getItem("vet.next");
      if (next) { sessionStorage.removeItem("vet.next"); navigate(next, { replace: true }); }
    }
  }, [q.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const doSignOut = async () => {
    clearSession();
    await signOut();
  };
  const me = q.data ?? (q.isError || q.isLoading ? (cached?.user_id && cached) || null : null);
  if (!me) return q.isError ? <Blocked title="تعذر الاتصال بالخادم" text="تحقق من الاتصال ثم أعد المحاولة." onRetry={() => q.refetch()} onSignOut={doSignOut} /> : <Splash />;
  if (!me.member) return me.platform_admin ? <AdminStandalone email={me.email} onSignOut={doSignOut} /> : <Onboarding email={me.email} onSignOut={doSignOut} />;
  if (me.member.status !== "active") return <Blocked title="الحساب معطّل" text="تواصل مع مالك العيادة لإعادة تفعيل حسابك." onSignOut={doSignOut} />;
  if (me.account_state && me.account_state !== "active") return <Blocked title={STATE_TITLE[me.account_state]} text={STATE_TEXT[me.account_state]} onRetry={() => q.refetch()} onSignOut={doSignOut} testid={`account-${me.account_state}`}
    extra={me.account_state === "expired" && (me.member.role === "owner" || me.member.role === "admin") ? <RenewButton /> : undefined} />;
  return <ClinicApp me={me} offline={false} signOut={doSignOut} openAccount={() => clerk.openUserProfile()} />;
}

function ClerkGate() {
  const { isLoaded, isSignedIn } = useAuth();
  if (!isLoaded) return <Splash />;
  if (!isSignedIn)
    return (
      <Routes>
        <Route path="/sign-in/*" element={<AuthLayout><AuthSwitch mode="sign-in" /><SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" withSignUp /></AuthLayout>} />
        <Route path="/sign-up/*" element={<AuthLayout><AuthSwitch mode="sign-up" /><SignUp routing="path" path="/sign-up" signInUrl="/sign-in" /></AuthLayout>} />
        <Route path="*" element={<RememberAndSignIn />} />
      </Routes>
    );
  return <SignedInGate />;
}

// A scanned QR link (/animals/:id) survives the sign-in detour.
function RememberAndSignIn() {
  const loc = useLocation();
  if (loc.pathname !== "/") sessionStorage.setItem("vet.next", loc.pathname + loc.search);
  return <Navigate to="/sign-in" replace />;
}

export default function App() {
  const pub = window.location.pathname.match(/^\/c\/([\w-]+)$/);
  if (pub) return <><ConfirmPage token={pub[1]} /><Toaster richColors position="bottom-right" /></>;
  const share = window.location.pathname.match(/^\/p\/([\w-]+)$/);
  if (share) return <><PublicAnimalPage token={share[1]} /><Toaster richColors position="bottom-right" /></>;
  const rn = window.location.pathname.match(/^\/r\/([\w-]+)$/);
  if (rn) return <><RenewPage token={rn[1]} /><Toaster richColors position="bottom-right" /></>;
  const fam = window.location.pathname.match(/^\/f\/([\w-]+)$/);
  if (fam) return <><PublicFamilyPage token={fam[1]} /><Toaster richColors position="bottom-right" /></>;
  const cached = cachedMe();
  let body: ReactNode;
  const offlineApp = cached ? <ClinicApp me={cached} offline signOut={offlineSignOut} /> : undefined;
  if (!navigator.onLine && offlineApp) body = offlineApp;
  else body = <ClerkAuthProvider offlineFallback={offlineApp}><ClerkGate /></ClerkAuthProvider>;
  return (
    <>
      {body}
      <Toaster richColors position="bottom-right" />
    </>
  );
}
