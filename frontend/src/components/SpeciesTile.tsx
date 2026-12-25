import { Bird, Cat, Dog, PawPrint, Rabbit } from "lucide-react";
import { cn } from "@/lib/utils";
import { SPECIES } from "@/lib/format";
import type { Rec } from "@/lib/types";

const ICONS = { cat: Cat, dog: Dog, rabbit: Rabbit, bird: Bird, pigeon: Bird, poultry: Bird };

/** The animal's photo, or a solid tile with its species icon. */
export function SpeciesTile({ animal, className }: { animal?: Rec; className?: string }) {
  if (animal?.photo) return <img src={animal.photo} alt="" className={cn("size-11 shrink-0 rounded-xl object-cover", className)} />;
  const Icon = ICONS[animal?.species as keyof typeof ICONS] ?? PawPrint;
  return <span title={SPECIES[animal?.species ?? ""]} className={cn("grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground [&_svg]:size-1/2", className)}><Icon /></span>;
}
