import { cn } from "@/lib/utils";

/** The VetCare Pro brand mark (public/logo.svg): yellow tile, navy paw with a medical cross. */
export function Logo({ className, alt = "" }: { className?: string; alt?: string }) {
  return <img src="/logo.svg" alt={alt} draggable={false} className={cn("size-10 shrink-0 select-none", className)} />;
}
