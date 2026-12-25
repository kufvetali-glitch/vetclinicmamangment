import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { UserCog, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Empty, PageHeader, Pill } from "@/components/kit";
import { apiGet, apiPatch, apiPost, errorText } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { useSession } from "@/lib/session";
import { useLook } from "@/lib/look";
import { PERM_LABEL, ROLE_DEFAULTS, ROLE_LABEL } from "@/lib/format";
import type { Member, Perm, StaffIn } from "@/lib/types";

const PERMS = Object.keys(PERM_LABEL) as Perm[];

export default function Staff() {
  const { me, offline } = useSession();
  const { manager } = useLook();
  // only a manager appoints managers or changes one; the server refuses it for everyone else
  const roles = Object.entries(ROLE_LABEL).filter(([k]) => k !== "owner" && (k !== "admin" || manager));
  const q = useQuery({ queryKey: ["staff"], queryFn: () => apiGet<Member[]>("/staff"), enabled: !offline });
  const [open, setOpen] = useState(false);
  const [v, setV] = useState<StaffIn>({ email: "", first_name: "", surname: "", phone: "", role: "vet", permissions: ROLE_DEFAULTS.vet as Perm[] });
  const invite = useMutation({
    mutationFn: (b: StaffIn) => apiPost<Member>("/staff", b),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["staff"] }); toast.success("تمت إضافة الموظف — يسجّل حساباً بنفس البريد ليدخل العيادة"); setOpen(false); },
    onError: (e) => toast.error(errorText(e)),
  });
  const patch = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Partial<Pick<Member, "role" | "permissions" | "status">> }) => apiPatch<Member>(`/staff/${id}`, body),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["staff"] }); toast.success("تم التحديث"); },
    onError: (e) => toast.error(errorText(e)),
  });
  if (offline) return <Empty text="إدارة الموظفين تحتاج اتصالاً بالإنترنت" testid="staff-offline" />;
  const members = q.data ?? [];
  return (
    <div>
      <PageHeader title="الموظفون والصلاحيات" subtitle="أضف أطباء وموظفين لعيادتك وحدد ما يمكن لكل منهم فعله" icon={<UserCog className="size-5" />}
        actions={<Button onClick={() => setOpen(true)} data-testid="staff-invite-button"><UserPlus className="size-4" />إضافة موظف</Button>} />
      <div className="overflow-x-auto rounded-xl border bg-card shadow-sm" data-testid="staff-table">
        <table className="w-full text-sm">
          <thead className="bg-muted/60 text-xs text-muted-foreground"><tr><th className="p-2.5 text-start">الموظف</th><th className="p-2.5 text-start">الدور</th>{PERMS.map((p) => <th key={p} className="whitespace-nowrap p-2.5 text-center font-medium">{PERM_LABEL[p]}</th>)}<th className="p-2.5 text-start">الحالة</th></tr></thead>
          <tbody>{members.map((m) => {
            const isOwner = m.role === "owner";
            const locked = m.id === me.member?.id || (m.role === "admin" && !manager);
            return (
              <tr key={m.id} className="border-t" data-testid="staff-row">
                <td className="p-2.5"><span className="block font-medium">{m.first_name} {m.surname}</span><span className="block text-xs text-muted-foreground" dir="ltr">{m.email}</span></td>
                <td className="p-2.5">{isOwner ? <Pill className="border-primary/30 bg-primary text-primary-foreground">{ROLE_LABEL.owner}</Pill> : (
                  <select className="field w-40" value={m.role} disabled={locked} data-testid="staff-role-select" onChange={(e) => patch.mutate({ id: m.id, body: { role: e.target.value as Member["role"], permissions: ROLE_DEFAULTS[e.target.value] as Perm[] } })}>
                    {(m.role === "admin" && !manager ? [["admin", ROLE_LABEL.admin]] : roles).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>)}</td>
                {PERMS.map((p) => (
                  <td key={p} className="p-2.5 text-center">
                    <Checkbox checked={isOwner || m.permissions.includes(p)} disabled={isOwner || locked} data-testid={`staff-perm-${p}`}
                      onCheckedChange={(c: boolean) => patch.mutate({ id: m.id, body: { permissions: c ? [...m.permissions, p] : m.permissions.filter((x) => x !== p) } })} />
                  </td>
                ))}
                <td className="p-2.5">{isOwner || locked ? <Pill className="bg-muted">نشط</Pill> : (
                  <Button size="sm" variant={m.status === "disabled" ? "outline" : "ghost"} data-testid="staff-toggle-status"
                    onClick={() => patch.mutate({ id: m.id, body: { status: m.status === "disabled" ? "active" : "disabled" } })}>
                    {m.status === "disabled" ? "تفعيل" : m.status === "invited" ? "مدعو · تعطيل" : "نشط · تعطيل"}
                  </Button>)}</td>
              </tr>
            );
          })}</tbody>
        </table>
        {!members.length && <Empty text={q.isLoading ? "جارٍ التحميل…" : "لا يوجد موظفون"} />}
      </div>
      <Dialog guarded open={open} onOpenChange={(o: boolean) => setOpen(o)}>
        <DialogContent data-testid="staff-invite-form">
          <DialogHeader><DialogTitle>إضافة موظف</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5 sm:col-span-2"><Label className="text-xs">البريد الإلكتروني *</Label><Input dir="ltr" type="email" value={v.email} onChange={(e) => setV((s) => ({ ...s, email: e.target.value }))} data-testid="staff-invite-email" /></div>
            <div className="grid gap-1.5"><Label className="text-xs">الاسم *</Label><Input value={v.first_name} onChange={(e) => setV((s) => ({ ...s, first_name: e.target.value }))} data-testid="staff-invite-first-name" /></div>
            <div className="grid gap-1.5"><Label className="text-xs">اللقب</Label><Input value={v.surname} onChange={(e) => setV((s) => ({ ...s, surname: e.target.value }))} data-testid="staff-invite-surname" /></div>
            <div className="grid gap-1.5"><Label className="text-xs">الهاتف</Label><Input dir="ltr" value={v.phone} onChange={(e) => setV((s) => ({ ...s, phone: e.target.value }))} data-testid="staff-invite-phone" /></div>
            <div className="grid gap-1.5"><Label className="text-xs">الدور</Label>
              <select className="field" value={v.role} data-testid="staff-invite-role" onChange={(e) => setV((s) => ({ ...s, role: e.target.value as StaffIn["role"], permissions: ROLE_DEFAULTS[e.target.value] as Perm[] }))}>
                {roles.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select></div>
            <div className="grid grid-cols-2 gap-2 sm:col-span-2">
              {PERMS.map((p) => (
                <label key={p} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={v.permissions?.includes(p)} data-testid={`staff-invite-perm-${p}`} onCheckedChange={(c: boolean) => setV((s) => ({ ...s, permissions: c ? [...(s.permissions ?? []), p] : (s.permissions ?? []).filter((x) => x !== p) }))} />{PERM_LABEL[p]}
                </label>
              ))}
            </div>
          </div>
          <DialogFooter><Button onClick={() => invite.mutate(v)} disabled={invite.isPending} data-testid="staff-invite-submit">إضافة</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
