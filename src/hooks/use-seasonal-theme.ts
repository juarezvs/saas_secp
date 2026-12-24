"use client";

import { useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { getSeasonalTheme } from "@/lib/seasonal-theme";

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

export function useSeasonalTheme() {
  const override =
    useSearchParams()?.get("tema") || process.env.NEXT_PUBLIC_SEASONAL_THEME;
  return useSyncExternalStore(
    subscribe,
    () => getSeasonalTheme(new Date(), override),
    () => null,
  );
}
