"use client";

import { useState } from "react";
import { CalendarCheck, CalendarDays, Sparkles, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/utils";
import { useSeasonalTheme } from "@/hooks/use-seasonal-theme";
import { greetings, type SeasonalTheme } from "@/lib/seasonal-theme";
import { Stars, WinterScene, Wreath } from "./SeasonalArt";
import { SeasonalSnow } from "./SeasonalSnow";

const storageKey = "secp_seasonal_banner_dismissed";
const backgrounds = {
  natal:
    "border-emerald-950/20 bg-linear-to-r from-[#440b12] via-[#85121c] to-[#480914] text-white",
  "ano-novo":
    "border-amber-300/40 bg-linear-to-r from-[#081536] via-[#173569] to-[#07152c] text-white",
  recesso:
    "border-sky-300 bg-sky-50/90 bg-linear-to-r from-sky-200 via-sky-50 to-sky-200 text-blue-950 dark:bg-none dark:border-sky-700 dark:bg-slate-900 dark:text-sky-100",
};

function Banner({ theme }: { theme: Exclude<SeasonalTheme, "default"> }) {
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
        "relative isolate flex [&:not(:last-child)]:mb-2 min-h-[68px] items-center gap-3 overflow-hidden rounded-xl border py-2 pr-2 pl-4 sm:gap-5 sm:pl-14 sm:min-h-20 sm:justify-center print:hidden",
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
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-20 hidden overflow-hidden md:block"
      >
        {theme === "natal" ? (
          <>
            <Wreath
              edge
              className="absolute -left-16 -top-12 size-44 rotate-45"
            />
            <Wreath
              edge
              className="absolute -right-16 -bottom-14 size-44 -rotate-45"
            />
          </>
        ) : (
          <>
            <WinterScene
              festive={theme === "ano-novo"}
              className="absolute bottom-0 left-0 w-32 -scale-x-100 [mask-image:linear-gradient(to_right,transparent,black_40%)]"
            />
            <WinterScene
              festive={theme === "ano-novo"}
              className="absolute bottom-0 right-0 w-32 [mask-image:linear-gradient(to_right,transparent,black_40%)]"
            />
            {theme === "ano-novo" && (
              <Stars className="absolute -top-5 left-[9%] w-36" />
            )}
          </>
        )}
      </div>
      {theme === "natal" ? (
        <Wreath className="size-12 shrink-0 sm:size-16" />
      ) : theme === "ano-novo" ? (
        <Sparkles
          aria-hidden="true"
          className="size-8 shrink-0 text-amber-200"
        />
      ) : (
        <CalendarCheck aria-hidden="true" className="size-10 shrink-0" />
      )}
      <div className="flex min-w-0 flex-1 sm:flex-none flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-5">
        <strong
          className={cn(
            "break-words text-lg leading-tight font-bold italic sm:text-3xl",
            theme !== "recesso" && "text-amber-100 [font-family:Georgia,serif]",
          )}
        >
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
        className="size-10 shrink-0 p-0 text-inherit shadow-none hover:bg-current/10 focus-visible:outline-current sm:absolute sm:right-2 md:bg-slate-950/70 md:text-white md:hover:bg-slate-950"
      >
        <X aria-hidden="true" className="size-5" />
      </Button>
    </Card>
  );
}

export function SeasonalDashboardBanner() {
  const theme = useSeasonalTheme();
  return theme !== "default" ? <Banner key={theme} theme={theme} /> : null;
}
