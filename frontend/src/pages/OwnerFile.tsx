import { openPrint } from "@/lib/print";
import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Archive, IdCard, Mail, MessageCircle, Pencil, Phone, Plus, Receipt } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Empty, FormDialog, Panel, PendingDot, Pill, StatCard, useDialog } from "@/components/kit";
import { CommDialog } from "@/components/Comm";
import { FamilyShareButton } from "@/components/AnimalShare";
import { InvoiceDialog } from "@/pages/Invoices";
import { useRec } from "@/lib/localdb";
import { useData } from "@/lib/hooks";
import { deleteRecord, saveRecord } from "@/lib/sync";
import { useSession } from "@/lib/session";
import { OWNER_FIELDS } from "@/lib/schema";
import { INVOICE_BADGE, INVOICE_STATUS, PAY_METHOD, SPECIES, SPECIES_BADGE, fmtDate, fmtDateTime, iqd, invoiceTotals } from "@/lib/format";
import type { Rec } from "@/lib/types";

export default function OwnerFile() {
  const { id } = useParams();
  const owner = useRec("owners", id);
  const d = useData();
  const { can } = useSession();
  const nav = useNavigate();
  const edit = useDialog();
  const [comm, setComm] = useState(false);
  const [inv, setInv] = useState<{ open: boolean; initial: Partial<Rec> }>({ open: false, initial: {} });
  const mine = useMemo(() => {
    const animals = d.animals.filter((a) => a.owner_id === id);
    const ids = new Set(animals.map((a) => a.id));
    const invoices = d.invoices.filter((i) => i.owner_id === id);
    const invIds = new Set(invoices.map((i) => i.id));
    const totals = invoices.map((i) => invoiceTotals(i, d.payments)).filter((t) => t.status !== "cancelled");
    return {
      animals, invoices,
      visits: d.visits.filter((v) => ids.has(v.animal_id)).sort((a, b) => String(b.visit_at).localeCompare(String(a.visit_at))),
      vaccinations: d.vaccinations.filter((v) => ids.has(v.animal_id)),
      payments: d.payments.filter((p) => invIds.has(p.invoice_id)).sort((a, b) => String(b.date).localeCompare(String(a.date))),
      billed: totals.reduce((s, t) => s + t.total, 0), paid: totals.reduce((s, t) => s + t.paid, 0), due: totals.reduce((s, t) => s + t.remaining, 0),
    };
  }, [d, id]);
  if (owner === undefined) return null;
  if (owner === null || owner.deleted) return <Empty text="المربي غير موجود" testid="owner-not-found" />;
  const an = new Map(mine.animals.map((a) => [a.id, a]));
  const archive = async () => {
    if (mine.animals.length) return toast.error("لا يمكن أرشفة مربٍ لديه حيوانات مسجلة");
    if (!confirm("أرشفة هذا المربي؟")) return;
    await deleteRecord("owners", owner.id, `أرشفة ${owner.full_name}`);
    nav("/owners");
  };
  return (
    <div data-testid="owner-file">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4 rounded-2xl border bg-card p-5 shadow-sm animate-rise">
        <div>
          <div className="flex items-center gap-2"><h1 className="text-2xl font-semibold" data-testid="owner-name">{owner.full_name}</h1><span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs">{owner.code ?? "…"}</span><PendingDot rec={owner} /></div>
          <p className="mt-1 text-sm text-muted-foreground"><span dir="ltr" data-testid="owner-phone">{owner.phone}</span>{owner.email && <> · <span dir="ltr">{owner.email}</span></>}</p>
          <p className="text-sm text-muted-foreground">{[owner.governorate, owner.district, owner.address].filter(Boolean).join(" — ")}</p>
          {(owner.extra_info || owner.notes) && <p className="mt-2 max-w-2xl text-sm">{owner.extra_info} {owner.notes}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button className="bg-emerald-600 hover:bg-emerald-700" onClick={() => setComm(true)} data-testid="owner-contact-button"><MessageCircle className="size-4" />تواصل</Button>
          <Button variant="outline" size="icon" render={<a href={`tel:${owner.phone}`} />} aria-label="اتصال" data-testid="owner-call-button"><Phone className="size-4" /></Button>
          {owner.email && <Button variant="outline" size="icon" render={<a href={`mailto:${owner.email}`} />} aria-label="بريد" data-testid="owner-email-button"><Mail className="size-4" /></Button>}
          {can("create") && <Button variant="outline" onClick={() => nav(`/animals?new=1&owner=${owner.id}`)} data-testid="owner-add-animal"><Plus className="size-4" />حيوان</Button>}
          {can("invoices") && can("create") && <Button variant="outline" onClick={() => setInv({ open: true, initial: { owner_id: owner.id } })} data-testid="owner-new-invoice"><Receipt className="size-4" />فاتورة</Button>}
          <Button variant="outline" onClick={() => openPrint(`/print/family/${owner.id}`)} data-testid="owner-family-card"><IdCard className="size-4" />كارت لقاح عائلي</Button>
          <FamilyShareButton owner={owner} />
          {can("edit") && <Button variant="outline" size="icon" onClick={() => edit.show(owner)} aria-label="تعديل" data-testid="owner-edit-button"><Pencil className="size-4" /></Button>}
          {can("delete") && <Button variant="outline" size="icon" onClick={archive} aria-label="أرشفة" data-testid="owner-archive-button"><Archive className="size-4" /></Button>}
        </div>
      </div>
      {can("invoices") && (
        <div className="mb-4 grid grid-cols-2 gap-3 *:first:col-span-2 sm:grid-cols-3 sm:*:first:col-span-1">
          <StatCard testid="owner-billed" label="إجمالي الفواتير" value={iqd(mine.billed)} icon={<Receipt className="size-5" />} tone="sky" />
          <StatCard testid="owner-paid" label="المدفوع" value={iqd(mine.paid)} icon={<Receipt className="size-5" />} tone="emerald" />
          <StatCard testid="owner-due" label="الرصيد المستحق" value={iqd(mine.due)} icon={<Receipt className="size-5" />} tone="rose" />
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={`الحيوانات (${mine.animals.length})`} testid="owner-animals-panel">
          {mine.animals.length ? <ul className="divide-y">{mine.animals.map((a) => (
            <li key={a.id}><Link to={`/animals/${a.id}`} className="flex items-center justify-between py-2 text-sm hover:text-primary" data-testid="owner-animal-item">
              <span><span className="font-mono text-xs text-muted-foreground">{a.code}</span> <span className="font-medium">{a.name}</span> <span className="text-muted-foreground">{a.breed}</span></span>
              <Pill className={SPECIES_BADGE[a.species]}>{SPECIES[a.species]}</Pill></Link></li>))}</ul> : <Empty text="لا توجد حيوانات" />}
        </Panel>
        <Panel title={`سجل الزيارات (${mine.visits.length})`} testid="owner-visits-panel">
          {mine.visits.length ? <ul className="divide-y">{mine.visits.slice(0, 10).map((v) => (
            <li key={v.id} className="flex justify-between gap-2 py-2 text-sm"><span><span className="font-medium">{an.get(v.animal_id)?.name}</span> · {v.diagnosis || v.complaint}</span><span className="tnum text-xs text-muted-foreground">{fmtDateTime(v.visit_at)}</span></li>))}</ul> : <Empty text="لا توجد زيارات" />}
        </Panel>
        <Panel title={`اللقاحات (${mine.vaccinations.length})`} testid="owner-vaccines-panel">
          {mine.vaccinations.length ? <ul className="divide-y">{mine.vaccinations.slice(0, 10).map((v) => (
            <li key={v.id} className="flex justify-between gap-2 py-2 text-sm"><span><span className="font-medium">{an.get(v.animal_id)?.name}</span> · {v.vaccine_name}</span><span className="tnum text-xs text-muted-foreground">{fmtDate(v.given_date)} ← {fmtDate(v.next_due)}</span></li>))}</ul> : <Empty text="لا توجد لقاحات" />}
        </Panel>
        {can("invoices") && (
          <Panel title="كشف الحساب — الفواتير والمدفوعات" testid="owner-statement-panel">
            {mine.invoices.length ? <ul className="divide-y">{mine.invoices.map((i) => { const t = invoiceTotals(i, d.payments); return (
              <li key={i.id}><Link to={`/invoices/${i.id}`} className="flex items-center justify-between py-2 text-sm hover:text-primary" data-testid="owner-invoice-item">
                <span><span className="font-mono text-xs">{i.code ?? "…"}</span> · {fmtDate(i.date)}</span>
                <span className="flex items-center gap-2 tnum">{iqd(t.total)}<Pill className={INVOICE_BADGE[t.status]}>{INVOICE_STATUS[t.status]}</Pill></span></Link></li>); })}</ul> : <Empty text="لا توجد فواتير" />}
            {mine.payments.length > 0 && <>
              <p className="mb-1 mt-4 text-xs font-semibold text-muted-foreground">المدفوعات</p>
              <ul className="divide-y">{mine.payments.map((p) => <li key={p.id} className="flex justify-between py-1.5 text-sm"><span>{fmtDate(p.date)} · {PAY_METHOD[p.method] ?? p.method}</span><span className="tnum text-emerald-700">{iqd(p.amount)}</span></li>)}</ul>
            </>}
          </Panel>
        )}
      </div>
      <FormDialog testid="owner-edit-form" title="تعديل بيانات المربي" open={edit.open} onOpenChange={edit.setOpen} initial={edit.initial} fields={OWNER_FIELDS}
        onSubmit={async (v) => { await saveRecord("owners", v, `مربٍ: ${v.full_name}`); toast.success("تم الحفظ"); }} />
      <CommDialog open={comm} onOpenChange={setComm} owner={owner} template={mine.due > 0 ? "invoice" : "general"} detail={mine.due > 0 ? iqd(mine.due) : undefined} />
      <InvoiceDialog open={inv.open} onOpenChange={(o) => setInv((s) => ({ ...s, open: o }))} initial={inv.initial} />
    </div>
  );
}
