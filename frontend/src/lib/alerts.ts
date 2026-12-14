// Computed in-app notifications from local data — works offline.
import { addDays, daysBetween, invoiceTotals, today } from "./format";
import type { Rec } from "./types";

export type AlertKind = "vaccine_overdue" | "vaccine_due" | "follow_up" | "treatment_end" | "invoice_due" | "low_stock" | "expiry";
export interface Alert {
  id: string;
  kind: AlertKind;
  title: string;
  detail: string;
  date: string;
  severity: "danger" | "warning" | "info";
  link: string;
  phone?: string;
}
export const ALERT_LABEL: Record<AlertKind, string> = {
  vaccine_overdue: "لقاحات متأخرة", vaccine_due: "لقاحات مستحقة قريباً", follow_up: "مواعيد المراجعة",
  treatment_end: "انتهاء العلاج", invoice_due: "فواتير مستحقة", low_stock: "انخفاض المخزون", expiry: "قرب انتهاء الصلاحية",
};

export interface Data {
  animals: Rec[]; owners: Rec[]; visits: Rec[]; vaccinations: Rec[]; prescriptions: Rec[];
  invoices: Rec[]; payments: Rec[]; products: Rec[];
}

export function computeAlerts(d: Data, expiryDays = 30): Alert[] {
  const t = today();
  const soon = addDays(t, 7);
  const an = new Map(d.animals.map((a) => [a.id, a]));
  const ow = new Map(d.owners.map((o) => [o.id, o]));
  const out: Alert[] = [];
  // only the latest vaccination per animal+vaccine counts for "next due"
  const latest = new Map<string, Rec>();
  for (const v of d.vaccinations) {
    const k = `${v.animal_id}|${v.vaccine_name}`;
    const prev = latest.get(k);
    if (!prev || String(v.given_date) > String(prev.given_date)) latest.set(k, v);
  }
  for (const v of latest.values()) {
    if (!v.next_due) continue;
    const a = an.get(v.animal_id);
    const name = a ? `${a.name} (${a.code ?? "—"})` : "حيوان";
    const phone = ow.get(a?.owner_id ?? v.owner_id)?.phone;
    if (v.next_due < t) out.push({ id: `vo-${v.id}`, kind: "vaccine_overdue", title: `لقاح متأخر: ${v.vaccine_name}`, detail: `${name} — متأخر ${daysBetween(v.next_due, t)} يوم`, date: v.next_due, severity: "danger", link: `/animals/${v.animal_id}`, phone });
    else if (v.next_due <= soon) out.push({ id: `vd-${v.id}`, kind: "vaccine_due", title: `لقاح مستحق: ${v.vaccine_name}`, detail: name, date: v.next_due, severity: "warning", link: `/animals/${v.animal_id}`, phone });
  }
  for (const v of d.visits) {
    if (v.follow_up && v.follow_up >= addDays(t, -1) && v.follow_up <= soon) {
      const a = an.get(v.animal_id);
      out.push({ id: `fu-${v.id}`, kind: "follow_up", title: v.follow_up === t ? "مراجعة اليوم" : "موعد مراجعة", detail: `${a?.name ?? "حيوان"} — ${v.diagnosis || v.complaint || ""}`, date: v.follow_up, severity: v.follow_up === t ? "warning" : "info", link: `/animals/${v.animal_id}`, phone: ow.get(a?.owner_id)?.phone });
    }
  }
  for (const p of d.prescriptions) {
    for (const it of p.items ?? []) {
      if (it.end_date && it.end_date >= t && it.end_date <= addDays(t, 2)) {
        const a = an.get(p.animal_id);
        out.push({ id: `te-${p.id}-${it.drug}`, kind: "treatment_end", title: `انتهاء علاج: ${it.drug}`, detail: a?.name ?? "", date: it.end_date, severity: "info", link: `/animals/${p.animal_id}` });
      }
    }
  }
  for (const inv of d.invoices) {
    const tt = invoiceTotals(inv, d.payments);
    if (tt.status === "unpaid" || tt.status === "partial") {
      const o = ow.get(inv.owner_id);
      out.push({ id: `inv-${inv.id}`, kind: "invoice_due", title: `فاتورة مستحقة ${inv.code ?? ""}`, detail: `${o?.full_name ?? "زبون مباشر"} — متبقٍ ${Math.round(tt.remaining).toLocaleString("en-US")} د.ع`, date: inv.date, severity: "warning", link: `/invoices/${inv.id}`, phone: o?.phone });
    }
  }
  for (const p of d.products) {
    if (Number(p.quantity) <= Number(p.min_stock || 0)) out.push({ id: `ls-${p.id}`, kind: "low_stock", title: `مخزون منخفض: ${p.name}`, detail: `المتوفر ${p.quantity ?? 0} — الحد الأدنى ${p.min_stock ?? 0}`, date: t, severity: "danger", link: "/inventory" });
    if (p.expiry_date && p.expiry_date <= addDays(t, expiryDays) && Number(p.quantity) > 0) out.push({ id: `ex-${p.id}`, kind: "expiry", title: p.expiry_date < t ? `منتهي الصلاحية: ${p.name}` : `قرب انتهاء الصلاحية: ${p.name}`, detail: p.expiry_date < t ? `انتهت في ${p.expiry_date} — الكمية ${p.quantity}` : `تنتهي ${p.expiry_date} (بعد ${daysBetween(t, p.expiry_date)} يوم) — الكمية ${p.quantity}`, date: p.expiry_date, severity: p.expiry_date < t ? "danger" : "warning", link: ["medicine", "vaccine"].includes(p.category) ? "/medicines" : "/inventory" });
  }
  const rank = { danger: 0, warning: 1, info: 2 };
  return out.sort((a, b) => rank[a.severity] - rank[b.severity] || a.date.localeCompare(b.date));
}
