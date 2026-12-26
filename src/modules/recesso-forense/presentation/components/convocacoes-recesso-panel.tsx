"use client";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type MouseEvent } from "react";
import {
  ArrowLeft,
  CalendarDays,
  ClipboardList,
  Pencil,
  Search,
  UserCog,
  UserPlus,
} from "lucide-react";
import { PortariasSheet } from "./portarias-sheet";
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

export type ConvocacoesRecessoPanelProps = {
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

function normalizar(valor: string) {
  return valor.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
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
  const [busca, setBusca] = useState("");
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
  const termos = normalizar(busca).split(/\s+/);
  const filtrados = resumo.filter(({ nome, matricula }) => {
    const texto = normalizar(nome + " " + matricula);
    return termos.every((t) => texto.includes(t));
  });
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
  const botaoPortarias = janela !== "servidores" && (
    <PortariasSheet
      key={filtros.toString()}
      recesso={recesso}
      unidades={unidades}
      chefias={chefias}
      podeEditarPortaria={podeEditarPortaria}
      podeGerenciarConvocados={podeGerenciarConvocados}
    />
  );
  return (
    <div className="space-y-3" onClickCapture={navegar}>
      {janela === "portarias" && botaoPortarias}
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
            className="inline-flex items-center gap-2 text-sm underline"
            href={`/recesso-forense/${recesso.id}/convocacoes`}
          >
            <ArrowLeft size={15} /> Voltar às convocações
          </Link>
        </section>
      )}
      {recesso.convocacoes.map((convocacao) => {
        if (
          !podeGerenciarConvocados ||
          !edicao.servidorId ||
          edicao.convocacaoId !== convocacao.id ||
          convocacao.status !== "PUBLICADA"
        )
          return null;
        const servidorEmEdicao = agruparConvocadosPorServidor(
          convocacao.convocados,
        ).find((item) => item.servidorId === edicao.servidorId);
        if (!servidorEmEdicao) return null;
        return (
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
              Servidores convocados{" "}
              <span
                aria-live="polite"
                className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-[#007a33]"
              >
                {busca.trim() ? filtrados.length + " de " : ""}
                {resumo.length}
              </span>
            </h2>
            <label className="flex min-w-0 flex-auto items-center gap-2 rounded-xl border bg-[var(--background)] px-3 focus-within:ring-2 focus-within:ring-blue-500 sm:max-w-sm">
              <Search
                aria-hidden
                size={17}
                className="shrink-0 text-[var(--muted-foreground)]"
              />
              <input
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                aria-label="Pesquisar servidor convocado"
                placeholder="Buscar por nome ou matrícula"
                className="h-10 w-full min-w-0 border-0 bg-transparent text-sm outline-none"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              {busca && (
                <button
                  type="button"
                  onClick={() => setBusca("")}
                  className="rounded-xl border px-3 py-2 text-xs font-semibold"
                >
                  Limpar busca
                </button>
              )}
              {botaoPortarias}
              {podeGerenciarConvocados && publicadas.length > 0 && (
                <Link
                  prefetch={false}
                  href={
                    "/recesso-forense/" +
                    recesso.id +
                    "/convocacoes?lote=1#nova-convocacao"
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-[#007a33] px-3 py-2 text-xs font-bold text-white"
                >
                  <UserPlus size={16} /> Convocar servidor
                </Link>
              )}
            </div>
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
                {filtrados.map((item) => {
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
                            <summary
                              className="flex cursor-pointer items-center gap-1 font-semibold"
                              title="Ver datas"
                            >
                              <CalendarDays size={14} />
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
                              className="flex items-center gap-1.5 font-semibold text-blue-800 hover:underline dark:text-blue-200"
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
                              <Pencil size={14} /> Alterar{" "}
                              {portarias.length > 1 ? p.numeroPortaria : ""}
                            </Link>
                          ))}
                          {podeEditarPortaria && (
                            <>
                              <Link
                                prefetch={false}
                                className="flex items-center gap-1.5 font-semibold hover:underline"
                                href={
                                  base +
                                  "/convocacoes?chefia=" +
                                  item.servidorId +
                                  "#chefia-ponto"
                                }
                              >
                                <UserCog size={15} /> Alterar chefia
                              </Link>
                              <RemoverVinculo
                                recessoId={recesso.id}
                                servidorId={item.servidorId}
                                nome={item.nome}
                              />
                            </>
                          )}
                          <Link
                            className="flex items-center gap-1.5 font-semibold hover:underline"
                            href={base + "/espelho?servidor=" + item.servidorId}
                          >
                            <ClipboardList size={14} /> Espelho
                          </Link>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!filtrados.length && (
            <p className="p-6 text-center text-sm">
              {" "}
              {resumo.length
                ? "Nenhum convocado encontrado. Confira o nome ou a matrícula."
                : !publicadas.length && podeEditarPortaria
                  ? "Cadastre uma portaria e publique-a para convocar servidores."
                  : "Nenhum servidor convocado neste recesso."}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
