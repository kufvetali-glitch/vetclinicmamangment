// Renewal: in-app banner (last 7 days / expired screen) and the public page behind the email's "renew" button.
import { useMutation } from "@tanstack/react-query";
import { CalendarClock, PawPrint, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiPost, errorText } from "@/lib/api";
import { daysBetween, fmtDate, today } from "@/lib/format";
import type { AdminOk, MeOut } from "@/lib/types";

export function useRenewal() {
  return useMutation({
    mutationFn: () => apiPost<AdminOk>("/renewal-request"),
    onSuccess: (r) => toast.success(r.detail),
    onError: (e) => toast.error(errorText(e)),
  });
}

export function RenewBanner({ me }: { me: MeOut }) {
  const renew = useRenewal();
  const exp = me.clinic?.expires_at;
  const role = me.member?.role;
  if (!exp || (role !== "owner" && role !== "admin")) return null;
  const left = daysBetween(today(), exp);
  if (left > 7 || left < 0) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900 no-print dark:bg-amber-950/30 dark:text-amber-200" data-testid="renew-banner">
      <p className="flex items-center gap-2 text-sm"><CalendarClock className="size-4" />ينتهي اشتراك العيادة في {fmtDate(exp)} ({left === 0 ? "اليوم" : `بعد ${left} يوم`}). بعدها يتوقف الدخول وتبقى البيانات محفوظة.</p>
      <Button size="sm" onClick={() => renew.mutate()} disabled={renew.isPending} data-testid="renew-request-button"><Send className="size-4" />طلب تجديد</Button>
    </div>
  );
}

export function RenewButton() {
  const renew = useRenewal();
  return <Button onClick={() => renew.mutate()} disabled={renew.isPending} data-testid="blocked-renew-button"><Send className="size-4" />طلب تجديد</Button>;
}

export default function RenewPage({ token }: { token: string }) {
  const m = useMutation({ mutationFn: () => apiPost<AdminOk>(`/public/renew/${token}`) });
  return (
    <div className="grid min-h-dvh place-items-center bg-background p-4">
      <div className="w-full max-w-sm rounded-2xl border bg-card p-8 text-center shadow-sm" data-testid="renew-page">
        <div className="mx-auto mb-3 grid size-12 place-items-center rounded-xl bg-primary text-white"><PawPrint className="size-6" /></div>
        <h1 className="text-xl font-semibold">تجديد اشتراك العيادة</h1>
        {m.isSuccess ? <p className="mt-3 text-sm text-emerald-700" data-testid="renew-done">{m.data.detail}. ستتواصل معك إدارة المنصة قريباً.</p>
          : m.isError ? <p className="mt-3 text-sm text-rose-600" data-testid="renew-error">{errorText(m.error)}</p>
          : <>
            <p className="mt-2 text-sm text-muted-foreground">اضغط الزر لإرسال طلب تجديد الاشتراك إلى إدارة منصة إدارة العيادة البيطرية الذكي.</p>
            <Button className="mt-5 w-full" onClick={() => m.mutate()} disabled={m.isPending} data-testid="renew-submit"><Send className="size-4" />إرسال طلب التجديد</Button>
          </>}
      </div>
    </div>
  );
}
