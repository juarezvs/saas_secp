"use client";
import { useSearchParams } from "next/navigation";
import { useEffect, type MouseEvent } from "react";
import { ConvocacaoRecessoForm } from "./convocacao-recesso-form";
import {
  criarConvocacaoRecessoAction,
  atualizarConvocacaoRecessoAction,
} from "../../application/actions/recesso-forense.actions";
import { RemoverVinculo } from "./remover-vinculo";
import { AlterarChefiaRecesso } from "./alterar-chefia-recesso";
import { AvisoConferencia } from "./aviso-conferencia";
import {
  diasDeFolga,
  horas,
} from "../../application/services/apuracao-recesso";
import Link from "next/link";

import { ConvocadoRecessoForm, NovaConvocacao } from "./convocado-recesso-form";
import { RecessoStatusBadge } from "./recesso-status-badge";
import { convocarServidorRecessoEmLoteAction } from "../../application/actions/recesso-forense.actions";
import { formatarDataRecesso } from "../../application/services/recesso-forense.service";
import { nomeServidor } from "@/modules/servidores/application/services/nome-servidor.service";

type ServidorOption = {
  id: string;
  matricula: string;
  nomeFuncional?: string | null;
  usuario: {
    nome: string;
  };
};

type ConvocacoesRecessoPanelProps = {
  recesso: {
    emConferencia: boolean;
    id: string;
    ano: number;
    dataInicio: Date;
    dataFim: Date;
    convocacoes: Array<{
      id: string;
      limiteDiarioMinutos: number;
      chefiaResponsavelId: string | null;
      numeroPortaria: string;
      descricao: string | null;
      unidadeId: string | null;
      dataPortaria: Date | null;
      status: string;
      unidade: { sigla: string; nome: string } | null;
      chefiaResponsavel: { usuario: { nome: string } } | null;
      convocados: Array<{
        id: string;
        atualizadoEm: Date;
        minutosTrabalhados: number;
        carga: {
          previsto: number;
          real: number;
          valido: number;
          excesso: number;
        };
        minutosPrevistos: number;
        chefiaId: string | null;
        dataConvocacao: Date;
        escolha: string;
        status: string;
        servidor: {
          id: string;
          matricula: string;
          nomeFuncional?: string | null;
          usuario: { nome: string };
          lotacoes: Array<{ unidade: { sigla: string } }>;
        };
      }>;
    }>;
  };
  chefias: ServidorOption[];
  servidores: ServidorOption[];
  janela?: string;
  unidades: { id: string; sigla: string; nome: string }[];
  podeEditarPortaria: boolean;
  podeGerenciarConvocados: boolean;
};

function agruparConvocadosPorServidor(
  convocados: ConvocacoesRecessoPanelProps["recesso"]["convocacoes"][number]["convocados"],
) {
  const grupos = new Map<
    string,
    {
      servidorId: string;
      nome: string;
      matricula: string;
      unidade: string;
      pecunia: Date[];
      folga: Date[];
      statuses: string[];
      dias: Array<{
        versao: string;
        minutosPrevistos: number;
        chefiaId: string | null;
        dataConvocacao: Date;
        escolha: "PECUNIA" | "FOLGA";
      }>;
    }
  >();

  convocados.forEach((item) => {
    const servidorId = item.servidor.id;
    const grupo = grupos.get(servidorId) ?? {
      servidorId,
      nome: nomeServidor(item.servidor),
      matricula: item.servidor.matricula,
      unidade: item.servidor.lotacoes[0]?.unidade.sigla ?? "-",
      pecunia: [],
      folga: [],
      statuses: [],
      dias: [],
    };

    if (item.escolha === "FOLGA") {
      grupo.folga.push(item.dataConvocacao);
    } else {
      grupo.pecunia.push(item.dataConvocacao);
    }

    grupo.statuses.push(item.status);
    grupo.dias.push({
      versao: item.id + ":" + item.atualizadoEm.toISOString(),
      minutosPrevistos: item.minutosPrevistos,
      chefiaId: item.chefiaId,
      dataConvocacao: item.dataConvocacao,
      escolha: item.escolha === "FOLGA" ? "FOLGA" : "PECUNIA",
    });
    grupos.set(servidorId, grupo);
  });

  return Array.from(grupos.values()).sort((a, b) =>
    a.nome.localeCompare(b.nome),
  );
}

function formatarDatas(datas: Date[]) {
  if (datas.length === 0) {
    return "-";
  }

  return datas
    .sort((a, b) => a.getTime() - b.getTime())
    .map((data) => formatarDataRecesso(data))
    .join(", ");
}

function statusConsolidado(statuses: string[]) {
  const unicos = Array.from(new Set(statuses));
  return unicos.length === 1 ? unicos[0] : "MISTO";
}

export function ConvocacoesRecessoPanel({
  recesso,
  servidores,
  chefias,
  janela,
  unidades,
  podeEditarPortaria,
  podeGerenciarConvocados,
}: ConvocacoesRecessoPanelProps) {
  const filtros = useSearchParams();
  const edicao = {
    convocacaoId: filtros.get("convocacao"),
    servidorId: filtros.get("servidor"),
  };
  const portariaInicial = filtros.get("portaria") ?? undefined;
  const alterarChefiaDe = podeEditarPortaria ? filtros.get("chefia") : null;
  const mostrarLote = !!(
    portariaInicial ||
    filtros.has("lote") ||
    (janela === "servidores" && !alterarChefiaDe && !filtros.has("lista"))
  );
  const selecionada = !edicao.servidorId
    ? recesso.convocacoes.find((p) => p.id === edicao.convocacaoId)
    : undefined;
  const nova =
    filtros.has("nova") ||
    (!mostrarLote && janela === "portarias" && !filtros.has("lista"));
  const caminho = "/recesso-forense/" + recesso.id + "/convocacoes";
  // As trocas de formulário usam os dados já autorizados. A gravação continua no servidor.
  function navegar(event: MouseEvent<HTMLDivElement>) {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const link = (event.target as HTMLElement).closest("a");
    if (!link || link.origin !== location.origin || link.pathname !== caminho)
      return;
    event.preventDefault();
    const url = new URL(link.href);
    if (janela) {
      url.pathname = location.pathname;
      url.searchParams.set(janela, recesso.id);
      if (!link.search) url.searchParams.set("lista", "1");
    }
    if (url.searchParams.has("convocacao") && !url.hash) url.hash = "portaria";
    window.history.pushState(null, "", url);
  }
  useEffect(() => {
    const alvo = location.hash.slice(1);
    if (alvo)
      document.getElementById(alvo)?.scrollIntoView?.({ block: "start" });
  }, [filtros]);
  const publicadas = recesso.convocacoes.filter(
    (p) => p.status === "PUBLICADA",
  );
  const todos = publicadas.flatMap((p) =>
    p.convocados
      .filter((d) => d.status !== "CANCELADO")
      .map((d) => ({ ...d, portaria: p })),
  );
  const porServidor = new Map<string, typeof todos>();
  for (const d of todos) {
    const lista = porServidor.get(d.servidor.id) ?? [];
    lista.push(d);
    porServidor.set(d.servidor.id, lista);
  }
  const resumo = agruparConvocadosPorServidor(todos);
  const chefes = new Map(chefias.map((s) => [s.id, nomeServidor(s)]));
  const escala =
    alterarChefiaDe && podeEditarPortaria
      ? publicadas.flatMap((p) =>
          p.convocados
            .filter(
              (d) =>
                d.servidor.id === alterarChefiaDe && d.status !== "CANCELADO",
            )
            .map((d) => ({
              ...d,
              chefe: d.chefiaId ?? p.chefiaResponsavelId ?? "",
            })),
        )
      : [];
  const opcoes = escala.length
    ? chefias
        .filter((s) => s.id !== alterarChefiaDe)
        .map((s) => ({
          value: s.id,
          label: nomeServidor(s) + " · " + s.matricula,
        }))
    : [];
  const portarias = publicadas.map((p) => ({
    id: p.id,
    numero: p.numeroPortaria,
    limite: p.limiteDiarioMinutos,
    data: p.dataPortaria ? formatarDataRecesso(p.dataPortaria) : "",
    unidade: p.unidade?.sigla,
    chefiaPadrao: p.chefiaResponsavelId,
  }));
  return (
    <div className="space-y-6" onClickCapture={navegar}>
      {podeEditarPortaria && janela !== "servidores" && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">
            Portarias de convocação · {recesso.convocacoes.length}
          </h2>
          <Link
            prefetch={false}
            href={caminho + "?nova=1#portaria"}
            className="rounded-xl bg-[#007a33] px-4 py-2 text-sm font-semibold text-white"
          >
            + Nova portaria
          </Link>
        </div>
      )}
      {podeEditarPortaria &&
        (selecionada || nova || !recesso.convocacoes.length) && (
          <div id="portaria" className="scroll-mt-24">
            <ConvocacaoRecessoForm
              key={selecionada?.id ?? "nova"}
              recessoId={recesso.id}
              action={
                selecionada
                  ? atualizarConvocacaoRecessoAction
                  : criarConvocacaoRecessoAction
              }
              anteriores={publicadas
                .filter((p) => p.id !== selecionada?.id)
                .map((p) => p.numeroPortaria)}
              unidades={unidades}
              servidores={chefias}
              convocacao={selecionada}
            />
          </div>
        )}
      {recesso.emConferencia && <AvisoConferencia />}
      {alterarChefiaDe && escala.length > 0 && (
        <section
          id="chefia-ponto"
          className="scroll-mt-24 space-y-4 rounded-xl border bg-[var(--card)] p-5"
        >
          <h2 className="font-bold">
            Chefia de ponto do recesso · {nomeServidor(escala[0].servidor)}
          </h2>
          <p className="text-sm">
            Escolha qualquer outro servidor ativo. A troca vale para todas as
            portarias do mês e redireciona as pendências. Homologações
            concluídas permanecem registradas com quem as realizou.
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            {[12, 1].map((mes) => {
              const dias = escala.filter(
                (d) => d.dataConvocacao.getUTCMonth() + 1 === mes,
              );
              if (!dias.length) return null;
              const versao = JSON.stringify(
                dias
                  .map(
                    (d) =>
                      d.id + ":" + d.atualizadoEm.toISOString() + ":" + d.chefe,
                  )
                  .sort(),
              );
              return (
                <AlterarChefiaRecesso
                  key={alterarChefiaDe + mes}
                  recessoId={recesso.id}
                  servidorId={alterarChefiaDe}
                  versao={versao}
                  mes={mes}
                  ano={recesso.ano + Number(mes === 1)}
                  atual={
                    dias.every((d) => d.chefe === dias[0].chefe)
                      ? dias[0].chefe
                      : ""
                  }
                  opcoes={opcoes}
                />
              );
            })}
          </div>
          <Link
            prefetch={false}
            className="inline-block text-sm underline"
            href={`/recesso-forense/${recesso.id}/convocacoes`}
          >
            Voltar às convocações
          </Link>
        </section>
      )}
      {recesso.convocacoes.length === 0 && (
        <section className="rounded-xl border bg-[var(--card)] p-8 text-center text-sm text-[var(--muted-foreground)] shadow-sm">
          Nenhuma portaria de convocação cadastrada para este recesso.
        </section>
      )}

      {recesso.convocacoes.map((convocacao) => {
        if (
          janela === "servidores" &&
          !(edicao.servidorId && edicao.convocacaoId === convocacao.id)
        )
          return null;

        const servidorEmEdicao =
          podeGerenciarConvocados && edicao?.convocacaoId === convocacao.id
            ? agruparConvocadosPorServidor(convocacao.convocados).find(
                (item) => item.servidorId === edicao.servidorId,
              )
            : undefined;

        return (
          <section
            key={convocacao.id}
            className="rounded-xl border bg-[var(--card)] shadow-sm"
          >
            <div className="border-b p-5">
              <div className="flex flex-col justify-between gap-3 md:flex-row md:items-start">
                <div>
                  <span className="mb-1 inline-block rounded-full bg-blue-50 px-2 py-1 text-[10px] font-extrabold text-[#002f6c]">
                    {/\[RETIFICADORA|RETIF/i.test(
                      (convocacao.descricao ?? "") +
                        " " +
                        convocacao.numeroPortaria,
                    )
                      ? "RETIFICADORA"
                      : "ORIGINAL"}
                  </span>
                  <h2 className="text-base font-bold">
                    {convocacao.numeroPortaria} · Limite diário{" "}
                    {horas(convocacao.limiteDiarioMinutos)}
                  </h2>
                  <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                    {convocacao.descricao && (
                      <span className="block">{convocacao.descricao}</span>
                    )}
                    {convocacao.dataPortaria
                      ? formatarDataRecesso(convocacao.dataPortaria)
                      : "Sem data"}{" "}
                    - {convocacao.unidade?.sigla ?? "Unidade não informada"} -
                    Chefia:{" "}
                    {convocacao.chefiaResponsavel?.usuario.nome ??
                      "não definida"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {podeGerenciarConvocados &&
                    convocacao.status === "PUBLICADA" && (
                      <Link
                        prefetch={false}
                        className="rounded-xl bg-[#007a33] px-3 py-2 text-xs font-bold text-white"
                        href={`/recesso-forense/${recesso.id}/convocacoes?portaria=${convocacao.id}#nova-convocacao`}
                      >
                        Convocar servidor
                      </Link>
                    )}
                  {podeEditarPortaria && (
                    <Link
                      prefetch={false}
                      href={`/recesso-forense/${recesso.id}/convocacoes?convocacao=${convocacao.id}`}
                      className="inline-flex rounded-md border px-3 py-1.5 text-xs font-semibold text-blue-900 transition hover:bg-[var(--muted)] dark:text-blue-300"
                    >
                      Editar portaria
                    </Link>
                  )}
                  {podeEditarPortaria && (
                    <RemoverVinculo
                      recessoId={recesso.id}
                      convocacaoId={convocacao.id}
                      nome={convocacao.numeroPortaria}
                    />
                  )}
                  <RecessoStatusBadge status={convocacao.status} />
                </div>
              </div>
            </div>

            {servidorEmEdicao && convocacao.status === "PUBLICADA" && (
              <div className="p-5">
                <ConvocadoRecessoForm
                  key={`${convocacao.id}-${servidorEmEdicao?.servidorId ?? "novo"}`}
                  recessoId={recesso.id}
                  convocacaoId={convocacao.id}
                  numero={convocacao.numeroPortaria}
                  limite={convocacao.limiteDiarioMinutos}
                  chefiaPadrao={convocacao.chefiaResponsavelId}
                  anoRecesso={recesso.ano}
                  dataInicio={recesso.dataInicio}
                  dataFim={recesso.dataFim}
                  servidores={servidores}
                  chefias={chefias}
                  servidorIdInicial={servidorEmEdicao?.servidorId}
                  diasIniciais={servidorEmEdicao?.dias}
                  action={convocarServidorRecessoEmLoteAction}
                />
              </div>
            )}
          </section>
        );
      })}
      {mostrarLote &&
        podeGerenciarConvocados &&
        publicadas.length > 0 &&
        !edicao?.servidorId && (
          <NovaConvocacao
            key={portariaInicial ?? "nova"}
            portarias={portarias}
            inicial={portariaInicial}
            vinculos={publicadas.flatMap((p) =>
              p.convocados
                .filter((d) => d.status !== "CANCELADO")
                .map((d) => ({
                  id: d.id,
                  servidorId: d.servidor.id,
                  portariaId: p.id,
                  numero: p.numeroPortaria,
                  data: d.dataConvocacao.toISOString().slice(0, 10),
                })),
            )}
            recessoId={recesso.id}
            anoRecesso={recesso.ano}
            dataInicio={recesso.dataInicio}
            dataFim={recesso.dataFim}
            servidores={servidores}
            chefias={chefias}
            action={convocarServidorRecessoEmLoteAction}
          />
        )}

      {janela !== "portarias" && (
        <section
          id="servidores"
          className="scroll-mt-24 overflow-hidden rounded-2xl border bg-[var(--card)] shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <h2 className="font-extrabold text-[#002f6c] dark:text-blue-200">
              Servidores Convocados no Recesso · {resumo.length}
            </h2>
            {podeGerenciarConvocados && publicadas.length > 0 && (
              <Link
                prefetch={false}
                href={
                  "/recesso-forense/" +
                  recesso.id +
                  "/convocacoes?lote=1#nova-convocacao"
                }
                className="rounded-xl bg-[#002f6c] px-3 py-2 text-xs font-bold text-white"
              >
                + Convocar servidor
              </Link>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-xs [&_td]:p-3 [&_th]:p-3">
              <thead className="bg-[var(--muted)] text-[11px] uppercase">
                <tr>
                  {[
                    "Servidor",
                    "Unidade",
                    "Portaria",
                    "Chefias (Dez / Jan)",
                    "Dez / Jan",
                    "Pecúnia",
                    "Folga",
                    "Previstas / Espelho / Válidas",
                    "Status",
                    ...(podeGerenciarConvocados ? ["Ações"] : []),
                  ].map((v) => (
                    <th key={v}>{v}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {resumo.map((item) => {
                  const dias = porServidor.get(item.servidorId)!;
                  const portarias = [...new Set(dias.map((d) => d.portaria))];
                  const total = (campo: keyof (typeof dias)[number]["carga"]) =>
                    dias.reduce((s, d) => s + d.carga[campo], 0);
                  const excesso = total("excesso");
                  const base = "/recesso-forense/" + recesso.id;
                  return (
                    <tr
                      key={item.servidorId}
                      className="border-t hover:bg-[var(--muted)]"
                    >
                      <td>
                        <strong className="block">{item.nome}</strong>
                        {item.matricula}
                      </td>
                      <td>{item.unidade}</td>
                      <td>
                        {portarias.map((p) => p.numeroPortaria).join(", ")}
                      </td>
                      <td>
                        {[12, 1].map((m) => {
                          const d = dias.find(
                            (d) => d.dataConvocacao.getUTCMonth() + 1 === m,
                          );
                          return (
                            <div key={m}>
                              {m === 12 ? "Dez" : "Jan"} ·{" "}
                              {d
                                ? (chefes.get(
                                    d.chefiaId ??
                                      d.portaria.chefiaResponsavelId ??
                                      "",
                                  ) ?? "Não definida")
                                : "—"}
                            </div>
                          );
                        })}
                      </td>
                      <td>
                        {[12, 1]
                          .map(
                            (m) =>
                              dias.filter(
                                (d) => d.dataConvocacao.getUTCMonth() + 1 === m,
                              ).length,
                          )
                          .join(" / ")}
                      </td>
                      {[item.pecunia, item.folga].map((datas, i) => (
                        <td key={i}>
                          <details>
                            <summary className="cursor-pointer font-semibold">
                              {datas.length}d
                            </summary>
                            {formatarDatas(datas)}
                            {i === 1 && datas.length > 0 && (
                              <span className="block font-semibold">
                                {diasDeFolga(
                                  dias.filter(
                                    (d) =>
                                      d.escolha === "FOLGA" &&
                                      d.carga.valido > 0,
                                  ).length,
                                )}{" "}
                                dia(s) de folga previstos
                              </span>
                            )}
                          </details>
                        </td>
                      ))}
                      <td className="whitespace-nowrap tabular-nums">
                        {horas(total("previsto"))} / {horas(total("real"))} /{" "}
                        <strong>{horas(total("valido"))}</strong>
                        {excesso > 0 && (
                          <p className="font-semibold text-amber-800 dark:text-amber-300">
                            Excesso diário acumulado · {horas(excesso)}
                          </p>
                        )}
                      </td>
                      <td>
                        <RecessoStatusBadge
                          status={statusConsolidado(item.statuses)}
                        />
                      </td>
                      {podeGerenciarConvocados && (
                        <td className="space-y-2">
                          {portarias.map((p) => (
                            <Link
                              prefetch={false}
                              key={p.id}
                              className="block font-semibold text-blue-800 dark:text-blue-200"
                              href={
                                base +
                                "/convocacoes?convocacao=" +
                                p.id +
                                "&servidor=" +
                                item.servidorId +
                                "#convocado-form-" +
                                p.id
                              }
                            >
                              Alterar{" "}
                              {portarias.length > 1 ? p.numeroPortaria : ""}
                            </Link>
                          ))}
                          {podeEditarPortaria && (
                            <>
                              <Link
                                prefetch={false}
                                className="block font-semibold underline"
                                href={
                                  base +
                                  "/convocacoes?chefia=" +
                                  item.servidorId +
                                  "#chefia-ponto"
                                }
                              >
                                Alterar chefia
                              </Link>
                              <RemoverVinculo
                                recessoId={recesso.id}
                                servidorId={item.servidorId}
                                nome={item.nome}
                              />
                            </>
                          )}
                          <Link
                            className="block underline"
                            href={base + "/espelho?servidor=" + item.servidorId}
                          >
                            Espelho
                          </Link>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!resumo.length && (
            <p className="p-6 text-center text-sm">
              Nenhum servidor convocado neste recesso.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
