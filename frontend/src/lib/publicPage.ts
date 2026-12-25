// Design of the page behind the QR (/p/:token): which sections and fields it shows, in which order, colours and wording.
import { ANIMAL_FIELDS } from "@/components/VaccineCard";
import type { PublicPageDesign, PublicSectionKey, VaccineCardDesign } from "./types";

export const PUBLIC_SECTIONS: Record<PublicSectionKey, string> = {
  clinic: "بيانات العيادة", photo: "صورة الحيوان", info: "معلومات الحيوان", upcoming: "المواعيد القادمة", vaccines: "اللقاحات", note: "نص من العيادة", print: "طباعة كارت اللقاح",
};
export const PUBLIC_FIELDS: [string, string][] = [...ANIMAL_FIELDS, ["birth_date", "تاريخ الميلاد"], ["owner", "المربي"]];
export const PUBLIC_VAX_FIELDS: [string, string][] = [["given_date", "أُعطي"], ["next_due", "الجرعة القادمة"], ["manufacturer", "الشركة"], ["batch", "التشغيلة"], ["vet_name", "الطبيب"], ["status", "حالة اللقاح"]];

const DEFAULT_PUBLIC: PublicPageDesign = {
  primary: "", bg: "", card: "", scale: 1, photo_h: 320, note: "", show_owner_phone: false, hidden_fields: [], labels: {},
  sections: (Object.keys(PUBLIC_SECTIONS) as PublicSectionKey[]).map((key) => ({ key, label: "", show: true })),
};
export function publicOf(d?: VaccineCardDesign | null): PublicPageDesign {
  const p = { ...DEFAULT_PUBLIC, ...(d?.public ?? {}) };
  return p.sections.length ? p : { ...p, sections: DEFAULT_PUBLIC.sections };
}

/** Black or white, whichever is readable on the colour. */
export function inkOn(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? "#16203A" : "#FFFFFF";
}
