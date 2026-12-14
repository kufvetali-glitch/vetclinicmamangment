import { useState } from "react";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { waLink } from "@/lib/format";
import { useSession } from "@/lib/session";
import type { Rec } from "@/lib/types";

export type Template = "vaccine" | "follow_up" | "invoice" | "general";
const LABEL: Record<Template, string> = { vaccine: "تذكير بموعد لقاح", follow_up: "تذكير بموعد مراجعة", invoice: "تذكير بفاتورة مستحقة", general: "رسالة عامة" };

function textFor(t: Template, owner: Rec, clinic: string, animal?: Rec, detail?: string) {
  const hi = `مرحباً ${owner.full_name}،`;
  const sig = `\n${clinic}`;
  switch (t) {
    case "vaccine": return `${hi}\nنذكّركم بموعد لقاح ${detail ?? ""} للحيوان "${animal?.name ?? ""}". يرجى مراجعة العيادة في الموعد المحدد.${sig}`;
    case "follow_up": return `${hi}\nنذكّركم بموعد المراجعة للحيوان "${animal?.name ?? ""}" ${detail ?? ""}.${sig}`;
    case "invoice": return `${hi}\nنود تذكيركم بوجود مبلغ مستحق ${detail ?? ""}. شكراً لتعاملكم معنا.${sig}`;
    default: return `${hi}\n${sig}`;
  }
}

export function CommDialog({ open, onOpenChange, owner, animal, template = "general", detail }: { open: boolean; onOpenChange: (o: boolean) => void; owner: Rec | undefined; animal?: Rec; template?: Template; detail?: string }) {
  const { me } = useSession();
  const [t, setT] = useState<Template>(template);
  const [text, setText] = useState("");
  const [shownFor, setShownFor] = useState<string>("");
  const key = `${open}|${owner?.id}|${template}|${detail}`;
  if (owner && key !== shownFor) { setShownFor(key); setT(template); setText(textFor(template, owner, me.clinic!.name, animal, detail)); }
  if (!owner) return null;
  return (
    <Dialog open={open} onOpenChange={(o: boolean) => onOpenChange(o)}>
      <DialogContent data-testid="comm-dialog">
        <DialogHeader><DialogTitle>التواصل مع {owner.full_name}</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label className="text-xs">القالب</Label>
            <select className="field" value={t} data-testid="comm-template-select"
              onChange={(e) => { const nt = e.target.value as Template; setT(nt); setText(textFor(nt, owner, me.clinic!.name, animal, detail)); }}>
              {Object.entries(LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <Textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} data-testid="comm-message-text" />
          <div className="flex flex-wrap gap-2">
            <Button render={<a href={waLink(owner.phone, text)} target="_blank" rel="noreferrer" />} className="bg-emerald-600 hover:bg-emerald-700" disabled={!owner.phone} data-testid="comm-whatsapp-button"><MessageCircle className="size-4" />واتساب</Button>
            <Button variant="outline" render={<a href={`mailto:${owner.email ?? ""}?subject=${encodeURIComponent(me.clinic!.name)}&body=${encodeURIComponent(text)}`} />} disabled={!owner.email} data-testid="comm-email-button"><Mail className="size-4" />بريد إلكتروني</Button>
            <Button variant="outline" render={<a href={`tel:${owner.phone}`} />} disabled={!owner.phone} data-testid="comm-call-button"><Phone className="size-4" />اتصال</Button>
          </div>
          <p className="text-xs text-muted-foreground">تفتح الأزرار تطبيق واتساب / البريد / الهاتف على جهازك مع نص الرسالة جاهزاً للإرسال.</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
