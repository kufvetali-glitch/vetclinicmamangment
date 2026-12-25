// «المدير»: one place for everything a clinic manager controls. The server enforces the role on each call.
import { useState, type ReactNode } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { BellRing, Check, ChevronLeft, Database, Eye, EyeOff, IdCard, RotateCcw, ScrollText, ShieldUser, UserCog, UserPlus, X, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Empty, PageHeader, Panel, Pill } from "@/components/kit";
import { apiGet, apiPatch, apiPost, apiPut, errorText } from "@/lib/api";
import { HOME_BLOCKS, SECTIONS, SWATCHES, sectionColor, useLook } from "@/lib/look";
import { queryClient } from "@/lib/queryClient";
import { useSession } from "@/lib/session";
import { ROLE_DEFAULTS, ROLE_LABEL } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Clinic, ClinicLook, MeOut, Member, Perm, StaffIn } from "@/lib/types";

const TABS = { colors: "الألوان", menus: "القوائم", managers: "المديرون", clinic: "العيادة", other: "بقية الإعدادات" };
type Tab = keyof typeof TABS;
const EMPTY_LOOK: ClinicLook = { colors: {}, names: {}, hidden: [], blocks: {} };

/** Saves the look and shows it at once; an answer that fails puts the old one back. */
function useSaveLook() {
  const { me, offline } = useSession();
  const look = { ...EMPTY_LOOK, ...(me.clinic?.look ?? {}) };
  const show = (l: ClinicLook) => queryClient.setQueryData<MeOut>(["me"], (m) => (m?.clinic ? { ...m, clinic: { ...m.clinic, look: l } } : m));
  const save = useMutation({
    mutationFn: (l: ClinicLook) => apiPut<Clinic>("/clinic/look", l),
    scope: { id: "clinic-look" }, // one at a time, so quick taps are saved in order
    onError: (e) => { toast.error(errorText(e)); void queryClient.invalidateQueries({ queryKey: ["me"] }); },
  });
  return {
    look,
    set: (patch: Partial<ClinicLook>) => {
      if (offline) return void toast.error("هذا الإجراء يحتاج اتصالاً بالإنترنت");
      const l = { ...look, ...patch };
      show(l);
      save.mutate(l);
    },
  };
}

function Row({ icon: Icon, color, title, children }: { icon: LucideIcon; color: string; title: string; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border bg-card p-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl text-white" style={{ background: color }}><Icon className="size-5" /></span>
      <span className="min-w-24 flex-1 text-lg font-semibold">{title}</span>
      {children}
    </li>
  );
}

function Colors() {
  const { look, set } = useSaveLook();
  const { name } = useLook();
  return (
    <>
      <p className="mb-3 text-muted-foreground">اختر لوناً لكل قائمة، وستأخذ أزرارها اللون نفسه عند جميع موظفي العيادة.</p>
      <ul className="space-y-3">
        {SECTIONS.map((s) => {
          const now = sectionColor(look, s.section).toUpperCase();
          return (
            <Row key={s.section} icon={s.icon} color={now} title={name(s.section)}>
              <div role="group" aria-label={`لون ${name(s.section)}`} className="flex flex-wrap gap-1.5" data-testid={`manager-colors-${s.section}`}>
                {Object.entries(SWATCHES).map(([hex, label]) => (
                  <button key={hex} type="button" title={label} aria-label={label} aria-pressed={now === hex} onClick={() => set({ colors: { ...look.colors, [s.section]: hex } })}
                    className={cn("grid size-11 place-items-center rounded-full border-3", now === hex ? "border-foreground" : "border-transparent")}>
                    <span className="grid size-8 place-items-center rounded-full text-white" style={{ background: hex }}>{now === hex && <Check className="size-5" />}</span>
                  </button>
                ))}
              </div>
            </Row>
          );
        })}
      </ul>
      <Button variant="outline" className="mt-4" onClick={() => set({ colors: {} })} data-testid="manager-colors-reset"><RotateCcw className="size-4" />إرجاع الألوان الأصلية</Button>
    </>
  );
}

function NameField({ value, original, label, onSave, testid }: { value: string; original: string; label: string; onSave: (v: string) => void; testid: string }) {
  const [v, setV] = useState(value);
  const done = () => { const t = v.trim() || original; setV(t); if (t !== value) onSave(t); };
  return <Input value={v} maxLength={24} aria-label={`اسم قائمة ${label}`} className="w-full sm:w-56" data-testid={testid} onChange={(e) => setV(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} />;
}

function Menus() {
  const { look, set } = useSaveLook();
  const { name } = useLook();
  return (
    <>
      <p className="mb-3 text-muted-foreground">غيّر اسم أي قائمة، أو أخفِ ما لا تستخدمه عيادتك. الإخفاء لا يحذف أي بيانات.</p>
      <ul className="space-y-3">
        {SECTIONS.map((s) => {
          const key = s.section as ClinicLook["hidden"][number];
          const off = look.hidden.includes(key);
          return (
            <Row key={s.section} icon={s.icon} color={sectionColor(look, s.section)} title={name(s.section)}>
              <NameField key={name(s.section)} value={name(s.section)} original={s.label} label={s.label} testid={`manager-name-${s.section}`}
                onSave={(v) => { const names = { ...look.names }; if (v === s.label) delete names[s.section]; else names[s.section] = v; set({ names }); }} />
              {s.hideable
                ? <Button variant={off ? "outline" : "default"} className="w-28" aria-pressed={!off} data-testid={`manager-toggle-${s.section}`} onClick={() => set({ hidden: off ? look.hidden.filter((x) => x !== key) : [...look.hidden, key] })}>{off ? <><EyeOff className="size-4" />مخفية</> : <><Eye className="size-4" />ظاهرة</>}</Button>
                : <span className="w-28 text-center text-sm text-muted-foreground">ظاهرة دائماً</span>}
            </Row>
          );
        })}
      </ul>
    </>
  );
}

function Managers() {
  const { me, can, offline } = useSession();
  const allowed = can("staff") && !offline;
  const q = useQuery({ queryKey: ["staff"], queryFn: () => apiGet<Member[]>("/staff"), enabled: allowed });
  const [v, setV] = useState({ first_name: "", email: "" });
  const [pick, setPick] = useState("");
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["staff"] });
  const add = useMutation({
    mutationFn: (b: StaffIn) => apiPost<Member>("/staff", b),
    onSuccess: () => { void refresh(); setV({ first_name: "", email: "" }); toast.success("أُضيف المدير. يسجّل حساباً بالبريد نفسه ليدخل العيادة"); },
    onError: (e) => toast.error(errorText(e)),
  });
  const role = useMutation({
    mutationFn: ({ id, to }: { id: string; to: "admin" | "vet" }) => apiPatch<Member>(`/staff/${id}`, { role: to, permissions: ROLE_DEFAULTS[to] }),
    onSuccess: (m) => { void refresh(); setPick(""); toast.success(m.role === "admin" ? `${m.first_name} أصبح ضمن المديرين` : `أُلغيت إدارة ${m.first_name}، ودوره الآن طبيب بيطري`); },
    onError: (e) => toast.error(errorText(e)),
  });
  if (offline) return <Empty text="إدارة المديرين تحتاج اتصالاً بالإنترنت" />;
  if (!can("staff")) return <Empty text="إدارة الأشخاص موقوفة عن حسابك. اطلبها من مالك العيادة" />;
  const all = (q.data ?? []).filter((m) => m.status !== "disabled");
  const isManager = (m: Member) => m.role === "owner" || m.role === "admin";
  const others = all.filter((m) => !isManager(m));
  return (
    <div className="grid gap-5">
      <p className="text-muted-foreground">زر «المدير» يظهر فقط لمن في هذه القائمة، ويمكنهم تغيير كل ما في هذه الصفحة.</p>
      <ul className="space-y-3" data-testid="manager-list">
        {all.filter(isManager).map((m) => (
          <Row key={m.id} icon={ShieldUser} color="var(--manager)" title={`${m.first_name} ${m.surname}`.trim()}>
            <span className="text-sm text-muted-foreground" dir="ltr">{m.email}</span>
            {m.status === "invited" && <Pill className="border-amber-400 bg-amber-200 text-amber-950">بانتظار تسجيله</Pill>}
            {m.role === "owner" ? <Pill className="bg-muted">{ROLE_LABEL.owner}</Pill> : m.id === me.member?.id ? <Pill className="bg-muted">أنت</Pill>
              : <Button variant="outline" disabled={role.isPending} data-testid="manager-remove" onClick={() => { if (confirm(`إلغاء إدارة ${m.first_name}؟ يبقى حسابه في العيادة بدور طبيب بيطري.`)) role.mutate({ id: m.id, to: "vet" }); }}><X className="size-4" />إلغاء الإدارة</Button>}
          </Row>
        ))}
      </ul>
      {q.isLoading && <Empty text="جارٍ التحميل…" />}
      {others.length > 0 && (
        <Panel title="اجعل موظفاً حالياً مديراً">
          <div className="flex flex-wrap gap-2">
            <select className="field max-w-sm flex-1" value={pick} onChange={(e) => setPick(e.target.value)} aria-label="الموظف" data-testid="manager-pick-staff">
              <option value="">اختر الموظف</option>
              {others.map((m) => <option key={m.id} value={m.id}>{m.first_name} {m.surname} ({ROLE_LABEL[m.role]})</option>)}
            </select>
            <Button disabled={!pick || role.isPending} onClick={() => role.mutate({ id: pick, to: "admin" })} data-testid="manager-promote">اجعله مديراً</Button>
          </div>
        </Panel>
      )}
      <Panel title="إضافة مدير جديد">
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); add.mutate({ ...v, surname: "", phone: "", role: "admin", permissions: ROLE_DEFAULTS.admin as Perm[] }); }}>
          <label className="grid min-w-48 flex-1 gap-1.5 font-medium">الاسم<Input required value={v.first_name} onChange={(e) => setV((s) => ({ ...s, first_name: e.target.value }))} data-testid="manager-add-name" /></label>
          <label className="grid min-w-56 flex-1 gap-1.5 font-medium">البريد الإلكتروني<Input required type="email" dir="ltr" value={v.email} onChange={(e) => setV((s) => ({ ...s, email: e.target.value }))} data-testid="manager-add-email" /></label>
          <Button type="submit" disabled={add.isPending} data-testid="manager-add-submit"><UserPlus className="size-4" />إضافة</Button>
        </form>
      </Panel>
    </div>
  );
}

function ClinicTab() {
  const { me, can, offline } = useSession();
  const { look, set } = useSaveLook();
  const c = me.clinic!;
  const [name, setName] = useState(c.name);
  const save = useMutation({
    mutationFn: () => apiPatch<Clinic>("/clinic", { name: name.trim(), governorate: c.governorate, district: c.district, address: c.address, phone: c.phone, logo: c.logo }),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["me"] }); toast.success("تم حفظ اسم العيادة"); },
    onError: (e) => toast.error(errorText(e)),
  });
  return (
    <div className="grid gap-5">
      {can("settings") && (
        <Panel title="اسم العيادة">
          <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (offline) return void toast.error("هذا الإجراء يحتاج اتصالاً بالإنترنت"); save.mutate(); }}>
            <Input className="max-w-md flex-1" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} aria-label="اسم العيادة" data-testid="manager-clinic-name" />
            <Button type="submit" disabled={save.isPending || name.trim() === c.name} data-testid="manager-clinic-save">حفظ</Button>
          </form>
          <Link to="/settings?tab=clinic" className="mt-3 inline-block font-medium text-primary hover:underline">الهاتف والعنوان والشعار</Link>
        </Panel>
      )}
      <Panel title="ما يظهر في الصفحة الرئيسية">
        <ul className="divide-y">
          {(Object.entries(HOME_BLOCKS) as [keyof ClinicLook["blocks"], string][]).map(([k, label]) => {
            const on = look.blocks[k] !== false;
            return (
              <li key={k} className="flex items-center justify-between gap-3 py-2.5"><span className="text-base font-medium">{label}</span>
                <Button variant={on ? "default" : "outline"} className="w-28" aria-pressed={on} aria-label={label} data-testid={`manager-block-${k}`} onClick={() => set({ blocks: { ...look.blocks, [k]: !on } })}>{on ? <><Eye className="size-4" />ظاهر</> : <><EyeOff className="size-4" />مخفي</>}</Button></li>
            );
          })}
        </ul>
      </Panel>
    </div>
  );
}

function Other() {
  const { can, has } = useSession();
  const links: [string, string, string, LucideIcon, boolean][] = [
    ["/staff", "الموظفون والصلاحيات", "من يرى ويضيف ويعدّل ويحذف", UserCog, can("staff") && has("staff")],
    ["/settings?tab=reminders", "التذكير التلقائي", "رسائل اللقاحات والمراجعات", BellRing, true],
    ["/settings?tab=card", "كارت اللقاح", "شكل الكارت الذي يستلمه المربي", IdCard, can("settings") && has("vaccine_card")],
    ["/settings?tab=data", "النسخ الاحتياطي", "تنزيل نسخة من بيانات العيادة", Database, can("settings")],
    ["/settings?tab=audit", "سجل العمليات", "من قام بماذا ومتى", ScrollText, can("settings")],
  ];
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {links.filter((l) => l[4]).map(([to, title, text, Icon]) => (
        <li key={to}><Link to={to} className="flex items-center gap-3 rounded-2xl border bg-card p-4 transition-colors hover:bg-accent">
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><Icon className="size-6" /></span>
          <span className="flex-1"><span className="block text-lg font-semibold">{title}</span><span className="block text-sm text-muted-foreground">{text}</span></span>
          <ChevronLeft className="size-5 text-muted-foreground" />
        </Link></li>
      ))}
    </ul>
  );
}

export default function Manager() {
  const { manager, name, color } = useLook();
  const [sp, setSp] = useSearchParams();
  if (!manager) return <Navigate to="/" replace />;
  const wanted = sp.get("tab") ?? "";
  const tab = (wanted in TABS ? wanted : "colors") as Tab;
  return (
    <div data-testid="manager-page" style={{ "--manager": color("admin") } as React.CSSProperties}>
      <PageHeader title={name("admin", "لوحة المدير")} subtitle="يراها المديرون فقط، وكل تغيير يُحفظ فوراً" icon={<ShieldUser className="size-6" />} />
      <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="أقسام لوحة المدير">
        {(Object.keys(TABS) as Tab[]).map((k) => (
          <button key={k} type="button" aria-pressed={tab === k} onClick={() => setSp({ tab: k }, { replace: true })} data-testid={`manager-tab-${k}`}
            className={cn("min-h-11 rounded-full border px-5 text-base font-semibold transition-colors", tab === k ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-accent")}>{TABS[k]}</button>
        ))}
      </div>
      {tab === "colors" && <Colors />}
      {tab === "menus" && <Menus />}
      {tab === "managers" && <Managers />}
      {tab === "clinic" && <ClinicTab />}
      {tab === "other" && <Other />}
    </div>
  );
}
