// Platform-admin console (separate from clinic roles): approve new clinics, subscription expiry, per-clinic features,
// any clinic's members, account deletion (soft / permanent) and the list of platform admins. Online only.
import { APP_NAME } from "@/lib/brand";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { BarChart3, Ban, CalendarClock, Check, History, LogOut, Package, Pencil, Plus, RotateCcw, ShieldCheck, Sparkles, Trash2, UserCog, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Pill, StackTable } from "@/components/kit";
import { apiDelete, apiGet, apiPatch, apiPost, apiPut, errorText } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { PERM_LABEL, ROLE_LABEL, addDays, fmtDate, iqd, today } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AccountState, AdminStats, AdminClinic, AdminClinicPatch, AdminEntry, AdminMemberPatch, AdminOk, AdminOverview, FeatureDef, Member, Perm, Plan, PlanIn, PlatformAuditEntry, Role } from "@/lib/types";

const KEY = ["admin", "overview"];
const STATE: Record<AccountState, [string, string]> = {
  active: ["فعّال", "border-emerald-400 bg-emerald-200 text-emerald-950"],
  pending: ["بانتظار الموافقة", "border-amber-400 bg-amber-200 text-amber-950"],
  suspended: ["موقوف", "border-rose-400 bg-rose-200 text-rose-950"],
  expired: ["منتهي الاشتراك", "border-orange-400 bg-orange-200 text-orange-950"],
  deleted: ["محذوف (البيانات محفوظة)", "bg-muted text-muted-foreground"],
};
const PERMS = Object.keys(PERM_LABEL) as Perm[];
const refresh = () => queryClient.invalidateQueries({ queryKey: KEY });
const onErr = (e: unknown) => toast.error(errorText(e));

export function AdminStandalone({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  return (
    <div className="min-h-dvh bg-background">
      <header className="flex items-center justify-between gap-3 border-b bg-card px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-2.5"><ShieldCheck className="size-6 shrink-0 text-primary" />
          <div className="min-w-0"><p className="truncate font-heading font-semibold leading-tight">إدارة المنصة<span className="hidden md:inline"> — {APP_NAME}</span></p>
            <p className="truncate text-start text-xs text-muted-foreground"><bdi dir="ltr">{email}</bdi></p></div>
        </div>
        <div className="shrink-0"><Button variant="outline" size="sm" onClick={onSignOut} data-testid="admin-signout"><LogOut className="size-4" />خروج</Button></div>
      </header>
      <main className="mx-auto max-w-6xl p-4 sm:p-6"><AdminPage /></main>
    </div>
  );
}

export default function AdminPage() {
  const q = useQuery({ queryKey: KEY, queryFn: () => apiGet<AdminOverview>("/admin/overview") });
  const [tab, setTab] = useState<"summary" | "clinics" | "plans" | "features" | "admins" | "audit">("summary");
  const [filter, setFilter] = useState<AccountState | "renewal" | "">("");
  const [open, setOpen] = useState<string | null>(null);
  const patch = useMutation({ mutationFn: ({ id, body }: { id: string; body: AdminClinicPatch }) => apiPatch<AdminClinic>(`/admin/clinics/${id}`, body as never), onSuccess: () => refresh(), onError: onErr });
  if (q.isLoading) return <p className="py-20 text-center text-muted-foreground">جارٍ التحميل…</p>;
  if (!q.data) return <p className="py-20 text-center text-rose-600" data-testid="admin-error">{errorText(q.error)}</p>;
  const d = q.data;
  const pending = d.clinics.filter((c) => c.state === "pending").length;
  const rows = d.clinics.filter((c) => !filter || (filter === "renewal" ? c.renewal_pending : c.state === filter));
  const sel = d.clinics.find((c) => c.id === open);
  const tabBtn = (id: typeof tab, label: string, icon: React.ReactNode, badge?: number) => (
    <button type="button" onClick={(e) => { setTab(id); e.currentTarget.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" }); }} data-testid={`admin-tab-${id}`}
      aria-pressed={tab === id} className={cn("flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors", tab === id ? "bg-card text-primary shadow-sm" : "text-muted-foreground hover:text-foreground")}>
      {icon}{label}{badge ? <span className="rounded-full bg-amber-500 px-1.5 text-[11px] text-white">{badge}</span> : null}
    </button>
  );
  return (
    <div data-testid="admin-page">
      <div className="mb-5">
        <h1 className="flex items-center gap-2 font-heading text-2xl font-semibold"><ShieldCheck className="size-6 text-primary" />لوحة الأدمن</h1>
        <p className="text-sm text-muted-foreground">إدارة حسابات العيادات والاشتراكات والمميزات على مستوى المنصة — تظهر للأدمنية فقط.</p>
      </div>
      <div className="mb-4 flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-muted p-1 [scrollbar-width:none]" data-testid="admin-tabs">
        {tabBtn("summary", "الملخص والإيرادات", <BarChart3 className="size-4" />)}{tabBtn("clinics", "الحسابات", <Users className="size-4" />, pending + d.renewals.length)}{tabBtn("plans", "الباقات", <Package className="size-4" />)}{tabBtn("features", "المميزات", <Sparkles className="size-4" />)}{tabBtn("admins", "الأدمنية", <UserCog className="size-4" />)}{tabBtn("audit", "سجل النشاط", <History className="size-4" />)}
      </div>

      {tab === "clinics" && (
        <div className="rounded-2xl border bg-card">
          <div className="flex flex-wrap items-center gap-2 border-b p-3">
            {(["", "pending", "active", "expired", "suspended", "deleted"] as const).map((k) => (
              <button key={k || "all"} type="button" onClick={() => setFilter(k)} data-testid={`admin-filter-${k || "all"}`}
                className={cn("rounded-full border px-3 py-1 text-xs transition-colors", filter === k ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>
                {k ? STATE[k][0] : "الكل"} ({k ? d.clinics.filter((c) => c.state === k).length : d.clinics.length})
              </button>
            ))}
            <button type="button" onClick={() => setFilter("renewal")} data-testid="admin-filter-renewal"
              className={cn("rounded-full border px-3 py-1 text-xs transition-colors", filter === "renewal" ? "border-primary bg-primary text-primary-foreground" : "border-sky-200 text-sky-700 hover:bg-sky-50")}>
              طلبات التجديد ({d.renewals.length})
            </button>
          </div>
          <div className="overflow-x-auto">
            <StackTable data-testid="admin-clinics-table">
              <thead className="text-xs text-muted-foreground"><tr className="border-b">{["العيادة", "المالك", "التسجيل", "الحالة", "ينتهي في", "الحجم", ""].map((h) => <th key={h} className="px-3 py-2 text-start font-medium">{h}</th>)}</tr></thead>
              <tbody>{rows.map((c) => (
                <tr key={c.id} className="border-b last:border-0 hover:bg-muted/40" data-testid="admin-clinic-row">
                  <td className="px-3 py-2"><p className="font-medium">{c.name}</p><p className="text-xs text-muted-foreground">{c.governorate} {c.phone && <span dir="ltr">· {c.phone}</span>}</p></td>
                  <td className="px-3 py-2"><p>{c.owner_name}</p><p className="text-xs text-muted-foreground" dir="ltr">{c.owner_email}</p></td>
                  <td className="px-3 py-2 tnum">{fmtDate(c.created_at.slice(0, 10))}</td>
                  <td className="px-3 py-2"><div className="flex flex-wrap gap-1"><Pill className={STATE[c.state][1]} testid="admin-clinic-state">{STATE[c.state][0]}</Pill>
                    {c.plan_name && <Pill className="border-primary/30 bg-primary text-primary-foreground">{c.plan_name}</Pill>}
                    {c.renewal_pending && <Pill className="border-sky-400 bg-sky-200 text-sky-950" testid="admin-renewal-badge">طلب تجديد</Pill>}</div></td>
                  <td className="px-3 py-2 tnum">{c.expires_at ? fmtDate(c.expires_at) : <span className="text-muted-foreground">بلا حد</span>}</td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">{c.members} حساب · {c.animals} حيوان · {c.invoices} فاتورة</td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1.5">
                      {c.state === "pending" && <Button size="sm" onClick={() => patch.mutate({ id: c.id, body: { status: "active" } }, { onSuccess: () => toast.success(`تمت الموافقة على ${c.name}`) })} data-testid="admin-approve"><Check className="size-4" />موافقة</Button>}
                      <Button size="sm" variant="outline" onClick={() => setOpen(c.id)} data-testid="admin-manage">إدارة</Button>
                    </div>
                  </td>
                </tr>
              ))}{!rows.length && <tr><td colSpan={7} className="py-10 text-center text-muted-foreground">لا توجد حسابات</td></tr>}</tbody>
            </StackTable>
          </div>
        </div>
      )}
      {tab === "summary" && <SummaryTab onOpen={(id) => { setTab("clinics"); setOpen(id); }} />}
      {tab === "plans" && <PlansTab plans={d.plans} features={d.features} />}
      {tab === "audit" && <AuditTab />}
      {tab === "features" && <FeaturesTab features={d.features} />}
      {tab === "admins" && <AdminsTab admins={d.admins} me={d.me} />}
      {sel && <ClinicDialog c={sel} features={d.features} plans={d.plans} onClose={() => setOpen(null)} patch={(body) => patch.mutate({ id: sel.id, body })} />}
    </div>
  );
}

function ClinicDialog({ c, features, plans, onClose, patch }: { c: AdminClinic; features: FeatureDef[]; plans: Plan[]; onClose: () => void; patch: (b: AdminClinicPatch) => void }) {
  const apply = useMutation({ mutationFn: (pid: string) => apiPost<AdminClinic>(`/admin/clinics/${c.id}/apply-plan/${pid}`), onSuccess: (r) => { refresh(); toast.success(`تم تطبيق الباقة — الاشتراك حتى ${fmtDate(r.expires_at)}`); }, onError: onErr });
  const [exp, setExp] = useState(c.expires_at);
  const [confirm, setConfirm] = useState("");
  const members = useQuery({ queryKey: ["admin", "members", c.id], queryFn: () => apiGet<Member[]>(`/admin/clinics/${c.id}/members`) });
  const del = useMutation({
    mutationFn: (mode: "soft" | "hard") => apiDelete<AdminOk>(`/admin/clinics/${c.id}?mode=${mode}&confirm=${encodeURIComponent(confirm)}`),
    onSuccess: (r, mode) => { toast.success(r.detail); refresh(); if (mode === "hard") onClose(); }, onError: onErr,
  });
  const base = c.expires_at && c.expires_at > today() ? c.expires_at : today();
  const sec = "rounded-xl border p-4";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl *:min-w-0" data-testid="admin-clinic-dialog">
        <DialogHeader><DialogTitle>{c.name} <Pill className={cn("ms-2", STATE[c.state][1])}>{STATE[c.state][0]}</Pill></DialogTitle></DialogHeader>
        <div className="grid gap-3 *:min-w-0">
          <section className={cn(sec, "border-primary/30 bg-primary/15")}>
            <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Package className="size-4" />تطبيق باقة بضغطة {c.plan_name && <span className="font-normal text-muted-foreground">(الحالية: {c.plan_name})</span>}</p>
            <div className="flex flex-wrap gap-2">{plans.map((p) => (
              <Button key={p.id} size="sm" variant="outline" disabled={apply.isPending} onClick={() => apply.mutate(p.id)} data-testid={`admin-apply-plan-${p.name}`}>{p.name} · {p.days} يوم</Button>
            ))}</div>
            <p className="mt-1.5 text-xs text-muted-foreground">تُفعَّل مميزات الباقة، ويُمدَّد الاشتراك بمدتها من اليوم أو من نهاية الاشتراك الحالي، ويُفعَّل الحساب وتُغلق طلبات التجديد.</p>
          </section>
          <section className={sec}>
            <p className="mb-2 text-sm font-semibold">حالة الحساب</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant={c.status === "active" ? "default" : "outline"} onClick={() => patch({ status: "active" })} data-testid="admin-status-active"><Check className="size-4" />{c.status === "deleted" ? "استعادة وتفعيل" : "فعّال"}</Button>
              <Button size="sm" variant={c.status === "suspended" ? "default" : "outline"} onClick={() => patch({ status: "suspended" })} data-testid="admin-status-suspended"><Ban className="size-4" />إيقاف</Button>
              <Button size="sm" variant={c.status === "pending" ? "default" : "outline"} onClick={() => patch({ status: "pending" })} data-testid="admin-status-pending">إرجاع للانتظار</Button>
            </div>
          </section>
          <section className={sec}>
            <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><CalendarClock className="size-4" />صلاحية الاشتراك</p>
            <div className="flex flex-wrap items-center gap-2">
              <Input type="date" className="w-44 max-w-full" value={exp} onChange={(e) => setExp(e.target.value)} data-testid="admin-expiry-date" />
              <Button size="sm" onClick={() => patch({ expires_at: exp })} data-testid="admin-expiry-save">حفظ</Button>
              {[[30, "+ شهر"], [90, "+ 3 أشهر"], [365, "+ سنة"]].map(([n, l]) => (
                <Button key={n} size="sm" variant="outline" onClick={() => { const v = addDays(base, Number(n)); setExp(v); patch({ expires_at: v }); }} data-testid={`admin-expiry-plus-${n}`}>{l}</Button>
              ))}
              <Button size="sm" variant="ghost" onClick={() => { setExp(""); patch({ expires_at: "" }); }} data-testid="admin-expiry-clear">بلا حد</Button>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">بعد هذا التاريخ يُمنع دخول العيادة وتبقى بياناتها محفوظة.</p>
          </section>
          <section className={sec}>
            <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Sparkles className="size-4" />المميزات المفعّلة لهذا الحساب</p>
            <div className="grid gap-2 sm:grid-cols-2">{features.map((f) => (
              <label key={f.key} className="flex items-center gap-2 text-sm">
                <Checkbox checked={!!c.features[f.key]} onCheckedChange={(v: boolean) => patch({ features: { [f.key]: v } })} data-testid={`admin-feature-${f.key}`} />
                {f.label}{!f.builtin && <Pill className="border-violet-400 bg-violet-200 text-violet-950">إضافية</Pill>}
              </label>
            ))}</div>
          </section>
          <section className={sec}>
            <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Users className="size-4" />الحسابات المسجلة وصلاحياتها</p>
            <div className="grid gap-2">{(members.data ?? []).map((m) => <MemberRow key={m.id} m={m} clinicId={c.id} />)}</div>
          </section>
          <section className="rounded-xl border border-rose-200 bg-rose-50/50 p-4 dark:bg-rose-950/20">
            <p className="mb-2 text-sm font-semibold text-rose-700">حذف حساب العيادة</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" disabled={c.status === "deleted" || del.isPending} onClick={() => del.mutate("soft")} className="h-auto min-h-9 max-w-full whitespace-normal" data-testid="admin-clinic-soft-delete"><Trash2 className="size-4" />حذف مع الاحتفاظ بالبيانات</Button>
            </div>
            <p className="mb-1.5 mt-3 text-xs text-rose-700">الحذف النهائي يمسح العيادة وكل سجلاتها وحسابات دخول موظفيها بلا رجعة. اكتب اسم العيادة للتأكيد:</p>
            <div className="flex flex-wrap items-center gap-2">
              <Input className="w-60 max-w-full" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder={c.name} data-testid="admin-hard-delete-confirm" />
              <Button size="sm" variant="destructive" disabled={confirm.trim() !== c.name.trim() || del.isPending} onClick={() => del.mutate("hard")} data-testid="admin-clinic-hard-delete"><Trash2 className="size-4" />حذف نهائي</Button>
            </div>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function MemberRow({ m, clinicId }: { m: Member; clinicId: string }) {
  const key = ["admin", "members", clinicId];
  const upd = useMutation({ mutationFn: (b: AdminMemberPatch) => apiPatch<Member>(`/admin/members/${m.id}`, b as never), onSuccess: () => { queryClient.invalidateQueries({ queryKey: key }); toast.success("تم الحفظ"); }, onError: onErr });
  const del = useMutation({ mutationFn: (mode: "soft" | "hard") => apiDelete<AdminOk>(`/admin/members/${m.id}?mode=${mode}`), onSuccess: (r) => { queryClient.invalidateQueries({ queryKey: key }); refresh(); toast.success(r.detail); }, onError: onErr });
  const owner = m.role === "owner";
  return (
    <div className="rounded-lg border p-3" data-testid="admin-member-row">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 wrap-anywhere"><p className="text-sm font-medium">{[m.first_name, m.surname].filter(Boolean).join(" ") || m.email}</p><p className="text-xs text-muted-foreground" dir="ltr">{m.email}</p></div>
        <div className="flex flex-wrap items-center gap-1.5">
          <select className="field h-8 w-40" value={m.role} onChange={(e) => upd.mutate({ role: e.target.value as Role })} data-testid="admin-member-role">
            {Object.entries(ROLE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <Pill className={m.status === "active" ? "border-emerald-400 bg-emerald-200 text-emerald-950" : "bg-muted"}>{m.status === "active" ? "فعّال" : m.status === "invited" ? "مدعو" : "موقوف"}</Pill>
          {m.status === "disabled" ? <Button size="sm" variant="outline" onClick={() => upd.mutate({ status: "active" })} data-testid="admin-member-enable"><RotateCcw className="size-4" />تفعيل</Button>
            : <Button size="sm" variant="outline" onClick={() => upd.mutate({ status: "disabled" })} data-testid="admin-member-disable"><Ban className="size-4" />إيقاف</Button>}
          {!owner && <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => window.confirm(`حذف حساب ${m.email} نهائياً؟`) && del.mutate("hard")} data-testid="admin-member-delete"><Trash2 className="size-4" /></Button>}
        </div>
      </div>
      {!owner && (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">{PERMS.map((p) => (
          <label key={p} className="flex items-center gap-1.5 text-xs"><Checkbox checked={m.permissions.includes(p)} data-testid={`admin-member-perm-${p}`}
            onCheckedChange={(v: boolean) => upd.mutate({ permissions: v ? [...m.permissions, p] : m.permissions.filter((x) => x !== p) })} />{PERM_LABEL[p]}</label>
        ))}</div>
      )}
      {owner && <p className="mt-1 text-xs text-muted-foreground">مالك العيادة يملك كل الصلاحيات داخل عيادته.</p>}
    </div>
  );
}

function FeaturesTab({ features }: { features: FeatureDef[] }) {
  const [v, setV] = useState({ key: "", label: "", description: "" });
  const add = useMutation({ mutationFn: () => apiPost<FeatureDef>("/admin/features", v as never), onSuccess: () => { setV({ key: "", label: "", description: "" }); refresh(); toast.success("أُضيفت الميزة — فعّلها للحسابات المطلوبة من «إدارة»"); }, onError: onErr });
  const del = useMutation({ mutationFn: (k: string) => apiDelete<AdminOk>(`/admin/features/${k}`), onSuccess: () => refresh(), onError: onErr });
  return (
    <div className="grid gap-4 *:min-w-0 lg:grid-cols-[1fr_340px]">
      <div className="rounded-2xl border bg-card p-4" data-testid="admin-features-list">
        {features.map((f) => (
          <div key={f.key} className="flex items-center justify-between gap-2 border-b py-2.5 last:border-0">
            <div className="min-w-0 wrap-anywhere"><p className="text-sm font-medium">{f.label} <span className="font-mono text-xs text-muted-foreground">{f.key}</span></p>{f.description && <p className="text-xs text-muted-foreground">{f.description}</p>}</div>
            {f.builtin ? <Pill className="bg-muted">أساسية · مفعّلة افتراضياً</Pill> : <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => window.confirm(`حذف الميزة ${f.label}؟`) && del.mutate(f.key)} data-testid={`admin-feature-delete-${f.key}`}><Trash2 className="size-4" /></Button>}
          </div>
        ))}
      </div>
      <div className="h-fit rounded-2xl border bg-card p-4">
        <p className="mb-1 font-semibold">ميزة جديدة</p>
        <p className="mb-3 text-xs text-muted-foreground">الميزات الإضافية تكون مطفأة افتراضياً، وتفعّلها لحسابات محددة. تحتاج برمجة ما تفعله داخل الموقع عند طلبها.</p>
        <div className="grid gap-2">
          <Input placeholder="اسم الميزة (مثال: الحجز الإلكتروني)" value={v.label} onChange={(e) => setV((s) => ({ ...s, label: e.target.value }))} data-testid="admin-feature-label" />
          <Input dir="ltr" placeholder="online_booking" value={v.key} onChange={(e) => setV((s) => ({ ...s, key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "") }))} data-testid="admin-feature-key" />
          <Input placeholder="وصف قصير (اختياري)" value={v.description} onChange={(e) => setV((s) => ({ ...s, description: e.target.value }))} data-testid="admin-feature-description" />
          <Button onClick={() => add.mutate()} disabled={v.key.length < 2 || v.label.length < 2 || add.isPending} data-testid="admin-feature-add"><Plus className="size-4" />إضافة</Button>
        </div>
      </div>
    </div>
  );
}

function AdminsTab({ admins, me }: { admins: AdminEntry[]; me: string }) {
  const [email, setEmail] = useState("");
  const add = useMutation({ mutationFn: () => apiPost<AdminEntry>("/admin/admins", { email } as never), onSuccess: () => { setEmail(""); refresh(); toast.success("تمت إضافة الأدمن"); }, onError: onErr });
  const del = useMutation({ mutationFn: (e: string) => apiDelete<AdminOk>(`/admin/admins/${encodeURIComponent(e)}`), onSuccess: () => refresh(), onError: onErr });
  return (
    <div className="grid gap-4 *:min-w-0 lg:grid-cols-[1fr_340px]">
      <div className="rounded-2xl border bg-card p-4" data-testid="admin-admins-list">
        {admins.map((a) => (
          <div key={a.email} className="flex items-center justify-between gap-2 border-b py-2.5 last:border-0">
            <div className="min-w-0 wrap-anywhere"><p className="text-sm font-medium" dir="ltr">{a.email}</p><p className="text-xs text-muted-foreground">{a.root ? "الأدمن الأساسي" : `أضافه ${a.added_by}`}</p></div>
            {a.root ? <Pill className="border-primary/30 bg-primary text-primary-foreground">أساسي</Pill> : a.email !== me && <Button size="sm" variant="ghost" className="text-rose-600" onClick={() => window.confirm(`إزالة ${a.email} من الأدمنية؟`) && del.mutate(a.email)} data-testid="admin-admin-remove"><Trash2 className="size-4" /></Button>}
          </div>
        ))}
      </div>
      <div className="h-fit rounded-2xl border bg-card p-4">
        <p className="mb-1 font-semibold">إضافة أدمن</p>
        <p className="mb-3 text-xs text-muted-foreground">يدخل الأدمن الجديد بنفس البريد بعد تسجيله وتأكيده.</p>
        <div className="grid gap-2">
          <Input dir="ltr" type="email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} data-testid="admin-new-email" />
          <Button onClick={() => add.mutate()} disabled={!email.includes("@") || add.isPending} data-testid="admin-add-admin"><Plus className="size-4" />إضافة أدمن</Button>
        </div>
      </div>
    </div>
  );
}

const ACTION: Record<string, string> = {
  update_clinic: "تعديل حساب عيادة", soft_delete_clinic: "حذف عيادة (مع الاحتفاظ)", hard_delete_clinic: "حذف عيادة نهائياً", update_member: "تعديل حساب موظف",
  disable_member: "إيقاف حساب", delete_member: "حذف حساب نهائياً", add_admin: "إضافة أدمن", remove_admin: "إزالة أدمن", add_feature: "إضافة ميزة",
  delete_feature: "حذف ميزة", add_plan: "إضافة باقة", edit_plan: "تعديل باقة", delete_plan: "حذف باقة", apply_plan: "تطبيق باقة",
};

function AuditTab() {
  const q = useQuery({ queryKey: ["admin", "audit"], queryFn: () => apiGet<PlatformAuditEntry[]>("/admin/audit") });
  const [who, setWho] = useState("");
  const rows = (q.data ?? []).filter((r) => !who || r.admin === who);
  const admins = [...new Set((q.data ?? []).map((r) => r.admin))];
  return (
    <div className="rounded-2xl border bg-card">
      <div className="flex items-center gap-2 border-b p-3">
        <select className="field w-auto min-w-0 flex-1 sm:flex-none" value={who} onChange={(e) => setWho(e.target.value)} data-testid="admin-audit-filter"><option value="">كل الأدمنية</option>{admins.map((a) => <option key={a} value={a}>{a}</option>)}</select>
        <span className="shrink-0 text-xs text-muted-foreground">{rows.length} إجراء</span>
      </div>
      <div className="overflow-x-auto">
        <StackTable data-testid="admin-audit-table">
          <thead className="text-xs text-muted-foreground"><tr className="border-b">{["التاريخ", "الأدمن", "الإجراء", "الهدف", "التفاصيل"].map((h) => <th key={h} className="px-3 py-2 text-start font-medium">{h}</th>)}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} className="border-b last:border-0" data-testid="admin-audit-row">
              <td className="px-3 py-2 tnum sm:whitespace-nowrap">{fmtDate(r.at.slice(0, 10))} {r.at.slice(11, 16)}</td>
              <td className="px-3 py-2 text-xs"><bdi dir="ltr">{r.admin}</bdi></td>
              <td className="px-3 py-2">{ACTION[r.action] ?? r.action}</td>
              <td className="px-3 py-2">{r.target_name || <span className="font-mono text-xs text-muted-foreground">{r.target.slice(0, 24)}</span>}</td>
              <td className="px-3 py-2 text-xs text-muted-foreground sm:max-w-[320px] sm:truncate" title={r.detail}>{r.detail}</td>
            </tr>
          ))}{!rows.length && <tr><td colSpan={5} className="py-10 text-center text-muted-foreground">{q.isLoading ? "جارٍ التحميل…" : "لا توجد إجراءات بعد"}</td></tr>}</tbody>
        </StackTable>
      </div>
    </div>
  );
}

function PlansTab({ plans, features }: { plans: Plan[]; features: FeatureDef[] }) {
  const blank: PlanIn = { name: "", days: 30, price: 0, description: "", features: Object.fromEntries(features.map((f) => [f.key, f.builtin])) };
  const [v, setV] = useState<PlanIn>(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => editing ? apiPut<Plan>(`/admin/plans/${editing}`, v as never) : apiPost<Plan>("/admin/plans", v as never),
    onSuccess: () => { refresh(); toast.success("تم حفظ الباقة"); setV(blank); setEditing(null); }, onError: onErr,
  });
  const del = useMutation({ mutationFn: (id: string) => apiDelete<AdminOk>(`/admin/plans/${id}`), onSuccess: () => refresh(), onError: onErr });
  const label = (k: string) => features.find((f) => f.key === k)?.label ?? k;
  return (
    <div className="grid gap-4 *:min-w-0 lg:grid-cols-[1fr_360px]">
      <div className="grid content-start gap-3 sm:grid-cols-2" data-testid="admin-plans-list">
        {plans.map((p) => (
          <div key={p.id} className="rounded-2xl border bg-card p-4" data-testid="admin-plan-card">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 wrap-anywhere"><p className="text-lg font-semibold">{p.name}</p><p className="text-sm text-primary">{p.days} يوم · <span data-testid="admin-plan-price">{p.price ? iqd(p.price) : "مجانية"}</span></p></div>
              <div className="flex gap-1">
                <Button size="icon-sm" variant="ghost" aria-label="تعديل" onClick={() => { setEditing(p.id); setV({ name: p.name, days: p.days, price: p.price, description: p.description, features: { ...p.features } }); }} data-testid="admin-plan-edit"><Pencil className="size-4" /></Button>
                <Button size="icon-sm" variant="ghost" className="text-rose-600" aria-label="حذف" onClick={() => window.confirm(`حذف باقة ${p.name}؟`) && del.mutate(p.id)} data-testid="admin-plan-delete"><Trash2 className="size-4" /></Button>
              </div>
            </div>
            {p.description && <p className="mt-1 text-xs text-muted-foreground">{p.description}</p>}
            <div className="mt-3 flex flex-wrap gap-1">{Object.entries(p.features).filter(([, on]) => on).map(([k]) => <Pill key={k} className="bg-muted">{label(k)}</Pill>)}</div>
          </div>
        ))}
      </div>
      <div className="h-fit rounded-2xl border bg-card p-4">
        <p className="mb-3 font-semibold">{editing ? "تعديل الباقة" : "باقة جديدة"}</p>
        <div className="grid gap-2">
          <Input placeholder="اسم الباقة" value={v.name} onChange={(e) => setV((s) => ({ ...s, name: e.target.value }))} data-testid="admin-plan-name" />
          <label className="flex flex-wrap items-center gap-2 text-sm">المدة<Input type="number" min={1} className="w-24" value={v.days} onChange={(e) => setV((s) => ({ ...s, days: Number(e.target.value) || 1 }))} data-testid="admin-plan-days" />يوم
            {[30, 90, 365].map((n) => <button key={n} type="button" className="rounded-full border px-2 py-0.5 text-xs hover:bg-muted" onClick={() => setV((s) => ({ ...s, days: n }))}>{n}</button>)}</label>
          <label className="flex flex-wrap items-center gap-2 text-sm">السعر<Input type="number" min={0} step={1000} className="w-36" value={v.price} onChange={(e) => setV((s) => ({ ...s, price: Math.max(0, Number(e.target.value) || 0) }))} data-testid="admin-plan-price-input" />د.ع للمدة كاملة</label>
          <Input placeholder="وصف قصير (اختياري)" value={v.description} onChange={(e) => setV((s) => ({ ...s, description: e.target.value }))} data-testid="admin-plan-description" />
          <div className="grid gap-1.5 rounded-lg border p-2">{features.map((f) => (
            <label key={f.key} className="flex items-center gap-2 text-sm"><Checkbox checked={!!v.features[f.key]} onCheckedChange={(c: boolean) => setV((s) => ({ ...s, features: { ...s.features, [f.key]: c } }))} data-testid={`admin-plan-feature-${f.key}`} />{f.label}</label>
          ))}</div>
          <div className="flex gap-2">
            <Button className="flex-1" onClick={() => save.mutate()} disabled={v.name.trim().length < 2 || save.isPending} data-testid="admin-plan-save"><Plus className="size-4" />{editing ? "حفظ التعديل" : "إضافة الباقة"}</Button>
            {editing && <Button variant="ghost" onClick={() => { setEditing(null); setV(blank); }}>إلغاء</Button>}
          </div>
        </div>
      </div>
    </div>
  );
}

const MONTHS = ["كانون الثاني", "شباط", "آذار", "نيسان", "أيار", "حزيران", "تموز", "آب", "أيلول", "تشرين الأول", "تشرين الثاني", "كانون الأول"];

function SummaryTab({ onOpen }: { onOpen: (id: string) => void }) {
  const q = useQuery({ queryKey: ["admin", "stats"], queryFn: () => apiGet<AdminStats>("/admin/stats") });
  if (!q.data) return <p className="py-16 text-center text-muted-foreground">{q.isError ? errorText(q.error) : "جارٍ التحميل…"}</p>;
  const s = q.data;
  const monthName = `${MONTHS[Number(s.month.slice(5, 7)) - 1]} ${s.month.slice(0, 4)}`;
  const maxPlan = Math.max(1, ...s.by_plan.map((p) => p.total));
  const card = (label: string, value: React.ReactNode, testid: string, tone = "") => (
    <div className={cn("flex min-w-0 flex-col justify-between rounded-2xl border bg-card p-3.5 sm:p-4", tone)} data-testid={testid}><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-xl sm:text-2xl font-semibold tnum">{value}</p></div>
  );
  return (
    <div className="grid gap-4" data-testid="admin-summary">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {card("إجمالي العيادات", s.total, "admin-stat-total")}
        {card("عيادات فعّالة", s.by_state.active ?? 0, "admin-stat-active")}
        {card("قيمة الاشتراكات الفعّالة", iqd(s.active_value), "admin-stat-value", "border-primary/30 bg-primary/15")}
        {card(`تسجيلات جديدة — ${monthName}`, s.new_this_month, "admin-stat-new")}
      </div>
      <div className="grid gap-4 *:min-w-0 lg:grid-cols-[1fr_1.3fr]">
        <section className="rounded-2xl border bg-card p-4">
          <p className="mb-3 font-semibold">العيادات حسب الباقة</p>
          <div className="grid gap-3" data-testid="admin-by-plan">{s.by_plan.map((p) => (
            <div key={p.plan_id || "none"} data-testid="admin-plan-stat">
              <div className="mb-1 flex items-center justify-between text-sm"><span className="font-medium">{p.plan_name}{p.price ? <span className="ms-1 text-xs font-normal text-muted-foreground">({iqd(p.price)} / {p.days} يوم)</span> : null}</span>
                <span className="tnum"><b>{p.active}</b> فعّالة من {p.total}</span></div>
              <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${(p.total / maxPlan) * 100}%` }} /></div>
              {p.value > 0 && <p className="mt-0.5 text-xs text-muted-foreground">قيمة الاشتراكات الفعّالة: {iqd(p.value)}</p>}
            </div>
          ))}</div>
          <div className="mt-4 flex flex-wrap gap-1.5 border-t pt-3">{(Object.keys(STATE) as AccountState[]).map((k) => (
            <Pill key={k} className={STATE[k][1]}>{STATE[k][0]}: {s.by_state[k] ?? 0}</Pill>
          ))}</div>
        </section>
        <section className="rounded-2xl border bg-card p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">اشتراكات تنتهي في {monthName}</p>
            <p className="text-xs text-muted-foreground"><span data-testid="admin-expiring-count">{s.expiring.length}</span> اشتراك · قيمة التجديد المتوقعة <b data-testid="admin-expiring-value">{iqd(s.expiring_value)}</b>{s.expired_this_month ? ` · انتهى ${s.expired_this_month} هذا الشهر` : ""}</p>
          </div>
          {s.expiring.length ? (
            <StackTable data-testid="admin-expiring-table">
              <thead className="text-xs text-muted-foreground"><tr className="border-b">{["العيادة", "الباقة", "تنتهي في", "المتبقي", ""].map((h) => <th key={h} className="px-2 py-1.5 text-start font-medium">{h}</th>)}</tr></thead>
              <tbody>{s.expiring.map((e) => (
                <tr key={e.id} className="border-b last:border-0" data-testid="admin-expiring-row">
                  <td className="px-2 py-2"><p className="font-medium">{e.name}</p><p className="text-xs text-muted-foreground" dir="ltr">{e.owner_email}</p></td>
                  <td className="px-2 py-2">{e.plan_name || "—"}</td>
                  <td className="px-2 py-2 tnum">{fmtDate(e.expires_at)}</td>
                  <td className="px-2 py-2"><Pill className={e.days_left <= 7 ? "border-amber-400 bg-amber-200 text-amber-950" : "bg-muted"}>{e.days_left === 0 ? "اليوم" : `${e.days_left} يوم`}</Pill>{e.renewal_pending && <Pill className="ms-1 border-sky-400 bg-sky-200 text-sky-950">طلب تجديد</Pill>}</td>
                  <td className="px-2 py-2 text-end"><Button size="sm" variant="outline" onClick={() => onOpen(e.id)} data-testid="admin-expiring-manage">تجديد</Button></td>
                </tr>
              ))}</tbody>
            </StackTable>
          ) : <p className="py-8 text-center text-sm text-muted-foreground">لا توجد اشتراكات تنتهي هذا الشهر</p>}
        </section>
      </div>
    </div>
  );
}
