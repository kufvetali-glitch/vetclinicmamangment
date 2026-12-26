import type { Rec } from "./types";

export const SPECIES: Record<string, string> = {
  cat: "قطط", dog: "كلاب", cow: "أبقار", sheep: "أغنام", goat: "ماعز", horse: "خيول", camel: "إبل",
  poultry: "دواجن", pigeon: "حمام", bird: "طيور", rabbit: "أرانب", other: "أخرى",
};
export const SPECIES_BADGE: Record<string, string> = {
  cat: "bg-purple-200 text-purple-950 border-purple-400", dog: "bg-blue-200 text-blue-950 border-blue-400",
  cow: "bg-amber-200 text-amber-950 border-amber-400", sheep: "bg-emerald-200 text-emerald-950 border-emerald-400",
  goat: "bg-teal-200 text-teal-950 border-teal-400", horse: "bg-orange-200 text-orange-950 border-orange-400",
  camel: "bg-yellow-200 text-yellow-950 border-yellow-400", poultry: "bg-rose-200 text-rose-950 border-rose-400",
  pigeon: "bg-sky-200 text-sky-950 border-sky-400", bird: "bg-indigo-200 text-indigo-950 border-indigo-400",
  rabbit: "bg-pink-200 text-pink-950 border-pink-400", other: "bg-slate-200 text-slate-950 border-slate-400",
};
export const SEX: Record<string, string> = { male: "ذكر", female: "أنثى", unknown: "غير محدد" };
export const ANIMAL_STATUS: Record<string, string> = { active: "نشط", deceased: "متوفى", sold: "مباع", archived: "مؤرشف" };
export const CASE_STATUS: Record<string, string> = { active: "حالة نشطة", recovered: "متعافٍ", chronic: "مزمنة", referred: "محوّلة" };
export const ROUTES_ADMIN: Record<string, string> = { SC: "تحت الجلد", IM: "عضلي", IV: "وريدي", PO: "فموي", IN: "أنفي", TOP: "موضعي", OTHER: "أخرى" };
export const PRODUCT_CAT: Record<string, string> = { medicine: "أدوية", vaccine: "لقاحات", supplies: "مستلزمات بيطرية", feed: "أعلاف", other: "منتجات أخرى" };
export const PAY_METHOD: Record<string, string> = { cash: "نقداً", card: "بطاقة", transfer: "تحويل", zaincash: "زين كاش", other: "أخرى" };
export const EXPENSE_CAT: Record<string, string> = { rent: "إيجار", salaries: "رواتب", utilities: "كهرباء وخدمات", purchases: "مشتريات", maintenance: "صيانة", other: "أخرى" };
export const ROLE_LABEL: Record<string, string> = { owner: "مالك العيادة", admin: "مدير العيادة", vet: "طبيب بيطري", receptionist: "موظف استقبال", accountant: "محاسب" };
export const PERM_LABEL: Record<string, string> = {
  view: "مشاهدة البيانات", create: "إضافة البيانات", edit: "تعديل البيانات", delete: "حذف / أرشفة",
  invoices: "الفواتير والمالية", reports: "التقارير", staff: "إدارة الموظفين", settings: "إدارة الإعدادات",
};
export const ROLE_DEFAULTS: Record<string, string[]> = {
  admin: ["view", "create", "edit", "delete", "invoices", "reports", "staff", "settings"],
  vet: ["view", "create", "edit", "reports"],
  receptionist: ["view", "create", "edit", "invoices"],
  accountant: ["view", "invoices", "reports"],
};
export const COLLECTION_LABEL: Record<string, string> = {
  owners: "مربٍ", animals: "حيوان", visits: "زيارة", vaccinations: "لقاح", prescriptions: "وصفة", products: "منتج",
  stock_moves: "حركة مخزون", invoices: "فاتورة", payments: "دفعة", expenses: "مصروف", attachments: "مرفق",
};
export const GOVERNORATES = [
  "بغداد", "البصرة", "نينوى", "أربيل", "السليمانية", "دهوك", "كركوك", "الأنبار", "ديالى", "صلاح الدين",
  "بابل", "كربلاء", "النجف", "واسط", "القادسية", "ميسان", "ذي قار", "المثنى", "حلبجة",
];

const nf = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
export const iqd = (n: number | undefined | null) => `${nf.format(Math.round(Number(n) || 0))} د.ع`;
export const num = (n: number | undefined | null) => nf.format(Number(n) || 0);
export const fmtDate = (s?: string | null) => (s ? String(s).slice(0, 10).replaceAll("-", "/") : "—");
export const fmtDateTime = (s?: string | null) => (s ? `${String(s).slice(0, 10).replaceAll("-", "/")} ${String(s).slice(11, 16)}` : "—");
export const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const nowLocal = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
export const addDays = (iso: string, n: number) => {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const daysBetween = (a: string, b: string) => Math.round((new Date(b.slice(0, 10)).getTime() - new Date(a.slice(0, 10)).getTime()) / 86400000);

export function ageText(a: Rec): string {
  if (a.birth_date) {
    const days = daysBetween(a.birth_date, today());
    if (days < 60) return `${days} يوم`;
    if (days < 730) return `${Math.floor(days / 30)} شهر`;
    return `${Math.floor(days / 365)} سنة`;
  }
  return a.estimated_age || "—";
}

export function invoiceTotals(inv: Rec, payments: Rec[]) {
  const subtotal = (inv.items ?? []).reduce((s: number, it: Rec) => s + (Number(it.qty) || 0) * (Number(it.unit_price) || 0), 0);
  const total = Math.max(0, subtotal - (Number(inv.discount) || 0));
  const paid = payments.filter((p) => p.invoice_id === inv.id && !p.deleted).reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const remaining = Math.max(0, total - paid);
  const status = inv.status === "cancelled" ? "cancelled" : paid <= 0 ? (total === 0 ? "paid" : "unpaid") : remaining > 0 ? "partial" : "paid";
  return { subtotal, total, paid, remaining, status };
}
export const INVOICE_STATUS: Record<string, string> = { paid: "مدفوعة", partial: "مدفوعة جزئياً", unpaid: "غير مدفوعة", cancelled: "ملغاة" };
export const INVOICE_BADGE: Record<string, string> = {
  paid: "bg-emerald-200 text-emerald-950 border-emerald-400", partial: "bg-amber-200 text-amber-950 border-amber-400",
  unpaid: "bg-rose-200 text-rose-950 border-rose-400", cancelled: "bg-slate-100 text-slate-500 border-slate-200",
};

/** WhatsApp link for an Iraqi number (07xx → 9647xx). */
export function waLink(phone: string, text: string) {
  let p = (phone || "").replace(/[^\d]/g, "");
  if (p.startsWith("00")) p = p.slice(2);
  if (p.startsWith("0")) p = "964" + p.slice(1);
  return `https://wa.me/${p}?text=${encodeURIComponent(text)}`;
}

export async function fileToDataUrl(file: File, maxSize = 900): Promise<string> {
  const raw = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = rej;
    r.readAsDataURL(file);
  });
  if (!file.type.startsWith("image/")) return raw;
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = raw;
  });
  const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.75);
}

/** A stamp or signature, kept as PNG so its transparent background survives. */
export async function stampDataUrl(file: File, maxSize = 400): Promise<string> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * scale));
  c.height = Math.max(1, Math.round(img.height * scale));
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/png");
}

export interface PagePicture { src: string; w: number; h: number; /** colour of its bottom edge */ edge: string }
/** A page design or picture, as sharp as fits in the size a page may take; transparent files stay transparent. */
export async function pagePicture(file: File, limit = 480_000): Promise<PagePicture> {
  const img = await createImageBitmap(file);
  const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true })!;
  c.width = c.height = 1;
  g.drawImage(img, 0, img.height - 1, img.width, 1, 0, 0, 1, 1);
  const edge = `#${[...g.getImageData(0, 0, 1, 1).data].slice(0, 3).map((n) => n.toString(16).padStart(2, "0")).join("")}`;
  let max = 1800;
  for (;;) {
    const k = Math.min(1, max / Math.max(img.width, img.height));
    c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    g.drawImage(img, 0, 0, c.width, c.height);
    const px = file.type === "image/jpeg" ? null : g.getImageData(0, 0, c.width, c.height).data;
    let clear = false;
    if (px) for (let i = 3; i < px.length && !clear; i += 4) clear = px[i] < 250;
    for (const src of clear ? [c.toDataURL("image/png")] : [0.88, 0.78, 0.66].map((q) => c.toDataURL("image/jpeg", q))) if (src.length <= limit) return { src, w: img.width, h: img.height, edge };
    max *= 0.8;
  }
}

export async function exportXlsx(filename: string, rows: Record<string, unknown>[]) {
  const XLSX = await import("xlsx");
  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!views"] = [{ RTL: true }];
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, ws, "تقرير");
  XLSX.writeFile(wb, `${filename}.xlsx`);
}
