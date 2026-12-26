import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { MessageCircle, Plus, Syringe } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { BlankBookletButton } from "@/components/BlankPrint";
import { DataTable, FormDialog, PageHeader, PendingDot, Pill, useDialog, type Column } from "@/components/kit";
import { CommDialog } from "@/components/Comm";
import { useData } from "@/lib/hooks";
import { saveRecord } from "@/lib/sync";
import { useSession } from "@/lib/session";
import { useLook } from "@/lib/look";
import { VACCINE_FIELDS } from "@/lib/schema";
import { ROUTES_ADMIN, addDays, exportXlsx, fmtDate, today } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Rec } from "@/lib/types";

type View = "upcoming" | "overdue" | "all";

export default function Vaccinations() {
  const d = useData();
  const nav = useNavigate();
  const { can } = useSession();
  const { name } = useLook();
  const [sp, setSp] = useSearchParams();
  const dlg = useDialog();
  const [view, setView] = useState<View>(sp.get("view") === "overdue" ? "overdue" : "upcoming");
  const [comm, setComm] = useState<{ owner?: Rec; animal?: Rec; detail?: string } | null>(null);
  const t = today();
  useEffect(() => { if (sp.get("new")) { dlg.show({ given_date: t, route: "SC" }); setSp({}, { replace: true }); } }, [sp]); // eslint-disable-line react-hooks/exhaustive-deps
  const am = useMemo(() => new Map(d.animals.map((a) => [a.id, a])), [d.animals]);
  const om = useMemo(() => new Map(d.owners.map((o) => [o.id, o])), [d.owners]);
  // latest dose per animal+vaccine decides what is due
  const latest = useMemo(() => {
    const m = new Map<string, Rec>();
    d.vaccinations.forEach((v) => { const k = `${v.animal_id}|${v.vaccine_name}`; const p = m.get(k); if (!p || String(v.given_date) > String(p.given_date)) m.set(k, v); });
    return [...m.values()];
  }, [d.vaccinations]);
  const rows = view === "all" ? d.vaccinations
    : view === "overdue" ? latest.filter((v) => v.next_due && v.next_due < t)
    : latest.filter((v) => v.next_due && v.next_due >= t && v.next_due <= addDays(t, 30));
  const cols: Column[] = [
    { key: "animal", label: "الحيوان", value: (v) => am.get(v.animal_id)?.name ?? "—", render: (v) => <span className="flex items-center gap-1.5"><PendingDot rec={v} /><span className="font-medium">{am.get(v.animal_id)?.name ?? "—"}</span><span className="font-mono text-xs text-muted-foreground">{am.get(v.animal_id)?.code}</span></span> },
    { key: "owner", label: "المربي", value: (v) => om.get(am.get(v.animal_id)?.owner_id)?.full_name ?? "—" },
    { key: "vaccine_name", label: "اللقاح" },
    { key: "given_date", label: "تاريخ الإعطاء", render: (v) => <span className="tnum">{fmtDate(v.given_date)}</span> },
    { key: "route", label: "الطريقة", value: (v) => ROUTES_ADMIN[v.route] ?? "" },
    { key: "batch", label: "التشغيلة", className: "font-mono text-xs" },
    { key: "next_due", label: "الجرعة القادمة", value: (v) => v.next_due ?? "", render: (v) => <span className={cn("tnum", v.next_due && v.next_due < t && "font-semibold text-rose-600")}>{fmtDate(v.next_due)}</span> },
    { key: "remind", label: "", render: (v) => { const a = am.get(v.animal_id); const o = om.get(a?.owner_id); return o ? <Button size="sm" variant="ghost" data-testid="vaccine-remind-button" onClick={(e) => { e.stopPropagation(); setComm({ owner: o, animal: a, detail: `${v.vaccine_name} بتاريخ ${fmtDate(v.next_due)}` }); }}><MessageCircle className="size-4 text-emerald-600" />تذكير</Button> : null; } },
  ];
  const counts = { upcoming: latest.filter((v) => v.next_due && v.next_due >= t && v.next_due <= addDays(t, 30)).length, overdue: latest.filter((v) => v.next_due && v.next_due < t).length, all: d.vaccinations.length };
  const LABEL: Record<View, string> = { upcoming: "المستحقة خلال 30 يوماً", overdue: "المتأخرة", all: "السجل الكامل" };
  return (
    <div>
      <PageHeader title={name("vax", "اللقاحات والتطعيمات")} subtitle="الجدولة، التذكير والتنبيه بالجرعات المتأخرة" icon={<Syringe className="size-5" />}
        actions={<>
          <BlankBookletButton />
          <Button variant="outline" data-testid="vaccinations-export-button" onClick={() => exportXlsx("اللقاحات", rows.map((v) => ({ الحيوان: am.get(v.animal_id)?.name, الرقم: am.get(v.animal_id)?.code, المربي: om.get(am.get(v.animal_id)?.owner_id)?.full_name, اللقاح: v.vaccine_name, الشركة: v.manufacturer, التشغيلة: v.batch, التاريخ: v.given_date, الجرعة: v.dose, القادمة: v.next_due })))}>Excel</Button>
          {can("create") && <Button onClick={() => dlg.show({ given_date: t, route: "SC" })} data-testid="vaccinations-add-button"><Plus className="size-4" />تسجيل لقاح</Button>}
        </>} />
      <div className="mb-3 flex flex-wrap gap-2">
        {(Object.keys(LABEL) as View[]).map((k) => (
          <button key={k} type="button" onClick={() => setView(k)} data-testid={`vaccinations-view-${k}`}
            className={cn("rounded-full border px-3 py-1.5 text-sm transition-colors", view === k ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted", k === "overdue" && counts.overdue && view !== k && "border-rose-200 text-rose-700")}>
            {LABEL[k]} <span className="tnum">({counts[k]})</span>
          </button>
        ))}
        {view === "overdue" && counts.overdue > 0 && <Pill className="border-rose-400 bg-rose-200 text-rose-950">تواصل مع المربين لإعطاء الجرعات المتأخرة</Pill>}
      </div>
      <DataTable testid="vaccinations-table" rows={rows} columns={cols} onRowClick={(v) => nav(`/animals/${v.animal_id}`)} searchPlaceholder="ابحث باللقاح أو الحيوان…" />
      <FormDialog testid="vaccine-form" title="تسجيل لقاح" open={dlg.open} onOpenChange={dlg.setOpen} initial={dlg.initial} fields={VACCINE_FIELDS}
        onSubmit={async (v) => { await saveRecord("vaccinations", v, `لقاح: ${v.vaccine_name}`); toast.success("تم حفظ اللقاح"); }} />
      <CommDialog open={!!comm} onOpenChange={(o) => !o && setComm(null)} owner={comm?.owner} animal={comm?.animal} template="vaccine" detail={comm?.detail} />
    </div>
  );
}
