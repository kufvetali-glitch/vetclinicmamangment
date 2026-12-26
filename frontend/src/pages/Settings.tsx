import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useLook } from "@/lib/look";
import RemindersPanel from "@/components/Reminders";
import CardDesigner from "@/components/CardDesigner";
import ExpiryPanel from "@/components/ExpiryPanel";
import { BellRing, Database, Download, IdCard, Palette, ScrollText, Settings as SettingsIcon, ShieldCheck, Trash2, UserCircle, Building2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Empty, PageHeader, Panel, StackTable } from "@/components/kit";
import { apiDelete, apiGet, apiPatch, apiPost, errorText } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { useSession, cacheMe, DEFAULT_PREFS, applyPrefs } from "@/lib/session";
import { runSync } from "@/lib/sync";
import { ldb } from "@/lib/localdb";
import { savePrefs } from "@/pages/Notifications";
import { GOVERNORATES, fileToDataUrl, fmtDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AuditEntry, Clinic, MeOut, Prefs } from "@/lib/types";

type Tab = "profile" | "clinic" | "reminders" | "card" | "appearance" | "data" | "audit";
const ACTION: Record<string, string> = { create: "إضافة", update: "تعديل", delete: "حذف/أرشفة", conflict: "تعارض", resolve: "حل تعارض", backup: "نسخة احتياطية", seed: "بيانات تجريبية", staff: "الموظفون", settings: "الإعدادات" };

function ImagePick({ value, onChange, testid, label }: { value: string; onChange: (v: string) => void; testid: string; label: string }) {
  return (
    <div className="flex items-center gap-3">
      {value ? <img src={value} alt="" className="size-16 rounded-xl border object-cover" /> : <div className="size-16 rounded-xl border border-dashed" />}
      <label className="cursor-pointer rounded-md border px-3 py-1.5 text-sm hover:bg-muted">{label}
        <input type="file" accept="image/*" className="hidden" data-testid={testid} onChange={async (e) => { const f = e.target.files?.[0]; if (f) onChange(await fileToDataUrl(f, 400)); }} /></label>
      {value && <Button variant="ghost" size="sm" onClick={() => onChange("")}>إزالة</Button>}
    </div>
  );
}

export default function Settings() {
  const { me, can, has, offline, openAccount } = useSession();
  const [tab, setTab] = useState<Tab>(() => (new URLSearchParams(window.location.search).get("tab") as Tab) || "profile");
  const { manager } = useLook();
  const m = me.member!;
  // on phones the tabs scroll sideways: keep the open one in sight
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const show = () => {
      const n = nav.current, b = n?.querySelector<HTMLElement>("[aria-current]");
      if (n && b) n.scrollBy({ left: b.getBoundingClientRect().left + b.offsetWidth / 2 - n.getBoundingClientRect().left - n.clientWidth / 2 });
    };
    show();
    void document.fonts.ready.then(show); // the tabs change width when the font arrives
  }, [tab]);
  const [profile, setProfile] = useState({ first_name: m.first_name, second_name: m.second_name, surname: m.surname, phone: m.phone, avatar: m.avatar });
  const c = me.clinic!;
  const [clinic, setClinic] = useState({ name: c.name, governorate: c.governorate, district: c.district, address: c.address, phone: c.phone, logo: c.logo });
  const [prefs, setPrefs] = useState<Prefs>({ ...DEFAULT_PREFS, ...(m.prefs ?? {}) });
  const [busy, setBusy] = useState(false);
  const audit = useQuery({ queryKey: ["audit"], queryFn: () => apiGet<AuditEntry[]>("/audit"), enabled: tab === "audit" && can("settings") && !offline });

  const run = async (fn: () => Promise<void>) => { if (offline) return toast.error("هذا الإجراء يحتاج اتصالاً بالإنترنت"); setBusy(true); try { await fn(); } catch (e) { toast.error(errorText(e)); } finally { setBusy(false); } };
  const saveProfile = () => run(async () => { const out = await apiPatch<MeOut>("/me/profile", profile); queryClient.setQueryData(["me"], out); cacheMe(out); toast.success("تم حفظ الملف الشخصي"); });
  const saveClinic = () => run(async () => { await apiPatch<Clinic>("/clinic", clinic); await queryClient.invalidateQueries({ queryKey: ["me"] }); toast.success("تم حفظ بيانات العيادة"); });
  const saveLook = () => run(async () => { if (await savePrefs(me, prefs as Record<string, unknown>)) toast.success("تم حفظ المظهر"); });
  const backup = () => run(async () => {
    const data = await apiGet<Record<string, unknown>>("/backup");
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = `vetpro-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(url);
    toast.success("تم تنزيل النسخة الاحتياطية");
  });
  const seed = () => run(async () => { await apiPost("/demo/seed"); await runSync(); toast.success("تمت إضافة البيانات التجريبية"); });
  const unseed = () => run(async () => {
    if (!confirm("حذف كل البيانات التجريبية؟ لن تتأثر بياناتك الحقيقية.")) return;
    const r = await apiDelete<{ deleted: number }>("/demo");
    await runSync(); toast.success(`تم حذف ${r.deleted} سجل تجريبي`);
  });
  const resetLocal = async () => {
    const pending = await ldb().outbox.count();
    if (pending) return toast.error(`لا يمكن إعادة التحميل: ${pending} تغيير بانتظار المزامنة`);
    if (!confirm("إعادة تنزيل بيانات العيادة من الخادم على هذا الجهاز؟")) return;
    await ldb().meta.put({ key: "seq", value: 0 });
    await runSync(); toast.success("تمت إعادة تحميل البيانات");
  };

  const tabs: { id: Tab; label: string; icon: React.ReactNode; hidden?: boolean }[] = [
    { id: "profile", label: "الملف الشخصي", icon: <UserCircle className="size-4" /> },
    { id: "clinic", label: "بيانات العيادة", icon: <Building2 className="size-4" />, hidden: !can("settings") },
    { id: "reminders", label: "التذكير التلقائي", icon: <BellRing className="size-4" /> },
    { id: "card", label: "كارت اللقاح", icon: <IdCard className="size-4" />, hidden: !can("settings") || !has("vaccine_card") },
    { id: "appearance", label: "المظهر والتخصيص", icon: <Palette className="size-4" /> },
    { id: "data", label: "البيانات والنسخ الاحتياطي", icon: <Database className="size-4" /> },
    { id: "audit", label: "سجل العمليات", icon: <ScrollText className="size-4" />, hidden: !can("settings") },
  ];
  const fld = (obj: Record<string, string>, set: (f: (s: never) => never) => void, k: string, label: string, testid: string, ltr = false) => (
    <div className="grid gap-1.5"><Label className="text-xs">{label}</Label>
      <Input dir={ltr ? "ltr" : undefined} value={obj[k] ?? ""} onChange={(e) => (set as unknown as (f: (s: Record<string, string>) => Record<string, string>) => void)((s) => ({ ...s, [k]: e.target.value }))} data-testid={testid} /></div>
  );
  return (
    <div>
      <PageHeader title="الإعدادات" subtitle="الحساب، العيادة، المظهر والبيانات" icon={<SettingsIcon className="size-5" />} />
      <div className="grid gap-4 *:min-w-0 lg:grid-cols-[220px_1fr]">
        <nav ref={nav} className="flex gap-1 overflow-x-auto [scrollbar-width:none] lg:flex-col">
          {tabs.filter((t) => !t.hidden).map((t) => (
            <button key={t.id} type="button" aria-current={tab === t.id ? "page" : undefined} onClick={() => setTab(t.id)} data-testid={`settings-tab-${t.id}`}
              className={cn("flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors", tab === t.id ? "bg-primary font-semibold text-primary-foreground" : "hover:bg-muted")}>{t.icon}{t.label}</button>
          ))}
        </nav>
        <div>
          {tab === "profile" && (
            <Panel title="الملف الشخصي" testid="settings-profile-panel">
              <div className="grid gap-3 sm:grid-cols-3">
                {fld(profile, setProfile as never, "first_name", "الاسم الأول", "profile-first-name")}
                {fld(profile, setProfile as never, "second_name", "الاسم الثاني", "profile-second-name")}
                {fld(profile, setProfile as never, "surname", "اللقب", "profile-surname")}
                {fld(profile, setProfile as never, "phone", "رقم الهاتف", "profile-phone", true)}
                <div className="grid gap-1.5 sm:col-span-2"><Label className="text-xs">البريد الإلكتروني</Label><Input dir="ltr" value={me.email} disabled data-testid="profile-email" /></div>
              </div>
              <div className="mt-3"><ImagePick label="الصورة الشخصية" value={profile.avatar} onChange={(v) => setProfile((s) => ({ ...s, avatar: v }))} testid="profile-avatar" /></div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button onClick={saveProfile} disabled={busy} data-testid="profile-save">حفظ</Button>
                {openAccount && <Button variant="outline" onClick={openAccount} data-testid="profile-security"><ShieldCheck className="size-4" />تغيير كلمة المرور والبريد والأمان</Button>}
              </div>
            </Panel>
          )}
          {tab === "clinic" && (
            <Panel title="بيانات العيادة" testid="settings-clinic-panel">
              <div className="grid gap-3 sm:grid-cols-2">
                {fld(clinic, setClinic as never, "name", "اسم العيادة", "clinic-name")}
                {fld(clinic, setClinic as never, "phone", "هاتف العيادة", "clinic-phone", true)}
                <div className="grid gap-1.5"><Label className="text-xs">المحافظة</Label><select className="field" value={clinic.governorate} onChange={(e) => setClinic((s) => ({ ...s, governorate: e.target.value }))} data-testid="clinic-governorate">{GOVERNORATES.map((g) => <option key={g}>{g}</option>)}</select></div>
                {fld(clinic, setClinic as never, "district", "القضاء", "clinic-district")}
                <div className="sm:col-span-2">{fld(clinic, setClinic as never, "address", "العنوان", "clinic-address")}</div>
              </div>
              <div className="mt-3"><ImagePick label="شعار العيادة" value={clinic.logo} onChange={(v) => setClinic((s) => ({ ...s, logo: v }))} testid="clinic-logo" /></div>
              <Button className="mt-4" onClick={saveClinic} disabled={busy} data-testid="clinic-save">حفظ</Button>
            </Panel>
          )}
          {tab === "reminders" && <><RemindersPanel /><div className="mt-4"><ExpiryPanel /></div></>}
          {tab === "card" && <CardDesigner />}
          {tab === "appearance" && (
            <Panel title="المظهر والتخصيص (لحسابك)" testid="settings-appearance-panel">
              <div className="grid gap-4 sm:grid-cols-3">
                {(["secondary", "background"] as const).map((k) => (
                  <div key={k} className="grid gap-1.5"><Label className="text-xs">{k === "secondary" ? "اللون الثانوي" : "لون الخلفية"}</Label>
                    <div className="flex items-center gap-2"><input type="color" className="size-9 cursor-pointer rounded border" value={prefs[k]} onChange={(e) => { const n = { ...prefs, [k]: e.target.value }; setPrefs(n); applyPrefs(n); }} data-testid={`prefs-${k}`} /><span className="font-mono text-xs">{prefs[k]}</span></div></div>
                ))}
                <div className="grid gap-1.5"><Label className="text-xs">الوضع</Label><select className="field" value={prefs.dark ? "dark" : "light"} onChange={(e) => { const n = { ...prefs, dark: e.target.value === "dark" }; setPrefs(n); applyPrefs(n); }} data-testid="prefs-dark"><option value="light">فاتح</option><option value="dark">داكن</option></select></div>
                <div className="grid gap-1.5"><Label className="text-xs">القائمة الجانبية</Label><select className="field" value={prefs.sidebar} onChange={(e) => setPrefs((s) => ({ ...s, sidebar: e.target.value as Prefs["sidebar"] }))} data-testid="prefs-sidebar"><option value="full">كاملة</option><option value="compact">مختصرة (أيقونات)</option></select></div>
                <div className="grid gap-1.5"><Label className="text-xs">لوحة التحكم</Label><select className="field" value={prefs.dashboard} onChange={(e) => setPrefs((s) => ({ ...s, dashboard: e.target.value as Prefs["dashboard"] }))} data-testid="prefs-dashboard"><option value="detailed">تفصيلية</option><option value="compact">مختصرة</option></select></div>
                <div className="grid gap-1.5 sm:col-span-3"><Label className="text-xs">اسم العرض للعيادة في القائمة</Label><Input value={prefs.display_name ?? ""} placeholder={c.name} onChange={(e) => setPrefs((s) => ({ ...s, display_name: e.target.value }))} data-testid="prefs-display-name" /></div>
              </div>
              <p className="mt-4 text-sm text-muted-foreground">ألوان القوائم والأزرار موحّدة لكل العيادة{manager ? <>، وتغيّرها من <Link to="/manager" className="font-medium text-primary hover:underline">لوحة المدير</Link>.</> : " ويغيّرها المدير."}</p>
              <div className="mt-4 flex gap-2">
                <Button onClick={saveLook} disabled={busy} data-testid="prefs-save">حفظ المظهر</Button>
                <Button variant="outline" onClick={() => { const n = { ...DEFAULT_PREFS, pinned: prefs.pinned }; setPrefs(n); applyPrefs(n); }} data-testid="prefs-reset">الافتراضي</Button>
              </div>
            </Panel>
          )}
          {tab === "data" && (
            <div className="grid gap-4">
              <Panel title="النسخ الاحتياطي" testid="settings-backup-panel">
                <p className="mb-3 text-sm text-muted-foreground">تنزيل ملف كامل بجميع سجلات العيادة. بياناتك محفوظة على الخادم ومكررة على كل جهاز مزامن.</p>
                <div className="flex flex-wrap gap-2">
                  {can("settings") && <Button variant="outline" onClick={backup} disabled={busy} data-testid="backup-download"><Download className="size-4" />تنزيل نسخة احتياطية</Button>}
                  <Button variant="outline" onClick={resetLocal} data-testid="local-reload">إعادة تحميل البيانات على هذا الجهاز</Button>
                </div>
              </Panel>
              {can("settings") && (
                <Panel title="البيانات التجريبية" testid="settings-demo-panel">
                  <p className="mb-3 text-sm text-muted-foreground">تُعلَّم البيانات التجريبية داخلياً ويمكن حذفها كلها دون المساس بالبيانات الحقيقية.</p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={seed} disabled={busy} data-testid="demo-seed"><Database className="size-4" />إضافة بيانات تجريبية</Button>
                    <Button variant="outline" className="text-destructive" onClick={unseed} disabled={busy} data-testid="demo-delete"><Trash2 className="size-4" />حذف البيانات التجريبية</Button>
                  </div>
                </Panel>
              )}
            </div>
          )}
          {tab === "audit" && (
            <Panel title="سجل العمليات — من قام بماذا ومتى" testid="settings-audit-panel">
              {offline ? <Empty text="يحتاج اتصالاً" /> : audit.data?.length ? (
                <div className="overflow-x-auto"><StackTable>
                  <thead className="text-xs text-muted-foreground"><tr><th className="p-2 text-start">الوقت</th><th className="p-2 text-start">المستخدم</th><th className="p-2 text-start">العملية</th><th className="p-2 text-start">السجل</th><th className="p-2 text-start">التفاصيل</th></tr></thead>
                  <tbody>{audit.data.map((a) => <tr key={a.id} className="border-t" data-testid="audit-row"><td className="p-2 tnum text-xs">{fmtDateTime(a.at)}</td><td className="p-2">{a.user_name}</td><td className="p-2">{ACTION[a.action] ?? a.action}</td><td className="p-2 text-xs">{a.collection} <span className="font-mono">{a.code}</span></td><td className="p-2 text-xs text-muted-foreground">{a.detail}</td></tr>)}</tbody>
                </StackTable></div>
              ) : <Empty text={audit.isLoading ? "جارٍ التحميل…" : "لا توجد عمليات"} />}
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
