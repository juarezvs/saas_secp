import {
  horas,
  diasDeFolga,
} from "../../application/services/apuracao-recesso";
import {
  limiteMensal,
  type converterExcedente,
} from "../../application/services/limite-pecunia";
export function ResumoHorasRecesso({
  resumo: r,
  limite,
  homologar = false,
}: {
  resumo: { previsto: number; real: number; valido: number; folgas: number };
  limite: ReturnType<typeof converterExcedente>;
  homologar?: boolean;
}) {
  return (
    <>
      {" "}
      <dl
        className={`grid gap-3 rounded-lg bg-[var(--muted)] p-4 grid-cols-2 ${homologar ? "md:grid-cols-5" : "@min-[24rem]:grid-cols-3"}`}
      >
        {[
          ["Previstas", horas(r.previsto)],
          ["Trabalhadas", horas(r.real)],
          ["Computadas", horas(Math.min(r.valido, limiteMensal))],
          [
            "Folgas previstas",
            diasDeFolga(r.folgas) + limite.folgas + " dia(s)",
          ],
          ["Horas em pecúnia", horas(limite.pagos)],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs">{k}</dt>
            <dd className="font-bold text-xl tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {limite.excedente > 0 && (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
          Limite mensal de 44h atingido. Excedente de {horas(limite.excedente)}{" "}
          × 2 = {horas(limite.credito)} · {limite.folgas} folga(s) de 6h e{" "}
          {horas(limite.saldo)} para combinar com a chefia.
        </p>
      )}
      {r.folgas > 0 && (
        <p className="text-sm">
          Folga em dobro · {r.folgas} dia(s) trabalhado(s) com opção por folga ×
          2 = {diasDeFolga(r.folgas)} dia(s) previstos.
        </p>
      )}
    </>
  );
}
