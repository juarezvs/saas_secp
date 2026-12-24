import { useId } from "react";

export function Wreath({
  className,
  edge = false,
}: {
  className: string;
  edge?: boolean;
}) {
  const id = useId();
  const fill = (part: string) => "url(#" + id + part + ")";
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 200 200"
      fill="none"
    >
      <defs>
        <radialGradient id={id + "glow"}>
          <stop stopColor="white" />
          <stop offset=".16" stopColor="#fffcc5" />
          <stop offset=".36" stopColor="#ffcc55" stopOpacity=".85" />
          <stop offset="1" stopColor="#ffae29" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id + "red"} cx=".33" cy=".22" r=".8">
          <stop stopColor="#ffdc9d" />
          <stop offset=".22" stopColor="#fa2441" />
          <stop offset=".64" stopColor="#a30315" />
          <stop offset="1" stopColor="#520016" />
        </radialGradient>
        <linearGradient id={id + "bow"} x2=".15" y2="1">
          <stop stopColor="#80000e" />
          <stop offset=".16" stopColor="#ff5560" />
          <stop offset=".39" stopColor="#e31327" />
          <stop offset=".7" stopColor="#8b0013" />
          <stop offset="1" stopColor="#fb253d" />
        </linearGradient>
        <linearGradient id={id + "silk"}>
          <stop stopColor="#64000b" />
          <stop offset=".27" stopColor="#de001e" />
          <stop offset=".68" stopColor="#ff3941" />
          <stop offset="1" stopColor="#9e0013" />
        </linearGradient>
        <g id={id + "pine"} strokeLinecap="round">
          <path d="M0 0Q-1 -19 1 -34" stroke="#ab9562" strokeWidth="2" />
          {Array.from({ length: 10 }, (_, i) => (
            <path
              key={i}
              transform={`translate(0 ${-i * 3}) scale(${1 - i * 0.055})`}
              d="M0 0l-12 -13M0 0l11 -14M0 0l-6 -14M0 0l6 -15"
              stroke={
                ["#143822", "#396933", "#5a8338", "#203b19", "#88a345"][i % 5]
              }
              strokeWidth={i % 2 ? 1.7 : 2.4}
            />
          ))}
        </g>
        <g id={id + "twig"}>
          {[-58, -30, 2, 32, 63].map((angle, i) => (
            <use
              key={i}
              href={"#" + id + "pine"}
              transform={`translate(0 ${96 - i * 5}) rotate(${angle + 142}) scale(.83)`}
            />
          ))}
          <circle cy="95" r="14" fill={fill("glow")} />
          <circle cy="95" r="2.7" fill="#fffbd7" />
          <circle cy="75" cx="9" r="7" fill={fill("red")} />
          <circle cy="70" cx="17" r="3.5" fill="#ffd76d" />
        </g>
        <g id={id + "loop"}>
          <path
            d="M0 0C-15 29 -17 65 -42 100L-19 95L-12 111C-5 92 -12 52 5 4Z"
            fill={fill("silk")}
            stroke="#730414"
          />
          <path
            d="M0 1Q-48 -45 -54 -16Q-68 16 -50 22Q-32 29 0 6Z"
            fill={fill("bow")}
            stroke="#740015"
          />
          <path d="M-4 5Q-45 -6 -55 14Q-52 33 -4 5" fill="#700014" />
          <path d="M-6 5Q-35 2 -54 14Q-36 1 -6 3" fill="#ff7881" />
        </g>
      </defs>
      <g transform="translate(100 98) scale(.79)">
        <circle r="87" stroke="#113a21" strokeWidth="49" />
        {Array.from({ length: 18 }, (_, i) => (
          <use
            key={i}
            href={"#" + id + "twig"}
            transform={`rotate(${20 * i})`}
          />
        ))}
      </g>
      {!edge && (
        <g transform="translate(100 55) scale(.98)">
          <use href={"#" + id + "loop"} />
          <use href={"#" + id + "loop"} transform="scale(-1 1)" />
          <rect
            x="-11"
            y="-9"
            width="22"
            height="24"
            rx="7"
            fill={fill("bow")}
            stroke="#79001a"
          />
        </g>
      )}
    </svg>
  );
}

export function WinterScene({
  festive,
  className,
}: {
  festive: boolean;
  className: string;
}) {
  const id = useId();
  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 360 240"
      fill="none"
    >
      <defs>
        <linearGradient id={id + "ice"} x2=".15" y2="1">
          <stop stopColor="white" />
          <stop offset=".48" stopColor="#e8f6ff" />
          <stop offset="1" stopColor="#7798bc" />
        </linearGradient>
        <radialGradient id={id + "light"}>
          <stop stopColor="#fffeeb" />
          <stop offset=".22" stopColor="#ffe39b" />
          <stop offset="1" stopColor="#ffab29" stopOpacity="0" />
        </radialGradient>
        <g id={id + "row"}>
          <path
            d="M0 0 Q-26 36 -61 44L-47 46L-53 51L-25 47L-33 54L-8 48L1 57L17 48L34 53L29 46L51 51L47 45L61 45Q31 34 0 0Z"
            fill="#0a2440"
          />
          <path
            d="M0 -4Q-33 33 -61 43Q-51 47 -24 35Q-33 44 -43 45Q-33 49 -9 37L-12 42Q-2 39 0 45L17 39L11 32Q32 45 42 43L32 35Q56 46 60 42Q30 27 0 -4Z"
            fill={"url(#" + id + "ice)"}
          />
          {festive && (
            <>
              <circle cx="-27" cy="45" r="10" fill={"url(#" + id + "light)"} />
              <circle cx="36" cy="41" r="9" fill={"url(#" + id + "light)"} />
            </>
          )}
        </g>
        <g id={id + "tree"}>
          <path d="M0 27V223" stroke="#18324d" strokeWidth="8" />
          {Array.from({ length: 7 }, (_, i) => (
            <use
              key={i}
              href={"#" + id + "row"}
              transform={`translate(0 ${150 - i * 20}) scale(${1.04 - i * 0.13} ${1.19 - i * 0.095})`}
            />
          ))}
        </g>
      </defs>
      <g opacity=".54">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <use
            key={i}
            href={"#" + id + "tree"}
            transform={`translate(${i * 54} ${112 + (i % 3) * 16}) scale(.44)`}
          />
        ))}
      </g>
      <path d="M0 203 Q105 187 204 209T360 192V240H0Z" fill="#86a6c9" />
      <use href={"#" + id + "tree"} transform="translate(134 80) scale(.65)" />
      <use href={"#" + id + "tree"} transform="translate(196 53) scale(.8)" />
      <use href={"#" + id + "tree"} transform="translate(273 0)" />
      <use href={"#" + id + "tree"} transform="translate(345 72) scale(.67)" />
      {festive && (
        <g
          transform="translate(273 28)"
          className="motion-safe:animate-[twinkle_4s_ease-in-out_infinite]"
        >
          <circle r="26" fill={"url(#" + id + "light)"} />
          <path
            d="M0 -14L3 -4L14 -4L5 2L9 13L0 6L-9 13L-5 2L-14 -4L-3 -4Z"
            fill="#fff4b1"
          />
        </g>
      )}
      <path
        d="M0 220Q75 184 164 212T360 207V240H0Z"
        fill={"url(#" + id + "ice)"}
      />
      <path
        d="M0 233Q85 205 155 228T360 221V240H0Z"
        fill="#f1faff"
        opacity=".84"
      />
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

export function Stars({
  className = "absolute right-0 top-0 h-auto w-2/3",
}: {
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className={className}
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
        transform="translate(301 128) scale(1.45)"
        className="motion-safe:animate-[twinkle_6s_ease-in-out_infinite]"
      >
        {Array.from({ length: 20 }, (_, i) => (
          <path
            key={i}
            transform={`rotate(${18 * i})`}
            d={i % 2 ? "M0 8Q3 23 0 36L-1 38" : "M0 8Q-4 37 0 54m0 6v3"}
            stroke="#ffdd97"
            strokeLinecap="round"
            opacity=".68"
          />
        ))}
      </g>
    </svg>
  );
}
