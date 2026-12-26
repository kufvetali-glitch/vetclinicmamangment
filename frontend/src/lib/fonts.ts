// Fonts the clinic can choose for the printed card and ID; bundled, so they print without internet.
import "@fontsource/aref-ruqaa/400.css";
import "@fontsource/aref-ruqaa/700.css";
import "@fontsource/amiri/400.css";
import "@fontsource/amiri/700.css";
import "@fontsource/reem-kufi/400.css";
import "@fontsource/reem-kufi/700.css";

export type CardFont = "" | "plex" | "arial" | "readex" | "ruqaa" | "amiri" | "reem";
export const CARD_FONTS: Record<Exclude<CardFont, "">, { label: string; css: string }> = {
  plex: { label: "بلكس (خط التطبيق)", css: "'IBM Plex Sans Arabic', sans-serif" },
  arial: { label: "أريل", css: "Arial, 'IBM Plex Sans Arabic', sans-serif" },
  readex: { label: "ريدكس حديث", css: "'Readex Pro', 'IBM Plex Sans Arabic', sans-serif" },
  reem: { label: "كوفي حديث", css: "'Reem Kufi', sans-serif" },
  amiri: { label: "نسخ أميري", css: "Amiri, serif" },
  ruqaa: { label: "رقعة فخم", css: "'Aref Ruqaa', serif" },
};
export const fontCss = (f?: string | null) => (f ? CARD_FONTS[f as keyof typeof CARD_FONTS]?.css : undefined);
