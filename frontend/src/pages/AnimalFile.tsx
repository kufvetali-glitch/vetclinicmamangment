import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Archive, FileText, MessageCircle, Paperclip, PawPrint, Pencil, Pill as PillIcon, Printer, QrCode, Receipt, Stethoscope, Syringe, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Empty, FormDialog, PendingDot, Pill, useDialog } from "@/components/kit";
import { SpeciesTile } from "@/components/SpeciesTile";
import { CommDialog } from "@/components/Comm";
import { ShareWhatsAppButton, VaxCardButton } from "@/components/AnimalShare";
import { PrescriptionDialog } from "@/pages/Prescriptions";
import { InvoiceDialog } from "@/pages/Invoices";
import { useRec } from "@/lib/localdb";
import { useData } from "@/lib/hooks";
import { deleteRecord, saveRecord } from "@/lib/sync";
import { useSession } from "@/lib/session";
import { ANIMAL_FIELDS, VACCINE_FIELDS, VISIT_FIELDS } from "@/lib/schema";
import { ANIMAL_STATUS, CASE_STATUS, INVOICE_BADGE, INVOICE_STATUS, ROUTES_ADMIN, SEX, SPECIES, SPECIES_BADGE, ageText, fileToDataUrl, fmtDate, fmtDateTime, iqd, invoiceTotals, nowLocal, today } from "@/lib/format";
import { STAGE_LABEL, stageOf } from "@/lib/stage";
import { cn } from "@/lib/utils";
import type { Rec } from "@/lib/types";

type Tab = "all" | "visits" | "vaccinations" | "prescriptions" | "invoices" | "attachments";

function AttachmentDialog({ open, onOpenChange, animal, visits }: { open: boolean; onOpenChange: (o: boolean) => void; animal: Rec; visits: Rec[] }) {
  const [v, setV] = useState<{ title: string; kind: string; visit_id: string; file: string; mime: string; name: string }>({ title: "", kind: "image", visit_id: "", file: "", mime: "", name: "" });
  const submit = async () => {
    if (!v.file) return toast.error("اختر ملفاً");
    await saveRecord("attachments", { animal_id: animal.id, owner_id: animal.owner_id, title: v.title || v.name, kind: v.kind, visit_id: v.visit_id, file: v.file, mime: v.mime, date: today() }, "مرفق");
    toast.success("تم رفع المرفق");
    setV({ title: "", kind: "image", visit_id: "", file: "", mime: "", name: "" });
    onOpenChange(false);
  };
  return (
    <Dialog guarded open={open} onOpenChange={(o: boolean) => onOpenChange(o)}>
      <DialogContent data-testid="attachment-form">
        <DialogHeader><DialogTitle>رفع مرفق طبي</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5"><Label className="text-xs">العنوان</Label><Input value={v.title} onChange={(e) => setV((s) => ({ ...s, title: e.target.value }))} data-testid="attachment-form-title" /></div>
          <div className="grid gap-1.5"><Label className="text-xs">النوع</Label>
            <select className="field" value={v.kind} onChange={(e) => setV((s) => ({ ...s, kind: e.target.value }))} data-testid="attachment-form-kind">
              <option value="image">صورة</option><option value="lab">نتيجة تحليل</option><option value="xray">أشعة</option><option value="report">تقرير طبي</option><option value="pdf">ملف PDF</option>
            </select></div>
          <div className="grid gap-1.5"><Label className="text-xs">الزيارة المرتبطة</Label>
            <select className="field" value={v.visit_id} onChange={(e) => setV((s) => ({ ...s, visit_id: e.target.value }))} data-testid="attachment-form-visit">
              <option value="">— بدون —</option>{visits.map((x) => <option key={x.id} value={x.id}>{fmtDate(x.visit_at)} · {x.diagnosis || x.complaint}</option>)}
            </select></div>
          <label className="cursor-pointer rounded-lg border border-dashed p-4 text-center text-sm hover:bg-muted">
            {v.name || "اختر صورة أو ملف PDF (حتى 4 ميغابايت) أو التقط صورة"}
            <input type="file" accept="image/*,application/pdf" className="hidden" data-testid="attachment-form-file"
              onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 4 * 1024 * 1024) return toast.error("الملف أكبر من 4 ميغابايت"); const data = await fileToDataUrl(f, 1400); setV((s) => ({ ...s, file: data, mime: f.type.startsWith("image/") ? "image/jpeg" : f.type, name: f.name })); }} />
          </label>
        </div>
        <DialogFooter><Button onClick={submit} data-testid="attachment-form-submit">رفع</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function AnimalFile() {
  const { id } = useParams();
  const animal = useRec("animals", id);
  const d = useData();
  const { can } = useSession();
  const nav = useNavigate();
  const [tab, setTab] = useState<Tab>("all");
  const edit = useDialog();
  const visitDlg = useDialog();
  const vaxDlg = useDialog();
  const [rx, setRx] = useState<{ open: boolean; initial: Partial<Rec> }>({ open: false, initial: {} });
  const [inv, setInv] = useState<{ open: boolean; initial: Partial<Rec> }>({ open: false, initial: {} });
  const [att, setAtt] = useState(false);
  const [comm, setComm] = useState(false);
  const owner = d.owners.find((o) => o.id === animal?.owner_id);
  const mine = useMemo(() => {
    const f = (r: Rec) => r.animal_id === id;
    return {
      visits: d.visits.filter(f).sort((a, b) => String(b.visit_at).localeCompare(String(a.visit_at))),
      vaccinations: d.vaccinations.filter(f).sort((a, b) => String(b.given_date).localeCompare(String(a.given_date))),
      prescriptions: d.prescriptions.filter(f),
      invoices: d.invoices.filter(f),
      attachments: d.attachments.filter(f),
    };
  }, [d, id]);
  if (animal === undefined) return null;
  if (animal === null || animal.deleted) return <Empty text="الحيوان غير موجود أو تمت أرشفته" testid="animal-not-found" />;

  const timeline = [
    ...mine.visits.map((v) => ({ id: v.id, at: v.visit_at, icon: Stethoscope, title: v.complaint || "زيارة وفحص", text: v.diagnosis || STAGE_LABEL[stageOf(v)], open: () => setTab("visits") })),
    ...mine.vaccinations.map((v) => ({ id: v.id, at: v.given_date, icon: Syringe, title: `لقاح: ${v.vaccine_name}`, text: v.next_due ? `الجرعة القادمة ${fmtDate(v.next_due)}` : "", open: () => setTab("vaccinations") })),
    ...mine.prescriptions.map((v) => ({ id: v.id, at: v.date, icon: PillIcon, title: "وصفة علاج", text: (v.items ?? []).map((i: Rec) => i.drug).filter(Boolean).join("، "), open: () => setTab("prescriptions") })),
    ...(can("invoices") ? mine.invoices.map((v) => { const x = invoiceTotals(v, d.payments); return { id: v.id, at: v.date, icon: Receipt, title: `فاتورة ${INVOICE_STATUS[x.status]}`, text: iqd(x.total), open: () => nav(`/invoices/${v.id}`) }; }) : []),
  ].sort((a, b) => String(b.at ?? "").localeCompare(String(a.at ?? "")));

  const archive = async () => {
    if (!confirm("أرشفة هذا الحيوان؟ يبقى سجله محفوظاً ويمكن استرجاعه من النسخة الاحتياطية.")) return;
    await deleteRecord("animals", animal.id, `أرشفة ${animal.name}`);
    toast.success("تمت الأرشفة");
    nav("/animals");
  };
  const tabs: { id: Tab; label: string; icon: React.ReactNode; n: number; hidden?: boolean }[] = [
    { id: "all", label: "الكل", icon: <PawPrint className="size-4" />, n: timeline.length },
    { id: "visits", label: "الزيارات", icon: <Stethoscope className="size-4" />, n: mine.visits.length },
    { id: "vaccinations", label: "اللقاحات", icon: <Syringe className="size-4" />, n: mine.vaccinations.length },
    { id: "prescriptions", label: "العلاجات", icon: <PillIcon className="size-4" />, n: mine.prescriptions.length },
    { id: "invoices", label: "الفواتير", icon: <Receipt className="size-4" />, n: mine.invoices.length, hidden: !can("invoices") },
    { id: "attachments", label: "المرفقات", icon: <Paperclip className="size-4" />, n: mine.attachments.length },
  ];
  const info: [string, React.ReactNode][] = [
    ["السلالة", animal.breed || "—"], ["الجنس", SEX[animal.sex] ?? "—"], ["العمر", ageText(animal)], ["تاريخ الميلاد", fmtDate(animal.birth_date)],
    ["اللون", animal.color || "—"], ["الوزن", animal.weight ? `${animal.weight} كغ` : "—"], ["الشريحة", <span className="font-mono">{animal.microchip || "—"}</span>], ["تاريخ التسجيل", fmtDate(animal.created_at)],
  ];

  return (
    <div data-testid="animal-file">
      <div className="mb-6 overflow-hidden rounded-2xl border bg-card shadow-sm animate-rise">
        <div className="flex flex-wrap items-center gap-4 p-5">
          <SpeciesTile animal={animal} className="size-20 rounded-2xl" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-3xl font-semibold" data-testid="animal-name">{animal.name}</h1>
              <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs" data-testid="animal-code">{animal.code ?? "بانتظار رقم"}</span>
              <PendingDot rec={animal} />
              <Pill className={SPECIES_BADGE[animal.species]}>{SPECIES[animal.species] ?? animal.species}</Pill>
              <Pill className={animal.status === "active" ? "border-emerald-400 bg-emerald-200 text-emerald-950" : "bg-muted"} testid="animal-status">{ANIMAL_STATUS[animal.status] ?? "نشط"}</Pill>
            </div>
            {owner && <p className="mt-1 text-sm text-muted-foreground">المربي: <Link to={`/owners/${owner.id}`} className="font-medium text-foreground hover:text-primary" data-testid="animal-owner-link">{owner.full_name}</Link> · <span dir="ltr">{owner.phone}</span></p>}
          </div>
          <div className="flex flex-wrap gap-2 no-print">
            {can("create") && <Button onClick={() => visitDlg.show({ animal_id: animal.id, owner_id: animal.owner_id, visit_at: nowLocal(), weight: animal.weight, case_status: "active" })} data-testid="animal-new-visit"><Stethoscope className="size-4" />زيارة</Button>}
            {can("create") && <Button variant="outline" onClick={() => vaxDlg.show({ animal_id: animal.id, owner_id: animal.owner_id, given_date: today(), route: "SC" })} data-testid="animal-new-vaccine"><Syringe className="size-4" />لقاح</Button>}
            {can("create") && <Button variant="outline" onClick={() => setRx({ open: true, initial: { animal_id: animal.id, owner_id: animal.owner_id } })} data-testid="animal-new-prescription"><PillIcon className="size-4" />وصفة</Button>}
            {can("invoices") && can("create") && <Button variant="outline" onClick={() => setInv({ open: true, initial: { animal_id: animal.id, owner_id: animal.owner_id } })} data-testid="animal-new-invoice"><Receipt className="size-4" />فاتورة</Button>}
            <Button variant="outline" size="icon" onClick={() => setComm(true)} aria-label="تواصل" data-testid="animal-contact-owner"><MessageCircle className="size-4" /></Button>
            <VaxCardButton animal={animal} />
            <ShareWhatsAppButton animal={animal} owner={owner} />
            <Button variant="outline" size="icon" onClick={() => window.open(`/print/info/${animal.id}`, "_blank")} aria-label="طباعة معلومات الحيوان" title="طباعة معلومات الحيوان" data-testid="animal-print-info"><FileText className="size-4" /></Button>
            <Button variant="outline" size="icon" onClick={() => window.open(`/print/animal/${animal.id}`, "_blank")} aria-label="طباعة الملف" data-testid="animal-print-file"><Printer className="size-4" /></Button>
            <Button variant="outline" size="icon" onClick={() => window.open(`/print/card/${animal.id}`, "_blank")} aria-label="هوية الحيوان" title="هوية الحيوان" data-testid="animal-qr-card"><QrCode className="size-4" /></Button>
            {can("edit") && <Button variant="outline" size="icon" onClick={() => edit.show(animal)} aria-label="تعديل" data-testid="animal-edit-button"><Pencil className="size-4" /></Button>}
            {can("delete") && <Button variant="outline" size="icon" onClick={archive} aria-label="أرشفة" data-testid="animal-archive-button"><Archive className="size-4" /></Button>}
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-2.5 px-5 pb-5 sm:grid-cols-4">
          {info.map(([k, v]) => <div key={k} className="rounded-xl px-4 py-2.5" style={{ background: "color-mix(in srgb, var(--primary) 40%, var(--card))" }}><dt className="text-sm">{k}</dt><dd className="mt-0.5 text-base font-bold">{v}</dd></div>)}
        </dl>
        {animal.notes && <p className="border-t px-5 py-3 text-sm text-muted-foreground">{animal.notes}</p>}
      </div>

      <h2 className="mb-3 text-xl font-semibold">السجل الطبي</h2>
      <div className="mb-4 flex flex-wrap gap-2 no-print" role="group" aria-label="أقسام السجل الطبي">
        {tabs.filter((t) => !t.hidden).map((t) => (
          <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => setTab(t.id)} data-testid={`animal-tab-${t.id}`}
            className={cn("flex min-h-11 items-center gap-2 rounded-full border px-4 text-base font-medium transition-colors", tab === t.id ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-accent")}>
            {t.icon}{t.label}<span className="tnum text-sm">{t.n}</span>
          </button>
        ))}
      </div>

      {tab === "all" && (timeline.length ? (
        <ol className="space-y-2.5" data-testid="animal-timeline">
          {timeline.map((e) => (
            <li key={e.id}><button type="button" onClick={e.open} data-testid="animal-timeline-item" className="flex w-full items-center gap-3 rounded-2xl border bg-card p-3.5 text-start transition-colors hover:bg-accent">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><e.icon className="size-5" /></span>
              <span className="min-w-0 flex-1"><span className="block text-base font-semibold">{e.title}</span>{e.text && <span className="block truncate text-muted-foreground">{e.text}</span>}</span>
              <span className="tnum text-sm text-muted-foreground">{fmtDate(e.at)}</span>
            </button></li>
          ))}
        </ol>
      ) : <Empty text="لا يوجد شيء في سجل هذا الحيوان بعد" testid="animal-timeline-empty" />)}

      {tab === "visits" && (mine.visits.length ? (
        <ol className="relative space-y-4 border-s-2 border-primary/20 ps-6" data-testid="animal-visits-timeline">
          {mine.visits.map((v) => (
            <li key={v.id} className="relative rounded-xl border bg-card p-4 shadow-sm animate-rise" data-testid="animal-visit-item">
              <span className="absolute -start-[33px] top-5 size-3.5 rounded-full border-2 border-card bg-primary" />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2"><span className="tnum text-sm font-semibold">{fmtDateTime(v.visit_at)}</span><span className="font-mono text-xs text-muted-foreground">{v.code}</span><PendingDot rec={v} />
                  {v.case_status && <Pill className="bg-muted">{CASE_STATUS[v.case_status]}</Pill>}</div>
                {can("edit") && <Button size="sm" variant="ghost" onClick={() => visitDlg.show(v)} data-testid="visit-edit-button"><Pencil className="size-3.5" />تعديل</Button>}
              </div>
              <div className="mt-2 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
                <p><span className="text-muted-foreground">الشكوى: </span>{v.complaint}</p>
                <p><span className="text-muted-foreground">التشخيص: </span><span className="font-medium">{v.diagnosis || "—"}</span></p>
                {v.exam && <p><span className="text-muted-foreground">الفحص: </span>{v.exam}</p>}
                {(v.temperature || v.weight) && <p className="tnum"><span className="text-muted-foreground">الحرارة/الوزن: </span>{v.temperature ? `${v.temperature}°م` : "—"} · {v.weight ? `${v.weight} كغ` : "—"}</p>}
                {v.history && <p><span className="text-muted-foreground">التاريخ المرضي: </span>{v.history}</p>}
                {v.lab_tests && <p><span className="text-muted-foreground">الفحوصات: </span>{v.lab_tests} {v.lab_results && `← ${v.lab_results}`}</p>}
                {v.treatment && <p className="sm:col-span-2"><span className="text-muted-foreground">العلاج: </span>{v.treatment}</p>}
                {v.notes && <p className="sm:col-span-2 text-muted-foreground">{v.notes}</p>}
                {v.follow_up && <p className="text-primary">المراجعة القادمة: {fmtDate(v.follow_up)}</p>}
                {v.created_by && <p className="text-xs text-muted-foreground">بواسطة {v.created_by}</p>}
              </div>
            </li>
          ))}
        </ol>
      ) : <Empty text="لا توجد زيارات لهذا الحيوان" testid="animal-visits-empty" />)}

      {tab === "vaccinations" && (
        <div className="rounded-xl border bg-card shadow-sm">
          <div className="flex justify-end border-b p-2"><Button size="sm" variant="ghost" onClick={() => window.open(`/print/vaccines/${animal.id}`, "_blank")} data-testid="animal-print-vaccines"><Printer className="size-4" />طباعة سجل التطعيم</Button></div>
          {mine.vaccinations.length ? (
            <div className="overflow-x-auto"><table className="w-full text-sm" data-testid="animal-vaccines-table">
              <thead className="bg-muted/60 text-xs text-muted-foreground"><tr>{["اللقاح", "التاريخ", "الجرعة", "الطريقة", "التشغيلة", "الجرعة القادمة", ""].map((h) => <th key={h} className="p-2.5 text-start font-medium">{h}</th>)}</tr></thead>
              <tbody>{mine.vaccinations.map((v) => (
                <tr key={v.id} className="border-t">
                  <td className="p-2.5 font-medium">{v.vaccine_name} <span className="text-xs text-muted-foreground">{v.manufacturer}</span></td>
                  <td className="p-2.5 tnum">{fmtDate(v.given_date)}</td><td className="p-2.5">{v.dose}</td><td className="p-2.5">{ROUTES_ADMIN[v.route] ?? v.route}</td>
                  <td className="p-2.5 font-mono text-xs">{v.batch}</td>
                  <td className={cn("p-2.5 tnum", v.next_due && v.next_due < today() && "font-semibold text-rose-600")}>{fmtDate(v.next_due)}</td>
                  <td className="p-2.5">{can("edit") && <Button size="sm" variant="ghost" onClick={() => vaxDlg.show(v)} data-testid="vaccine-edit-button">تعديل</Button>}</td>
                </tr>
              ))}</tbody>
            </table></div>
          ) : <Empty text="لا توجد لقاحات مسجلة" />}
        </div>
      )}

      {tab === "prescriptions" && (mine.prescriptions.length ? (
        <div className="grid gap-3 lg:grid-cols-2">{mine.prescriptions.map((r) => (
          <div key={r.id} className="rounded-xl border bg-card p-4 shadow-sm" data-testid="animal-prescription-item">
            <div className="mb-2 flex items-center justify-between"><span className="text-sm font-semibold">{fmtDate(r.date)} <span className="font-mono text-xs text-muted-foreground">{r.code}</span></span>
              <span className="flex gap-1">
                <Button size="icon-sm" variant="ghost" onClick={() => window.open(`/print/prescription/${r.id}`, "_blank")} aria-label="طباعة" data-testid="animal-prescription-print"><Printer className="size-4" /></Button>
                {can("invoices") && <Button size="sm" variant="ghost" onClick={() => setInv({ open: true, initial: { animal_id: animal.id, owner_id: animal.owner_id, prescription_id: r.id } })} data-testid="animal-prescription-invoice">فوترة</Button>}
                {can("edit") && <Button size="sm" variant="ghost" onClick={() => setRx({ open: true, initial: r })} data-testid="animal-prescription-edit">تعديل</Button>}
              </span></div>
            <ul className="space-y-1.5 text-sm">{(r.items ?? []).map((it: Rec, i: number) => (
              <li key={i} className="rounded-lg bg-muted/50 p-2"><span className="font-medium">{it.drug}</span> {it.concentration} — {it.dose} {it.dose_unit} · {ROUTES_ADMIN[it.route] ?? it.route} · {it.frequency} يومياً · {it.duration_days} يوم
                <span className="block text-xs text-muted-foreground">{fmtDate(it.start_date)} ← {fmtDate(it.end_date)} {it.instructions && `· ${it.instructions}`}</span></li>
            ))}</ul>
          </div>
        ))}</div>
      ) : <Empty text="لا توجد وصفات" />)}

      {tab === "invoices" && (mine.invoices.length ? (
        <ul className="divide-y rounded-xl border bg-card shadow-sm">{mine.invoices.map((i) => { const tt = invoiceTotals(i, d.payments); return (
          <li key={i.id}><Link to={`/invoices/${i.id}`} className="flex items-center justify-between p-3 text-sm hover:bg-muted/50" data-testid="animal-invoice-item">
            <span><span className="font-mono text-xs">{i.code ?? "…"}</span> · {fmtDate(i.date)}</span>
            <span className="flex items-center gap-2"><span className="tnum font-medium">{iqd(tt.total)}</span><Pill className={INVOICE_BADGE[tt.status]}>{INVOICE_STATUS[tt.status]}</Pill></span>
          </Link></li>); })}</ul>
      ) : <Empty text="لا توجد فواتير" />)}

      {tab === "attachments" && (
        <div>
          {can("create") && <Button className="mb-3" variant="outline" onClick={() => setAtt(true)} data-testid="animal-add-attachment"><Paperclip className="size-4" />رفع مرفق</Button>}
          {mine.attachments.length ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{mine.attachments.map((a) => (
              <div key={a.id} className="group overflow-hidden rounded-xl border bg-card shadow-sm" data-testid="attachment-item">
                <a href={a.file} target="_blank" rel="noreferrer" download={a.mime === "application/pdf" ? `${a.title}.pdf` : undefined}>
                  {String(a.mime).startsWith("image/") ? <img src={a.file} alt={a.title} className="aspect-square w-full object-cover transition-transform group-hover:scale-105" /> : <div className="grid aspect-square place-items-center bg-muted"><FileText className="size-10 text-muted-foreground" /></div>}
                </a>
                <div className="flex items-center justify-between gap-1 p-2"><span className="truncate text-xs">{a.title}<span className="block text-muted-foreground">{fmtDate(a.date)}</span></span>
                  {can("delete") && <Button size="icon-sm" variant="ghost" aria-label="حذف" data-testid="attachment-delete" onClick={() => confirm("حذف المرفق؟") && deleteRecord("attachments", a.id)}><Trash2 className="size-3.5 text-destructive" /></Button>}</div>
              </div>
            ))}</div>
          ) : <Empty text="لا توجد مرفقات" />}
        </div>
      )}

      <FormDialog testid="animal-edit-form" title="تعديل بيانات الحيوان" open={edit.open} onOpenChange={edit.setOpen} initial={edit.initial} fields={ANIMAL_FIELDS}
        onSubmit={async (v) => { await saveRecord("animals", v, `حيوان: ${v.name}`); toast.success("تم الحفظ"); }} />
      <FormDialog testid="visit-form" title={visitDlg.initial.id ? "تعديل الزيارة" : "زيارة / فحص جديد"} open={visitDlg.open} onOpenChange={visitDlg.setOpen} initial={visitDlg.initial} fields={VISIT_FIELDS}
        onSubmit={async (v) => { await saveRecord("visits", v, "زيارة"); if (v.weight && !visitDlg.initial.id) await saveRecord("animals", { id: animal.id, weight: v.weight }); toast.success("تم حفظ الزيارة"); }} />
      <FormDialog testid="vaccine-form" title={vaxDlg.initial.id ? "تعديل اللقاح" : "تسجيل لقاح"} open={vaxDlg.open} onOpenChange={vaxDlg.setOpen} initial={vaxDlg.initial} fields={VACCINE_FIELDS}
        onSubmit={async (v) => { await saveRecord("vaccinations", v, `لقاح: ${v.vaccine_name}`); toast.success("تم حفظ اللقاح"); }} />
      <PrescriptionDialog open={rx.open} onOpenChange={(o) => setRx((s) => ({ ...s, open: o }))} initial={rx.initial} />
      <InvoiceDialog open={inv.open} onOpenChange={(o) => setInv((s) => ({ ...s, open: o }))} initial={inv.initial} />
      <AttachmentDialog open={att} onOpenChange={setAtt} animal={animal} visits={mine.visits} />
      <CommDialog open={comm} onOpenChange={setComm} owner={owner} animal={animal} />
    </div>
  );
}
