import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLiveQuery } from "dexie-react-hooks";
import { AlertTriangle, CloudOff, HardDrive, RefreshCw, RotateCcw, Trash2, Wifi } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Empty, PageHeader, Panel, Pill, StatCard } from "@/components/kit";
import { apiGet, apiPost, errorText } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { ldb, useOutbox } from "@/lib/localdb";
import { discardItem, retryItem, runSync, useSyncState } from "@/lib/sync";
import { useSession } from "@/lib/session";
import { COLLECTION_LABEL, fmtDateTime } from "@/lib/format";
import type { Conflict } from "@/lib/types";

const SKIP = new Set(["id", "clinic_id", "version", "seq", "created_at", "updated_at", "created_by", "updated_by", "device_id", "photo", "file", "logo", "items", "last_change_id", "code"]);

export default function SyncCenter() {
  const s = useSyncState();
  const outbox = useOutbox();
  const { offline, can } = useSession();
  const logs = useLiveQuery(() => ldb().synclog.orderBy("id").reverse().limit(30).toArray(), []) ?? [];
  const conflicts = useQuery({ queryKey: ["conflicts", s.lastSync], queryFn: () => apiGet<Conflict[]>("/sync/conflicts"), enabled: !offline && s.online });
  const [storage, setStorage] = useState<{ usage: number; quota: number } | null>(null);
  useEffect(() => { navigator.storage?.estimate?.().then((e) => setStorage({ usage: e.usage ?? 0, quota: e.quota ?? 0 })); }, [outbox.length]);
  const resolve = async (c: Conflict, resolution: "server" | "mine") => {
    try {
      await apiPost<Conflict>(`/sync/conflicts/${c.id}/resolve`, { resolution });
      await runSync();
      queryClient.invalidateQueries({ queryKey: ["conflicts"] });
      toast.success(resolution === "mine" ? "اعتُمدت نسختك" : "اعتُمدت نسخة الخادم");
    } catch (e) { toast.error(errorText(e)); }
  };
  const failed = outbox.filter((o) => o.status === "failed");
  return (
    <div>
      <PageHeader title="مركز المزامنة" subtitle="حالة البيانات المحلية ورفعها إلى الخادم" icon={<RefreshCw className="size-5" />}
        actions={<Button onClick={() => runSync(true).then(() => toast.success("اكتملت المزامنة"))} disabled={!s.online || s.syncing || offline} data-testid="sync-now-button"><RefreshCw className={s.syncing ? "size-4 animate-spin" : "size-4"} />مزامنة الآن</Button>} />
      {offline && <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800" data-testid="sync-offline-note">تعمل الآن دون اتصال. كل ما تحفظه يبقى على هذا الجهاز ويُرفع تلقائياً عند عودة الإنترنت.</p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard testid="sync-connection" label="الاتصال" value={s.online ? "متصل" : "غير متصل"} icon={s.online ? <Wifi className="size-5" /> : <CloudOff className="size-5" />} tone={s.online ? "emerald" : "amber"} />
        <StatCard testid="sync-pending-count" label="بانتظار المزامنة" value={outbox.length} icon={<RefreshCw className="size-5" />} tone={outbox.length ? "amber" : "slate"} />
        <StatCard testid="sync-conflicts-count" label="تعارضات مفتوحة" value={conflicts.data?.length ?? s.conflicts} icon={<AlertTriangle className="size-5" />} tone={(conflicts.data?.length ?? 0) ? "rose" : "slate"} />
        <StatCard testid="sync-last" label="آخر مزامنة ناجحة" value={<span className="text-sm">{s.lastSync ? fmtDateTime(new Date(new Date(s.lastSync).getTime() - new Date().getTimezoneOffset() * 60000).toISOString()) : "—"}</span>} icon={<HardDrive className="size-5" />}
          hint={storage ? `التخزين المحلي: ${(storage.usage / 1048576).toFixed(1)} م.ب` : undefined} />
      </div>
      {s.lastError && <p className="mt-3 text-sm text-rose-600" data-testid="sync-last-error">آخر خطأ: {s.lastError} — سيُعاد المحاولة تلقائياً.</p>}

      <div className="mt-6 grid gap-4 xl:grid-cols-2">
        <Panel title={`التغييرات المحلية غير المرفوعة (${outbox.length})`} testid="sync-outbox-panel"
          actions={failed.length > 0 && <Button size="sm" variant="outline" onClick={() => Promise.all(failed.map(retryItem))} data-testid="sync-retry-all"><RotateCcw className="size-3.5" />إعادة الكل</Button>}>
          {outbox.length ? (
            <ul className="divide-y">{outbox.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-2 py-2 text-sm" data-testid="sync-outbox-item">
                <span className="min-w-0"><span className="font-medium">{o.label ?? COLLECTION_LABEL[o.collection]}</span> <span className="text-xs text-muted-foreground">{o.op === "delete" ? "حذف" : "حفظ"} · {fmtDateTime(o.created_at)}</span>
                  {o.error && <span className="block text-xs text-rose-600">{o.error}</span>}</span>
                <span className="flex shrink-0 items-center gap-1">
                  <Pill className={o.status === "failed" ? "border-rose-400 bg-rose-200 text-rose-950" : "border-amber-400 bg-amber-200 text-amber-950"}>{o.status === "failed" ? `فشل (${o.attempts})` : "بالانتظار"}</Pill>
                  {o.status === "failed" && <Button size="icon-sm" variant="ghost" onClick={() => retryItem(o)} aria-label="إعادة" data-testid="sync-retry-item"><RotateCcw className="size-3.5" /></Button>}
                  {o.status === "failed" && <Button size="icon-sm" variant="ghost" aria-label="تجاهل" data-testid="sync-discard-item" onClick={() => confirm("تجاهل هذا التغيير نهائياً واستعادة نسخة الخادم؟") && discardItem(o)}><Trash2 className="size-3.5 text-destructive" /></Button>}
                </span>
              </li>
            ))}</ul>
          ) : <Empty text="كل البيانات مرفوعة ✓" testid="sync-outbox-empty" />}
        </Panel>

        <Panel title="التعارضات" testid="sync-conflicts-panel">
          {conflicts.data?.length ? (
            <ul className="space-y-3">{conflicts.data.map((c) => {
              const keys = [...new Set([...Object.keys(c.local_data), ...Object.keys(c.server_data)])].filter((k) => !SKIP.has(k) && JSON.stringify(c.local_data[k] ?? "") !== JSON.stringify(c.server_data[k] ?? ""));
              return (
                <li key={c.id} className="rounded-xl border p-3" data-testid="sync-conflict-item">
                  <p className="text-sm font-medium">{COLLECTION_LABEL[c.collection] ?? c.collection} <span className="font-mono text-xs">{c.code}</span> <span className="text-xs text-muted-foreground">· {c.user_name} · {fmtDateTime(c.created_at)}</span></p>
                  <table className="mt-2 w-full text-xs"><thead className="text-muted-foreground"><tr><th className="p-1 text-start">الحقل</th><th className="p-1 text-start">نسختك</th><th className="p-1 text-start">نسخة الخادم</th></tr></thead>
                    <tbody>{keys.map((k) => <tr key={k} className="border-t"><td className="p-1 font-mono">{k}</td><td className="p-1 text-sky-700">{String(c.local_data[k] ?? "—")}</td><td className="p-1">{String(c.server_data[k] ?? "—")}</td></tr>)}
                      {!keys.length && <tr><td colSpan={3} className="p-1 text-muted-foreground">لا فروق في الحقول النصية</td></tr>}</tbody></table>
                  {can("edit") && <div className="mt-2 flex gap-2">
                    <Button size="sm" onClick={() => resolve(c, "mine")} data-testid="conflict-keep-mine">اعتماد نسختي</Button>
                    <Button size="sm" variant="outline" onClick={() => resolve(c, "server")} data-testid="conflict-keep-server">اعتماد نسخة الخادم</Button>
                  </div>}
                </li>
              );
            })}</ul>
          ) : <Empty text={offline || !s.online ? "تُعرض التعارضات عند الاتصال" : "لا توجد تعارضات"} testid="sync-conflicts-empty" />}
        </Panel>

        <Panel title="سجل المزامنة" testid="sync-log-panel" className="xl:col-span-2">
          {logs.length ? (
            <ul className="divide-y text-sm">{logs.map((l) => (
              <li key={l.id} className="flex flex-wrap justify-between gap-2 py-1.5" data-testid="sync-log-item"><span className="tnum text-xs text-muted-foreground">{fmtDateTime(new Date(new Date(l.at).getTime() - new Date().getTimezoneOffset() * 60000).toISOString())}</span>
                <span className="text-xs">رفع {l.pushed} · تنزيل {l.pulled} {l.conflicts > 0 && <span className="text-rose-600">· تعارض {l.conflicts}</span>} {l.errors > 0 && <span className="text-rose-600">· أخطاء {l.errors}</span>} {l.message && `· ${l.message}`}</span></li>
            ))}</ul>
          ) : <Empty text="لا توجد عمليات مزامنة بعد" />}
        </Panel>
      </div>
    </div>
  );
}
