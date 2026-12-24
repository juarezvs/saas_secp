"use client";

import { useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { getManausDay, getSeasonalTheme } from "@/lib/seasonal-theme";

// Atualiza também abas que ficaram abertas durante a troca de período.
function subscribe(update: () => void) {
  let timer: ReturnType<typeof setTimeout>;
  function schedule() {
    clearTimeout(timer);
    const now = new Date();
    // Meia-noite de Manaus corresponde a 04:00 UTC.
    const next = new Date(now);
    next.setUTCHours(4, 0, 0, 0);
    if (next <= now) next.setUTCDate(next.getUTCDate() + 1);
    timer = setTimeout(refresh, next.getTime() - now.getTime() + 100);
  }
  function refresh() {
    update();
    schedule();
  }
  schedule();
  document.addEventListener("visibilitychange", refresh);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", refresh);
  };
}

// A data faz parte do snapshot mesmo quando o tema continua igual.
export function useSeasonalDate(initialDay?: string) {
  const override =
    useSearchParams()?.get("tema") || process.env.NEXT_PUBLIC_SEASONAL_THEME;
  const day = useSyncExternalStore(
    subscribe,
    getManausDay,
    () => initialDay ?? null,
  );
  const theme = day
    ? getSeasonalTheme(new Date(day + "T12:00:00Z"), override)
    : "default";
  return { day, theme };
}

export function useSeasonalTheme() {
  return useSeasonalDate().theme;
}
