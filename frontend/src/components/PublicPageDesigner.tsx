// Settings → كارت اللقاح → صفحة الباركود: sections, fields, colours and wording of the page behind the QR.
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ColorField, FieldList, MoveButtons, RangeField, moved } from "@/components/DesignFields";
import { PublicAnimalView } from "@/components/PublicAnimalView";
import type { CardData } from "@/components/VaccineCard";
import { PUBLIC_FIELDS, PUBLIC_SECTIONS, PUBLIC_VAX_FIELDS, publicOf } from "@/lib/publicPage";
import type { PublicAnimal, PublicPageDesign, PublicSection, VaccineCardDesign } from "@/lib/types";

const DETAILS = { clinic: "اسم العيادة نفسه", photo: "", info: "", upcoming: "", vaccines: "", note: "", print: "" } as const;

export function PublicPageEditor({ design, onChange }: { design: VaccineCardDesign; onChange: (p: PublicPageDesign | null) => void }) {
  const D = publicOf(design);
  const set = (p: Partial<PublicPageDesign>) => onChange({ ...D, ...p });
  const setSection = (i: number, p: Partial<PublicSection>) => set({ sections: D.sections.map((s, k) => (k === i ? { ...s, ...p } : s)) });
  return (
    <>
      <div className="grid gap-3 rounded-lg border p-3">
        <p className="text-xs font-semibold text-muted-foreground">الألوان والأحجام</p>
        <ColorField label="اللون الرئيسي" value={D.primary} auto="#2149d8" onChange={(primary) => set({ primary })} testid="public-color-primary" />
        <ColorField label="خلفية الصفحة" value={D.bg} auto="#f3f5fa" onChange={(bg) => set({ bg })} testid="public-color-bg" />
        <ColorField label="خلفية المربعات" value={D.card} auto="#ffffff" onChange={(card) => set({ card })} testid="public-color-card" />
        <RangeField label={`حجم الخط والعناصر (${Math.round(D.scale * 100)}%)`} min={0.8} max={1.4} step={0.05} value={D.scale} onChange={(scale) => set({ scale })} testid="public-scale" />
        <RangeField label={`ارتفاع الصورة (${D.photo_h})`} min={120} max={520} step={10} value={D.photo_h} onChange={(photo_h) => set({ photo_h })} testid="public-photo-h" />
      </div>
      <div className="grid gap-2 rounded-lg border p-3">
        <p className="text-xs font-semibold text-muted-foreground">الأقسام: الإظهار والعنوان والترتيب</p>
        {D.sections.map((s, i) => (
          <div key={s.key} className="flex items-center gap-1.5" data-testid={`public-section-row-${s.key}`}>
            <Checkbox checked={s.show} onCheckedChange={(c: boolean) => setSection(i, { show: c })} aria-label={`إظهار ${PUBLIC_SECTIONS[s.key]}`} data-testid={`public-section-show-${s.key}`} />
            {s.key === "photo" || s.key === "info" || s.key === "note" ? <span className="flex-1 px-1">{PUBLIC_SECTIONS[s.key]}</span>
              : <Input className="h-8" maxLength={60} value={s.label} placeholder={DETAILS[s.key] || PUBLIC_SECTIONS[s.key]} onChange={(e) => setSection(i, { label: e.target.value })} aria-label={`عنوان ${PUBLIC_SECTIONS[s.key]}`} data-testid={`public-section-label-${s.key}`} />}
            <MoveButtons index={i} count={D.sections.length} onMove={(by) => set({ sections: moved(D.sections, i, by) })} />
          </div>
        ))}
        <Label className="mt-1 grid gap-1 text-xs">نص من العيادة (يظهر إذا كتبته)<Textarea maxLength={500} value={D.note} onChange={(e) => set({ note: e.target.value })} data-testid="public-note-input" /></Label>
      </div>
      <div className="grid gap-2 rounded-lg border p-3">
        <p className="text-xs font-semibold text-muted-foreground">معلومات الحيوان: الإظهار والاسم</p>
        <FieldList fields={PUBLIC_FIELDS} hidden={D.hidden_fields} labels={D.labels} onHidden={(hidden_fields) => set({ hidden_fields })} onLabels={(labels) => set({ labels })} testid="public-field" />
        <label className="flex items-start gap-2 border-t pt-2"><Checkbox className="mt-0.5" checked={D.show_owner_phone} onCheckedChange={(c: boolean) => set({ show_owner_phone: c })} data-testid="public-owner-phone-toggle" />
          <span>إظهار هاتف المربي<span className="block text-[11px] text-muted-foreground">سيراه كل من يمسح الباركود. فعّله فقط بموافقة المربين.</span></span></label>
      </div>
      <div className="grid gap-2 rounded-lg border p-3">
        <p className="text-xs font-semibold text-muted-foreground">تفاصيل اللقاح: الإظهار والاسم</p>
        <FieldList fields={PUBLIC_VAX_FIELDS} hidden={D.hidden_fields} labels={D.labels} onHidden={(hidden_fields) => set({ hidden_fields })} onLabels={(labels) => set({ labels })} testid="public-vax" />
      </div>
      <Button variant="ghost" size="sm" onClick={() => onChange(null)} data-testid="public-reset"><RotateCcw className="size-4" />إعادة صفحة الباركود إلى الافتراضي</Button>
    </>
  );
}

export function PublicPagePreview({ design, sample }: { design: VaccineCardDesign; sample: CardData }) {
  const s = (v: unknown) => (v === undefined || v === null ? "" : String(v));
  const p: PublicAnimal = {
    clinic: { name: sample.clinic.name, logo: sample.clinic.logo ?? "", phone: sample.clinic.phone ?? "", address: sample.clinic.address ?? "", vaccine_card: design },
    animal: Object.fromEntries(["id", "name", "code", "species", "breed", "sex", "birth_date", "estimated_age", "color", "weight", "microchip", "photo"].map((k) => [k, s(sample.animal[k])])) as unknown as PublicAnimal["animal"],
    owner_name: sample.ownerName, owner_phone: sample.ownerPhone, follow_ups: [],
    vaccines: [...sample.vaccines].sort((x, y) => y.given_date.localeCompare(x.given_date)).map((v) => ({ vaccine_name: s(v.vaccine_name), manufacturer: s(v.manufacturer), batch: s(v.batch), dose: "", given_date: s(v.given_date), next_due: s(v.next_due), vet_name: s(v.vet_name) })),
  };
  return (
    <div className="mx-auto h-[780px] max-w-[390px] overflow-y-auto rounded-[2rem] border-8 border-slate-800 bg-background" data-testid="public-preview">
      <PublicAnimalView p={p} size="a4" onSize={() => undefined} />
    </div>
  );
}
