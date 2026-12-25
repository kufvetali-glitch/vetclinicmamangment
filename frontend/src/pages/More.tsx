import { Link } from "react-router-dom";
import { ChevronLeft, LayoutGrid } from "lucide-react";
import { PageHeader } from "@/components/kit";
import { useLook } from "@/lib/look";

export default function More() {
  const { more, name } = useLook();
  return (
    <div>
      <PageHeader title={name("more")} subtitle="بقية أقسام التطبيق" icon={<LayoutGrid className="size-6" />} />
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="more-list">
        {more.map((i) => (
          <li key={i.id}>
            <Link to={i.to} data-testid={`nav-${i.id}`} className="flex items-center gap-3 rounded-2xl border bg-card p-4 text-lg font-medium transition-colors hover:bg-accent">
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><i.icon className="size-6" /></span>
              <span className="flex-1">{i.label}</span>
              <ChevronLeft className="size-5 text-muted-foreground" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
