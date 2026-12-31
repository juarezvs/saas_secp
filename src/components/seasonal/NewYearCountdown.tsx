"use client";

import { useSyncExternalStore } from "react";
import { useSeasonalDate } from "@/hooks/use-seasonal-theme";
import styles from "./countdown.module.css";

function subscribe(refresh: () => void) {
  const timer = setInterval(refresh, 1000);
  document.addEventListener("visibilitychange", refresh);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", refresh);
  };
}

function Clock({ year, compact }: { year: number; compact: boolean }) {
  const now = useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / 1000),
    () => 0,
  );
  // Meia-noite de Manaus, inclusive quando o visitante está em outro fuso.
  const remaining = Date.UTC(year, 0, 1, 4) / 1000 - now;
  if (!now || remaining <= 0) return null;
  const values = [
    Math.floor(remaining / 3600),
    Math.floor(remaining / 60) % 60,
    remaining % 60,
  ];
  return (
    <div
      role="timer"
      aria-label={"Contagem regressiva para " + year + " no horário de Manaus"}
      className={compact ? styles.header : styles.login}
    >
      <div className={styles.face}>
        <div className={styles.title}>✦ Ano Novo {year}</div>
        {["Horas", "Min", "Seg"].map((label, index) => (
          <div key={label} className={styles.unit}>
            <strong>{String(values[index]).padStart(2, "0")}</strong>
            <small>{label}</small>
          </div>
        ))}
      </div>
    </div>
  );
}

export function NewYearCountdown({ compact = false }: { compact?: boolean }) {
  const { theme, day } = useSeasonalDate();
  if (theme !== "ano-novo" || !day || day.slice(5) < "12-26") return null;
  return <Clock year={Number(day.slice(0, 4)) + 1} compact={compact} />;
}
