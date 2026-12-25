// «مرضى اليوم»: today's visits by stage, moved forward with one button.
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronLeft, Receipt } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SpeciesTile } from "@/components/SpeciesTile";
import { useSession } from "@/lib/session";
import { useLook } from "@/lib/look";
import { saveRecord } from "@/lib/sync";
import { STAGE_COLOR, STAGE_LABEL, nextStage, stageOf, type Stage } from "@/lib/stage";
import { today } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Rec } from "@/lib/types";

export function FlowBoard({ visits, animals, owners }: { visits: Rec[]; animals: Map<string, Rec>; owners: Map<string, Rec> }) {
  const { can, has } = useSession();
  const { color } = useLook();
  const nav = useNavigate();
  const [open, setOpen] = useState<Stage>("wait"); // phones show one stage at a time
  const t = today();
  const withPay = has("invoices");
  const byStage = useMemo(() => {
    const m: Record<Stage, Rec[]> = { wait: [], exam: [], pay: [], done: [] };
    visits.filter((v) => String(v.visit_at).slice(0, 10) === t).sort((a, b) => String(a.visit_at).localeCompare(String(b.visit_at)))
      .forEach((v) => { const s = stageOf(v); m[s === "pay" && !withPay ? "done" : s].push(v); });
    return m;
  }, [visits, t, withPay]);
  const stages = (Object.keys(STAGE_LABEL) as Stage[]).filter((s) => s !== "pay" || withPay);

  const move = async (v: Rec, to: Stage) => {
    const from = stageOf(v);
    const name = animals.get(v.animal_id)?.name ?? "الحيوان";
    await saveRecord("visits", { id: v.id, stage: to }, "زيارة");
    toast.success(`${name}: ${STAGE_LABEL[to]}`, { action: { label: "تراجع", onClick: () => void saveRecord("visits", { id: v.id, stage: from }, "زيارة") } });
  };

  return (
    <section className="mt-8" data-testid="flow-board">
      <h2 className="mb-3 text-xl font-semibold">مرضى اليوم</h2>
      <div className="mb-3 grid auto-cols-fr grid-flow-col gap-2 md:hidden" role="group" aria-label="مراحل الزيارة">
        {stages.map((s) => (
          <button key={s} type="button" aria-pressed={open === s} onClick={() => setOpen(s)} data-testid={`flow-tab-${s}`}
            className={cn("rounded-xl px-1 py-2 text-center text-xs font-semibold leading-snug", STAGE_COLOR[s], open === s && "outline-3 outline-offset-2 outline-foreground")}>
            <span className="tnum block text-xl font-bold">{byStage[s].length}</span>{STAGE_LABEL[s]}
          </button>
        ))}
      </div>
      <div className={cn("grid items-start gap-3 md:grid-cols-2", withPay ? "xl:grid-cols-4" : "xl:grid-cols-3")}>
        {stages.map((s) => (
          <div key={s} className={cn("rounded-2xl p-3", STAGE_COLOR[s], open !== s && "max-md:hidden")} data-testid={`flow-${s}`}>
            <p className="flex justify-between px-1.5 pb-3 font-heading font-semibold"><span>{STAGE_LABEL[s]}</span><span className="tnum">{byStage[s].length}</span></p>
            <ul className="space-y-2.5">
              {byStage[s].map((v) => {
                const a = animals.get(v.animal_id);
                const step = can("edit") ? nextStage(s, withPay) : null;
                return (
                  <li key={v.id} className="rounded-xl bg-card p-3 text-card-foreground" data-testid="flow-card">
                    <Link to={`/animals/${v.animal_id}`} className="flex items-center gap-3">
                      <SpeciesTile animal={a} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-base font-semibold">{a?.name ?? "—"}</span>
                        <span className="block truncate text-sm text-muted-foreground">{v.complaint || owners.get(a?.owner_id)?.full_name}</span>
                      </span>
                      <span className="tnum text-sm text-muted-foreground">{String(v.visit_at).slice(11, 16)}</span>
                    </Link>
                    {(step || s === "pay") && (
                      <div className="mt-3 flex gap-2">
                        {s === "pay" && can("invoices") && can("create") && (
                          <Button variant="outline" className="flex-1" data-testid="flow-invoice" onClick={() => nav(`/invoices?new=1&animal=${v.animal_id}&owner=${a?.owner_id ?? ""}`)}><Receipt className="size-4" style={{ color: color("bills") }} />فاتورة</Button>
                        )}
                        {step && <Button className="flex-1" data-testid="flow-next" onClick={() => void move(v, step.to)}>{step.label}<ChevronLeft className="size-4" /></Button>}
                      </div>
                    )}
                  </li>
                );
              })}
              {!byStage[s].length && <li className="px-1.5 pb-1 text-sm">لا يوجد أحد الآن</li>}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
