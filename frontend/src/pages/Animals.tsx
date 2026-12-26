import { openPrint } from "@/lib/print";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FileSpreadsheet, PawPrint, Plus, QrCode, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DataTable, FormDialog, PageHeader, PendingDot, Pill, useDialog, type Column } from "@/components/kit";
import { useCol } from "@/lib/localdb";
import { saveRecord } from "@/lib/sync";
import { useSession } from "@/lib/session";
import { useLook } from "@/lib/look";
import { ANIMAL_FIELDS } from "@/lib/schema";
import { ANIMAL_STATUS, SEX, SPECIES, SPECIES_BADGE, ageText, exportXlsx } from "@/lib/format";

export default function Animals() {
  const animals = useCol("animals");
  const owners = useCol("owners");
  const om = useMemo(() => new Map(owners.map((o) => [o.id, o])), [owners]);
  const nav = useNavigate();
  const { name } = useLook();
  const [sp, setSp] = useSearchParams();
  const { can } = useSession();
  const dlg = useDialog();
  const [species, setSpecies] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (sp.get("new")) { dlg.show({ status: "active", sex: "unknown", owner_id: sp.get("owner") ?? "" }); setSp({}, { replace: true }); }
  }, [sp]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = animals.filter((a) => (!species || a.species === species) && (!status || a.status === status));
  const cols: Column[] = [
    { key: "code", label: "الرقم", render: (a) => <span className="flex items-center gap-1.5 font-mono text-xs"><PendingDot rec={a} />{a.code ?? "بانتظار المزامنة"}</span> },
    { key: "name", label: "الاسم", render: (a) => <span className="flex items-center gap-2">{a.photo ? <img src={a.photo} alt="" className="size-7 rounded-md object-cover" /> : <PawPrint className="size-4 text-muted-foreground" />}<span className="font-medium">{a.name}</span></span> },
    { key: "species", label: "النوع", value: (a) => SPECIES[a.species] ?? a.species, render: (a) => <Pill className={SPECIES_BADGE[a.species]}>{SPECIES[a.species] ?? a.species}</Pill> },
    { key: "breed", label: "السلالة" },
    { key: "sex", label: "الجنس", value: (a) => SEX[a.sex] ?? "" },
    { key: "age", label: "العمر", value: (a) => ageText(a) },
    { key: "owner", label: "المربي", value: (a) => om.get(a.owner_id)?.full_name ?? "—" },
    { key: "phone", label: "الهاتف", value: (a) => om.get(a.owner_id)?.phone ?? "", className: "tnum", render: (a) => <span dir="ltr">{om.get(a.owner_id)?.phone ?? "—"}</span> },
    { key: "microchip", label: "الشريحة", className: "font-mono text-xs" },
    { key: "status", label: "الحالة", value: (a) => ANIMAL_STATUS[a.status] ?? "" },
  ];
  const exportRows = () => exportXlsx("الحيوانات", rows.map((a) => ({ الرقم: a.code, الاسم: a.name, النوع: SPECIES[a.species], السلالة: a.breed, الجنس: SEX[a.sex], العمر: ageText(a), اللون: a.color, الوزن: a.weight, الشريحة: a.microchip, الحالة: ANIMAL_STATUS[a.status], المربي: om.get(a.owner_id)?.full_name, الهاتف: om.get(a.owner_id)?.phone })));

  return (
    <div>
      <PageHeader title={name("animals")} subtitle="لكل حيوان رقم تعريفي فريد وملف طبي كامل" icon={<PawPrint className="size-5" />}
        actions={<>
          <Button variant="outline" onClick={() => nav("/owners")} data-testid="animals-owners-button"><Users className="size-4" />المربون</Button>
          <Button variant="outline" onClick={exportRows} data-testid="animals-export-button"><FileSpreadsheet className="size-4" />Excel</Button>
          <Button variant="outline" disabled={!rows.length} data-testid="animals-print-qr-cards" title="بطاقات QR لكل الحيوانات الظاهرة (8 في كل صفحة A4)"
            onClick={() => { sessionStorage.setItem("vet.cards", JSON.stringify(rows.map((a) => a.id))); openPrint("/print/cards/selected"); }}><QrCode className="size-4" />بطاقات QR ({rows.length})</Button>
          {can("create") && <Button onClick={() => dlg.show({ status: "active", sex: "unknown" })} data-testid="animals-add-button"><Plus className="size-4" />تسجيل حيوان</Button>}
        </>} />
      <DataTable testid="animals-table" rows={rows} columns={cols} onRowClick={(a) => nav(`/animals/${a.id}`)} searchPlaceholder="ابحث بالرقم، الاسم، المربي، الهاتف، الشريحة…"
        toolbar={<>
          <select className="field w-auto" value={species} onChange={(e) => setSpecies(e.target.value)} data-testid="animals-filter-species">
            <option value="">كل الأنواع</option>{Object.entries(SPECIES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <select className="field w-auto" value={status} onChange={(e) => setStatus(e.target.value)} data-testid="animals-filter-status">
            <option value="">كل الحالات</option>{Object.entries(ANIMAL_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </>} />
      <FormDialog testid="animal-form" title="تسجيل حيوان جديد" open={dlg.open} onOpenChange={dlg.setOpen} initial={dlg.initial} fields={ANIMAL_FIELDS}
        onSubmit={async (v) => { const id = await saveRecord("animals", v, `حيوان: ${v.name}`); toast.success("تم حفظ الحيوان"); nav(`/animals/${id}`); }} />
    </div>
  );
}
