import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FileSpreadsheet, Plus, Stethoscope } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DataTable, FormDialog, PageHeader, PendingDot, Pill, useDialog, type Column } from "@/components/kit";
import { useData } from "@/lib/hooks";
import { saveRecord } from "@/lib/sync";
import { useSession } from "@/lib/session";
import { useLook } from "@/lib/look";
import { STAGE_COLOR, STAGE_LABEL, stageOf } from "@/lib/stage";
import { VISIT_FIELDS } from "@/lib/schema";
import { CASE_STATUS, SPECIES, exportXlsx, fmtDate, fmtDateTime, nowLocal, today } from "@/lib/format";

export default function Visits() {
  const d = useData();
  const nav = useNavigate();
  const { can } = useSession();
  const { name } = useLook();
  const dlg = useDialog();
  const [sp, setSp] = useSearchParams();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  useEffect(() => { if (sp.get("new")) { dlg.show({ visit_at: nowLocal(), case_status: "active", animal_id: sp.get("animal") ?? "" }); setSp({}, { replace: true }); } }, [sp]); // eslint-disable-line react-hooks/exhaustive-deps
  const am = useMemo(() => new Map(d.animals.map((a) => [a.id, a])), [d.animals]);
  const om = useMemo(() => new Map(d.owners.map((o) => [o.id, o])), [d.owners]);
  const rows = d.visits.filter((v) => { const day = String(v.visit_at).slice(0, 10); return (!from || day >= from) && (!to || day <= to); })
    .sort((a, b) => String(b.visit_at).localeCompare(String(a.visit_at)));
  const cols: Column[] = [
    { key: "visit_at", label: "التاريخ", render: (v) => <span className="flex items-center gap-1.5 tnum"><PendingDot rec={v} />{fmtDateTime(v.visit_at)}</span> },
    { key: "animal", label: "الحيوان", value: (v) => `${am.get(v.animal_id)?.name ?? "—"} ${am.get(v.animal_id)?.code ?? ""}` },
    { key: "species", label: "النوع", value: (v) => SPECIES[am.get(v.animal_id)?.species] ?? "" },
    { key: "owner", label: "المربي", value: (v) => om.get(am.get(v.animal_id)?.owner_id)?.full_name ?? "—" },
    { key: "complaint", label: "الشكوى" },
    { key: "diagnosis", label: "التشخيص", render: (v) => <span className="font-medium">{v.diagnosis || "—"}</span> },
    { key: "case_status", label: "الحالة", value: (v) => CASE_STATUS[v.case_status] ?? "", render: (v) => v.case_status ? <Pill className="bg-muted">{CASE_STATUS[v.case_status]}</Pill> : "—" },
    { key: "stage", label: "المرحلة", value: (v) => STAGE_LABEL[stageOf(v)], render: (v) => String(v.visit_at).slice(0, 10) === today() ? <Pill className={`border-transparent ${STAGE_COLOR[stageOf(v)]}`}>{STAGE_LABEL[stageOf(v)]}</Pill> : "—" },
    { key: "follow_up", label: "المراجعة", value: (v) => v.follow_up ?? "", render: (v) => <span className="tnum">{fmtDate(v.follow_up)}</span> },
  ];
  return (
    <div>
      <PageHeader title={name("visits", "الزيارات والفحوصات")} subtitle="كل زيارة مرتبطة بالحيوان وتاريخه الطبي" icon={<Stethoscope className="size-5" />}
        actions={<>
          <Button variant="outline" data-testid="visits-export-button" onClick={() => exportXlsx("الزيارات", rows.map((v) => ({ التاريخ: v.visit_at, الحيوان: am.get(v.animal_id)?.name, الرقم: am.get(v.animal_id)?.code, المربي: om.get(am.get(v.animal_id)?.owner_id)?.full_name, الشكوى: v.complaint, الفحص: v.exam, الحرارة: v.temperature, الوزن: v.weight, التشخيص: v.diagnosis, العلاج: v.treatment, المراجعة: v.follow_up })))}><FileSpreadsheet className="size-4" />Excel</Button>
          {can("create") && <Button onClick={() => nav("/visits/new")} data-testid="visits-add-button"><Plus className="size-4" />زيارة جديدة</Button>}
        </>} />
      <DataTable testid="visits-table" rows={rows} columns={cols} onRowClick={(v) => nav(`/animals/${v.animal_id}`)} searchPlaceholder="ابحث بالتشخيص، الحيوان، المربي…"
        toolbar={<div className="flex w-full items-center sm:w-auto gap-1 text-xs text-muted-foreground">من<Input type="date" className="min-w-0 flex-1 sm:w-36 sm:flex-none" value={from} onChange={(e) => setFrom(e.target.value)} data-testid="visits-filter-from" />إلى<Input type="date" className="min-w-0 flex-1 sm:w-36 sm:flex-none" value={to} onChange={(e) => setTo(e.target.value)} data-testid="visits-filter-to" /></div>} />
      <FormDialog testid="visit-form" title="زيارة / فحص جديد" open={dlg.open} onOpenChange={dlg.setOpen} initial={dlg.initial} fields={VISIT_FIELDS}
        onSubmit={async (v) => {
          await saveRecord("visits", v, "زيارة");
          if (v.weight && v.animal_id) await saveRecord("animals", { id: v.animal_id as string, weight: v.weight });
          toast.success("تم حفظ الزيارة");
        }} />
    </div>
  );
}
