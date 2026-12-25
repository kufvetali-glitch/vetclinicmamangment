// Bilingual vaccine and check-up booklet: default design, page order and the values printed in it.
import { SEX, SPECIES, ageText, fmtDate } from "@/lib/format";
import type { Clinic, LuxeClinicKey, LuxeCol, LuxeDesign, LuxeEl, LuxePage, LuxePageKey, LuxeRow, LuxeTable, Rec } from "@/lib/types";

export const newId = () => Math.random().toString(36).slice(2, 10);
export const el = (kind: LuxeEl["kind"], x: number, y: number, w: number, h: number, p: Partial<LuxeEl> = {}): LuxeEl =>
  ({ id: newId(), kind, x, y, w, h, fs: 4, show: true, text: "", color: "", bg: "", align: "center", bold: false, font: "", art: "", image: "", cols: 1, rows: [], ...p });
const row = (label: string, label_en: string, value = ""): LuxeRow => ({ label, label_en, value, show: true });
const col = (key: string, label: string, label_en: string, w: number): LuxeCol => ({ key, label, label_en, w });

const cover = (title: string, sub: string, clinic: string, font: LuxeEl["font"], fs: number): LuxePage => ({
  bg: "primary", els: [
    el("plumage", 0, 64, 100, 25, { id: "plumage" }),
    el("emblem", 25, 11, 50, 30, { id: "emblem" }),
    el("text", 6, 41.5, 88, 14, { id: "title", text: title, fs, font, color: "#ffffff" }),
    el("text", 6, 57, 88, 5, { id: "subtitle", text: sub, fs: 4.6, font }),
    el("text", 6, 90.5, 88, 6, { id: "clinic", text: clinic, fs: 5.2, font, color: "#ffffff" }),
  ],
});

/** Colours a page may name instead of a fixed value, so that changing the booklet's colour changes them too. */
export const DEFAULT_PAGES: Record<LuxePageKey, LuxePage> = {
  cover: cover("دفتر لقاحات وكشوفات", "سجل صحي لحيوانك الأليف", "{clinic}", "ruqaa", 11.5),
  cover_en: cover("Vaccination &\nCheck-up Record", "Your companion’s health passport", "{clinic_en}", "cormorant", 9.8),
  clinic: { bg: "", els: [
    el("emblem", 34, 7, 32, 18, { id: "emblem" }),
    el("text", 6, 26.5, 88, 8, { id: "name", text: "{clinic}", fs: 8, font: "ruqaa", bold: true }),
    el("text", 6, 34.5, 88, 5, { id: "name_en", text: "{clinic_en}", fs: 4.8, font: "cormorant", bold: true, color: "accent" }),
    el("list", 9, 44, 82, 38, { id: "contact", fs: 3.9, rows: [
      row("العنوان", "Address", "{address}"), row("واتساب", "WhatsApp", "{whatsapp}"), row("فيسبوك", "Facebook", "{facebook}"), row("انستقرام", "Instagram", "{instagram}"),
    ] }),
    el("plumage", 0, 87, 100, 13, { id: "plumage" }),
  ] },
  animal: { bg: "", els: [
    el("text", 31, 5, 60, 7, { id: "title", text: "معلومات الحيوان", fs: 7, font: "ruqaa", bold: true, align: "start" }),
    el("text", 31, 12, 60, 4, { id: "title_en", text: "Patient details", fs: 4.2, font: "cormorant", bold: true, color: "accent", align: "start" }),
    el("photo", 48, 18, 43, 25, { id: "photo" }),
    el("qr", 13, 19, 27, 19, { id: "qr" }),
    el("text", 9, 38.5, 35, 4, { id: "qr_note", text: "امسح لعرض الملف", fs: 3 }),
    el("list", 9, 46, 82, 47, { id: "details", fs: 3.5, cols: 2, rows: [
      row("الاسم", "Name", "{name}"), row("الرقم", "File no.", "{code}"), row("النوع", "Species", "{species}"), row("السلالة", "Breed", "{breed}"),
      row("الجنس", "Sex", "{sex}"), row("تاريخ الميلاد", "Birth date", "{birth}"), row("اللون", "Colour", "{color}"), row("الوزن", "Weight", "{weight}"),
      row("رقم الشريحة", "Microchip", "{microchip}"), row("المربي", "Owner", "{owner}"), row("هاتف المربي", "Owner phone", "{owner_phone}"), row("الحساسية", "Allergies"),
    ] }),
  ] },
};
export const DEFAULT_TABLES: LuxeTable[] = [
  { id: "vaccines", title: "سجل اللقاحات", title_en: "Vaccinations", source: "vaccines", fill: true, pages: 4, rows: 3, cols: [
    col("given_date", "التاريخ", "Date", 17), col("label", "ليبل اللقاح", "Vaccine label", 36), col("next_due", "الجرعة القادمة", "Next dose", 17), col("vet_name", "توقيع الطبيب", "Vet signature", 30)] },
  { id: "visits", title: "سجل الكشوفات", title_en: "Check-ups", source: "visits", fill: true, pages: 4, rows: 4, cols: [
    col("visit_at", "التاريخ", "Date", 14), col("weight", "الوزن", "Weight", 11), col("temperature", "الحرارة", "Temp.", 9), col("diagnosis", "التشخيص", "Diagnosis", 23),
    col("treatment", "العلاج", "Treatment", 21), col("follow_up", "المراجعة", "Follow-up", 14), col("", "التوقيع", "Signature", 14)] },
];
export const DEFAULT_LUXE: LuxeDesign = {
  page_w: 105, page_h: 148, fold: true, landscape: true, primary: "#16242e", accent: "#c99a3b", paper: "#ffffff", ink: "#16242e", head_bg: "", head_color: "", line_color: "",
  line: "solid", scale: 1, english: true, plumage: true, foot: true, clinic: {}, pages: {}, tables: DEFAULT_TABLES,
};
export function luxeOf(d?: LuxeDesign | null): LuxeDesign {
  const x = { ...DEFAULT_LUXE, ...(d ?? {}) };
  return x.tables.length ? x : { ...x, tables: DEFAULT_TABLES };
}
export const luxePage = (d: LuxeDesign, k: LuxePageKey): LuxePage => d.pages[k] ?? DEFAULT_PAGES[k];

export const SOURCES: Record<LuxeTable["source"], { label: string; cols: [string, string, string][] }> = {
  vaccines: { label: "اللقاحات المسجلة", cols: [["given_date", "التاريخ", "Date"], ["label", "ليبل اللقاح", "Vaccine label"], ["next_due", "الجرعة القادمة", "Next dose"], ["vet_name", "الطبيب", "Vet"], ["batch", "رقم التشغيلة", "Batch"], ["manufacturer", "الشركة", "Maker"], ["dose", "الجرعة", "Dose"]] },
  visits: { label: "الكشوفات المسجلة", cols: [["visit_at", "التاريخ", "Date"], ["complaint", "الشكوى", "Complaint"], ["exam", "الفحص", "Exam"], ["weight", "الوزن", "Weight"], ["temperature", "الحرارة", "Temp."], ["diagnosis", "التشخيص", "Diagnosis"], ["treatment", "العلاج", "Treatment"], ["follow_up", "المراجعة", "Follow-up"], ["notes", "ملاحظات", "Notes"]] },
  blank: { label: "فارغة للكتابة باليد", cols: [] },
};

export interface LuxeData { vars: Record<string, string>; logo: string; photo: string; qrUrl: string; vaccines: Rec[]; visits: Rec[] }

const EMPTY = { name: "", code: "", species: "", breed: "", sex: "", birth: "", age: "", color: "", weight: "", microchip: "", owner: "", owner_phone: "" };
export function clinicVars(d: LuxeDesign, c?: Clinic | null): Record<LuxeClinicKey, string> {
  const own = d.clinic;
  return {
    name: own.name || c?.name || "", name_en: own.name_en || "", phone: own.phone || c?.phone || "", whatsapp: own.whatsapp || own.phone || c?.phone || "",
    address: own.address || [c?.governorate, c?.district, c?.address].filter(Boolean).join(" — "), address_en: own.address_en || "", facebook: own.facebook || "", instagram: own.instagram || "",
  };
}
/** What one animal's booklet prints; without an animal it is an empty booklet for the counter. */
export function luxeData(d: LuxeDesign, clinic: Clinic | null | undefined, a?: Rec, x?: { owners: Rec[]; vaccinations: Rec[]; visits: Rec[]; qrUrl: string }): LuxeData {
  const { name, name_en, ...rest } = clinicVars(d, clinic);
  const o = a && x?.owners.find((q) => q.id === a.owner_id);
  const by = (k: string) => (p: Rec, q: Rec) => String(p[k]).localeCompare(String(q[k]));
  return {
    vars: { ...EMPTY, clinic: name, clinic_en: name_en, ...rest, ...(a ? {
      name: a.name ?? "", code: a.code ?? "", species: SPECIES[a.species] ?? a.species ?? "", breed: a.breed ?? "", sex: SEX[a.sex] ?? "", birth: fmtDate(a.birth_date) || a.estimated_age || "",
      age: ageText(a), color: a.color ?? "", weight: a.weight ? `${a.weight} كغ` : "", microchip: a.microchip ?? "", owner: o?.full_name ?? "", owner_phone: o?.phone ?? "",
    } : {}) },
    logo: clinic?.logo ?? "", photo: a?.photo ?? "", qrUrl: a ? x?.qrUrl ?? "" : "",
    vaccines: a ? (x?.vaccinations ?? []).filter((v) => v.animal_id === a.id).sort(by("given_date")) : [],
    visits: a ? (x?.visits ?? []).filter((v) => v.animal_id === a.id).sort(by("visit_at")) : [],
  };
}
export const fillVars = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);

export type LuxeSheetPage = { kind: LuxePageKey } | { kind: "table"; table: LuxeTable; n: number } | { kind: "notes" };
/** Pages in reading order. A folded booklet needs a multiple of four, so note pages fill the gap. */
export function luxePages(d: LuxeDesign): LuxeSheetPage[] {
  const out: LuxeSheetPage[] = [{ kind: "cover" }, { kind: "clinic" }, { kind: "animal" }, ...d.tables.flatMap((table) => Array.from({ length: table.pages }, (_, n) => ({ kind: "table" as const, table, n })))];
  if (d.fold) while ((out.length + 1) % 4) out.push({ kind: "notes" });
  return [...out, { kind: "cover_en" }];
}
/** [left, right] page of every printed side for a right-hand (Arabic) spine; the outer sheet carries both covers. */
export function foldOrder(n: number): [number, number][] {
  return Array.from({ length: n / 4 }, (_, s): [number, number][] => [[2 * s, n - 1 - 2 * s], [n - 2 - 2 * s, 2 * s + 1]]).flat();
}
export const LUXE_SIZES = [
  { id: "fold-a5", label: "ورقة A5 مطوية", hint: "الدفتر بحجم A6", w: 105, h: 148, fold: true }, { id: "fold-a4", label: "ورقة A4 مطوية", hint: "الدفتر بحجم A5", w: 148.5, h: 210, fold: true },
  { id: "a5", label: "صفحات A5", hint: "كل صفحة على ورقة", w: 148, h: 210, fold: false }, { id: "a4", label: "صفحات A4", hint: "كل صفحة على ورقة", w: 210, h: 297, fold: false },
];
export const luxeHow = (d: LuxeDesign) => {
  const mm = (n: number) => Number(n.toFixed(1));
  if (!d.fold) return `ورق ${mm(d.page_w)} × ${mm(d.page_h)} مم، حجم 100%، بلا هوامش.`;
  return `ورق ${mm(d.page_w * 2)} × ${mm(d.page_h)} مم أفقي، حجم 100%، طباعة على الوجهين مع القلب على الحافة القصيرة. ضع الأوراق داخل بعضها بالترتيب واطوها من المنتصف.`;
};
