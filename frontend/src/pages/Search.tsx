import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search as SearchIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Empty, PageHeader, Panel, Pill } from "@/components/kit";
import { useData } from "@/lib/hooks";
import { useSession } from "@/lib/session";
import { SPECIES, SPECIES_BADGE, fmtDate, fmtDateTime, iqd, invoiceTotals } from "@/lib/format";
import type { Rec } from "@/lib/types";

type Kind = "all" | "animals" | "owners" | "visits" | "vaccinations" | "prescriptions" | "invoices";
const KIND_LABEL: Record<Kind, string> = { all: "الكل", animals: "الحيوانات", owners: "المربون", visits: "الزيارات", vaccinations: "اللقاحات", prescriptions: "العلاجات", invoices: "الفواتير" };

export default function SearchPage() {
  const [sp] = useSearchParams();
  const d = useData();
  const { can } = useSession();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [seenQ, setSeenQ] = useState(sp.get("q"));
  if (sp.get("q") !== seenQ) { setSeenQ(sp.get("q")); setQ(sp.get("q") ?? ""); }
  const [kind, setKind] = useState<Kind>("all");
  const [species, setSpecies] = useState("");
  const [breed, setBreed] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [drug, setDrug] = useState("");
  const [vaccine, setVaccine] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const am = useMemo(() => new Map(d.animals.map((a) => [a.id, a])), [d.animals]);
  const om = useMemo(() => new Map(d.owners.map((o) => [o.id, o])), [d.owners]);

  const res = useMemo(() => {
    const term = q.trim().toLowerCase();
    const has = (...vals: unknown[]) => !term || vals.some((v) => String(v ?? "").toLowerCase().includes(term));
    const inc = (v: unknown, f: string) => !f || String(v ?? "").toLowerCase().includes(f.toLowerCase());
    const inRange = (s: unknown) => { const x = String(s ?? "").slice(0, 10); return (!from || x >= from) && (!to || x <= to); };
    const animalOk = (a?: Rec) => !!a && (!species || a.species === species) && inc(a.breed, breed);
    const animalFilter = species || breed;
    const recOk = (r: Rec) => !animalFilter || animalOk(am.get(r.animal_id));
    return {
      animals: d.animals.filter((a) => animalOk(a) && inRange(a.created_at) && has(a.code, a.name, a.microchip, a.breed, om.get(a.owner_id)?.full_name, om.get(a.owner_id)?.phone)),
      owners: animalFilter ? [] : d.owners.filter((o) => inRange(o.created_at) && has(o.code, o.full_name, o.phone, o.email, o.governorate, o.district)),
      visits: d.visits.filter((v) => recOk(v) && inc(v.diagnosis, diagnosis) && inRange(v.visit_at) && has(v.code, v.diagnosis, v.complaint, v.treatment, am.get(v.animal_id)?.name, am.get(v.animal_id)?.code)),
      vaccinations: d.vaccinations.filter((v) => recOk(v) && inc(v.vaccine_name, vaccine) && inRange(v.given_date) && has(v.vaccine_name, v.batch, am.get(v.animal_id)?.name, am.get(v.animal_id)?.code)),
      prescriptions: d.prescriptions.filter((r) => recOk(r) && (!drug || (r.items ?? []).some((i: Rec) => inc(i.drug, drug) || inc(i.active_ingredient, drug))) && inRange(r.date) && has(r.code, ...(r.items ?? []).map((i: Rec) => i.drug), am.get(r.animal_id)?.name)),
      invoices: can("invoices") ? d.invoices.filter((i) => recOk(i) && inRange(i.date) && has(i.code, om.get(i.owner_id)?.full_name, om.get(i.owner_id)?.phone)) : [],
    };
  }, [d, q, species, breed, diagnosis, drug, vaccine, from, to, am, om, can]);
  const show = (k: Kind) => kind === "all" || kind === k;
  const total = Object.values(res).reduce((s, r) => s + r.length, 0);
  const item = (to: string, title: React.ReactNode, sub: React.ReactNode, testid: string, key: string) => (
    <li key={key}><Link to={to} className="flex items-center justify-between gap-2 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-muted" data-testid={testid}><span className="min-w-0 truncate">{title}</span><span className="shrink-0 text-xs text-muted-foreground">{sub}</span></Link></li>
  );
  const section = (k: Kind, rows: Rec[], render: (r: Rec) => React.ReactNode) => show(k) && rows.length > 0 && (
    <Panel key={k} title={`${KIND_LABEL[k]} (${rows.length})`} testid={`search-results-${k}`}><ul>{rows.slice(0, 50).map(render)}</ul></Panel>
  );
  return (
    <div>
      <PageHeader title="البحث المتقدم" subtitle="ابحث في كل سجلات العيادة مع فلاتر متعددة — يعمل دون اتصال" icon={<SearchIcon className="size-5" />} />
      <div className="mb-4 grid gap-2 *:min-w-0 rounded-xl border bg-card p-4 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
        <Input autoFocus className="sm:col-span-2" value={q} onChange={(e) => setQ(e.target.value)} placeholder="رقم الحيوان، الاسم، الهاتف، البريد، الشريحة، رقم الفاتورة…" data-testid="search-query" />
        <select className="field" value={kind} onChange={(e) => setKind(e.target.value as Kind)} data-testid="search-kind">{Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <select className="field" value={species} onChange={(e) => setSpecies(e.target.value)} data-testid="search-species"><option value="">كل الأنواع</option>{Object.entries(SPECIES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <Input value={breed} onChange={(e) => setBreed(e.target.value)} placeholder="السلالة" data-testid="search-breed" />
        <Input value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} placeholder="التشخيص / المرض" data-testid="search-diagnosis" />
        <Input value={drug} onChange={(e) => setDrug(e.target.value)} placeholder="الدواء" data-testid="search-drug" />
        <Input value={vaccine} onChange={(e) => setVaccine(e.target.value)} placeholder="اللقاح" data-testid="search-vaccine" />
        <div className="flex items-center gap-1 text-xs text-muted-foreground sm:col-span-2">من<Input type="date" className="min-w-0" value={from} onChange={(e) => setFrom(e.target.value)} data-testid="search-from" />إلى<Input type="date" className="min-w-0" value={to} onChange={(e) => setTo(e.target.value)} data-testid="search-to" /></div>
      </div>
      <p className="mb-3 text-sm text-muted-foreground" data-testid="search-total">{total} نتيجة</p>
      <div className="grid gap-4 *:min-w-0 lg:grid-cols-2">
        {section("animals", res.animals, (a) => item(`/animals/${a.id}`, <><span className="font-mono text-xs">{a.code}</span> <span className="font-medium">{a.name}</span> <Pill className={SPECIES_BADGE[a.species]}>{SPECIES[a.species]}</Pill></>, om.get(a.owner_id)?.full_name, "search-animal-result", a.id))}
        {section("owners", res.owners, (o) => item(`/owners/${o.id}`, <span className="font-medium">{o.full_name}</span>, <span dir="ltr">{o.phone}</span>, "search-owner-result", o.id))}
        {section("visits", res.visits, (v) => item(`/animals/${v.animal_id}`, <>{am.get(v.animal_id)?.name} · {v.diagnosis || v.complaint}</>, fmtDateTime(v.visit_at), "search-visit-result", v.id))}
        {section("vaccinations", res.vaccinations, (v) => item(`/animals/${v.animal_id}`, <>{am.get(v.animal_id)?.name} · {v.vaccine_name}</>, fmtDate(v.given_date), "search-vaccine-result", v.id))}
        {section("prescriptions", res.prescriptions, (r) => item(`/animals/${r.animal_id}`, <>{am.get(r.animal_id)?.name} · {(r.items ?? []).map((i: Rec) => i.drug).join("، ")}</>, fmtDate(r.date), "search-prescription-result", r.id))}
        {section("invoices", res.invoices, (i) => item(`/invoices/${i.id}`, <><span className="font-mono text-xs">{i.code}</span> {om.get(i.owner_id)?.full_name ?? "زبون مباشر"}</>, iqd(invoiceTotals(i, d.payments).total), "search-invoice-result", i.id))}
      </div>
      {total === 0 && <Empty text="لا توجد نتائج مطابقة" testid="search-empty" />}
    </div>
  );
}
