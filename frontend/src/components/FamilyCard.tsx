// One A4 vaccine card for all of an owner's animals; density adapts to the number of animals so it stays on one page.
// Pure data in → used by the staff print page (local data) and the owner's public link (API data).
import { PawPrint } from "lucide-react";
import { PageSize, useQr, type CardVaccine } from "@/components/VaccineCard";
import { SEX, SPECIES, ageText, fmtDate, today } from "@/lib/format";
import type { VaccineCardDesign } from "@/lib/types";

export interface FamilyAnimal {
  id: string; name: string; code?: string; species?: string; breed?: string; sex?: string; birth_date?: string; estimated_age?: string; color?: string; photo?: string;
  vaccines: CardVaccine[];
}
export interface FamilyData {
  clinic: { name: string; logo?: string; phone?: string; address?: string };
  design: VaccineCardDesign;
  ownerName: string;
  ownerPhone: string;
  ownerAddress: string;
  animals: FamilyAnimal[];
  qrUrl: (a: FamilyAnimal) => string;
}

function SmallQr({ url, size }: { url: string; size: string }) {
  const qr = useQr(url);
  return qr ? <img src={qr} alt="QR" style={{ width: size, height: size }} /> : null;
}

export function FamilyCard({ data, style, withPageSize = true }: { data: FamilyData; style?: React.CSSProperties; withPageSize?: boolean }) {
  const { clinic: c, design, animals } = data;
  const P = design.primary, A = design.accent;
  const t = today();
  const n = animals.length;
  const cols = n <= 2 ? 1 : 2;
  const fs = n <= 2 ? 12 : n <= 4 ? 10.5 : n <= 6 ? 9.5 : 8;
  const maxRows = n <= 1 ? 18 : n <= 2 ? 9 : n <= 4 ? 7 : n <= 6 ? 4 : 3;
  const qrSize = n <= 4 ? "20mm" : "14mm";
  return (
    <div dir="rtl" className="flex flex-col overflow-hidden bg-white text-slate-900" data-testid="family-card"
      style={{ width: "210mm", height: "296.5mm", padding: "9mm", fontSize: `${fs}px`, printColorAdjust: "exact", WebkitPrintColorAdjust: "exact", ...style }}>
      {withPageSize && <PageSize w={210} h={297} />}
      <div className="flex items-center gap-3 rounded-lg px-4 py-3 text-white" style={{ background: P }}>
        {design.show_logo && c.logo && <img src={c.logo} alt="" className="size-12 rounded-md object-cover" />}
        <div className="flex-1"><p className="font-bold" style={{ fontSize: "18px" }}>{c.name}</p><p style={{ fontSize: "11px" }} className="opacity-90">{c.address} {c.phone && <span dir="ltr">· {c.phone}</span>}</p></div>
        <div className="text-start"><p className="font-bold" style={{ fontSize: "16px" }}>كارت اللقاح العائلي</p><p style={{ fontSize: "11px" }} className="opacity-90">تاريخ الإصدار {fmtDate(t)}</p></div>
      </div>
      <div className="my-3 flex flex-wrap items-center gap-x-6 gap-y-1 rounded-lg border px-4 py-2" style={{ borderColor: `${P}55`, fontSize: "12px" }}>
        <p><span className="text-slate-500">المربي: </span><b data-testid="family-card-owner">{data.ownerName}</b></p>
        {data.ownerPhone && <p><span className="text-slate-500">الهاتف: </span><span dir="ltr">{data.ownerPhone}</span></p>}
        {data.ownerAddress && <p><span className="text-slate-500">العنوان: </span>{data.ownerAddress}</p>}
        <p><span className="text-slate-500">عدد الحيوانات: </span><b>{n}</b></p>
      </div>
      {n === 0 ? <p className="py-10 text-center text-slate-500">لا توجد حيوانات مسجلة لهذا المربي</p> : (
        <div className="grid min-h-0 flex-1 gap-2.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: "minmax(0, 1fr)" }}>
          {animals.map((a) => {
            const vax = [...a.vaccines].sort((x, y) => String(y.given_date).localeCompare(String(x.given_date)));
            const next = vax.filter((v) => v.next_due && v.next_due >= t).sort((x, y) => String(x.next_due).localeCompare(String(y.next_due)))[0];
            return (
              <section key={a.id} className="flex min-h-0 flex-col overflow-hidden rounded-lg border" style={{ borderTop: `3px solid ${P}` }} data-testid="family-card-animal">
                <div className="flex items-start gap-2 p-2">
                  {a.photo ? <img src={a.photo} alt="" className="size-12 shrink-0 rounded-md object-cover" /> : <div className="grid size-12 shrink-0 place-items-center rounded-md" style={{ background: `${P}14`, color: P }}><PawPrint className="size-6" /></div>}
                  <div className="min-w-0 flex-1">
                    <p className="font-bold" style={{ fontSize: "1.3em" }}>{a.name} <span className="font-mono font-normal text-slate-500" style={{ fontSize: "0.8em" }}>{a.code}</span></p>
                    <p className="text-slate-600">{[SPECIES[a.species ?? ""] ?? a.species, a.breed, SEX[a.sex ?? ""], ageText(a as never), a.color].filter(Boolean).join(" · ")}</p>
                    <p className="mt-1 inline-block rounded px-1.5 py-0.5" style={{ background: `${A}26` }}>الجرعة القادمة: <b data-testid="family-card-next">{next ? `${next.vaccine_name} — ${fmtDate(String(next.next_due))}` : "لا توجد"}</b></p>
                  </div>
                  <SmallQr url={data.qrUrl(a)} size={qrSize} />
                </div>
                <table className="w-full border-collapse">
                  <thead><tr style={{ background: `${P}1a`, color: P }}><th className="px-2 py-1 text-start">اللقاح</th><th className="px-2 py-1 text-start">التاريخ</th><th className="px-2 py-1 text-start">القادمة</th></tr></thead>
                  <tbody>{vax.length ? vax.slice(0, maxRows).map((v, i) => (
                    <tr key={i} className="border-t border-slate-200"><td className="px-2 py-0.5">{v.vaccine_name}</td><td className="px-2 py-0.5 tnum">{fmtDate(v.given_date)}</td><td className="px-2 py-0.5 tnum">{fmtDate(String(v.next_due ?? "")) || "—"}</td></tr>
                  )) : <tr><td colSpan={3} className="px-2 py-1 text-center text-slate-500">لا توجد لقاحات</td></tr>}
                  {vax.length > maxRows && <tr><td colSpan={3} className="px-2 py-0.5 text-center text-slate-500">+ {vax.length - maxRows} جرعات أقدم</td></tr>}</tbody>
                </table>
              </section>
            );
          })}
        </div>
      )}
      <div className="mt-3 flex items-center justify-between border-t pt-2" style={{ borderColor: P, fontSize: "11px" }}>
        <p className="text-slate-600">{design.footer}</p><p>توقيع الطبيب وختم العيادة: ____________</p>
      </div>
    </div>
  );
}
