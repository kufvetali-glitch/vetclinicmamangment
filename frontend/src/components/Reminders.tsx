import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { BellRing, CalendarDays, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Empty, Panel, Pill } from "@/components/kit";
import { apiGet, apiPost, apiPut, errorText } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { useSession } from "@/lib/session";
import { fmtDate, fmtDateTime } from "@/lib/format";
import type { CalendarStatus, CalendarSyncOut, ReminderLog, ReminderRunOut, RemindersIn } from "@/lib/types";

const DAYS: { d: number; label: string }[] = [{ d: 7, label: "قبل أسبوع" }, { d: 3, label: "قبل 3 أيام" }, { d: 1, label: "قبل يوم" }];
const STATUS: Record<ReminderLog["status"], [string, string]> = {
  sent: ["أُرسل", "border-emerald-400 bg-emerald-200 text-emerald-950"],
  failed: ["فشل", "border-rose-400 bg-rose-200 text-rose-950"],
  pending: ["قيد الإرسال", "border-amber-400 bg-amber-200 text-amber-950"],
};

const RESP: Record<ReminderLog["response"], [string, string]> = {
  none: ["لم يرد بعد", "bg-muted"],
  confirmed: ["أكّد الحضور", "border-emerald-400 bg-emerald-200 text-emerald-950"],
  declined: ["اعتذر", "border-rose-400 bg-rose-200 text-rose-950"],
  reschedule: ["يطلب موعداً آخر", "border-sky-400 bg-sky-200 text-sky-950"],
};

export default function RemindersPanel() {
  const { can, offline } = useSession();
  const settings = useQuery({ queryKey: ["reminders", "settings"], queryFn: () => apiGet<RemindersIn>("/reminders/settings"), enabled: !offline });
  const log = useQuery({ queryKey: ["reminders", "log"], queryFn: () => apiGet<ReminderLog[]>("/reminders/log"), enabled: !offline });
  const [draft, setDraft] = useState<RemindersIn | null>(null);
  const cfg = draft ?? settings.data ?? { enabled: true, days: [7, 3, 1], email: true, whatsapp: false, whatsapp_ready: false };
  const save = useMutation({
    mutationFn: (b: RemindersIn) => apiPut<RemindersIn>("/reminders/settings", b),
    onSuccess: () => { setDraft(null); queryClient.invalidateQueries({ queryKey: ["reminders", "settings"] }); toast.success("تم حفظ إعدادات التذكير"); },
    onError: (e) => toast.error(errorText(e)),
  });
  const run = useMutation({
    mutationFn: () => apiPost<ReminderRunOut>("/reminders/run"),
    onSuccess: (r) => { queryClient.invalidateQueries({ queryKey: ["reminders", "log"] }); toast.success(`أُرسل ${r.sent} · فشل ${r.failed} · بلا بريد ${r.skipped}`); },
    onError: (e) => toast.error(errorText(e)),
  });
  const cal = useQuery({ queryKey: ["calendar", "status"], queryFn: () => apiGet<CalendarStatus>("/calendar/status"), enabled: !offline });
  const sync = useMutation({
    mutationFn: () => apiPost<CalendarSyncOut>("/calendar/sync"),
    onSuccess: (r) => { queryClient.invalidateQueries({ queryKey: ["calendar", "status"] }); toast.success(`أُضيف/حُدّث ${r.synced} موعد في تقويم Google${r.failed ? ` · فشل ${r.failed}` : ""}`); },
    onError: (e) => toast.error(errorText(e)),
  });
  if (offline) return <Empty text="إعدادات التذكير تحتاج اتصالاً بالإنترنت" testid="reminders-offline" />;
  const editable = can("settings");
  return (
    <div className="grid gap-4">
      <Panel title={<span className="flex items-center gap-1.5"><BellRing className="size-4 text-primary" />التذكير التلقائي بالبريد الإلكتروني</span>} testid="settings-reminders-panel">
        <p className="mb-4 text-sm text-muted-foreground">يُرسل النظام يومياً الساعة 9 صباحاً (بتوقيت بغداد) رسالة بريد للمربي قبل موعد اللقاح أو المراجعة. يُرسل التذكير مرة واحدة فقط لكل موعد ولكل توقيت، وفقط للمربين الذين لديهم بريد إلكتروني مسجّل.</p>
        <label className="mb-3 flex items-center gap-2 text-sm font-medium">
          <Checkbox checked={cfg.enabled} disabled={!editable} onCheckedChange={(c: boolean) => setDraft({ ...cfg, enabled: c })} data-testid="reminders-enabled" />تفعيل التذكير التلقائي
        </label>
        <div className="flex flex-wrap gap-4">
          {DAYS.map(({ d, label }) => (
            <label key={d} className="flex items-center gap-2 text-sm">
              <Checkbox checked={cfg.days.includes(d)} disabled={!editable || !cfg.enabled} data-testid={`reminders-day-${d}`}
                onCheckedChange={(c: boolean) => setDraft({ ...cfg, days: c ? [...cfg.days, d] : cfg.days.filter((x) => x !== d) })} />{label}
            </label>
          ))}
        </div>
        {editable && (
          <div className="mt-4 rounded-lg border p-3">
            <p className="mb-2 text-xs font-semibold text-muted-foreground">قنوات الإرسال</p>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={cfg.email} disabled={!cfg.enabled} onCheckedChange={(c: boolean) => setDraft({ ...cfg, email: c })} data-testid="reminders-channel-email" />البريد الإلكتروني</label>
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={cfg.whatsapp} disabled={!cfg.enabled} onCheckedChange={(c: boolean) => setDraft({ ...cfg, whatsapp: c })} data-testid="reminders-channel-whatsapp" />واتساب تلقائي</label>
              <Pill testid="reminders-whatsapp-status" className={cfg.whatsapp_ready ? "border-emerald-400 bg-emerald-200 text-emerald-950" : "border-amber-400 bg-amber-200 text-amber-950"}>
                {cfg.whatsapp_ready ? "حساب واتساب للأعمال مربوط" : "واتساب غير مربوط بعد — لن تُرسل رسائل واتساب"}</Pill>
            </div>
          </div>
        )}
        {editable && (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => save.mutate(cfg)} disabled={!draft || save.isPending} data-testid="reminders-save">حفظ</Button>
            <Button variant="outline" onClick={() => run.mutate()} disabled={run.isPending || !cfg.enabled} data-testid="reminders-run-now"><Send className="size-4" />إرسال تذكيرات اليوم الآن</Button>
          </div>
        )}
      </Panel>
      <Panel title={<span className="flex items-center gap-1.5"><CalendarDays className="size-4 text-primary" />مزامنة تقويم Google</span>} testid="settings-calendar-panel">
        <p className="mb-3 text-sm text-muted-foreground">تُضاف مواعيد اللقاحات والمراجعات القادمة كأحداث يوم كامل في تقويم Google المربوط، وتُحدَّث تلقائياً كل يوم مع التذكيرات دون تكرار.</p>
        <div className="flex flex-wrap items-center gap-2">
          <Pill testid="calendar-status" className={cal.data?.enabled_here ? "border-emerald-400 bg-emerald-200 text-emerald-950" : "border-amber-400 bg-amber-200 text-amber-950"}>
            {!cal.data ? "جارٍ التحميل…" : !cal.data.connected ? "تقويم Google غير مربوط" : cal.data.claimed_elsewhere ? "التقويم المربوط مخصص لعيادة أخرى" : cal.data.enabled_here ? "المزامنة مفعّلة" : "التقويم مربوط — المزامنة غير مفعّلة بعد"}
          </Pill>
          {cal.data?.last_sync && <span className="text-xs text-muted-foreground" data-testid="calendar-last-sync">آخر مزامنة: {fmtDateTime(cal.data.last_sync)} · {cal.data.synced} موعد</span>}
          {editable && cal.data?.connected && !cal.data.claimed_elsewhere && (
            <Button variant="outline" onClick={() => sync.mutate()} disabled={sync.isPending} data-testid="calendar-sync-now"><CalendarDays className="size-4" />{cal.data.enabled_here ? "مزامنة الآن" : "تفعيل المزامنة"}</Button>
          )}
        </div>
      </Panel>
      <Panel title="سجل التذكيرات المرسلة" testid="reminders-log-panel">
        {log.data?.length ? (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground"><tr><th className="p-2 text-start">وقت الإرسال</th><th className="p-2 text-start">المربي</th><th className="p-2 text-start">الحيوان</th><th className="p-2 text-start">النوع</th><th className="p-2 text-start">الموعد</th><th className="p-2 text-start">الحالة</th><th className="p-2 text-start">رد المربي</th></tr></thead>
            <tbody>{log.data.map((r) => (
              <tr key={r.id} className="border-t" data-testid="reminder-log-row">
                <td className="p-2 tnum text-xs">{fmtDateTime(r.sent_at)}</td>
                <td className="p-2">{r.owner_name}<span className="block text-xs text-muted-foreground" dir="ltr">{r.email}</span></td>
                <td className="p-2">{r.animal_name}</td>
                <td className="p-2">{r.kind === "vaccine" ? "لقاح" : "مراجعة"} · قبل {r.days_before} يوم</td>
                <td className="p-2 tnum">{fmtDate(r.target_date)}</td>
                <td className="p-2"><Pill className={STATUS[r.status][1]}>{r.channel === "whatsapp" ? "واتساب" : "بريد"} · {STATUS[r.status][0]}</Pill>{r.error && <span className="block text-xs text-rose-600">{r.error}</span>}</td>
                <td className="p-2" data-testid="reminder-log-response"><Pill className={RESP[r.response][1]}>{RESP[r.response][0]}</Pill>{r.response_note && <span className="block text-xs text-muted-foreground">{r.response_note}</span>}</td>
              </tr>
            ))}</tbody>
          </table></div>
        ) : <Empty text={log.isLoading ? "جارٍ التحميل…" : "لم تُرسل تذكيرات بعد"} testid="reminders-log-empty" />}
      </Panel>
    </div>
  );
}
