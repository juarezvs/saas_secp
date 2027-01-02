"use client";

import { AvisoLimiteRecesso } from "./aviso-limite-recesso";
import {
  converterExcedente,
  limiteMensal,
  ratearPecunia,
} from "../../application/services/limite-pecunia";
import { RubricasConsideradas } from "./rubricas-consideradas";
import type { BaseAcompanhamento } from "../../application/services/padrao-recesso";
import { use, useEffect, useState, type ReactNode } from "react";
import {
  horas,
  diasDeFolga,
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

export function DemonstrativoFinanceiro({
  resumo,
  agora,
  turno,
  valores,
  servidor,
  periodo,
}: {
  resumo: ReturnType<typeof apurarRecesso>;
  agora: number;
  turno: RelogioRecesso | null;
  valores: Promise<{
    centavos: number | null;
    taxa: number | null;
    base: BaseAcompanhamento | null | undefined;
  }>;
  servidor: string | null;
  periodo: string;
}) {
  const { centavos, taxa, base } = use(valores);
  return (
    <DemonstrativoRecesso
      resumo={resumo}
      valor={centavos}
      homologar={false}
      agora={agora}
      turno={turno && { ...turno, taxa }}
    >
      {servidor && (
        <RubricasConsideradas
          servidor={servidor}
          periodo={periodo}
          base={base}
        />
      )}
    </DemonstrativoRecesso>
  );
}

export function DemonstrativoRecesso({
  resumo,
  valor,
  turno,
  agora,
  homologar,
  children,
  carregando,
}: {
  resumo: ReturnType<typeof apurarRecesso>;
  valor: number | null;
  turno: RelogioRecesso | null;
  agora: number;
  homologar: boolean;
  children?: ReactNode;
  carregando?: boolean;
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
  const limite = converterExcedente(
    r.pecunia.reduce((n, d) => n + d.valido, 0),
  );
  const porDia = new Map(
    ratearPecunia(r.pecunia, (d) => d.valido).map((item) => [
      item.dia.data,
      item,
    ]),
  );
  return (
    <>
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
      {r.dias.some((d) => d.escolha === "FOLGA") && (
        <p className="text-sm">
          Folga em dobro · {r.folgas} dia(s) trabalhado(s) com opção por folga ×
          2 = {diasDeFolga(r.folgas)} dia(s) previstos.
        </p>
      )}
      {!homologar && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold tabular-nums">
            Pecúnia bruta prevista
            {segundos !== null &&
            turno?.inicio != null &&
            r.dias.some((d) => d.data === turno.data && d.escolha === "PECUNIA")
              ? " em tempo real"
              : ""}{" "}
            ·{" "}
            {carregando
              ? "Consultando o SARH…"
              : centavos === null
                ? "Indisponível — confira a escala, a política e o contracheque"
                : (centavos / 100).toLocaleString("pt-BR", {
                    style: "currency",
                    currency: "BRL",
                  })}
            {limite.excedente > 0 && !carregando && centavos !== null && (
              <AvisoLimiteRecesso aplicado />
            )}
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
              {r.dias.map((d) => {
                const rateio = porDia.get(d.data);
                return (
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
                          {horas(d.real)}:
                          {String(segundos % 60).padStart(2, "0")}
                          <span className="block text-xs">
                            {turno.inicio === null ? "Em intervalo" : "Ao vivo"}
                          </span>
                        </span>
                      ) : (
                        horas(d.real)
                      )}
                    </td>
                    <td className="py-1 pr-2">
                      {rateio?.excedente ? (
                        <>
                          {rateio.pagos > 0 && (
                            <span className="block">
                              {horas(rateio.pagos)} em pecúnia
                            </span>
                          )}
                          <span className="block text-xs font-semibold text-amber-800 dark:text-amber-300">
                            {horas(rateio.excedente * 2)} convertido em folga
                          </span>
                        </>
                      ) : (
                        horas(d.valido)
                      )}
                    </td>
                    <td
                      className={d.excesso ? "font-bold text-orange-600" : ""}
                    >
                      {d.excesso ? horas(d.excesso) : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
