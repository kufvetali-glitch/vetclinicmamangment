import { useEffect, useMemo } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/kit";
import { CARD_SIZES, PageSize, PrintableCard, VaccineCardView, designOf, useQr, type CardSize, type CardVaccine } from "@/components/VaccineCard";
import { BOOKLET_FORMATS, BookletSheets, isBookletFormat } from "@/components/VaccineBooklet";
import { LuxeSheets } from "@/components/LuxeBooklet";
import { luxeData, luxeHow, luxeOf } from "@/lib/luxe";
import { ReceiptDoc } from "@/components/Receipt";
import { FamilyCard, type FamilyAnimal } from "@/components/FamilyCard";
import { cardData } from "@/lib/card";
import { useData } from "@/lib/hooks";
import { useShareUrls } from "@/lib/share";
import { useSession } from "@/lib/session";
import { InvoiceDoc } from "@/pages/InvoiceView";
import { ANIMAL_STATUS, ROUTES_ADMIN, SEX, SPECIES, ageText, fmtDate, fmtDateTime, today } from "@/lib/format";
import type { Rec } from "@/lib/types";

function InfoQr({ url }: { url: string }) {
  const qr = useQr(url);
  return qr ? <div className="text-center"><img src={qr} alt="QR" className="size-28" /><p className="text-[10px] text-slate-500">معلومات الحيوان ولقاحاته</p></div> : null;
}

function Header({ title }: { title: string }) {
  const { me } = useSession();
  const c = me.clinic!;
  return (
    <div className="mb-4 flex items-center justify-between border-b-2 border-primary pb-3">
      <div className="flex items-center gap-3">
        {c.logo && <img src={c.logo} alt="" className="size-14 rounded-lg object-cover" />}
        <div><p className="font-heading text-lg font-semibold">{c.name}</p><p className="text-xs text-slate-500">{[c.governorate, c.district, c.address].filter(Boolean).join(" — ")} <span dir="ltr">{c.phone}</span></p></div>
      </div>
      <p className="text-lg font-bold">{title}</p>
    </div>
  );
}

function AnimalBox({ a, owner }: { a: Rec; owner?: Rec }) {
  return (
    <div className="mb-4 grid grid-cols-3 gap-2 rounded-lg border p-3 text-sm">
      <p><b>الحيوان:</b> {a.name} <span className="font-mono">{a.code}</span></p>
      <p><b>النوع:</b> {SPECIES[a.species]} {a.breed && `· ${a.breed}`}</p>
      <p><b>الجنس/العمر:</b> {SEX[a.sex] ?? "—"} · {ageText(a)}</p>
      <p><b>المربي:</b> {owner?.full_name ?? "—"}</p>
      <p><b>الهاتف:</b> <span dir="ltr">{owner?.phone}</span></p>
      <p><b>الشريحة:</b> <span className="font-mono">{a.microchip || "—"}</span></p>
    </div>
  );
}

export default function PrintPage() {
  const { kind, id } = useParams();
  const [sp] = useSearchParams();
  const size = sp.get("size") ?? "";
  const { me } = useSession();
  const d = useData();
  const ready = (kind === "luxe" && id === "blank") || d.animals.length > 0 || d.invoices.length > 0;
  // animals whose public QR this page prints
  const ids = useMemo<string[]>(() => {
    if (kind === "vaxcard" || kind === "booklet" || (kind === "luxe" && id !== "blank") || kind === "info" || kind === "card") return id ? [id] : [];
    if (kind === "cards") return JSON.parse(sessionStorage.getItem("vet.cards") || "[]");
    if (kind === "family") return d.animals.filter((a) => a.owner_id === id && a.status !== "archived").map((a) => a.id);
    return [];
  }, [kind, id, d.animals]);
  const share = useShareUrls(ids);
  const auto = ready && share.ready && !share.problem;
  useEffect(() => { if (auto) { let on = true; const t = setTimeout(() => void document.fonts.ready.then(() => { if (on) window.print(); }), 900); return () => { on = false; clearTimeout(t); }; } }, [auto]);
  let body: React.ReactNode = <Empty text="جارٍ التحميل…" />;
  let how = "";
  let bare = false; // exact-size pages (vaccine card, receipts) print edge to edge
  if (kind === "vaxcard" || kind === "card") { // "card" = the animal file's ID button
    const a = d.animals.find((x) => x.id === id);
    const cs: CardSize = kind === "card" ? "card" : size in CARD_SIZES ? (size as CardSize) : "a4";
    const S = CARD_SIZES[cs];
    bare = true;
    if (a) body = <><PageSize w={S.w} h={S.h} /><PrintableCard print design={designOf(me.clinic?.vaccine_card)} size={cs} data={cardData(a, d.owners, d.vaccinations, me.clinic, share.url(a.id))} testid="vaccine-card" /></>;
  }
  if (kind === "booklet") {
    const a = d.animals.find((x) => x.id === id);
    const f = isBookletFormat(size) ? size : "a4";
    bare = true;
    how = BOOKLET_FORMATS[f].how;
    if (a) body = <><PageSize w={BOOKLET_FORMATS[f].w} h={BOOKLET_FORMATS[f].h} /><BookletSheets print format={f} design={designOf(me.clinic?.vaccine_card)} data={cardData(a, d.owners, d.vaccinations, me.clinic, share.url(a.id))} /></>;
  }
  if (kind === "family") {
    const o = d.owners.find((x) => x.id === id);
    bare = true;
    if (o) body = <FamilyCard data={{
      clinic: { name: me.clinic?.name ?? "", logo: me.clinic?.logo, phone: me.clinic?.phone, address: [me.clinic?.governorate, me.clinic?.district, me.clinic?.address].filter(Boolean).join(" — ") },
      design: designOf(me.clinic?.vaccine_card), ownerName: o.full_name, ownerPhone: o.phone ?? "", ownerAddress: o.address ?? "",
      animals: d.animals.filter((a) => a.owner_id === o.id && a.status !== "archived").map((a) => ({ ...(a as unknown as FamilyAnimal), vaccines: d.vaccinations.filter((v) => v.animal_id === a.id) as unknown as CardVaccine[] })),
      qrUrl: (a) => share.url(a.id),
    }} />;
  }
  if (kind === "info") {
    const a = d.animals.find((x) => x.id === id);
    if (a) {
      const owner = d.owners.find((o) => o.id === a.owner_id);
      const vax = d.vaccinations.filter((v) => v.animal_id === a.id).sort((x, y) => String(y.given_date).localeCompare(String(x.given_date)));
      const t = today();
      const next = [...vax.filter((v) => v.next_due && v.next_due >= t).map((v) => ({ d: v.next_due, l: `لقاح ${v.vaccine_name}` })),
        ...d.visits.filter((v) => v.animal_id === a.id && v.follow_up && v.follow_up >= t).map((v) => ({ d: v.follow_up, l: "مراجعة" }))].sort((x, y) => String(x.d).localeCompare(String(y.d)));
      body = (
        <div data-testid="animal-info-sheet"><Header title="بطاقة معلومات الحيوان" />
          <div className="mb-4 flex items-start gap-4">
            {a.photo && <img src={a.photo} alt="" className="size-32 rounded-xl object-cover" />}
            <div className="flex-1"><p className="mb-2 text-2xl font-bold">{a.name}</p><AnimalBox a={a} owner={owner} />
              <p className="text-sm">الحالة: {ANIMAL_STATUS[a.status] ?? "نشط"} · الوزن: {a.weight ?? "—"} كغ · اللون: {a.color || "—"} · تاريخ الميلاد: {fmtDate(a.birth_date) || "—"}</p></div>
            <InfoQr url={share.url(a.id)} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div><p className="mb-1 font-semibold">اللقاحات</p>
              <table className="w-full border text-sm"><thead className="bg-slate-100"><tr>{["اللقاح", "التاريخ", "الجرعة القادمة"].map((h) => <th key={h} className="border p-1.5 text-start">{h}</th>)}</tr></thead>
                <tbody>{vax.map((v) => <tr key={v.id}><td className="border p-1.5">{v.vaccine_name}</td><td className="border p-1.5">{fmtDate(v.given_date)}</td><td className="border p-1.5">{fmtDate(v.next_due)}</td></tr>)}</tbody></table></div>
            <div><p className="mb-1 font-semibold">المواعيد القادمة</p>
              {next.length ? next.map((n, i) => <p key={i} className="flex justify-between border-b py-1 text-sm"><span>{n.l}</span><span>{fmtDate(n.d)}</span></p>) : <p className="text-sm text-slate-500">لا توجد</p>}
              {a.notes && <p className="mt-3 text-sm">ملاحظات: {a.notes}</p>}</div>
          </div>
        </div>
      );
    }
  }
  if (kind === "cards") {
    const ids: string[] = JSON.parse(sessionStorage.getItem("vet.cards") || "[]");
    const list = ids.map((x) => d.animals.find((a) => a.id === x)).filter(Boolean) as Rec[];
    if (list.length) body = (
      <div className="grid grid-cols-2 justify-items-center gap-x-[6mm] gap-y-[4mm]" data-testid="qr-cards-sheet">
        {list.map((a) => <div key={a.id} className="break-inside-avoid"><VaccineCardView design={designOf(me.clinic?.vaccine_card)} size="idfront" data={cardData(a, d.owners, d.vaccinations, me.clinic, share.url(a.id))} style={{ width: "85.6mm", height: "54mm" }} testid="qr-card" /></div>)}
      </div>
    );
  }
  if (kind === "luxe") {
    const a = d.animals.find((x) => x.id === id), design = luxeOf(me.clinic?.vaccine_card?.luxe);
    bare = true; how = luxeHow(design);
    if (a || id === "blank") body = <><PageSize w={design.fold ? design.page_w * 2 : design.page_w} h={design.page_h} /><LuxeSheets print design={design} data={luxeData(design, me.clinic, a, { ...d, qrUrl: a ? share.url(a.id) : "" })} /></>;
  }
  if (kind === "invoice") {
    const inv = d.invoices.find((i) => i.id === id);
    if (inv && (size === "80" || size === "58")) { bare = true; body = <ReceiptDoc inv={inv} d={d} paper={size === "80" ? 80 : 58} />; }
    else if (inv) body = <InvoiceDoc inv={inv} d={d} />;
  }
  if (kind === "prescription") {
    const rx = d.prescriptions.find((r) => r.id === id);
    const a = rx && d.animals.find((x) => x.id === rx.animal_id);
    if (rx && a) body = (
      <div><Header title="وصفة طبية" /><AnimalBox a={a} owner={d.owners.find((o) => o.id === a.owner_id)} />
        <p className="mb-2 text-sm">التاريخ: {fmtDate(rx.date)} · رقم الوصفة: <span className="font-mono">{rx.code}</span></p>
        <table className="w-full border text-sm"><thead className="bg-slate-100"><tr>{["الدواء", "التركيز", "الجرعة", "الطريقة", "المرات/يوم", "المدة", "من - إلى", "التعليمات"].map((h) => <th key={h} className="border p-1.5 text-start">{h}</th>)}</tr></thead>
          <tbody>{(rx.items ?? []).map((i: Rec, k: number) => <tr key={k}><td className="border p-1.5 font-medium">{i.drug}<span className="block text-xs text-slate-500">{i.active_ingredient}</span></td><td className="border p-1.5">{i.concentration}</td><td className="border p-1.5">{i.dose} {i.dose_unit}</td><td className="border p-1.5">{ROUTES_ADMIN[i.route] ?? i.route}</td><td className="border p-1.5">{i.frequency}</td><td className="border p-1.5">{i.duration_days} يوم</td><td className="border p-1.5 text-xs">{fmtDate(i.start_date)} - {fmtDate(i.end_date)}</td><td className="border p-1.5">{i.instructions}</td></tr>)}</tbody></table>
        {rx.notes && <p className="mt-3 text-sm">ملاحظات: {rx.notes}</p>}
        <p className="mt-12 text-end text-sm">الطبيب البيطري: {rx.vet_name} ____________</p>
      </div>
    );
  }
  if (kind === "vaccines" || kind === "animal") {
    const a = d.animals.find((x) => x.id === id);
    if (a) {
      const vax = d.vaccinations.filter((v) => v.animal_id === a.id).sort((x, y) => String(x.given_date).localeCompare(String(y.given_date)));
      const visits = d.visits.filter((v) => v.animal_id === a.id).sort((x, y) => String(y.visit_at).localeCompare(String(x.visit_at)));
      body = (
        <div><Header title={kind === "vaccines" ? "سجل التطعيم" : "الملف الطبي"} /><AnimalBox a={a} owner={d.owners.find((o) => o.id === a.owner_id)} />
          {kind === "animal" && <p className="mb-3 text-sm">الحالة: {ANIMAL_STATUS[a.status]} · الوزن: {a.weight ?? "—"} كغ · اللون: {a.color || "—"}</p>}
          <p className="mb-1 font-semibold">اللقاحات</p>
          <table className="mb-4 w-full border text-sm"><thead className="bg-slate-100"><tr>{["اللقاح", "الشركة", "التشغيلة", "التاريخ", "الجرعة", "الطريقة", "الجرعة القادمة"].map((h) => <th key={h} className="border p-1.5 text-start">{h}</th>)}</tr></thead>
            <tbody>{vax.map((v) => <tr key={v.id}><td className="border p-1.5">{v.vaccine_name}</td><td className="border p-1.5">{v.manufacturer}</td><td className="border p-1.5 font-mono text-xs">{v.batch}</td><td className="border p-1.5">{fmtDate(v.given_date)}</td><td className="border p-1.5">{v.dose}</td><td className="border p-1.5">{ROUTES_ADMIN[v.route] ?? v.route}</td><td className="border p-1.5">{fmtDate(v.next_due)}</td></tr>)}</tbody></table>
          {kind === "animal" && <>
            <p className="mb-1 font-semibold">الزيارات</p>
            {visits.map((v) => <div key={v.id} className="mb-2 rounded border p-2 text-sm"><b>{fmtDateTime(v.visit_at)}</b> — {v.complaint} · <b>التشخيص:</b> {v.diagnosis || "—"} · <b>العلاج:</b> {v.treatment || "—"} {v.follow_up && `· المراجعة ${fmtDate(v.follow_up)}`}</div>)}
          </>}
        </div>
      );
    }
  }
  const problem = share.problem && <p className="no-print mx-auto mb-3 max-w-xl rounded-lg border border-rose-300 bg-rose-50 p-3 text-center text-sm text-rose-800" data-testid="print-qr-problem">{share.problem}</p>;
  if (bare) return (
    <div className="min-h-dvh bg-slate-100 p-6 print:bg-white print:p-0" data-testid="print-page">
      <div className="mb-4 flex justify-center no-print"><Button onClick={() => window.print()} data-testid="print-now-button"><Printer className="size-4" />طباعة / حفظ PDF</Button></div>
      {how && <p className="no-print mx-auto mb-4 max-w-xl text-center text-sm text-slate-600" data-testid="print-how">{how}</p>}
      {problem}
      <div className="mx-auto w-fit bg-white shadow-lg print:shadow-none">{body}</div>
    </div>
  );
  return (
    <div className="mx-auto max-w-4xl bg-white p-6 text-slate-900" data-testid="print-page">
      <div className="mb-4 flex justify-end no-print"><Button onClick={() => window.print()} data-testid="print-now-button"><Printer className="size-4" />طباعة / حفظ PDF</Button></div>
      {problem}
      {body}
    </div>
  );
}
