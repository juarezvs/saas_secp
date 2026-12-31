"use client";

import type { ReactNode } from "react";
import { useSeasonalDate } from "@/hooks/use-seasonal-theme";
import { greetings } from "@/lib/seasonal-theme";
import { SeasonalSnow } from "./SeasonalSnow";
import styles from "./home.module.css";

type Props = { initialDay: string };

export function SeasonalHomeHero({
  initialDay,
  children,
}: Props & { children: ReactNode }) {
  const { theme } = useSeasonalDate(initialDay);
  return (
    <section
      data-seasonal={theme}
      className={`${styles.hero} relative flex min-h-[82vh] flex-col overflow-hidden bg-slate-950 text-white`}
    >
      {theme !== "default" && (
        <div
          className="pointer-events-none absolute inset-0 z-[1] opacity-60"
          aria-hidden="true"
        >
          <SeasonalSnow />
        </div>
      )}
      {children}
    </section>
  );
}

export function SeasonalHomeGreeting({ initialDay }: Props) {
  const { theme } = useSeasonalDate(initialDay);
  return theme === "default" ? null : (
    <p className={styles.greeting}>{greetings[theme]}</p>
  );
}
