// Public page an owner opens from a reminder link — no login; the token in the URL is the only key.
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CalendarCheck, CalendarClock, CalendarX, PawPrint } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { apiGet, apiPost, errorText } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import type { ConfirmIn, ConfirmInfo } from "@/lib/types";

const DONE: Record<Exclude<ConfirmInfo["status"], "none">, string> = {
  confirmed: "تم تأكيد حضوركم. شكراً لكم!", declined: "تم تسجيل اعتذاركم عن الموعد.", reschedule: "تم إرسال طلب تغيير الموعد للعيادة وسيتواصلون معكم.",
};

export default function ConfirmPage({ token }: { token: string }) {
  const q = useQuery({ queryKey: ["confirm", token], queryFn: () => apiGet<ConfirmInfo>(`/public/confirm/${token}`), retry: false });
  const [note, setNote] = useState("");
  const [asking, setAsking] = useState(false);
  const m = useMutation({
    mutationFn: (b: ConfirmIn) => apiPost<ConfirmInfo>(`/public/confirm/${token}`, b),
    onSuccess: (d) => queryClient.setQueryData(["confirm", token], d),
    onError: (e) => toast.error(errorText(e)),
  });
  const d = q.data;
  return (
    <div className="grid min-h-dvh place-items-center bg-background p-4">
      <div className="w-full max-w-md rounded-2xl border bg-card p-6 shadow-sm animate-rise" data-testid="confirm-page">
        <div className="mb-4 flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-primary text-white"><PawPrint className="size-5" /></div>
          <div><p className="font-heading font-semibold" data-testid="confirm-clinic">{d?.clinic_name ?? "إدارة العيادة البيطرية الذكي"}</p><p className="text-xs text-muted-foreground" dir="ltr">{d?.clinic_phone}</p></div>
        </div>
        {q.isLoading && <p className="text-sm text-muted-foreground">جارٍ التحميل…</p>}
        {q.isError && <p className="text-sm text-rose-600" data-testid="confirm-invalid">الرابط غير صالح أو منتهي.</p>}
        {d && (
          <>
            <p className="text-lg font-semibold" data-testid="confirm-details">موعد {d.what} للحيوان «{d.animal_name}»</p>
            <p className="mt-1 text-sm text-muted-foreground">بتاريخ <span className="tnum font-medium text-foreground">{d.target_date.replaceAll("-", "/")}</span></p>
            {d.status !== "none" ? (
              <p className="mt-5 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800" data-testid="confirm-result">{DONE[d.status]}{d.note && <span className="block text-xs">ملاحظتكم: {d.note}</span>}</p>
            ) : asking ? (
              <div className="mt-5 grid gap-2">
                <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="اكتب اليوم والوقت المناسب لكم" maxLength={300} data-testid="confirm-note" />
                <Button onClick={() => m.mutate({ action: "reschedule", note })} disabled={!note.trim() || m.isPending} data-testid="confirm-send-reschedule">إرسال الطلب</Button>
                <Button variant="ghost" onClick={() => setAsking(false)}>رجوع</Button>
              </div>
            ) : (
              <div className="mt-5 grid gap-2">
                <Button onClick={() => m.mutate({ action: "confirmed", note: "" })} disabled={m.isPending} data-testid="confirm-yes"><CalendarCheck className="size-4" />سأحضر في الموعد</Button>
                <Button variant="outline" onClick={() => setAsking(true)} data-testid="confirm-reschedule"><CalendarClock className="size-4" />أطلب موعداً آخر</Button>
                <Button variant="outline" className="text-destructive" onClick={() => m.mutate({ action: "declined", note: "" })} disabled={m.isPending} data-testid="confirm-decline"><CalendarX className="size-4" />أعتذر عن الموعد</Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
