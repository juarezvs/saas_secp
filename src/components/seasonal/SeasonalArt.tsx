import { useId } from "react";

export function Wreath({ className }: { className: string }) {
  const sprig = useId();
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 100 100"
      className={className}
      fill="none"
    >
      <defs>
        <g id={sprig}>
          <path d="M42 15Q53 12 65 19" stroke="#dbb465" strokeWidth="2" />
          <path
            d="M46 14Q48 3 62 4Q58 14 46 14M52 15Q63 11 70 16Q63 21 52 15"
            fill="#4ea481"
          />
          <path d="M44 14Q56 13 60 24Q48 24 44 14" fill="#97ce9f" />
          <path
            d="M44 15L58 8M44 15L55 21"
            stroke="#16594c"
            strokeWidth="1.2"
          />
          <circle cx="44" cy="12" r="2.8" fill="#ffdc89" />
        </g>
      </defs>
      <circle cx="50" cy="50" r="35" stroke="#0b493d" strokeWidth="14" />
      {Array.from({ length: 14 }, (_, i) => (
        <use
          key={i}
          href={"#" + sprig}
          transform={`rotate(${(i * 360) / 14} 50 50)`}
        />
      ))}
      <path
        d="M49 16L35 36L44 33L47 39L51 19L57 38L60 31L68 34L53 14"
        fill="#cd213e"
      />
      <path
        d="M50 13Q25 -7 31 18Q34 26 50 16Q70 28 70 12Q71 -4 50 13"
        fill="#f54854"
        stroke="#a7102b"
        strokeWidth="2"
      />
      <circle cx="50" cy="14" r="5" fill="#ffd379" />
    </svg>
  );
}

export function Lights() {
  return (
    <svg
      aria-hidden="true"
      className="absolute inset-x-0 top-0 h-9 w-full"
      viewBox="0 0 800 40"
      preserveAspectRatio="none"
      fill="none"
    >
      <path
        d="M0 2Q200 39 400 2Q600 39 800 2"
        stroke="#ffe2a0"
        strokeOpacity=".45"
      />
      {Array.from({ length: 24 }, (_, i) => {
        const t = ((i % 12) + 0.5) / 12;
        return (
          <g
            key={i}
            transform={`translate(${((i + 0.5) * 800) / 24} ${2 + 74 * t * (1 - t)})`}
            className="motion-safe:animate-[twinkle_4s_ease-in-out_infinite]"
            style={{ animationDelay: -i * 0.7 + "s" }}
          >
            <path d="M0 0v4" stroke="#e9b963" />
            <circle cy="6" r="8" fill="#ffc857" opacity=".12" />
            <circle cy="6" r="3.2" fill="#ffe6a3" />
            <circle cy="6" r="1.6" fill="white" />
          </g>
        );
      })}
    </svg>
  );
}

export function Stars() {
  return (
    <svg
      aria-hidden="true"
      className="absolute right-0 top-0 h-auto w-2/3"
      viewBox="0 0 400 300"
      fill="#ffdc91"
    >
      {[
        [94, 30, 7],
        [127, 104, 6],
        [348, 132, 14],
        [268, 87, 8],
        [362, 247, 6],
        [215, 35, 4],
        [317, 182, 4],
        [31, 67, 4],
      ].map(([x, y, r], i) => (
        <path
          key={i}
          transform={`translate(${x} ${y}) scale(${r / 10})`}
          d="M0 -12Q1 -1 10 0Q1 1 0 12Q-1 1 -10 0Q-1 -1 0 -12"
          className="motion-safe:animate-[twinkle_5s_ease-in-out_infinite]"
          style={{ animationDelay: -i * 0.8 + "s" }}
        />
      ))}
      <g
        transform="translate(290 172)"
        className="motion-safe:animate-[twinkle_6s_ease-in-out_infinite]"
      >
        {Array.from({ length: 20 }, (_, i) => (
          <path
            key={i}
            transform={`rotate(${18 * i})`}
            d={i % 2 ? "M0 14V36" : "M0 24V54m0 6v3"}
            stroke="#ffdd97"
            strokeLinecap="round"
            opacity=".68"
          />
        ))}
      </g>
    </svg>
  );
}
