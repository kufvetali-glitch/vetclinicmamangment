import { useState } from "react";
import { Link } from "react-router-dom";
import { Bell, MessageCircle, Pin, PinOff } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Empty, PageHeader } from "@/components/kit";
import { useAlerts } from "@/lib/hooks";
import { useSession, cacheMe } from "@/lib/session";
import { apiPatch, errorText } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { ALERT_LABEL, type AlertKind } from "@/lib/alerts";
import { fmtDate, waLink } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { MeOut } from "@/lib/types";

export async function savePrefs(me: MeOut, patch: Record<string, unknown>) {
  try {
    const out = await apiPatch<MeOut>("/me/prefs", { prefs: { ...(me.member?.prefs ?? {}), ...patch } });
    queryClient.setQueryData(["me"], out);
    cacheMe(out);
    return out;
  } catch (e) {
    toast.error(errorText(e));
    return null;
  }
}

export default function Notifications() {
  const alerts = useAlerts();
  const { me, offline } = useSession();
  const [kind, setKind] = useState<AlertKind | "">("");
  const pinned = me.member?.prefs?.pinned ?? ["vaccine_overdue", "low_stock", "follow_up"];
  const togglePin = async (k: AlertKind) => {
    if (offline) return toast.error("تغيير التثبيت يحتاج اتصالاً");
    const next = pinned.includes(k) ? pinned.filter((x) => x !== k) : [...pinned, k];
    if (await savePrefs(me, { pinned: next })) toast.success(pinned.includes(k) ? "أُلغي التثبيت من لوحة التحكم" : "ثُبّت في لوحة التحكم");
  };
  const shown = alerts.filter((a) => !kind || a.kind === kind);
  const counts = (Object.keys(ALERT_LABEL) as AlertKind[]).map((k) => ({ k, n: alerts.filter((a) => a.kind === k).length }));
  return (
    <div>
      <PageHeader title="الإشعارات والتنبيهات" subtitle="تُحسب تلقائياً من بيانات العيادة — ثبّت الأهم لعرضه في لوحة التحكم" icon={<Bell className="size-5" />} />
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {counts.map(({ k, n }) => (
          <div key={k} className={cn("flex items-center justify-between rounded-xl border bg-card p-3 shadow-sm transition-colors", kind === k && "border-primary ring-1 ring-primary/30")}>
            <button type="button" className="flex-1 text-start" onClick={() => setKind(kind === k ? "" : k)} data-testid={`alert-filter-${k}`}>
              <span className="block text-sm font-medium">{ALERT_LABEL[k]}</span><span className="text-xl font-bold tnum">{n}</span>
            </button>
            <Button size="icon-sm" variant="ghost" onClick={() => togglePin(k)} aria-label="تثبيت" data-testid={`alert-pin-${k}`}>
              {pinned.includes(k) ? <Pin className="size-4 fill-primary text-primary" /> : <PinOff className="size-4 text-muted-foreground" />}
            </Button>
          </div>
        ))}
      </div>
      {shown.length ? (
        <ul className="divide-y rounded-xl border bg-card shadow-sm" data-testid="alerts-list">
          {shown.map((a) => (
            <li key={a.id} className="flex items-center gap-3 p-3 animate-rise" data-testid="alert-item">
              <span className={cn("size-2.5 shrink-0 rounded-full", a.severity === "danger" ? "bg-rose-500" : a.severity === "warning" ? "bg-amber-500" : "bg-sky-500")} />
              <Link to={a.link} className="min-w-0 flex-1 hover:text-primary"><span className="block text-sm font-medium">{a.title}</span><span className="block text-xs text-muted-foreground">{a.detail}</span></Link>
              <span className="text-xs text-muted-foreground tnum">{fmtDate(a.date)}</span>
              {a.phone && <Button size="icon-sm" variant="ghost" render={<a href={waLink(a.phone, `${a.title}\n${a.detail}\n${me.clinic?.name}`)} target="_blank" rel="noreferrer" />} aria-label="واتساب" data-testid="alert-whatsapp"><MessageCircle className="size-4 text-emerald-600" /></Button>}
            </li>
          ))}
        </ul>
      ) : <Empty text="لا توجد تنبيهات حالياً" testid="alerts-empty" />}
    </div>
  );
}
