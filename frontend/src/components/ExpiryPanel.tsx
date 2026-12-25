// Settings → التذكير التلقائي: medicine-expiry warning window and the daily owner email.
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ExternalLink, PillBottle, Send, Sheet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Panel, Pill } from "@/components/kit";
import { apiGet, apiPost, apiPut, errorText } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import { queryClient } from "@/lib/queryClient";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import type { Clinic, ExpiryRunOut, ExpirySettings, SheetsStatus, SheetsSyncOut } from "@/lib/types";

export default function ExpiryPanel() {
  const { me, can, offline } = useSession();
  const [v, setV] = useState<ExpirySettings>(() => me.clinic?.expiry ?? { days: 30, email: true });
  const editable = can("settings") && !offline;
  const save = useMutation({
    mutationFn: () => apiPut<Clinic>("/clinic/expiry", v as never),
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ["me"] }); toast.success("تم حفظ إعدادات تنبيه الصلاحية"); },
    onError: (e) => toast.error(errorText(e)),
  });
  const now = useMutation({
    mutationFn: () => apiPost<ExpiryRunOut>("/expiry/send-now"),
    onSuccess: (r) => r.items ? toast.success(`أُرسل تقرير ${r.items} صنف إلى ${r.sent} بريد`) : toast.info("لا توجد أدوية منتهية أو قريبة من الانتهاء"),
    onError: (e) => toast.error(errorText(e)),
  });
  const sh = useQuery({ queryKey: ["sheets", "status"], queryFn: () => apiGet<SheetsStatus>("/sheets/status"), enabled: !offline });
  const sync = useMutation({
    mutationFn: () => apiPost<SheetsSyncOut>("/sheets/sync"),
    onSuccess: (r) => { queryClient.invalidateQueries({ queryKey: ["sheets", "status"] }); toast.success(`تم تحديث الجدول (${r.rows} صنف)`); },
    onError: (e) => toast.error(errorText(e)),
  });
  return (
    <Panel title={<span className="flex items-center gap-1.5"><PillBottle className="size-4 text-primary" />تنبيه صلاحية الأدوية</span>} testid="settings-expiry-panel">
      <p className="mb-3 text-sm text-muted-foreground">يظهر تنبيه في الإشعارات وصفحة الأدوية، ويصل بريد يومي (الساعة 9 صباحاً) لمالك ومدير العيادة بالأصناف المنتهية أو القريبة من الانتهاء.</p>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm">التنبيه قبل</span>
        <Input type="number" min={1} max={365} className="w-24" value={v.days} disabled={!editable} onChange={(e) => setV((s) => ({ ...s, days: Math.max(1, Math.min(365, Number(e.target.value) || 1)) }))} data-testid="expiry-days" />
        <span className="text-sm">يوماً</span>
        {[30, 60, 90].map((n) => (
          <button key={n} type="button" disabled={!editable} onClick={() => setV((s) => ({ ...s, days: n }))} data-testid={`expiry-days-${n}`}
            className={cn("rounded-full border px-3 py-1 text-xs transition-colors", v.days === n ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>{n} يوماً</button>
        ))}
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm"><Checkbox checked={v.email} disabled={!editable} onCheckedChange={(c: boolean) => setV((s) => ({ ...s, email: c }))} data-testid="expiry-email" />بريد يومي لمالك العيادة</label>
      {editable && (
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => save.mutate()} disabled={save.isPending} data-testid="expiry-save">حفظ</Button>
          <Button variant="outline" onClick={() => now.mutate()} disabled={now.isPending} data-testid="expiry-send-now"><Send className="size-4" />إرسال التقرير الآن</Button>
        </div>
      )}
      <div className="mt-5 border-t pt-4" data-testid="sheets-section">
        <p className="mb-1 flex items-center gap-1.5 font-semibold"><Sheet className="size-4 text-emerald-600" />تقرير Google Sheets اليومي</p>
        <p className="mb-3 text-sm text-muted-foreground">جدول في حسابك على Google: ورقة «الحالة الحالية» تُحدَّث كل صباح، وورقة «السجل اليومي» تضيف صفاً ملخصاً لكل يوم. شارك الجدول مع المحاسب من Google Sheets.</p>
        <div className="flex flex-wrap items-center gap-2">
          <Pill testid="sheets-status" className={sh.data?.enabled_here ? "border-emerald-400 bg-emerald-200 text-emerald-950" : "border-amber-400 bg-amber-200 text-amber-950"}>
            {!sh.data ? "جارٍ التحميل…" : !sh.data.connected ? "Google Sheets غير مربوط" : sh.data.claimed_elsewhere ? "الحساب المربوط مخصص لعيادة أخرى" : sh.data.enabled_here ? "التقرير اليومي مفعّل" : "مربوط — لم يُنشأ الجدول بعد"}
          </Pill>
          {sh.data?.last_sync && <span className="text-xs text-muted-foreground" data-testid="sheets-last-sync">آخر تحديث: {fmtDateTime(sh.data.last_sync)} · {sh.data.last_rows} صنف</span>}
          {sh.data?.url && <Button variant="ghost" size="sm" render={<a href={sh.data.url} target="_blank" rel="noreferrer" />} data-testid="sheets-open"><ExternalLink className="size-4" />فتح الجدول</Button>}
          {editable && sh.data?.connected && !sh.data.claimed_elsewhere && (
            <Button variant="outline" onClick={() => sync.mutate()} disabled={sync.isPending} data-testid="sheets-sync-now"><Sheet className="size-4" />{sh.data.enabled_here ? "تحديث الجدول الآن" : "إنشاء الجدول وتفعيل التقرير"}</Button>
          )}
        </div>
      </div>
    </Panel>
  );
}
