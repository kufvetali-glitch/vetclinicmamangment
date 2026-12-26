import type { CardData } from "@/components/VaccineCard";
import type { Clinic, Rec } from "./types";

/** Vaccine-card data for one animal, read from the local (offline) database. */
export function cardData(a: Rec, owners: Rec[], vaccinations: Rec[], clinic: Clinic | null | undefined, qrUrl: string): CardData {
  const o = owners.find((x) => x.id === a.owner_id);
  return {
    clinic: { name: clinic?.name ?? "", logo: clinic?.logo, phone: clinic?.phone, address: [clinic?.governorate, clinic?.district, clinic?.address].filter(Boolean).join(" — ") },
    animal: a,
    ownerName: o?.full_name ?? "",
    ownerPhone: o?.phone ?? "",
    vaccines: vaccinations.filter((v) => v.animal_id === a.id).map((v) => ({ vaccine_name: v.vaccine_name, given_date: v.given_date, next_due: v.next_due, batch: v.batch, manufacturer: v.manufacturer, vet_name: v.vet_name })),
    qrUrl,
  };
}

/** A card with nothing filled in, for writing by hand. */
export function blankCard(clinic: Clinic | null | undefined, rows: number): CardData {
  return { ...cardData({ id: "blank", version: 1 } as Rec, [], [], clinic, ""), blank: "all", rows };
}

/** Example animal shown in the designer when the clinic has no vaccinated animal yet. */
export function sampleCard(clinic: Clinic | null | undefined): CardData {
  const d = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const a: Rec = { id: "sample", version: 1, name: "بوبي (مثال)", code: "A-00001", species: "dog", breed: "جيرمن شيبرد", sex: "male", estimated_age: "سنتان", color: "بني", weight: 28, microchip: "982000123456789" };
  const v = [
    { animal_id: "sample", vaccine_name: "داء الكلب", given_date: d(-200), next_due: d(165), batch: "RB-2291", manufacturer: "Nobivac", vet_name: "د. علي" },
    { animal_id: "sample", vaccine_name: "الثلاثي DHPP", given_date: d(-20), next_due: d(10), batch: "DH-118", manufacturer: "Vanguard", vet_name: "د. علي" },
  ] as unknown as Rec[];
  return { ...cardData(a, [], v, clinic, `${window.location.origin}/p/sample`), ownerName: "أحمد كريم", ownerPhone: "07701234567" };
}
