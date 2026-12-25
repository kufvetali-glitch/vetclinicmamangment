// Public page behind every printed QR and the owner's WhatsApp link — no login; the token is the only key.
// Strangers can scan the QR: the server leaves out the owner's address always, and the phone unless the clinic turned it on.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileText, PawPrint } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PublicAnimalView } from "@/components/PublicAnimalView";
import { CARD_SIZES, PageSize, PrintableCard, designOf, type CardSize } from "@/components/VaccineCard";
import { ApiError, apiGet } from "@/lib/api";
import { cachedMe } from "@/lib/session";
import { publicOf } from "@/lib/publicPage";
import type { PublicAnimal } from "@/lib/types";

export default function PublicAnimalPage({ token }: { token: string }) {
  const q = useQuery({ queryKey: ["public-animal", token], queryFn: () => apiGet<PublicAnimal>(`/public/animal/${token}`), retry: false });
  const [size, setSize] = useState<CardSize>("a4");
  const p = q.data;
  if (q.isLoading) return <div className="grid min-h-dvh place-items-center text-muted-foreground">جارٍ التحميل…</div>;
  if (!p) {
    const gone = q.error instanceof ApiError && q.error.status === 404;
    return (
      <div className="grid min-h-dvh place-items-center p-4"><div className="rounded-2xl border bg-card p-6 text-center" data-testid="public-animal-invalid">
        <PawPrint className="mx-auto mb-2 size-8 text-muted-foreground" />
        <p className="font-semibold">{gone ? "الرابط غير صالح أو أُلغي" : "تعذر فتح الصفحة"}</p>
        <p className="text-sm text-muted-foreground">{gone ? "تواصل مع العيادة للحصول على رابط جديد." : "تحقق من الاتصال بالإنترنت ثم أعد المحاولة."}</p>
        {!gone && <Button className="mt-4" onClick={() => q.refetch()}>إعادة المحاولة</Button>}
      </div></div>
    );
  }
  const S = CARD_SIZES[size];
  const data = { clinic: p.clinic, animal: p.animal as unknown as Record<string, unknown>, ownerName: p.owner_name, ownerPhone: p.owner_phone, vaccines: p.vaccines, qrUrl: window.location.href };
  // staff who scan the QR on a signed-in device still reach the medical file; the file itself requires the account
  const staff = cachedMe() && <Button variant="outline" className="justify-self-start bg-card text-card-foreground" onClick={() => window.location.assign(`/animals/${p.animal.id}`)} data-testid="public-staff-file"><FileText className="size-4" />الملف الطبي (للعيادة)</Button>;
  return (
    <>
      <PageSize w={S.w} h={S.h} />
      <style>{`html, body { background: ${publicOf(p.clinic.vaccine_card).bg || "var(--background)"}; }`}</style>
      <PublicAnimalView p={p} size={size} onSize={setSize} extra={staff} />
      <div className="hidden print:block"><PrintableCard print design={designOf(p.clinic.vaccine_card)} size={size} data={data} testid="public-card-print" /></div>
    </>
  );
}
