"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  horas,
  type apurarRecesso,
} from "../../application/services/apuracao-recesso";
import {
  projetarRecesso,
  type RelogioRecesso,
} from "../../application/services/recesso-ao-vivo";

const cores: Record<string, string> = {
  Convocado: "bg-emerald-600",
  "Sem convocação": "bg-orange-500",
  Incompleto: "bg-amber-500",
  Falta: "bg-red-600",
};

export function DemonstrativoRecesso({
  resumo,
  valor,
  turno,
  agora,
  homologar,
  children,
}: {
  resumo: ReturnType<typeof apurarRecesso>;
  valor: number | null;
  turno: RelogioRecesso | null;
  agora: number;
  homologar: boolean;
  children?: ReactNode;
}) {
  const [instante, atualizar] = useState(() => (turno ? Date.now() : agora));
  useEffect(() => {
    if (!turno) return;
    const id = window.setInterval(() => atualizar(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [turno]);
  const {
    resumo: r,
    centavos,
    segundos,
  } = projetarRecesso(resumo, valor, turno, Math.max(agora, instante));
  return (
    <>
      <dl
        className={`grid gap-3 rounded-lg bg-[var(--muted)] p-4 grid-cols-2 ${homologar ? "md:grid-cols-5" : "@min-[24rem]:grid-cols-3"}`}
      >
        {[
          ["Previstas", horas(r.previsto)],
          ["Trabalhadas", horas(r.real)],
          ["Computadas", horas(r.valido)],
          ["Dias de folga", String(r.folgas)],
          [
            "Horas em pecúnia",
            horas(r.pecunia.reduce((n, d) => n + d.valido, 0)),
          ],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs">{k}</dt>
            <dd className="font-bold text-xl tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      {!homologar && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold tabular-nums">
            Pecúnia prevista
            {segundos !== null &&
            turno?.inicio != null &&
            r.dias.some((d) => d.data === turno.data && d.escolha === "PECUNIA")
              ? " em tempo real"
              : ""}{" "}
            ·{" "}
            {centavos === null
              ? "Indisponível — confira a escala, a política e o contracheque"
              : (centavos / 100).toLocaleString("pt-BR", {
                  style: "currency",
                  currency: "BRL",
                })}
          </p>
          {children}
        </div>
      )}
      {r.excesso > 0 && (
        <p
          role="alert"
          className="rounded-lg border border-amber-500 bg-amber-50 text-amber-950 p-3 font-semibold"
        >
          {horas(r.excesso)} acima dos limites diários. O excedente não gera
          folga ou pecúnia.
        </p>
      )}
      <details open>
        <summary className="cursor-pointer font-semibold">
          Demonstrativo de cálculo
        </summary>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left tabular-nums">
            <thead>
              <tr>
                {[
                  "Data",
                  "Situação",
                  "Opção",
                  "Limite",
                  "Trabalhado",
                  "Computado",
                  "Excesso",
                ].map((k) => (
                  <th className="p-2" key={k}>
                    {k}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.dias.map((d) => (
                <tr key={d.data} className="border-t">
                  <td className="p-2">
                    {d.data.slice(5).split("-").reverse().join("/")}
                  </td>
                  <td className="p-2 whitespace-nowrap">
                    <span
                      className={
                        "mr-2 inline-block size-3 rounded-full " +
                        (cores[d.situacao] ?? "bg-slate-400")
                      }
                    />
                    {d.situacao}
                  </td>
                  <td>
                    {d.escolha === "PECUNIA"
                      ? "Pecúnia"
                      : d.escolha === "FOLGA"
                        ? "Folga"
                        : (d.escolha ?? "—")}
                  </td>
                  <td>{d.previsto ? horas(d.previsto) : "—"}</td>
                  <td className="whitespace-nowrap">
                    {turno?.data === d.data && segundos !== null ? (
                      <span className="font-semibold text-teal-700 dark:text-teal-300">
                        {horas(d.real)}:{String(segundos % 60).padStart(2, "0")}
                        <span className="block text-xs">
                          {turno.inicio === null ? "Em intervalo" : "Ao vivo"}
                        </span>
                      </span>
                    ) : (
                      horas(d.real)
                    )}
                  </td>
                  <td>{horas(d.valido)}</td>
                  <td className={d.excesso ? "font-bold text-orange-600" : ""}>
                    {d.excesso ? horas(d.excesso) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
