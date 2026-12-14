import { useEffect, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FileSpreadsheet, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DataTable, FormDialog, PageHeader, PendingDot, useDialog, type Column } from "@/components/kit";
import { useData } from "@/lib/hooks";
import { saveRecord } from "@/lib/sync";
import { useSession } from "@/lib/session";
import { OWNER_FIELDS } from "@/lib/schema";
import { exportXlsx, iqd, invoiceTotals } from "@/lib/format";

export default function Owners() {
  const d = useData();
  const nav = useNavigate();
  const { can } = useSession();
  const dlg = useDialog();
  const [sp, setSp] = useSearchParams();
  useEffect(() => { if (sp.get("new")) { dlg.show({ governorate: "بغداد" }); setSp({}, { replace: true }); } }, [sp]); // eslint-disable-line react-hooks/exhaustive-deps
  const stats = useMemo(() => {
    const m = new Map<string, { animals: number; due: number }>();
    d.owners.forEach((o) => m.set(o.id, { animals: 0, due: 0 }));
    d.animals.forEach((a) => { const s = m.get(a.owner_id); if (s) s.animals++; });
    d.invoices.forEach((i) => { const s = m.get(i.owner_id); if (s) s.due += invoiceTotals(i, d.payments).remaining; });
    return m;
  }, [d.owners, d.animals, d.invoices, d.payments]);
  const cols: Column[] = [
    { key: "code", label: "الرقم", render: (o) => <span className="flex items-center gap-1.5 font-mono text-xs"><PendingDot rec={o} />{o.code ?? "…"}</span> },
    { key: "full_name", label: "الاسم", render: (o) => <span className="font-medium">{o.full_name}</span> },
    { key: "phone", label: "الهاتف", className: "tnum", render: (o) => <span dir="ltr">{o.phone}</span> },
    { key: "governorate", label: "المحافظة" },
    { key: "district", label: "القضاء" },
    { key: "animals", label: "الحيوانات", value: (o) => stats.get(o.id)?.animals ?? 0, className: "tnum" },
    ...(can("invoices") ? [{ key: "due", label: "المستحق", value: (o: Record<string, unknown>) => stats.get(o.id as string)?.due ?? 0, render: (o: Record<string, unknown>) => { const v = stats.get(o.id as string)?.due ?? 0; return <span className={v > 0 ? "font-semibold text-rose-600 tnum" : "tnum text-muted-foreground"}>{iqd(v)}</span>; } } as Column] : []),
  ];
  return (
    <div>
      <PageHeader title="المربون" subtitle="أصحاب الحيوانات وسجل تعاملاتهم" icon={<Users className="size-5" />}
        actions={<>
          <Button variant="outline" data-testid="owners-export-button" onClick={() => exportXlsx("المربون", d.owners.map((o) => ({ الرقم: o.code, الاسم: o.full_name, الهاتف: o.phone, البريد: o.email, المحافظة: o.governorate, القضاء: o.district, العنوان: o.address, "عدد الحيوانات": stats.get(o.id)?.animals ?? 0 })))}><FileSpreadsheet className="size-4" />Excel</Button>
          {can("create") && <Button onClick={() => dlg.show({ governorate: "بغداد" })} data-testid="owners-add-button"><Plus className="size-4" />إضافة مربٍ</Button>}
        </>} />
      <DataTable testid="owners-table" rows={d.owners} columns={cols} onRowClick={(o) => nav(`/owners/${o.id}`)} searchPlaceholder="ابحث بالاسم، الهاتف، المحافظة…" />
      <FormDialog testid="owner-form" title="إضافة مربٍ" open={dlg.open} onOpenChange={dlg.setOpen} initial={dlg.initial} fields={OWNER_FIELDS}
        onSubmit={async (v) => { const id = await saveRecord("owners", v, `مربٍ: ${v.full_name}`); toast.success("تم حفظ المربي"); nav(`/owners/${id}`); }} />
    </div>
  );
}
