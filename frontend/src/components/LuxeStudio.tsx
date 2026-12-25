// The booklet's designer on a page of its own: the page as large as the screen allows, with the same controls beside it.
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Minus, Plus, SlidersHorizontal } from "lucide-react";
import { luxeViews, type LuxeView } from "@/components/LuxeDesigner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { LuxeDesign } from "@/lib/types";

export function LuxeStudio({ design, view, onView, dirty, onClose, save, panel, preview }: {
  design?: LuxeDesign | null; view: LuxeView; onView: (v: LuxeView) => void; dirty: boolean; onClose: () => void; save: ReactNode; panel: ReactNode; preview: (zoom: number) => ReactNode;
}) {
  const [zoom, setZoom] = useState(1);
  const [tools, setTools] = useState(true);
  const step = (by: number) => setZoom((z) => Math.min(4, Math.max(0.5, Math.round((z + by) * 4) / 4)));
  // the settings page behind must not scroll with it
  useEffect(() => { const old = document.body.style.overflow; document.body.style.overflow = "hidden"; return () => { document.body.style.overflow = old; }; }, []);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="تصميم دفتر اللقاحات" className="fixed inset-0 z-50 flex flex-col bg-background text-sm" data-testid="luxe-studio">
      <header className="flex shrink-0 flex-wrap items-center gap-1.5 border-b bg-card px-2 py-2 sm:px-4">
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="رجوع" data-testid="luxe-studio-close"><ArrowRight className="size-5" /></Button>
        <h2 className="min-w-0 flex-1 truncate font-semibold"><span className="hidden sm:inline">تصميم </span>الدفتر{dirty && <span className="hidden sm:block text-[11px] font-normal text-amber-700" data-testid="card-design-unsaved">تعديلات غير محفوظة</span>}</h2>
        <div className="flex items-center rounded-lg border">
          <Button variant="ghost" size="icon-sm" onClick={() => step(-0.25)} disabled={zoom <= 0.5} aria-label="تصغير" data-testid="luxe-zoom-out"><Minus className="size-4" /></Button>
          <button type="button" className="tnum w-11 text-center text-xs" onClick={() => setZoom(1)} title="إظهار الصفحة كاملة" data-testid="luxe-zoom">{Math.round(zoom * 100)}%</button>
          <Button variant="ghost" size="icon-sm" onClick={() => step(0.25)} disabled={zoom >= 4} aria-label="تكبير" data-testid="luxe-zoom-in"><Plus className="size-4" /></Button>
        </div>
        <Button variant={tools ? "secondary" : "outline"} size="icon" onClick={() => setTools(!tools)} aria-pressed={tools} aria-label="الأدوات" title="إظهار الأدوات أو إخفاؤها" data-testid="luxe-tools"><SlidersHorizontal className="size-4" /></Button>
        {save}
      </header>
      <div className="flex min-h-0 flex-1 flex-col-reverse lg:flex-row">
        {tools && <aside className="grid h-[46%] shrink-0 content-start gap-4 overflow-y-auto border-t bg-card p-3 lg:h-auto lg:w-[360px] lg:border-e lg:border-t-0">{panel}</aside>}
        <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-muted/60">
          <nav className="flex shrink-0 gap-1.5 overflow-x-auto p-2" aria-label="صفحات الدفتر">{luxeViews(design).map(([k, l]) => (
            <button key={k} type="button" onClick={() => onView(k)} data-testid={`luxe-tab-${k}`}
              className={cn("shrink-0 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs", view === k ? "border-primary bg-primary font-semibold text-primary-foreground" : "bg-card hover:bg-muted")}>{l}</button>
          ))}</nav>
          <div className="min-h-0 flex-1 overflow-auto p-3 sm:p-5" style={{ containerType: "size" }} data-testid="luxe-canvas"><div className="flex min-h-full w-max min-w-full items-center justify-center">{preview(zoom)}</div></div>
        </main>
      </div>
    </div>, document.body);
}
