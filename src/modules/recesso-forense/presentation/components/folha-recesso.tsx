"use client";
import { folgasConvertidas } from "../../application/services/limite-pecunia";
import { RubricasConsideradas } from "./rubricas-consideradas";
import { Download } from "lucide-react";
import { useState, useMemo, useEffect } from "react";
import {
  filtrarFolha,
  moeda,
  type PessoaFolha,
  type BaseFolha,
} from "../../application/services/folha-recesso";
import {
  diasDeFolga,
  horas,
} from "../../application/services/apuracao-recesso";
type ConsultaBases = Promise<Map<string, BaseFolha | null>>;
export function FolhaRecesso({
  pessoas: convocados,
  consulta,
  ano,
  orgao,
  percentual,
  norma,
  gestor,
  financeiro,
  conferencia,
}: {
  pessoas: PessoaFolha[];
  consulta?: ConsultaBases;
  ano: number;
  orgao: string;
  percentual: number;
  norma: string;
  gestor: boolean;
  financeiro: boolean;
  conferencia: boolean;
}) {
  const [resposta, receber] = useState<{
    consulta: ConsultaBases;
    bases: Map<string, BaseFolha | null>;
    falha?: boolean;
  }>();
  useEffect(() => {
    if (!consulta) return;
    let ativo = true;
    consulta.then(
      (bases) => {
        if (ativo) receber({ consulta, bases });
      },
      () => {
        if (ativo) receber({ consulta, bases: new Map(), falha: true });
      },
    );
    return () => {
      ativo = false;
    };
  }, [consulta]);
  const carregando = !!consulta && consulta !== resposta?.consulta;
  const pessoas = useMemo(() => {
    if (!consulta || resposta?.consulta !== consulta) return convocados;
    return convocados.map((p) => ({
      ...p,
      bases: Object.fromEntries(
        p.dias.map((d) => {
          const competencia = d.data.slice(0, 7);
          return [
            competencia,
            resposta.bases.get(p.id + ":" + competencia) ?? null,
          ];
        }),
      ),
    }));
  }, [convocados, consulta, resposta]);
  const [mes, setMes] = useState(0),
    [busca, setBusca] = useState("");
  const [aceitos, setAceitos] = useState(!conferencia),
    [previsto, setPrevisto] = useState(false);
  const [exportando, setExportando] = useState("");
  const [erro, setErro] = useState("");
  const simulacao = conferencia || !aceitos || previsto;
  const linhas = useMemo(
    () => filtrarFolha(pessoas, percentual, mes, aceitos, previsto, busca),
    [pessoas, percentual, mes, aceitos, previsto, busca],
  );
  const periodo =
    mes === 12
      ? "Dezembro/" + ano
      : mes === 1
        ? "Janeiro/" + (ano + 1)
        : ano + "/" + (ano + 1);
  const titulo = [
    simulacao ? "SIMULAÇÃO" : "AUTORIZADO PELA SECAD",
    financeiro ? "SEPAG / SECAP" : "SECAP",
    orgao,
    periodo,
    previsto ? "Apurado ou previsto" : "Somente apurado",
  ].join(" · ");
  const incompletos = linhas.filter(
    (l) => l.total === null || l.dias.some((d) => d.escolha === "PENDENTE"),
  );
  const indisponivel =
    carregando || !linhas.length || (!simulacao && !!incompletos.length);
  async function baixar(formato: string) {
    if (exportando || indisponivel) return;
    setExportando(formato);
    setErro("");
    try {
      const { exportarFolha } = await import(
        "../../application/services/exportar-folha"
      );
      await exportarFolha(
        formato,
        linhas,
        titulo,
        percentual,
        financeiro,
        simulacao,
        [
          "recesso",
          orgao,
          ano,
          mes || "anual",
          simulacao ? "simulacao" : "secad",
        ].join("-"),
      );
    } catch {
      setErro("Não foi possível gerar o arquivo. Tente novamente.");
    } finally {
      setExportando("");
    }
  }
  const campo =
    "h-9 max-w-full rounded-xl border bg-[var(--card)] px-3 text-xs";
  return (
    <>
      {resposta?.falha && resposta.consulta === consulta && (
        <p
          role="alert"
          className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950"
        >
          Falha ao consultar o SARH. Use Atualizar para tentar novamente.
        </p>
      )}
      {carregando && (
        <p role="status" className="text-sm font-semibold">
          Consultando rubricas do SARH… Os filtros e as folgas já estão
          disponíveis.
        </p>
      )}
      <h2 className="text-lg font-extrabold text-[#002f6c] dark:text-blue-200">
        Consolidação do recesso · {financeiro ? "SEPAG / SECAP" : "SECAP"}
      </h2>
      <p className="text-xs text-[var(--muted-foreground)]">
        {orgao} · {ano}/{ano + 1} · {norma}
      </p>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-[var(--card)] p-3 text-xs">
        <input
          type="search"
          aria-label="Localizar servidor"
          placeholder="Nome ou matrícula"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          className={campo}
        />
        <select
          aria-label="Competência"
          className={campo}
          value={mes}
          onChange={(e) => setMes(Number(e.target.value))}
        >
          <option value={0}>Ambos os períodos</option>
          <option value={12}>Dezembro/{ano}</option>
          <option value={1}>Janeiro/{ano + 1}</option>
        </select>
        {gestor && (
          <>
            <select
              className={campo}
              aria-label="Base de cálculo"
              value={Number(previsto)}
              onChange={(e) => setPrevisto(e.target.value === "1")}
            >
              <option value="0">Somente trabalhado</option>
              <option value="1">Trabalhado ou previsto (simulação)</option>
            </select>
            <label>
              <input
                type="checkbox"
                checked={aceitos}
                onChange={(e) => setAceitos(e.target.checked)}
              />{" "}
              Somente autorizados pela SECAD
            </label>
          </>
        )}
        {mes || busca || previsto || aceitos !== !conferencia ? (
          <button
            type="button"
            className={campo + " font-semibold"}
            onClick={() => {
              setMes(0);
              setBusca("");
              setPrevisto(false);
              setAceitos(!conferencia);
            }}
          >
            Limpar filtros
          </button>
        ) : null}
        <div
          className="flex w-full flex-wrap gap-2 border-t pt-2"
          role="group"
          aria-label="Exportar relatório"
        >
          {["pdf", "xlsx", "csv"].map((f) => (
            <button
              key={f}
              className={
                campo +
                " inline-flex items-center gap-2 font-semibold hover:bg-[var(--muted)] disabled:opacity-40"
              }
              disabled={indisponivel || !!exportando}
              onClick={() => baixar(f)}
            >
              <Download size={14} aria-hidden />
              {exportando === f ? "Gerando…" : "Exportar " + f.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      {erro && <p role="alert">{erro}</p>}
      <p
        className={
          simulacao
            ? "rounded-lg bg-amber-50 p-3 font-semibold text-amber-900"
            : "font-semibold"
        }
      >
        {simulacao
          ? "Simulação · Não utilizar para lançamento em folha."
          : "Relatório oficial · Apenas competências autorizadas pela SECAD."}
      </p>
      {financeiro && (
        <details className="text-xs">
          <summary className="cursor-pointer font-semibold">
            Como a pecúnia é calculada?
          </summary>
          <p className="mt-2">
            Pecúnia diária = base SARH 114050 com FC/CJ × minutos em pecúnia
            (até 44h/mês) × {((100 + percentual) / 100).toLocaleString("pt-BR")}{" "}
            ÷ 12.000. Divisor de 200 horas e adicional de {percentual}%. Rubrica
            HE_RECESSO_
            {percentual}.
          </p>
        </details>
      )}
      {!carregando && incompletos.length > 0 && (
        <p role="alert">
          {incompletos.length} servidor(es) com base indisponível ou escolha
          pendente. Confira os dados antes da exportação oficial.
        </p>
      )}
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {[
          ["Servidores", linhas.length],
          [
            "Folgas previstas (dias)",
            linhas.reduce(
              (s, l) => s + l.folgasComAdicional + folgasConvertidas(l.dias),
              0,
            ),
          ],
          ...(financeiro
            ? [
                ["Dias em pecúnia", linhas.reduce((s, l) => s + l.pecunia, 0)],
                [
                  "Pecúnia total",
                  carregando
                    ? "…"
                    : moeda(
                        incompletos.length
                          ? null
                          : linhas.reduce((s, l) => s + (l.total ?? 0), 0),
                      ),
                ],
              ]
            : []),
        ].map(([k, v]) => (
          <div
            key={k}
            className="rounded-2xl border bg-[var(--card)] p-4 shadow-sm"
          >
            <p className="text-sm">{k}</p>
            <strong className="text-lg font-bold break-words text-[#002f6c] dark:text-blue-200">
              {v}
            </strong>
          </div>
        ))}
      </div>
      {!linhas.length && (
        <p>Nenhuma competência disponível para os filtros selecionados.</p>
      )}
      {linhas.length > 0 && (
        <section className="overflow-hidden rounded-2xl border bg-[var(--card)] shadow-sm">
          <header className="p-4">
            <h2 className="font-extrabold text-[#002f6c] dark:text-blue-200">
              Valores e folgas por servidor
            </h2>
            <p className="text-xs text-[var(--muted-foreground)]">
              Abra a memória de cálculo para conferir os períodos e os
              lançamentos diários.
            </p>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs tabular-nums [&_td]:p-3 [&_th]:p-3">
              <thead className="bg-[var(--muted)] uppercase text-[11px]">
                <tr>
                  {[
                    "Servidor / Cargo",
                    ...(financeiro
                      ? [
                          "Base SARH",
                          "Hora +" + percentual + "%",
                          "Pecúnia (dias / horas)",
                          "Valor a lançar (R$)",
                        ]
                      : []),
                    "Folga",
                    "Demonstrativo",
                  ].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {linhas.map((l) => (
                  <tr key={l.id} className="border-t align-top">
                    <td>
                      <strong className="block">{l.nome}</strong>
                      {l.matricula} · {l.unidade}
                      <p>{l.cargo}</p>
                    </td>
                    {financeiro && (
                      <>
                        <td className="whitespace-nowrap">
                          {l.referencias.map((ref) => (
                            <p key={ref.competencia}>
                              {ref.competencia} ·{" "}
                              <strong>
                                {carregando
                                  ? "…"
                                  : moeda(ref.base?.centavos ?? null)}
                              </strong>
                            </p>
                          ))}
                        </td>
                        <td>
                          {l.referencias.map((ref) => (
                            <p key={ref.competencia}>
                              {carregando ? "…" : moeda(ref.horaRecesso)}
                            </p>
                          ))}
                        </td>
                        <td>
                          {l.pecunia}d · {horas(l.minPecunia)}
                        </td>
                        <td className="whitespace-nowrap">
                          <strong className="text-sm text-emerald-700 dark:text-emerald-300">
                            {carregando ? "…" : moeda(l.total)}
                          </strong>
                          {[12, 1].map(
                            (m) =>
                              l.dias.some(
                                (d) => Number(d.data.slice(5, 7)) === m,
                              ) && (
                                <p key={m} className="text-[11px]">
                                  {m === 12 ? "Dez" : "Jan"} ·{" "}
                                  {carregando
                                    ? "…"
                                    : moeda(m === 12 ? l.dezembro : l.janeiro)}
                                </p>
                              ),
                          )}
                        </td>
                      </>
                    )}
                    <td>
                      {l.folgas}d · {horas(l.minFolga)}
                      <p>
                        Previsão ·{" "}
                        {l.folgasComAdicional + folgasConvertidas(l.dias)}{" "}
                        dia(s) de folga
                      </p>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="rounded-xl bg-[#002f6c] px-3 py-2 font-semibold text-white"
                        onClick={(e) =>
                          e.currentTarget.nextElementSibling instanceof
                            HTMLDialogElement &&
                          e.currentTarget.nextElementSibling.showModal()
                        }
                      >
                        Memória de cálculo
                      </button>
                      <dialog
                        aria-label={"Demonstrativo de " + l.nome}
                        className="fixed inset-0 m-auto max-h-[90vh] w-[95vw] max-w-5xl space-y-4 overflow-auto rounded-2xl bg-[var(--card)] p-5 text-left text-sm text-[var(--foreground)] shadow-xl backdrop:bg-slate-950/50"
                      >
                        <form
                          method="dialog"
                          className="flex items-center justify-between rounded-xl bg-[#002f6c] p-4 text-white"
                        >
                          <strong>
                            Demonstrativo individual de cálculo · {ano}/
                            {ano + 1}
                          </strong>
                          <button className="rounded-lg border px-3 py-1">
                            Fechar ✕
                          </button>
                        </form>
                        <header>
                          <h2 className="text-base font-bold">
                            {l.nome} · {l.matricula}
                          </h2>
                          {l.cargo} · {l.unidade} ·{" "}
                          {[...new Set(l.dias.map((d) => d.portaria))].join(
                            ", ",
                          )}
                        </header>
                        <div className="grid gap-3 sm:grid-cols-2">
                          {[12, 1].map((m) => {
                            const dias = l.dias.filter(
                              (d) => Number(d.data.slice(5, 7)) === m,
                            );
                            if (!dias.length) return null;
                            return (
                              <div
                                key={m}
                                className="rounded-lg bg-[var(--muted)] p-3"
                              >
                                <strong>
                                  {m === 12
                                    ? "Dezembro/" + ano
                                    : "Janeiro/" + (ano + 1)}{" "}
                                  · {dias[0].fluxo.replaceAll("_", " ")}
                                </strong>
                                <p>Chefia · {dias[0].chefia}</p>
                                <p>
                                  {diasDeFolga(
                                    dias.filter(
                                      (d) =>
                                        d.escolha === "FOLGA" && d.minutos > 0,
                                    ).length,
                                  )}{" "}
                                  folga(s) por opção · {folgasConvertidas(dias)}{" "}
                                  por excedente{" "}
                                  {financeiro &&
                                    " · Pecúnia " +
                                      (carregando
                                        ? "…"
                                        : moeda(
                                            m === 12 ? l.dezembro : l.janeiro,
                                          ))}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                        <p className="font-semibold">
                          Trabalho para folga · {l.folgas} dia(s) (
                          {horas(l.minFolga)}){" "}
                          {" · Previsão de folgas por opção em dobro " +
                            l.folgasComAdicional +
                            " dia(s) (" +
                            horas(l.creditoFolga) +
                            ")"}{" "}
                          {financeiro &&
                            " · Pecúnia " +
                              l.pecunia +
                              " dia(s) (" +
                              horas(l.minPecunia) +
                              ") · " +
                              (carregando ? "…" : moeda(l.total))}
                        </p>
                        <h3 className="font-bold">Memória de cálculo diária</h3>
                        {financeiro &&
                          !carregando &&
                          l.referencias.map(
                            ({ competencia, base, hora, horaRecesso }) =>
                              base ? (
                                <div key={competencia} className="my-3">
                                  {base.porDia ? (
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span>
                                        {competencia} · Base variável por dia
                                      </span>
                                      <RubricasConsideradas
                                        servidor={l.nome}
                                        periodo={competencia}
                                        base={base}
                                      />
                                    </div>
                                  ) : (
                                    <>
                                      <p>
                                        SARH · {base.competencia} ·{" "}
                                        {base.descricao} · Base{" "}
                                        {moeda(base.centavos)} · Hora normal{" "}
                                        {moeda(hora)} · Hora do recesso{" "}
                                        {moeda(horaRecesso)}
                                      </p>
                                      <ul>
                                        {base.rubricas.map((r, i) => (
                                          <li key={i}>
                                            {r.codigo} · {r.descricao} ·{" "}
                                            {moeda(r.centavos)}
                                          </li>
                                        ))}
                                      </ul>
                                    </>
                                  )}
                                </div>
                              ) : (
                                <p key={competencia}>
                                  Base SARH indisponível para {competencia}.
                                </p>
                              ),
                          )}
                        <div className="overflow-x-auto">
                          <table className="w-full whitespace-nowrap text-left tabular-nums [&_td]:p-2 [&_th]:p-2">
                            <thead>
                              <tr>
                                {[
                                  "Data",
                                  "Portaria",
                                  "Opção",
                                  "Limite",
                                  "Apurado",
                                  "Origem",
                                  "Considerado",
                                  "Excedente mensal",
                                  ...(simulacao ? ["Com adicional"] : []),
                                  ...(financeiro ? ["Valor"] : []),
                                ].map((k) => (
                                  <th key={k}>{k}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {l.dias.map((d) => (
                                <tr key={d.data} className="border-t">
                                  <td>
                                    {d.data.split("-").reverse().join("/")}
                                  </td>
                                  <td>{d.portaria}</td>
                                  <td>{d.escolha}</td>
                                  <td>{horas(d.previsto)}</td>
                                  <td>{horas(d.trabalhado)}</td>
                                  <td>{d.origem}</td>
                                  <td>{horas(d.minutos)}</td>
                                  <td>{horas(d.excedente ?? 0)}</td>
                                  {simulacao && <td>{horas(d.credito)}</td>}
                                  {financeiro && (
                                    <td>{carregando ? "…" : moeda(d.valor)}</td>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </dialog>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
