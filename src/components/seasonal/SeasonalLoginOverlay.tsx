"use client";

import { CalendarDays } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/components/ui/utils";
import { useSeasonalTheme } from "@/hooks/use-seasonal-theme";
import { greetings } from "@/lib/seasonal-theme";
import { SeasonalCalendarBadge } from "./SeasonalCalendarBadge";
import { Lights, Stars, Wreath, WinterScene } from "./SeasonalArt";
import { SeasonalSnow } from "./SeasonalSnow";

const backgrounds = {
  natal: "from-[#330b15] via-[#7b101d]/95 to-[#480819]",
  "ano-novo": "from-[#030f23] via-[#0d254b]/95 to-[#213d6a]",
  recesso: "from-[#0a2240] via-[#17416c]/95 to-[#417da3]",
};

export function SeasonalLoginOverlay() {
  const theme = useSeasonalTheme();
  if (!theme) return null;
  const christmas = theme === "natal";
  const winter = theme === "recesso";
  return (
    <div
      data-seasonal={theme}
      className="pointer-events-none flex flex-1 items-end"
    >
      <div
        aria-hidden="true"
        className={cn("absolute inset-0 bg-linear-to-br", backgrounds[theme])}
      >
        {christmas && <Lights />}
        {theme === "ano-novo" && (
          <Stars className="absolute top-0 right-0 w-[53%]" />
        )}
        <div
          className={cn(
            "absolute inset-x-0 top-28 bottom-0",
            winter ? "opacity-40" : "opacity-80",
          )}
        >
          <SeasonalSnow />
        </div>
      </div>
      <div className="relative flex min-h-40 w-full items-center gap-4 px-10 py-6 xl:min-h-48 xl:px-12">
        {christmas ? (
          <Wreath className="absolute right-[1%] bottom-[5%] w-[33%] max-w-64 drop-shadow-xl" />
        ) : (
          <WinterScene
            festive={!winter}
            className="absolute bottom-0 right-0 w-[63%] max-w-[30rem] [mask-image:linear-gradient(to_left,black_68%,transparent)]"
          />
        )}
        <Badge
          className={cn(
            "relative min-w-0 max-w-[59%] flex-col gap-1.5 rounded-2xl border px-5 py-3 text-center shadow-lg",
            winter
              ? "border-sky-100 bg-linear-to-b from-sky-50 to-sky-200 text-blue-950"
              : "border-amber-200/80 text-amber-100",
            christmas ? "bg-[#750b17]" : !winter && "bg-[#081c3c]",
          )}
        >
          {winter && (
            <span className="-mt-11">
              <SeasonalCalendarBadge theme={theme} />
            </span>
          )}
          <span className="sr-only">
            {winter
              ? greetings.recesso
              : greetings[theme] + " • Recesso forense"}
          </span>
          <span
            aria-hidden="true"
            className={cn(
              "text-[clamp(1.5rem,2.6vw,2.75rem)] leading-tight font-bold [overflow-wrap:anywhere]",
              !winter && "italic [font-family:Georgia,serif]",
            )}
          >
            {greetings[theme]}
          </span>
          {!winter && (
            <span
              aria-hidden="true"
              className="flex items-center gap-2 rounded-full bg-linear-to-r from-amber-100 to-amber-300 px-3 py-1.5 text-sm font-bold text-amber-950"
            >
              <CalendarDays className="size-4" />
              Recesso forense
            </span>
          )}
        </Badge>
        {!winter && <SeasonalCalendarBadge theme={theme} />}
      </div>
    </div>
  );
}
