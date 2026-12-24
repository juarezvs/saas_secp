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
      className="pointer-events-none absolute inset-0 overflow-hidden motion-reduce:hidden [container-type:size] [background-image:radial-gradient(circle_at_23%_47%,currentColor_0.6px,transparent_1.2px),radial-gradient(circle_at_67%_82%,currentColor_0.8px,transparent_1.5px)] [background-size:97px_119px,149px_83px] [background-blend-mode:soft-light]"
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
