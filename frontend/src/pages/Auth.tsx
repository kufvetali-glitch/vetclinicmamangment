import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { CloudOff, HeartPulse, KeyRound, PawPrint, ShieldCheck, Syringe } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiPost, errorText } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { GOVERNORATES, fileToDataUrl } from "@/lib/format";
import type { MeOut, OnboardingIn } from "@/lib/types";

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col items-center justify-center p-6">{children}</div>
      <div className="relative hidden overflow-hidden bg-sidebar p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -left-24 -top-24 size-96 rounded-full bg-primary/40 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 right-0 size-96 rounded-full bg-sky-500/20 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <div className="grid size-12 place-items-center rounded-xl bg-primary"><PawPrint className="size-6" /></div>
          <div>
            <p className="font-heading text-xl font-semibold">إدارة العيادة البيطرية الذكي</p>
            <p className="text-sm text-slate-400">نظام إدارة العيادات البيطرية في العراق</p>
          </div>
        </div>
        <div className="relative space-y-6">
          <h2 className="font-heading text-4xl font-semibold leading-tight">ملف طبي كامل لكل حيوان،<br />حتى بدون إنترنت.</h2>
          <ul className="space-y-4 text-slate-300">
            <li className="flex items-center gap-3"><HeartPulse className="size-5 text-teal-300" />الزيارات، التشخيص، الوصفات والمتابعة</li>
            <li className="flex items-center gap-3"><Syringe className="size-5 text-teal-300" />جدولة اللقاحات وتنبيهات المواعيد</li>
            <li className="flex items-center gap-3"><CloudOff className="size-5 text-teal-300" />يعمل دون اتصال ويزامن تلقائياً عند عودة الشبكة</li>
            <li className="flex items-center gap-3"><ShieldCheck className="size-5 text-teal-300" />بيانات كل عيادة معزولة تماماً مع صلاحيات للموظفين</li>
          </ul>
        </div>
        <p className="relative text-xs text-slate-500">© إدارة العيادة البيطرية الذكي</p>
      </div>
    </div>
  );
}

export function AuthSwitch({ mode }: { mode: "sign-in" | "sign-up" }) {
  const tab = (to: "sign-in" | "sign-up", label: string) => (
    <Link to={`/${to}`} data-testid={`auth-tab-${to}`}
      className={cn("flex-1 rounded-lg px-3 py-2 text-center text-sm font-medium transition-colors", mode === to ? "bg-card text-primary shadow-sm" : "text-muted-foreground hover:text-foreground")}>{label}</Link>
  );
  return (
    <div className="mb-4 w-full max-w-[400px]" data-testid="auth-switch">
      <div className="flex items-center gap-2 lg:hidden"><div className="grid size-9 place-items-center rounded-lg bg-primary text-white"><PawPrint className="size-5" /></div><p className="font-heading font-semibold">إدارة العيادة البيطرية الذكي</p></div>
      <div className="mt-3 flex gap-1 rounded-xl bg-muted p-1">{tab("sign-in", "تسجيل الدخول")}{tab("sign-up", "إنشاء حساب جديد")}</div>
      {mode === "sign-up" ? (
        <ol className="mt-3 grid gap-1 text-xs text-muted-foreground" data-testid="auth-signup-steps">
          <li className="flex items-center gap-2"><span className="grid size-5 place-items-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">1</span>أدخل اسمك وبريدك وكلمة مرور قوية (8 أحرف على الأقل)</li>
          <li className="flex items-center gap-2"><span className="grid size-5 place-items-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">2</span>أكّد بريدك برمز يصلك مرة واحدة فقط عند إنشاء الحساب</li>
          <li className="flex items-center gap-2"><span className="grid size-5 place-items-center rounded-full bg-primary/10 text-[11px] font-bold text-primary">3</span>أكمل بيانات عيادتك وابدأ العمل</li>
        </ol>
      ) : (
        <p className="mt-3 flex items-start gap-1.5 text-xs text-muted-foreground" data-testid="auth-forgot-hint"><KeyRound className="mt-0.5 size-3.5 shrink-0" />نسيت كلمة المرور؟ أدخل بريدك واضغط «متابعة» ثم اختر «هل نسيت كلمة المرور؟» ليصلك رمز لتعيين كلمة مرور جديدة.</p>
      )}
    </div>
  );
}

export function Splash() {
  return (
    <div className="grid min-h-dvh place-items-center" data-testid="app-splash">
      <div className="flex flex-col items-center gap-3 text-muted-foreground">
        <div className="grid size-14 animate-pulse place-items-center rounded-2xl bg-primary text-white"><PawPrint className="size-7" /></div>
        <p className="text-sm">جارٍ التحميل…</p>
      </div>
    </div>
  );
}

export const STATE_TITLE: Record<string, string> = { pending: "حسابك بانتظار الموافقة", suspended: "تم إيقاف حساب العيادة", expired: "انتهت صلاحية الاشتراك", deleted: "تم حذف حساب العيادة" };
export const STATE_TEXT: Record<string, string> = {
  pending: "تم استلام طلب تسجيل عيادتك. ستتمكن من الدخول فور موافقة إدارة المنصة — أعد المحاولة لاحقاً.",
  suspended: "تواصل مع إدارة المنصة لإعادة تفعيل الحساب. بياناتك محفوظة.",
  expired: "انتهت مدة اشتراك العيادة. تواصل مع إدارة المنصة للتجديد — بياناتك محفوظة.",
  deleted: "تواصل مع إدارة المنصة إذا كان هذا عن طريق الخطأ.",
};

export function FeatureOff() {
  return (
    <div className="grid place-items-center py-24" data-testid="feature-off">
      <div className="max-w-sm rounded-2xl border bg-card p-8 text-center"><ShieldCheck className="mx-auto mb-2 size-8 text-muted-foreground" />
        <p className="font-semibold">هذه الميزة غير مفعّلة لحساب عيادتك</p><p className="mt-1 text-sm text-muted-foreground">تواصل مع إدارة المنصة لتفعيلها.</p></div>
    </div>
  );
}

export function Blocked({ title, text, onRetry, onSignOut, testid, extra }: { title: string; text: string; onRetry?: () => void; onSignOut: () => void; testid?: string; extra?: ReactNode }) {
  return (
    <div className="grid min-h-dvh place-items-center p-6">
      <div className="max-w-sm rounded-2xl border bg-card p-8 text-center shadow-sm" data-testid={testid ?? "blocked-screen"}>
        <h1 className="text-xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{text}</p>
        <div className="mt-6 flex justify-center gap-2">
          {extra}
          {onRetry && <Button variant={extra ? "outline" : "default"} onClick={onRetry} data-testid="blocked-retry-button">إعادة المحاولة</Button>}
          <Button variant="outline" onClick={onSignOut} data-testid="blocked-signout-button">تسجيل الخروج</Button>
        </div>
      </div>
    </div>
  );
}

export function Onboarding({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  const [v, setV] = useState<OnboardingIn>({ first_name: "", second_name: "", surname: "", phone: "", clinic_name: "", governorate: "بغداد", district: "", address: "", logo: "" });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof OnboardingIn) => (e: { target: { value: string } }) => setV((s) => ({ ...s, [k]: e.target.value }));
  const submit = async () => {
    if (!v.first_name || !v.surname || !v.phone || v.clinic_name.length < 2) return toast.error("أكمل الاسم ورقم الهاتف واسم العيادة");
    setBusy(true);
    try {
      const me = await apiPost<MeOut>("/onboarding", v);
      queryClient.setQueryData(["me"], me);
      toast.success("تم إنشاء حساب العيادة");
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const field = (k: keyof OnboardingIn, label: string, extra?: { dir?: string; type?: string }) => (
    <div className="grid gap-1.5">
      <Label className="text-xs">{label}</Label>
      <Input value={v[k]} onChange={set(k)} data-testid={`onboarding-${k}`} dir={extra?.dir} type={extra?.type} />
    </div>
  );
  return (
    <AuthLayout>
      <div className="w-full max-w-lg animate-rise" data-testid="onboarding-form">
        <h1 className="text-2xl font-semibold">إعداد حساب العيادة</h1>
        <p className="mt-1 text-sm text-muted-foreground">أنت مسجّل بالبريد <span dir="ltr">{email}</span>. أكمل بياناتك لإنشاء عيادتك — ستصبح مالك العيادة.</p>
        <p className="mt-2 rounded-lg bg-sky-50 p-3 text-xs text-sky-800 dark:bg-sky-950 dark:text-sky-200">إذا دعاك مالك عيادة كموظف، سجّل الدخول بنفس البريد الذي دعاك عليه وسيتم ربطك بالعيادة تلقائياً.</p>
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {field("first_name", "الاسم الأول *")}
          {field("second_name", "الاسم الثاني")}
          {field("surname", "اللقب *")}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {field("phone", "رقم الهاتف *", { dir: "ltr", type: "tel" })}
          {field("clinic_name", "اسم العيادة *")}
          <div className="grid gap-1.5">
            <Label className="text-xs">المحافظة</Label>
            <select className="field" value={v.governorate} onChange={set("governorate")} data-testid="onboarding-governorate">
              {GOVERNORATES.map((g) => <option key={g}>{g}</option>)}
            </select>
          </div>
          {field("district", "القضاء")}
        </div>
        <div className="mt-3">{field("address", "العنوان")}</div>
        <div className="mt-3 flex items-center gap-3">
          {v.logo && <img src={v.logo} alt="" className="size-12 rounded-lg border object-cover" />}
          <label className="cursor-pointer rounded-md border px-3 py-1.5 text-sm hover:bg-muted">
            شعار العيادة (اختياري)
            <input type="file" accept="image/*" className="hidden" data-testid="onboarding-logo"
              onChange={async (e) => { const f = e.target.files?.[0]; if (f) { const d = await fileToDataUrl(f, 400); setV((s) => ({ ...s, logo: d })); } }} />
          </label>
        </div>
        <div className="mt-6 flex gap-2">
          <Button className="flex-1" onClick={submit} disabled={busy} data-testid="onboarding-submit">إنشاء العيادة</Button>
          <Button variant="outline" onClick={onSignOut} data-testid="onboarding-signout">تسجيل الخروج</Button>
        </div>
      </div>
    </AuthLayout>
  );
}
