// A "part" is one piece of an element in the printed designs (a field's name, its value, a column's heading) with a look of its own.
import type { CSSProperties } from "react";
import { fontCss } from "@/lib/fonts";
import type { PartStyle } from "@/lib/types";

/** What a part's own choices change; `usual` is the size it has without them. */
export function partCss(s?: PartStyle | null, usual = "1em"): CSSProperties {
  if (!s) return {};
  const out: CSSProperties = {};
  if (s.color) { out.color = s.color; out.opacity = 1; } // a chosen colour is not faded
  if (s.bg) out.background = s.bg;
  if (s.fs) out.fontSize = `calc(${usual} * ${s.fs})`;
  if (s.bold !== null && s.bold !== undefined) out.fontWeight = s.bold ? 700 : 400;
  if (s.font) out.fontFamily = fontCss(s.font);
  if (s.align) out.textAlign = s.align;
  if (s.lh) out.lineHeight = s.lh;
  if (s.ls) out.letterSpacing = `${s.ls}em`;
  if (s.ws) out.wordSpacing = `${s.ws}em`;
  return out;
}

/** Pixels the pointer moves before a press becomes a drag, so that a tap only selects. */
export const DRAG_START = 5;

/** The selection a press makes: the element, or "element/part" when it lands on one of its parts. */
export function partOf(element: string, target: EventTarget | null): string {
  const part = (target as Element | null)?.closest?.<HTMLElement>("[data-part]")?.dataset.part;
  return part ? `${element}/${part}` : element;
}

/** The smallest part under a point, even beneath something that lies on it. */
export function partAt(root: Element, x: number, y: number): string | undefined {
  const area = (r: DOMRect) => r.width * r.height;
  return [...root.querySelectorAll<HTMLElement>("[data-part]")].map((e) => ({ e, r: e.getBoundingClientRect() }))
    .filter(({ r }) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom).sort((a, b) => area(a.r) - area(b.r))[0]?.e.dataset.part;
}
