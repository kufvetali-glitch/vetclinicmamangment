// The one-page card's and the ID's parts: what each is called, where its wording is kept, and its controls.
import { PartTabs, StyleFields } from "@/components/PartFields";
import { AutoRange, RangeField } from "@/components/DesignFields";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ANIMAL_FIELDS, OTHER_FIELDS, VAX_COLS, autoColors, type BlockKey, type CardData, type LayoutKey } from "@/components/VaccineCard";
import { cn } from "@/lib/utils";
import type { CardBlock, CardTheme, PartStyle, VaccineCardDesign } from "@/lib/types";

type Face = "label" | "value";
const FIELD = Object.fromEntries([...ANIMAL_FIELDS, ...OTHER_FIELDS]);
const COL: Record<string, string> = { vaccine_name: "اللقاح", ...Object.fromEntries(VAX_COLS) };
const PLAIN: Record<string, string> = { logo: "شعار العيادة", clinic: "اسم العيادة", line: "سطر العنوان والهاتف", owner: "المربي", phone: "هاتف المربي", next: "الجرعة القادمة", foot: "نص التذييل", sign: "توقيع الطبيب" };
const split = (part: string): [string, Face | null] => { const m = /^(.*):(label|value)$/.exec(part); return m ? [m[1], m[2] as Face] : [part, null]; };
export const cardPartName = (part: string) => { const [b] = split(part); return b.startsWith("f:") ? FIELD[b.slice(2)] : b.startsWith("c:") ? `خانة ${COL[b.slice(2)]}` : PLAIN[b] ?? ""; };

/** The parts of one element on this page, printed or left out. */
function partsOf(k: BlockKey, size: LayoutKey): string[] {
  const front = size === "idfront", id = front || size === "idback";
  switch (k) {
    case "header": return ["logo", "clinic", "line"];
    case "animal": return ["f:name:value", ...ANIMAL_FIELDS.filter(([f]) => !front || (f !== "code" && f !== "microchip")).map(([f]) => `f:${f}:value`)];
    case "owner": return ["owner:value", "phone:value"];
    case "vaccines": return Object.keys(COL).map((c) => `c:${c}:label`);
    case "next": return ["next:label"];
    case "footer": return front ? ["f:code:value", "f:microchip:value"] : id ? ["foot"] : ["foot", "sign"];
    default: return [];
  }
}

interface Props { look: VaccineCardDesign; size: LayoutKey; setLook: (p: CardTheme) => void; onPart: (part: string) => void }
/** What decides whether a part is printed: the key in the hidden fields. */
const hideKey = (b: string) => (b === "line" ? "clinic_line" : b === "phone" ? "phone" : b.startsWith("f:") ? b.slice(2) : b.startsWith("c:") && b !== "c:vaccine_name" ? `col_${b.slice(2)}` : "");

/** Buttons for an element's parts, for those too small to press in the preview. */
export function CardPartList({ block, look, size, setLook, onPart }: Props & { block: BlockKey }) {
  const parts = partsOf(block, size);
  if (!parts.length) return null;
  return (
    <div className="grid gap-1" data-testid="card-parts">
      <p className="text-xs font-semibold text-muted-foreground">اضغط على خانة لتغيير اسمها ولونها وحجمها</p>
      {parts.map((p) => {
        const b = split(p)[0], h = hideKey(b), shown = b === "logo" ? look.show_logo : !h || !look.hidden_fields.includes(h);
        return (
          <div key={p} className="flex items-center gap-2 rounded-md px-1 py-0.5 hover:bg-muted">
            <Checkbox checked={shown} disabled={!h && b !== "logo"} aria-label="إظهار" data-testid={`card-part-show-${b}`}
              onCheckedChange={(c: boolean) => setLook(b === "logo" ? { show_logo: c } : { hidden_fields: c ? look.hidden_fields.filter((x) => x !== h) : [...look.hidden_fields, h] })} />
            <button type="button" className={cn("min-w-0 flex-1 truncate py-1 text-start", !shown && "text-muted-foreground line-through")} onClick={() => onPart(p)} data-testid={`card-part-${b}`}>{cardPartName(p)}</button>
          </div>);
      })}
    </div>
  );
}

export function CardPartEditor({ part, block, L, look, design, size, data, setLook, setDesign, edit, onPart }: Props & {
  part: string; block: BlockKey; L: Record<BlockKey, CardBlock>; design: VaccineCardDesign; data: CardData; setDesign: (p: Partial<VaccineCardDesign>) => void; edit: (p: Partial<CardBlock>) => void;
}) {
  const [b, face] = split(part), parts = look.parts ?? {}, auto = autoColors(look, size), C = look.colors ?? {};
  const setStyle = (keys: string[], s: PartStyle) => setLook({ parts: { ...parts, ...Object.fromEntries(keys.map((k) => [k, s])) } });
  const h = hideKey(b), shown = b === "logo" ? look.show_logo : !h || !look.hidden_fields.includes(h);
  const labelKey = b.startsWith("f:") ? b.slice(2) : b === "c:vaccine_name" ? "vaccine_name" : b.startsWith("c:") ? `col_${b.slice(2)}` : b === "phone" || b === "sign" ? b : "";
  // wording kept with the element on this page, or with the card's field names
  const word: { label: string; value: string; usual: string; max: number; set: (v: string) => void } | null =
    labelKey ? { label: "اسم الخانة", value: look.labels[labelKey] ?? "", usual: b === "f:name" ? "بلا اسم" : cardPartName(part).replace(/^خانة /, ""), max: 40, set: (v) => { const { [labelKey]: _old, ...rest } = look.labels; void _old; setLook({ labels: v ? { ...rest, [labelKey]: v } : rest }); } }
      : b === "line" ? { label: "النص", value: L.header.text2 ?? "", usual: [data.clinic.address, data.clinic.phone].filter(Boolean).join(" · "), max: 200, set: (text2) => edit({ text2 }) }
        : b === "foot" ? { label: "النص", value: L.footer.text || design.footer, usual: "", max: 200, set: (text) => { edit({ text: "" }); setDesign({ footer: text }); } }
          : b === "logo" ? null : { label: b === "clinic" ? "النص" : "اسم الخانة", value: L[block].text ?? "", usual: b === "clinic" ? data.clinic.name : PLAIN[b], max: 200, set: (text) => edit({ text }) };
  const usualColor = b.startsWith("c:") ? (face === "label" ? C.head_text || auto.head_text : C.row_text || auto.row_text) : b === "clinic" || b === "line" ? C.header_text || auto.header_text
    : face === "label" ? C.label || auto.label : b === "f:name" ? C.name || auto.name : C.text || auto.text;
  const group = b.startsWith("c:") ? Object.keys(COL).map((c) => `c:${c}:${face}`) : b.startsWith("f:") && block === "animal" && b !== "f:name" ? ANIMAL_FIELDS.map(([f]) => `f:${f}:${face}`) : [];
  return (
    <div className="grid gap-3" data-testid="card-part-editor">
      {(h || b === "logo") && <label className="flex items-center gap-2"><Checkbox checked={shown} onCheckedChange={(c: boolean) => setLook(b === "logo" ? { show_logo: c } : { hidden_fields: c ? look.hidden_fields.filter((x) => x !== h) : [...look.hidden_fields, h] })} data-testid="card-part-show" />إظهار</label>}
      {word && <Label className="grid gap-1 text-xs">{word.label}<Input dir="auto" maxLength={word.max} value={word.value} placeholder={word.usual || "تلقائي"} onChange={(e) => word.set(e.target.value)} data-testid="card-part-text" /></Label>}
      {b === "logo" ? <RangeField label={`حجم الشعار (${Math.round((parts.logo?.fs ?? 1) * 100)}%)`} min={0.3} max={1.4} step={0.05} value={parts.logo?.fs ?? 1} onChange={(fs) => setStyle(["logo"], { fs })} testid="part-fs" /> : <>
        {face && <PartTabs tabs={[["label", b.startsWith("c:") ? "عنوان الخانة" : "شكل الاسم"], ["value", b.startsWith("c:") ? "ما يُكتب فيها" : "شكل المعلومة"]] as const} value={face} onChange={(f) => onPart(`${b}:${f}`)} />}
        {b === "f:name" && face === "label" && !look.labels.name && <p className="text-xs text-muted-foreground">اكتب اسماً للخانة ليظهر قبل اسم الحيوان.</p>}
        <StyleFields key={part} value={parts[part]} onChange={(s) => setStyle([part], s)} color={usualColor} bg={b.startsWith("c:") && face === "label" ? C.head_bg || auto.head_bg : look.bg || "#ffffff"} bold={b === "clinic" || b === "f:name" || (b.startsWith("c:") && face === "label") || ((b === "owner" || b === "next") && face === "value")}
          align={b.startsWith("c:") ? ["يمين", "يسار"] : undefined} all={group.length ? { label: "طبّق هذا الشكل على كل الخانات", apply: () => setLook({ parts: { ...parts, ...Object.fromEntries(group.map((k) => [k, { ...parts[part], w: parts[k]?.w }])) } }) } : undefined} />
        {b.startsWith("c:") && <AutoRange label="عرض الخانة" value={parts[`${b}:label`]?.w} auto={20} min={5} max={80} step={1} show={(n) => `${n}%`} onChange={(w) => setStyle([`${b}:label`], { ...parts[`${b}:label`], w })} testid="card-part-w" />}
      </>}
      {b === "logo" && <p className="text-xs text-muted-foreground">تتغير صورة الشعار من بيانات العيادة.</p>}
    </div>
  );
}
