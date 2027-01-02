import { ShieldAlert } from "lucide-react";
import { limiteMensal } from "../../application/services/limite-pecunia";

export function AvisoLimiteRecesso({
  aplicado = false,
}: {
  aplicado?: boolean;
}) {
  return (
    <span className="ml-2 inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-amber-100 px-2 py-1 align-middle text-xs font-semibold text-amber-950 dark:bg-amber-950 dark:text-amber-200">
      <ShieldAlert aria-hidden="true" className="size-4 shrink-0" />
      {aplicado ? "Limitada a" : "Limite em pecúnia de"} {limiteMensal / 60}h
    </span>
  );
}
