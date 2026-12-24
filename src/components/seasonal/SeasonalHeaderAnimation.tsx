"use client";

import { CalendarCheck, Snowflake } from "lucide-react";
import { useSeasonalTheme } from "@/hooks/use-seasonal-theme";
import type { SeasonalTheme } from "@/lib/seasonal-theme";
import styles from "./header.module.css";

const palettes = {
  natal: ["#fde68a", "#ef4444", "#fbbf24", "#ef4444", "#22c55e", "#fde68a"],
  "ano-novo": ["#fef08a", "#ffffff", "#fbbf24", "#e0f2fe"],
};

// A altura de cada lâmpada acompanha a curva quadrática, mesmo ao redimensionar.
const positions = Array.from({ length: 7 }, (_, i) => {
  const x = (i + 0.5) / 7;
  return { left: x * 100 + "%", top: 44 * x * (1 - x) + 3 };
});

function LightString({ theme }: { theme: keyof typeof palettes }) {
  const colors = palettes[theme];
  return (
    <div className={styles.string}>
      {Array.from({ length: 8 }, (_, wave) => (
        <div key={wave} className={styles.wave}>
          <svg
            width="100%"
            height="12"
            viewBox="0 0 100 12"
            preserveAspectRatio="none"
            fill="none"
          >
            <path
              d="M0 .5 Q50 22.5 100 .5"
              stroke="#ebcc89"
              strokeWidth="1.3"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {positions.map((position, i) => (
            <span
              key={i}
              className={styles.bulb}
              style={{
                ...position,
                color: colors[(wave * 7 + i) % colors.length],
                animationDelay: -(i * 1.7 + wave * 0.6) + "s",
              }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

function Pine({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 70 52" fill="none">
      {[0, 65].map((angle) => (
        <g key={angle} transform={`rotate(${angle} 19 16)`}>
          <path d="M12 16 Q35 16 63 9" stroke="#987444" strokeWidth="1.6" />
          {Array.from({ length: 9 }, (_, i) => (
            <path
              key={i}
              transform={`translate(${18 + 4 * i} ${16 - i * 0.55}) rotate(${-i * 2})`}
              d="M0 0l12 -8 M0 0l12 6 M0 0l14 -3"
              stroke={i % 2 ? "#8ca765" : "#53825b"}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          ))}
        </g>
      ))}
      <path
        d="M21 17Q12 9 9 15Q10 9 2 6Q12 6 11 1Q20 3 21 17M22 17Q30 16 34 23Q29 22 30 29Q25 26 22 31Q24 25 17 25Z"
        fill="#649450"
      />
      {[16, 23].map((x, i) => (
        <g key={x}>
          <circle
            cx={x}
            cy={15 + i * 4}
            r="3.8"
            fill="#db253a"
            stroke="#872534"
          />
          <circle cx={x - 1} cy={14 + i * 4} r="1.35" fill="#ffd8c3" />
        </g>
      ))}
    </svg>
  );
}

function HeaderSnow({ quiet }: { quiet: boolean }) {
  return Array.from({ length: quiet ? 10 : 20 }, (_, i) => {
    const crystal = i % 4 === 0;
    const size = crystal ? 11 + (i % 7) : 3 + (i % 3);
    return (
      <span
        key={i}
        className={styles.flake}
        style={{
          left: ((i * 37 + 22) % 100) + "%",
          width: size,
          height: size,
          opacity: quiet ? 0.25 + (i % 4) * 0.05 : 0.3 + (i % 6) * 0.07,
          animationDuration: 14 + (i % 7) + "s",
          animationDelay: (-(i * 7 + 5) % (14 + (i % 7))) + "s",
          backgroundColor: crystal ? "transparent" : "currentColor",
        }}
      >
        {crystal && <Snowflake size={size} strokeWidth={1.35} />}
      </span>
    );
  });
}

export function SeasonalHeaderAnimation({ theme }: { theme: SeasonalTheme }) {
  if (theme === "default") return null;
  const quiet = theme === "recesso";
  return (
    <div
      aria-hidden="true"
      data-seasonal-header={theme}
      className={`${styles.layer} pointer-events-none absolute inset-0 z-0 overflow-hidden motion-reduce:hidden print:hidden`}
    >
      <div className={styles.shimmer} />
      <HeaderSnow quiet={quiet} />
      {theme !== "recesso" && <LightString theme={theme} />}
      {theme === "natal" && (
        <>
          <Pine className={styles.upper} />
          <Pine className={styles.lower} />
        </>
      )}
      {theme === "ano-novo" && (
        <svg className={styles.stars} viewBox="0 0 100 24" fill="#ffe199">
          <path d="M68 1 Q69 11 78 12 Q69 13 68 23 Q67 13 58 12 Q67 11 68 1 M52 7 Q53 12 57 13 Q53 14 52 19 Q51 14 47 13 Q51 12 52 7 M10 0 Q11 8 18 9 Q11 10 10 18 Q9 10 2 9 Q9 8 10 0" />
        </svg>
      )}
      {quiet && (
        <CalendarCheck className="absolute right-[6%] bottom-0.5 size-4 text-sky-200/35" />
      )}
    </div>
  );
}

export function SeasonalHeader() {
  const theme = useSeasonalTheme();
  return <SeasonalHeaderAnimation theme={theme} />;
}
