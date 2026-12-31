"use client";

import { NewYearCountdown } from "./NewYearCountdown";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { SecpLogo } from "@/components/brand/secp-logo";
import { useSeasonalDate } from "@/hooks/use-seasonal-theme";
import { greetings } from "@/lib/seasonal-theme";
import { SeasonalCalendarBadge } from "./SeasonalCalendarBadge";
import { SeasonalSnow } from "./SeasonalSnow";
import styles from "./login.module.css";

export function SeasonalLoginOverlay({ initialDay }: { initialDay?: string }) {
  const { theme, day } = useSeasonalDate(initialDay);
  if (theme === "default" || !day) return null;
  const winter = theme === "recesso";
  return (
    <section className={styles.scene} data-seasonal={theme}>
      <div className={styles.snow} aria-hidden="true">
        <SeasonalSnow />
      </div>
      <div className={styles.brandRow}>
        <Link
          href="/"
          className={styles.brand}
          aria-label="SECP · Apresentação"
        >
          <SecpLogo
            variant="mark"
            className="size-[1.8em] rounded-[0.32em] bg-white p-[0.18em] shadow-lg"
          />
          <span>
            SECP<small>Sistema Eletrônico de Controle de Ponto</small>
          </span>
        </Link>
        {theme === "ano-novo" && <NewYearCountdown />}
      </div>
      <div className={styles.intro}>
        <h1>
          Frequência
          <br /> funcional com
          <br /> governança.
        </h1>
        <p>
          Acesso seguro ao controle eletrônico de ponto, espelho, solicitações,
          homologação e banco de horas.
        </p>
      </div>
      <div className={styles.occasion}>
        <div className={styles.greeting}>
          <span className="sr-only">
            {winter
              ? greetings.recesso
              : greetings[theme] + " • Recesso forense"}
          </span>
          <strong aria-hidden="true">
            {theme === "ano-novo" ? (
              <>
                Feliz
                <br />
                Ano Novo
              </>
            ) : (
              greetings[theme]
            )}
          </strong>
          {!winter && (
            <span className={styles.ribbon} aria-hidden="true">
              <CalendarDays aria-hidden="true" size="1.15em" /> Recesso forense
            </span>
          )}
        </div>
        <SeasonalCalendarBadge day={day} />
      </div>
    </section>
  );
}
