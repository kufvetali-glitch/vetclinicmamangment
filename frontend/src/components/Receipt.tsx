// Thermal-receipt invoice (80 mm / 58 mm). Reads the local database only, so it prints without internet.
import { useLayoutEffect, useRef, useState } from "react";
import { PageSize } from "@/components/VaccineCard";
import { useData } from "@/lib/hooks";
import { useSession } from "@/lib/session";
import { PAY_METHOD, fmtDate, iqd, invoiceTotals } from "@/lib/format";
import type { Rec } from "@/lib/types";

export const INVOICE_TYPE: Record<string, string> = { clinic: "فاتورة العيادة", products: "فاتورة منتجات" };

/** Server number once synced; until then a temporary local number so offline invoices can still be printed. */
export function invCode(inv: Rec): string {
  return inv.code ?? `مؤقت-${String(inv.id).slice(0, 6).toUpperCase()}`;
}

export function customerOf(inv: Rec, owners: Rec[]): { name: string; phone: string } {
  const o = inv.owner_id && owners.find((x) => x.id === inv.owner_id);
  if (o) return { name: o.full_name, phone: o.phone ?? "" };
  return { name: inv.customer_name || "زبون مباشر", phone: inv.customer_phone || "" };
}

export function ReceiptDoc({ inv, d, paper }: { inv: Rec; d: ReturnType<typeof useData>; paper: 80 | 58 }) {
  const { me } = useSession();
  const c = me.clinic!;
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(0);
  const t = invoiceTotals(inv, d.payments);
  const cust = customerOf(inv, d.owners);
  const pays = d.payments.filter((p) => p.invoice_id === inv.id);
  useLayoutEffect(() => { if (ref.current) setH(Math.ceil((ref.current.offsetHeight * 25.4) / 96) + 2); });
  const inner = paper === 80 ? 72 : 48;
  const row = "flex justify-between gap-2";
  return (
    <div ref={ref} className="bg-white text-black" dir="rtl" data-testid="receipt-document"
      style={{ width: `${paper}mm`, padding: `3mm ${(paper - inner) / 2}mm 4mm`, fontSize: paper === 80 ? "11.5px" : "10px", lineHeight: 1.45, fontFamily: "var(--font-sans)" }}>
      <PageSize w={paper} h={h || "auto"} />
      <div className="text-center">
        {c.logo && <img src={c.logo} alt="" className="mx-auto mb-1 size-[12mm] object-cover grayscale" />}
        <p className="font-bold" style={{ fontSize: "1.3em" }}>{c.name}</p>
        <p>{[c.governorate, c.district, c.address].filter(Boolean).join(" — ")}</p>
        {c.phone && <p dir="ltr">{c.phone}</p>}
      </div>
      <div className="my-1.5 border-t border-dashed border-black" />
      <p className="text-center font-bold">{INVOICE_TYPE[inv.type ?? "clinic"] ?? "فاتورة"}</p>
      <div className={row}><span>الرقم</span><span className="font-mono" data-testid="receipt-code">{invCode(inv)}</span></div>
      <div className={row}><span>التاريخ</span><span>{fmtDate(inv.date)}</span></div>
      <div className={row}><span>الزبون</span><span className="truncate">{cust.name}</span></div>
      {cust.phone && <div className={row}><span>الهاتف</span><span dir="ltr">{cust.phone}</span></div>}
      <div className="my-1.5 border-t border-dashed border-black" />
      {(inv.items ?? []).map((it: Rec, i: number) => (
        <div key={i} className="mb-1" data-testid="receipt-line">
          <p className="font-medium">{it.description}</p>
          <div className={row}><span className="tnum">{it.qty} × {iqd(it.unit_price)}</span><span className="tnum">{iqd(it.qty * it.unit_price)}</span></div>
        </div>
      ))}
      <div className="my-1.5 border-t border-dashed border-black" />
      <div className={row}><span>المجموع</span><span className="tnum">{iqd(t.subtotal)}</span></div>
      {Number(inv.discount) > 0 && <div className={row}><span>الخصم</span><span className="tnum">- {iqd(inv.discount)}</span></div>}
      <div className={`${row} font-bold`} style={{ fontSize: "1.2em" }}><span>الإجمالي</span><span className="tnum" data-testid="receipt-total">{iqd(t.total)}</span></div>
      <div className={row}><span>المدفوع</span><span className="tnum">{iqd(t.paid)}</span></div>
      {t.remaining > 0 && <div className={`${row} font-bold`}><span>المتبقي</span><span className="tnum">{iqd(t.remaining)}</span></div>}
      {pays.length > 0 && <p className="mt-1">طريقة الدفع: {[...new Set(pays.map((p) => PAY_METHOD[p.method] ?? p.method))].join("، ")}</p>}
      {inv.status === "cancelled" && <p className="mt-1 text-center font-bold">*** ملغاة ***</p>}
      {inv.notes && <p className="mt-1">{inv.notes}</p>}
      <div className="my-1.5 border-t border-dashed border-black" />
      <p className="text-center">شكراً لزيارتكم</p>
      {!inv.code && <p className="text-center" style={{ fontSize: "0.85em" }}>رقم مؤقت — يُثبَّت الرقم النهائي عند المزامنة</p>}
    </div>
  );
}
