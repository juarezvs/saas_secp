"use client";

import { Badge } from "@/components/ui/badge";
import { useSeasonalTheme } from "@/hooks/use-seasonal-theme";
import { greetings } from "@/lib/seasonal-theme";
import { SeasonalCalendarBadge } from "./SeasonalCalendarBadge";
import { Lights, Stars, Wreath } from "./SeasonalArt";
import { SeasonalSnow } from "./SeasonalSnow";

const backgrounds = {
  natal: "from-[#500f26]/90 via-[#101b2c]/80 to-[#044936]/90",
  "ano-novo": "from-[#091739]/90 via-[#102652]/85 to-[#534124]/80",
  recesso: "from-[#08224b]/90 via-[#0c3459]/85 to-[#3d6a83]/80",
};

export function SeasonalLoginOverlay() {
  const theme = useSeasonalTheme();
  if (!theme) return null;
  return (
    <div data-seasonal={theme} className="pointer-events-none absolute inset-0">
      <div
        aria-hidden="true"
        className={"absolute inset-0 bg-linear-to-br " + backgrounds[theme]}
      />
      <div
        aria-hidden="true"
        className={
          "absolute inset-x-0 top-28 bottom-0 " +
          (theme === "recesso" ? "opacity-30" : "opacity-70")
        }
      >
        <SeasonalSnow />
      </div>
      {theme === "natal" && <Lights />}
      {theme === "ano-novo" && <Stars />}
      <div className="absolute right-10 top-10 left-48 flex items-center justify-end gap-2 xl:gap-3 xl:right-12 xl:top-12">
        {theme === "natal" && (
          <Wreath className="size-10 shrink-0 xl:size-16" />
        )}
        <Badge className="rounded-full border border-amber-200/40 bg-slate-950/65 min-w-0 px-2.5 py-2 text-center text-xs text-white xl:px-3.5 xl:text-sm">
          {theme === "recesso"
            ? greetings.recesso
            : greetings[theme] + " • Recesso forense"}
        </Badge>
        <SeasonalCalendarBadge theme={theme} />
      </div>
    </div>
  );
}
