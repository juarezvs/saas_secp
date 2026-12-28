import Link from "next/link";
import { ArrowRight, type LucideIcon } from "lucide-react";

type DashboardAtalhoProps = {
  href: string;
  titulo: string;
  descricao?: string;
  icon?: LucideIcon;
};

export function DashboardAtalho({
  href,
  titulo,
  descricao,
  icon: Icon,
}: DashboardAtalhoProps) {
  return (
    <Link
      href={href}
      className="rounded-xl border bg-[var(--card)] p-5 text-[var(--card-foreground)] shadow-sm transition hover:bg-[var(--muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {Icon && (
        <span
          className="mb-4 flex items-center justify-between"
          aria-hidden="true"
        >
          <span className="secp-theme-icon inline-flex size-10 items-center justify-center rounded-lg">
            <Icon className="size-5" />
          </span>
          <ArrowRight className="size-4 text-muted-foreground" />
        </span>
      )}
      <span className="text-sm font-semibold">{titulo}</span>
      {descricao && (
        <span className="mt-2 block text-xs leading-5 text-[var(--muted-foreground)]">
          {descricao}
        </span>
      )}
    </Link>
  );
}
