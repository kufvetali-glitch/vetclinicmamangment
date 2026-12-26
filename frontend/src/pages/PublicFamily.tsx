// Public family vaccine card the owner opens from the WhatsApp link — no login; the token is the only key.
import { printPage } from "@/lib/print";
import { useQuery } from "@tanstack/react-query";
import { PawPrint, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FamilyCard } from "@/components/FamilyCard";
import { designOf } from "@/components/VaccineCard";
import { apiGet } from "@/lib/api";
import { publicUrl } from "@/lib/share";
import type { PublicFamily } from "@/lib/types";

export default function PublicFamilyPage({ token }: { token: string }) {
  const q = useQuery({ queryKey: ["public-family", token], queryFn: () => apiGet<PublicFamily>(`/public/family/${token}`), retry: false });
  if (q.isLoading) return <div className="grid min-h-dvh place-items-center text-muted-foreground">جارٍ التحميل…</div>;
  const p = q.data;
  if (!p) return (
    <div className="grid min-h-dvh place-items-center p-4"><div className="rounded-2xl border bg-card p-6 text-center" data-testid="public-family-invalid">
      <PawPrint className="mx-auto mb-2 size-8 text-muted-foreground" /><p className="font-semibold">الرابط غير صالح أو أُلغي</p><p className="text-sm text-muted-foreground">تواصل مع العيادة للحصول على رابط جديد.</p></div></div>
  );
  const data = {
    clinic: p.clinic, design: designOf(p.clinic.vaccine_card), ownerName: p.owner_name, ownerPhone: p.owner_phone, ownerAddress: p.owner_address,
    animals: p.animals.map((x) => ({ ...x.animal, vaccines: x.vaccines })), // this page shows the owner's phone and address, so its own link never goes into a printed QR
    qrUrl: (a: { id: string }) => { const t = p.animals.find((x) => x.animal.id === a.id)?.token; return t ? publicUrl(t) : ""; },
  };
  return (
    <div className="min-h-dvh bg-muted/60 p-3 sm:p-6 print:bg-white print:p-0" data-testid="public-family-page">
      <div className="mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-2 print:hidden">
        <div><p className="font-heading text-lg font-semibold" data-testid="public-family-clinic">{p.clinic.name}</p><p className="text-sm text-muted-foreground">الكارت العائلي لـ {p.owner_name} — {p.animals.length} حيوان</p></div>
        <Button onClick={() => printPage()} data-testid="public-family-print"><Printer className="size-4" />طباعة / حفظ PDF</Button>
      </div>
      <style>{`@media print { .family-fit { zoom: 1 !important; } }`}</style>
      <div className="print:overflow-visible"><div className="family-fit mx-auto w-fit shadow-lg print:shadow-none" style={{ zoom: Math.min(1, (window.innerWidth - 24) / 794) }}><FamilyCard data={data} /></div></div>
    </div>
  );
}
