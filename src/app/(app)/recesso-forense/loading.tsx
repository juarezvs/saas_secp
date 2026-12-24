export default function CarregandoRecesso() {
  return (
    <section
      role="status"
      className="space-y-4 rounded-xl border bg-[var(--card)] p-5"
    >
      <h2 className="font-semibold">Carregando recesso forense…</h2>
      <div aria-hidden className="grid gap-3 sm:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-16 rounded-lg bg-[var(--muted)] motion-safe:animate-pulse"
          />
        ))}
      </div>
      <div
        aria-hidden
        className="h-40 rounded-lg bg-[var(--muted)] motion-safe:animate-pulse"
      />
    </section>
  );
}
