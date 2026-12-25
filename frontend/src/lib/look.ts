// The clinic-wide look: one colour, one name and one visibility per main menu, set by a manager
// (/manager) and stored on the clinic. Everything on a screen takes the colour of its menu.
import {
  BarChart3, Bell, House, LayoutGrid, Package, PawPrint, Pill, PillBottle, Receipt, RefreshCw, Search, Settings,
  ShieldCheck, ShieldUser, Stethoscope, Syringe, UserCog, Users, Wallet, type LucideIcon,
} from "lucide-react";
import { useSession } from "./session";
import type { ClinicLook, Perm, Section } from "./types";

export interface MenuItem { id: string; to: string; label: string; icon: LucideIcon; perm?: Perm; feature?: string; platform?: boolean }

export const SECTIONS: (MenuItem & { section: Section; color: string; hideable?: boolean })[] = [
  { section: "home", id: "dashboard", to: "/", label: "الرئيسية", icon: House, color: "#2149D8" },
  { section: "animals", id: "animals", to: "/animals", label: "الحيوانات", icon: PawPrint, color: "#B4480F", hideable: true },
  { section: "visits", id: "visits", to: "/visits", label: "الزيارات", icon: Stethoscope, color: "#6D3FC4", hideable: true },
  { section: "vax", id: "vaccinations", to: "/vaccinations", label: "اللقاحات", icon: Syringe, color: "#2F6B1E", hideable: true },
  { section: "bills", id: "invoices", to: "/invoices", label: "الفواتير", icon: Receipt, color: "#A3265E", hideable: true, perm: "invoices", feature: "invoices" },
  { section: "more", id: "more", to: "/more", label: "المزيد", icon: LayoutGrid, color: "#3D4860" },
  { section: "admin", id: "manager", to: "/manager", label: "المدير", icon: ShieldUser, color: "#7A4B1E" },
];

/** Every other screen, reached from «المزيد». */
export const MORE_ITEMS: MenuItem[] = [
  { id: "owners", to: "/owners", label: "المربون", icon: Users },
  { id: "prescriptions", to: "/prescriptions", label: "العلاجات والوصفات", icon: Pill },
  { id: "finance", to: "/finance", label: "المالية والمصروفات", icon: Wallet, perm: "invoices", feature: "finance" },
  { id: "inventory", to: "/inventory", label: "المخزون", icon: Package, feature: "inventory" },
  { id: "medicines", to: "/medicines", label: "الأدوية والصلاحية", icon: PillBottle, feature: "inventory" },
  { id: "search", to: "/search", label: "البحث المتقدم", icon: Search },
  { id: "reports", to: "/reports", label: "التقارير", icon: BarChart3, perm: "reports", feature: "reports" },
  { id: "notifications", to: "/notifications", label: "الإشعارات", icon: Bell },
  { id: "staff", to: "/staff", label: "الموظفون والصلاحيات", icon: UserCog, perm: "staff", feature: "staff" },
  { id: "sync", to: "/sync", label: "مركز المزامنة", icon: RefreshCw },
  { id: "settings", to: "/settings", label: "الإعدادات", icon: Settings },
  { id: "admin", to: "/admin", label: "لوحة الأدمن", icon: ShieldCheck, platform: true },
];

/** The colours a manager picks from. White text is readable on each of them. */
export const SWATCHES: Record<string, string> = {
  "#2149D8": "أزرق", "#6D3FC4": "بنفسجي", "#A3265E": "عنابي", "#B42318": "أحمر",
  "#B4480F": "برتقالي", "#2F6B1E": "أخضر", "#7A4B1E": "بني", "#3D4860": "رمادي",
};

export const HOME_BLOCKS: Record<keyof ClinicLook["blocks"], string> = {
  quick: "الأزرار السريعة", flow: "مرضى اليوم", todo: "يحتاج انتباهك", stats: "الإحصاءات والقوائم الأخيرة",
};

const PATHS: [RegExp, Section][] = [
  [/^\/$/, "home"], [/^\/(animals|owners)\b/, "animals"], [/^\/visits\b/, "visits"], [/^\/vaccinations\b/, "vax"],
  [/^\/invoices\b/, "bills"], [/^\/manager\b/, "admin"],
];
export const sectionOf = (path: string): Section => PATHS.find(([re]) => re.test(path))?.[1] ?? "more";
export const sectionColor = (look: ClinicLook | null | undefined, s: Section) => look?.colors?.[s] ?? SECTIONS.find((x) => x.section === s)!.color;

/** Colours the current screen; in dark mode the colour is lightened so text in it stays readable. */
export function applySectionColor(color: string, dark: boolean) {
  const r = document.documentElement.style;
  const main = dark ? `color-mix(in srgb, ${color} 45%, white)` : color;
  for (const v of ["--primary", "--ring", "--chart-1"]) r.setProperty(v, main);
}

export function useLook() {
  const { me, can, has } = useSession();
  const look = me.clinic?.look;
  const manager = me.member?.role === "owner" || me.member?.role === "admin";
  const allowed = (i: MenuItem) => (!i.perm || can(i.perm)) && (!i.feature || has(i.feature)) && (!i.platform || me.platform_admin);
  const name = (s: Section, fallback?: string) => look?.names?.[s] ?? fallback ?? SECTIONS.find((x) => x.section === s)!.label;
  const sections = SECTIONS.filter((i) => allowed(i) && !look?.hidden?.includes(i.section as never) && (i.section !== "admin" || manager))
    .map((i) => ({ ...i, label: name(i.section), color: sectionColor(look, i.section) }));
  return {
    look, manager, sections, name,
    color: (s: Section) => sectionColor(look, s),
    shows: (s: Section) => sections.some((i) => i.section === s),
    block: (b: keyof ClinicLook["blocks"]) => look?.blocks?.[b] !== false,
    more: MORE_ITEMS.filter(allowed),
  };
}
