import { CalendarCheck } from "lucide-react";
import type { SeasonalTheme } from "@/lib/seasonal-theme";

export function SeasonalCalendarBadge({
  theme,
}: {
  theme: NonNullable<SeasonalTheme>;
}) {
  const header = {
    natal: "bg-red-800 text-white",
    "ano-novo": "bg-amber-300 text-slate-950",
    recesso: "bg-blue-800 text-white",
  };
  return (
    <span
      aria-hidden="true"
      className="inline-flex relative w-16 shrink-0 flex-col overflow-hidden rounded-xl border border-white/80 bg-linear-to-b from-white to-amber-50 text-center font-bold text-slate-900 shadow-lg"
    >
      <span className={"text-[11px] tracking-wide leading-6 " + header[theme]}>
        {theme === "natal" ? "DEZ" : theme === "ano-novo" ? "DEZ/JAN" : "JAN"}
      </span>
      <span className="grid h-10 place-items-center text-3xl leading-none">
        {theme === "recesso" ? (
          <CalendarCheck className="size-8 text-blue-900" />
        ) : theme === "natal" ? (
          "25"
        ) : (
          "01"
        )}
      </span>
    </span>
  );
}
