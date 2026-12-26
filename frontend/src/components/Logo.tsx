import { cn } from "@/lib/utils";

/** The VetCare Pro brand mark (public/logo.svg): yellow tile, black gear carrying a cat paw with its claws out. Raise ?v= here, in index.html and in the manifest when the icon changes, or browsers keep the old one. */
export function Logo({ className, alt = "" }: { className?: string; alt?: string }) {
  return <img src="/logo.svg?v=2" alt={alt} draggable={false} className={cn("size-10 shrink-0 select-none", className)} />;
}
