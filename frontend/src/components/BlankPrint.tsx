// Printing with no animal's data: only empty fields, filled in by hand afterwards.
import { BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RangeField } from "@/components/DesignFields";
import { BLANK_ROWS, type CardSize } from "@/components/VaccineCard";

/** Opens the clinic's vaccine booklet, in its saved design, with every field empty. */
export function BlankBookletButton() {
  return <Button variant="outline" onClick={() => window.open("/print/luxe/blank", "_blank")} data-testid="blank-booklet"><BookOpen className="size-4" />طباعة دفتر لقاحات فارغ</Button>;
}

export function BlankRowsField({ size, value, onChange }: { size: CardSize; value: number; onChange: (n: number) => void }) {
  return <RangeField label={`عدد الأسطر (${value})`} min={1} max={BLANK_ROWS[size].max} step={1} value={value} onChange={onChange} testid="blank-rows" />;
}
