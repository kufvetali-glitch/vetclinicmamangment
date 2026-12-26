// An empty vaccine card in the clinic's own design, to print and fill in by hand.
import { useState } from "react";
import { BookOpen, FileText, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RangeField } from "@/components/DesignFields";
import { BLANK_ROWS, CARD_SIZES, PrintableCard, blankRows, designOf, type CardSize } from "@/components/VaccineCard";
import { blankCard } from "@/lib/card";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";

export function BlankRowsField({ size, value, onChange }: { size: CardSize; value: number; onChange: (n: number) => void }) {
  return <div className="min-w-48 flex-1"><RangeField label={`عدد الأسطر (${value})`} min={1} max={BLANK_ROWS[size].max} step={1} value={value} onChange={onChange} testid="blank-rows" /></div>;
}

export function BlankCardButton({ className }: { className?: string }) {
  const { me } = useSession();
  const [open, setOpen] = useState(false);
  const [size, setSize] = useState<CardSize>("a5");
  const [lines, setLines] = useState(0);
  const rows = blankRows(size, lines);
  return (
    <>
      <Button variant="outline" className={className} onClick={() => setOpen(true)} data-testid="blank-card-open"><FileText className="size-4" />كارت لقاح فارغ</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader><DialogTitle>كارت لقاح فارغ للكتابة باليد</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">{(Object.keys(CARD_SIZES) as CardSize[]).map((k) => (
            <button key={k} type="button" onClick={() => { setSize(k); setLines(0); }} data-testid={`blank-size-${k}`}
              className={cn("rounded-lg border px-2 py-1.5 text-start text-sm transition-colors", size === k ? "border-primary bg-primary font-semibold text-primary-foreground" : "hover:bg-muted")}>
              {CARD_SIZES[k].label}<span className={cn("block text-[11px] font-normal", size === k ? "opacity-85" : "text-muted-foreground")}>{CARD_SIZES[k].hint}</span>
            </button>
          ))}</div>
          <BlankRowsField size={size} value={rows} onChange={setLines} />
          <div className="max-h-[30vh] sm:max-h-[40vh] overflow-auto rounded-xl bg-muted/60 p-3">
            <div className={cn("mx-auto", size !== "card" && "shadow", size === "a6" ? "max-w-[600px]" : size === "card" ? "max-w-[440px]" : "max-w-[340px]")}>
              <PrintableCard design={designOf(me.clinic?.vaccine_card)} size={size} data={blankCard(me.clinic, rows)} testid="blank-preview" />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">بتصميم الكارت المحفوظ في الإعدادات، ومن دون باركود لأنه غير مرتبط بحيوان. حدّد عدد النسخ من نافذة الطباعة.</p>
          <DialogFooter>
            <Button variant="ghost" onClick={() => window.open("/print/luxe/blank", "_blank")} data-testid="blank-booklet"><BookOpen className="size-4" />دفتر لقاحات فارغ</Button>
            <Button onClick={() => window.open(`/print/vaxcard/blank?size=${size}&rows=${rows}`, "_blank")} data-testid="blank-print"><Printer className="size-4" />طباعة</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
