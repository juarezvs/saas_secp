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
      className="inline-flex w-12 shrink-0 flex-col overflow-hidden rounded-lg border border-white/80 bg-white text-center font-bold text-slate-900 shadow-sm"
    >
      <span className={"text-[10px] leading-4 " + header[theme]}>
        {theme === "natal" ? "DEZ" : theme === "ano-novo" ? "DEZ/JAN" : "JAN"}
      </span>
      <span className="grid h-7 place-items-center text-xl leading-none">
        {theme === "recesso" ? (
          <CalendarCheck className="size-5 text-blue-900" />
        ) : theme === "natal" ? (
          "25"
        ) : (
          "01"
        )}
      </span>
    </span>
  );
}
