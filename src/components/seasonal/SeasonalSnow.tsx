"use client";

const flakes = Array.from({ length: 24 }, (_, i) => ({
  left: ((i * 37 + 2) % 100) + "%",
  width: 2 + (i % 4),
  height: 2 + (i % 4),
  opacity: 0.25 + (i % 8) * 0.05,
  animation: `snowfall ${14 + ((i * 7) % 13)}s linear -${(i * 11) % 23}s infinite`,
}));

export function SeasonalSnow() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden [container-type:size]"
    >
      {flakes.map((style, i) => (
        <span
          key={i}
          className="absolute -top-1.5 rounded-full bg-current"
          style={style}
        />
      ))}
    </div>
  );
}
