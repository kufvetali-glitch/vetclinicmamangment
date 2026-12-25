// A new visit in three short steps: which animal, why it came, confirm. The animal then waits in «مرضى اليوم».
import { useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Check, ChevronLeft, ChevronRight, Plus, Search, Stethoscope } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Empty, PageHeader } from "@/components/kit";
import { SpeciesTile } from "@/components/SpeciesTile";
import { useCol } from "@/lib/localdb";
import { saveRecord } from "@/lib/sync";
import { useSession } from "@/lib/session";
import { SPECIES, nowLocal } from "@/lib/format";
import { cn } from "@/lib/utils";

const REASONS = ["فحص عام", "لقاح", "قلة أكل", "إسهال أو تقيؤ", "جرح", "عرج", "حكة أو جلد", "ولادة", "مراجعة"];
const STEPS = ["الحيوان", "السبب", "التأكيد"];

export default function NewVisit() {
  const { can } = useSession();
  const nav = useNavigate();
  const [sp] = useSearchParams();
  const animals = useCol("animals");
  const owners = useCol("owners");
  const om = useMemo(() => new Map(owners.map((o) => [o.id, o])), [owners]);
  const [animalId, setAnimalId] = useState(sp.get("animal") ?? "");
  const [step, setStep] = useState(animalId ? 1 : 0);
  const [q, setQ] = useState("");
  const [reasons, setReasons] = useState<string[]>([]);
  const [other, setOther] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const animal = animals.find((a) => a.id === animalId);
  const owner = om.get(animal?.owner_id);
  const complaint = [...reasons, other.trim()].filter(Boolean).join("، ");
  const term = q.trim().toLowerCase();
  const found = animals.filter((a) => (a.status ?? "active") === "active" && (!term || [a.name, a.code, a.microchip, om.get(a.owner_id)?.full_name, om.get(a.owner_id)?.phone].some((x) => String(x ?? "").toLowerCase().includes(term)))).slice(0, 12);
  if (!can("create")) return <Empty text="ليست لديك صلاحية إضافة زيارة" testid="new-visit-denied" />;

  const save = async () => {
    if (!animal) return;
    setBusy(true);
    try {
      await saveRecord("visits", { animal_id: animal.id, owner_id: animal.owner_id, visit_at: nowLocal(), complaint, notes: notes.trim(), stage: "wait", case_status: "active" }, "زيارة");
      toast.success(`${animal.name} الآن في الانتظار`);
      nav("/");
    } finally { setBusy(false); }
  };

  return (
    <div className="mx-auto max-w-3xl" data-testid="new-visit">
      <PageHeader title="زيارة جديدة" subtitle="ثلاث خطوات قصيرة" icon={<Stethoscope className="size-6" />}
        actions={<Button variant="outline" render={<Link to={`/visits?new=1${animalId ? `&animal=${animalId}` : ""}`} />} data-testid="new-visit-full-form">الاستمارة الكاملة</Button>} />
      <ol className="mb-6 grid grid-cols-3 gap-2">
        {STEPS.map((s, i) => (
          <li key={s} aria-current={i === step ? "step" : undefined} className={cn("flex items-center justify-center gap-2 rounded-xl p-3 text-sm font-semibold sm:text-base", i <= step ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
            {i < step ? <Check className="size-5" /> : <span className="tnum">{i + 1}</span>}{s}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <section>
          <h2 className="mb-3 text-xl font-semibold">أي حيوان؟</h2>
          <div className="mb-3 flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-5 text-muted-foreground" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="اسم الحيوان أو المربي أو الهاتف" aria-label="ابحث عن حيوان" className="ps-10" data-testid="new-visit-search" />
            </div>
            <Button variant="outline" onClick={() => nav("/animals?new=1")} data-testid="new-visit-add-animal"><Plus className="size-4" />حيوان جديد</Button>
          </div>
          <ul className="space-y-2">
            {found.map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => { setAnimalId(a.id); setStep(1); }} data-testid="new-visit-animal" className="flex w-full items-center gap-3 rounded-2xl border bg-card p-3 text-start transition-colors hover:bg-accent">
                  <SpeciesTile animal={a} />
                  <span className="min-w-0 flex-1"><span className="block text-lg font-semibold">{a.name}</span><span className="block truncate text-sm text-muted-foreground">{[SPECIES[a.species], a.breed, om.get(a.owner_id)?.full_name].filter(Boolean).join(" · ")}</span></span>
                  <ChevronLeft className="size-5 text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
          {!found.length && <Empty text={animals.length ? "لا يوجد حيوان بهذا الاسم" : "لا توجد حيوانات مسجلة بعد"} />}
        </section>
      )}

      {step === 1 && (
        <section>
          <h2 className="mb-3 text-xl font-semibold">ما سبب زيارة {animal?.name}؟</h2>
          <div className="mb-4 flex flex-wrap gap-2">
            {REASONS.map((r) => {
              const on = reasons.includes(r);
              return <button key={r} type="button" aria-pressed={on} onClick={() => setReasons((s) => (on ? s.filter((x) => x !== r) : [...s, r]))} data-testid="new-visit-reason"
                className={cn("min-h-12 rounded-full border px-5 text-base font-medium transition-colors", on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-accent")}>{r}</button>;
            })}
          </div>
          <label className="mb-1.5 block font-medium" htmlFor="nv-other">سبب آخر</label>
          <Input id="nv-other" value={other} onChange={(e) => setOther(e.target.value)} data-testid="new-visit-other" />
          <label className="mt-4 mb-1.5 block font-medium" htmlFor="nv-notes">ملاحظات (اختياري)</label>
          <Textarea id="nv-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} data-testid="new-visit-notes" />
          <div className="mt-6 flex justify-between gap-2">
            <Button size="lg" variant="outline" onClick={() => setStep(0)}><ChevronRight className="size-5" />رجوع</Button>
            <Button size="lg" disabled={!complaint || !animal} onClick={() => setStep(2)} data-testid="new-visit-next">التالي<ChevronLeft className="size-5" /></Button>
          </div>
        </section>
      )}

      {step === 2 && animal && (
        <section>
          <h2 className="mb-3 text-xl font-semibold">تأكيد الزيارة</h2>
          <dl className="divide-y rounded-2xl border bg-card px-5" data-testid="new-visit-summary">
            {[["الحيوان", animal.name], ["المربي", owner ? `${owner.full_name}` : "—"], ["السبب", complaint], ["ملاحظات", notes.trim() || "—"]].map(([k, v]) => (
              <div key={k} className="flex gap-4 py-3.5"><dt className="w-24 shrink-0 text-muted-foreground">{k}</dt><dd className="min-w-0 break-words text-lg font-medium">{v}</dd></div>
            ))}
          </dl>
          <div className="mt-6 flex justify-between gap-2">
            <Button size="lg" variant="outline" onClick={() => setStep(1)}><ChevronRight className="size-5" />رجوع</Button>
            <Button size="lg" disabled={busy} onClick={() => void save()} data-testid="new-visit-save"><Check className="size-5" />إضافة إلى الانتظار</Button>
          </div>
        </section>
      )}
    </div>
  );
}
