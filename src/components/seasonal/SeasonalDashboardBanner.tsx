"use client";

import { useState } from "react";
import { CalendarCheck, CalendarDays, Sparkles, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/utils";
import { useSeasonalTheme } from "@/hooks/use-seasonal-theme";
import { greetings, type SeasonalTheme } from "@/lib/seasonal-theme";
import { Wreath } from "./SeasonalArt";
import { SeasonalSnow } from "./SeasonalSnow";

const storageKey = "secp_seasonal_banner_dismissed";
const backgrounds = {
  natal:
    "border-emerald-950/20 bg-linear-to-r from-[#620e27] via-[#34202e] to-[#064c40] text-white",
  "ano-novo":
    "border-amber-300/40 bg-linear-to-r from-[#081536] via-[#173569] to-[#675127] text-white",
  recesso:
    "border-sky-300 bg-sky-50/90 text-blue-950 dark:border-sky-700 dark:bg-slate-900 dark:text-sky-100",
};

function Banner({ theme }: { theme: NonNullable<SeasonalTheme> }) {
  const [hidden, setHidden] = useState(() => {
    try {
      return sessionStorage.getItem(storageKey) === theme;
    } catch {
      return false;
    }
  });
  if (hidden) return null;
  function dismiss() {
    setHidden(true);
    try {
      sessionStorage.setItem(storageKey, theme);
    } catch {
      /* A sessão pode estar sem armazenamento disponível. */
    }
  }
  return (
    <Card
      data-seasonal={theme}
      className={cn(
        "relative isolate flex [&:not(:last-child)]:mb-2 min-h-[68px] items-center gap-3 overflow-hidden rounded-xl border py-2 pr-2 pl-4 sm:gap-5 sm:pl-6 print:hidden",
        backgrounds[theme],
      )}
    >
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-y-0 right-14 left-0 -z-10",
          theme === "recesso" ? "text-sky-500/40" : "text-white/80",
        )}
      >
        <SeasonalSnow />
      </div>
      {theme === "natal" ? (
        <Wreath className="size-11 shrink-0 sm:size-12" />
      ) : theme === "ano-novo" ? (
        <Sparkles
          aria-hidden="true"
          className="size-8 shrink-0 text-amber-200"
        />
      ) : (
        <CalendarCheck aria-hidden="true" className="size-8 shrink-0" />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-5">
        <strong className="text-base leading-tight sm:text-lg">
          {greetings[theme]}
        </strong>
        {theme !== "recesso" && (
          <>
            <span
              aria-hidden="true"
              className="hidden h-6 w-px bg-amber-300/40 sm:block"
            />
            <span className="inline-flex items-center gap-2 text-sm font-medium">
              <CalendarDays
                aria-hidden="true"
                className="size-4 shrink-0 text-amber-200"
              />
              Recesso forense
            </span>
          </>
        )}
      </div>
      <Button
        variant="ghost"
        size="sm"
        aria-label="Ocultar aviso sazonal nesta sessão"
        onClick={dismiss}
        className="size-10 shrink-0 p-0 text-inherit shadow-none hover:bg-current/10 focus-visible:outline-current"
      >
        <X aria-hidden="true" className="size-5" />
      </Button>
    </Card>
  );
}

export function SeasonalDashboardBanner() {
  const theme = useSeasonalTheme();
  return theme ? <Banner key={theme} theme={theme} /> : null;
}
