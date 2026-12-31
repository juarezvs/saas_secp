"use client";
import { useSearchParams } from "next/navigation";
import { useActionState, useEffect, useState, type MouseEvent } from "react";
import {
  ArrowLeft,
  CalendarDays,
  ClipboardList,
  Pencil,
  Search,
  UserCog,
  UserPlus,
} from "lucide-react";
import { SearchableSelect } from "@/components/ui";
import { alterarChefiaRecessoAction } from "../../application/actions/recesso-forense.actions";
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
          lotacoes: Array<{ unidade: { id?: string; sigla: string } }>;
        };
      }>;
    }>;
  };
  chefias: ServidorOption[];
  servidores: ServidorOption[];
  janela?: string;
  caminhos?: Record<string, string>;
  unidades: { id: string; sigla: string; nome: string }[];
  podeEditarPortaria: boolean;
  podeGerenciarConvocados: boolean;
};

function linkServidor(
  caminho: string,
  servidorId: string,
  portariaId: string,
  individual = false,
) {
  const params = new URLSearchParams({
    convocacao: portariaId,
    servidor: servidorId,
  });
  if (individual) params.set("individual", "1");
  return caminho + "?" + params + "#convocado-form-" + portariaId;
}

type Portaria = ConvocacoesRecessoPanelProps["recesso"]["convocacoes"][number];
type DiaComPortaria = Portaria["convocados"][number] & { portaria: Portaria };

function EscalaPortarias({
  caminho,
  dias,
  portarias,
  ativa,
  podeEditar,
}: {
  caminho: string;
  dias: DiaComPortaria[];
  portarias: Portaria[];
  ativa: string | null;
  podeEditar: boolean;
}) {
  const servidor = dias[0].servidor;
  const visiveis = dias
    .filter((d) => !ativa || d.portaria.id === ativa)
    .sort((a, b) => a.dataConvocacao.getTime() - b.dataConvocacao.getTime());
  const total = visiveis.reduce((s, d) => s + d.carga.previsto, 0);
  const botao =
    "inline-flex min-h-9 items-center rounded-xl border px-3 text-xs font-semibold hover:bg-[var(--muted)] aria-[current=page]:border-[#002f6c] aria-[current=page]:bg-[#002f6c] aria-[current=page]:text-white";
  return (
    <section
      aria-label="Convocações por portaria"
      className="space-y-3 rounded-2xl border bg-[var(--card)] p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-[#002f6c] dark:text-blue-200">
          {nomeServidor(servidor)} · {servidor.matricula}
        </h2>
        <Link
          href={caminho + "#servidores"}
          className="inline-flex items-center gap-1 text-xs font-semibold hover:underline"
        >
          <ArrowLeft size={14} />
          Voltar à lista
        </Link>
      </div>
      <nav
        aria-label="Filtrar convocações por portaria"
        className="flex flex-wrap gap-2"
      >
        <Link
          prefetch={false}
          className={botao}
          aria-current={!ativa ? "page" : undefined}
          href={linkServidor(caminho, servidor.id, portarias[0].id)}
        >
          Todas as portarias ({portarias.length})
        </Link>
        {portarias.map((p) => (
          <Link
            key={p.id}
            prefetch={false}
            className={botao}
            aria-current={ativa === p.id ? "page" : undefined}
            href={linkServidor(caminho, servidor.id, p.id, true)}
          >
            Portaria {p.numeroPortaria}
          </Link>
        ))}
      </nav>
      <p role="status" className="text-sm font-semibold">
        {visiveis.length}{" "}
        {visiveis.length === 1 ? "dia convocado" : "dias convocados"} ·{" "}
        {horas(total)} previstas
      </p>
      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {visiveis.map((d) => (
          <li
            key={d.id}
            className="flex min-w-0 flex-col gap-1 rounded-xl border bg-[var(--muted)]/40 p-3 text-xs"
          >
            <strong className="text-sm tabular-nums">
              {formatarDataRecesso(d.dataConvocacao)}
            </strong>
            <Link
              href={linkServidor(caminho, servidor.id, d.portaria.id, true)}
              prefetch={false}
              className="break-words text-blue-800 underline dark:text-blue-200"
            >
              Portaria {d.portaria.numeroPortaria}
            </Link>
            <span>
              {d.escolha === "FOLGA"
                ? "Folga"
                : d.escolha === "PECUNIA"
                  ? "Pecúnia"
                  : "Pendente"}{" "}
              · {horas(d.carga.previsto)}
            </span>
          </li>
        ))}
      </ol>
      {podeEditar && (
        <p className="text-xs text-[var(--muted-foreground)]">
          {ativa
            ? "A edição abaixo se aplica à portaria selecionada."
            : "Selecione uma portaria para editar a convocação."}
        </p>
      )}
    </section>
  );
}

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
  caminhos = {},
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
  const [marcados, marcar] = useState<string[]>([]);
  const [competencia, escolher] = useState("12");
  const [resultado, salvar, pendente] = useActionState(
    async (
      _: { sucesso: boolean; mensagem: string | null; chave: string },
      dados: FormData,
    ) => {
      const retorno = await alterarChefiaRecessoAction(
        { sucesso: false, mensagem: null },
        dados,
      );
      return { ...retorno, chave: marcados.join() + competencia };
    },
    { sucesso: false, mensagem: null, chave: "" },
  );
  const [busca, setBusca] = useState("");
  const [dataFiltro, setDataFiltro] = useState("");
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
  const filtrados = resumo.filter(
    ({ nome, matricula, dias, servidorId, unidade }) => {
      if (
        dataFiltro &&
        !dias.some(
          (d) => d.dataConvocacao.toISOString().slice(0, 10) === dataFiltro,
        )
      )
        return false;
      const idUnidade =
        porServidor.get(servidorId)?.[0].servidor.lotacoes[0]?.unidade.id;
      const texto = normalizar(
        [nome, matricula, unidade, caminhos[idUnidade ?? ""]].join(" "),
      );
      return termos.every((t) => texto.includes(t));
    },
  );
  const selecao = new Set(marcados);
  const selecionados = filtrados.filter((item) => selecao.has(item.servidorId));
  const lote = selecionados.flatMap((item) => {
    const dias = porServidor
      .get(item.servidorId)!
      .filter(
        (d) =>
          competencia === "ambas" ||
          String(d.dataConvocacao.getUTCMonth() + 1) === competencia,
      );
    return dias.length ? [{ ...item, dias }] : [];
  });
  const versaoLote = JSON.stringify(
    lote
      .flatMap((item) =>
        item.dias.map(
          (d) =>
            d.id +
            ":" +
            d.atualizadoEm.toISOString() +
            ":" +
            (d.chefiaId ?? d.portaria.chefiaResponsavelId ?? ""),
        ),
      )
      .sort(),
  );
  const diasServidor = edicao.servidorId
    ? (porServidor.get(edicao.servidorId) ?? [])
    : [];
  const portariasServidor = [...new Set(diasServidor.map((d) => d.portaria))];
  const selecionada = portariasServidor.find(
    (p) => p.id === edicao.convocacaoId,
  );
  const consolidado =
    portariasServidor.length > 1 && filtros.get("individual") !== "1";
  const diasPortaria = diasServidor.filter((d) => d.portaria === selecionada);
  const vinculos = todos.map((d) => ({
    id: d.id,
    servidorId: d.servidor.id,
    portariaId: d.portaria.id,
    numero: d.portaria.numeroPortaria,
    data: d.dataConvocacao.toISOString().slice(0, 10),
  }));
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
            className="mr-5 inline-flex items-center gap-2 rounded-lg bg-blue-900 px-3 py-2 text-sm font-semibold text-white"
            href={caminho + "#servidor-" + alterarChefiaDe}
            onClick={() => {
              if (
                !filtrados.some((item) => item.servidorId === alterarChefiaDe)
              ) {
                setBusca("");
                setDataFiltro("");
              }
            }}
          >
            Ir pra o servidor
          </Link>
          <Link
            prefetch={false}
            className="inline-flex items-center gap-2 text-sm underline"
            href={`/recesso-forense/${recesso.id}/convocacoes`}
          >
            <ArrowLeft size={15} /> Voltar às convocações
          </Link>
        </section>
      )}
      {selecionada && edicao.servidorId && (
        <div
          id={"convocado-form-" + selecionada.id}
          className="scroll-mt-24 space-y-3"
        >
          {portariasServidor.length > 1 && (
            <EscalaPortarias
              caminho={caminho}
              dias={diasServidor}
              portarias={portariasServidor}
              ativa={consolidado ? null : selecionada.id}
              podeEditar={podeGerenciarConvocados}
            />
          )}
          {!consolidado && podeGerenciarConvocados && (
            <ConvocadoRecessoForm
              key={selecionada.id + "-" + edicao.servidorId}
              recessoId={recesso.id}
              convocacaoId={selecionada.id}
              numero={selecionada.numeroPortaria}
              limite={selecionada.limiteDiarioMinutos}
              chefiaPadrao={selecionada.chefiaResponsavelId}
              anoRecesso={recesso.ano}
              dataInicio={recesso.dataInicio}
              dataFim={recesso.dataFim}
              servidores={servidores}
              chefias={chefias}
              servidorIdInicial={edicao.servidorId}
              diasIniciais={agruparConvocadosPorServidor(diasPortaria)[0].dias}
              vinculos={vinculos.filter(
                (v) =>
                  v.servidorId === edicao.servidorId &&
                  v.portariaId !== selecionada.id,
              )}
              action={convocarServidorRecessoEmLoteAction}
            />
          )}
        </div>
      )}
      {mostrarLote &&
        podeGerenciarConvocados &&
        publicadas.length > 0 &&
        !edicao?.servidorId && (
          <NovaConvocacao
            key={portariaInicial ?? "nova"}
            portarias={portarias}
            inicial={portariaInicial}
            vinculos={vinculos}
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
                {busca.trim() || dataFiltro ? filtrados.length + " de " : ""}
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
                onChange={(e) => {
                  marcar([]);
                  setBusca(e.target.value);
                }}
                aria-label="Pesquisar servidor convocado"
                placeholder="Nome, matrícula ou unidade"
                className="h-10 w-full min-w-0 border-0 bg-transparent text-sm outline-none"
              />
            </label>
            <label className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-xl border bg-[var(--background)] px-3 text-xs font-semibold focus-within:ring-2 focus-within:ring-blue-500">
              Data da convocação
              <input
                type="date"
                value={dataFiltro}
                min={recesso.dataInicio.toISOString().slice(0, 10)}
                max={recesso.dataFim.toISOString().slice(0, 10)}
                onChange={(e) => {
                  marcar([]);
                  setDataFiltro(e.target.value);
                }}
                className="h-10 min-w-0 bg-transparent text-sm font-normal outline-none"
              />
            </label>
            <div className="flex flex-wrap gap-2">
              {(busca || dataFiltro) && (
                <button
                  type="button"
                  onClick={() => {
                    marcar([]);
                    setBusca("");
                    setDataFiltro("");
                  }}
                  className="rounded-xl border px-3 py-2 text-xs font-semibold"
                >
                  Limpar filtros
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
          {podeEditarPortaria && selecionados.length > 0 && (
            <form
              id="chefia-em-lote"
              action={salvar}
              className="scroll-mt-40 space-y-3 border-t bg-[var(--muted)] p-4 text-sm"
            >
              <input type="hidden" name="recessoId" value={recesso.id} />
              <input type="hidden" name="versao" value={versaoLote} />
              {lote.map((item) => (
                <input
                  key={item.servidorId}
                  type="hidden"
                  name="servidorId"
                  value={item.servidorId}
                />
              ))}
              <div className="flex flex-wrap items-center gap-3">
                <strong>
                  Alterar chefia em lote · {selecionados.length} na seleção
                </strong>
                <button
                  type="button"
                  className="underline"
                  onClick={() => marcar([])}
                >
                  Limpar seleção
                </button>
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <label className="grid gap-1">
                  Competência
                  <select
                    name="mes"
                    value={competencia}
                    onChange={(e) => escolher(e.target.value)}
                    className="h-10 rounded-lg border bg-[var(--card)] px-2"
                  >
                    <option value="12">Dezembro de {recesso.ano}</option>
                    <option value="1">Janeiro de {recesso.ano + 1}</option>
                    <option value="ambas">Dezembro e janeiro</option>
                  </select>
                </label>
                <div className="grid w-full max-w-sm gap-1">
                  <label htmlFor="chefia-lote">Nova chefia</label>
                  <SearchableSelect
                    id="chefia-lote"
                    name="chefiaId"
                    required
                    key={marcados.join() + competencia}
                    options={chefias
                      .filter((s) => !selecao.has(s.id))
                      .map((s) => ({
                        value: s.id,
                        label: nomeServidor(s) + " · " + s.matricula,
                      }))}
                    placeholder="Selecionar servidor ativo"
                    searchPlaceholder="Nome ou matrícula"
                  />
                </div>
                <button
                  disabled={pendente || !lote.length}
                  className="rounded-lg bg-blue-900 px-4 py-2 font-semibold text-white disabled:opacity-50"
                >
                  {pendente
                    ? "Salvando…"
                    : "Aplicar a " +
                      lote.length +
                      (lote.length === 1 ? " servidor" : " servidores")}
                </button>
              </div>
              <p className="text-xs">
                A troca vale para todas as portarias da competência, mesmo com
                filtro de data. Homologações concluídas são preservadas.
              </p>
              {lote.length !== selecionados.length && (
                <p role="status">
                  Sem convocação no período, ficam de fora{" "}
                  {selecionados
                    .filter(
                      (s) => !lote.some((l) => l.servidorId === s.servidorId),
                    )
                    .map((s) => s.nome)
                    .join(", ")}
                  .
                </p>
              )}
              {resultado.chave === marcados.join() + competencia &&
                resultado.mensagem && (
                  <p role="status" className="font-semibold">
                    {resultado.mensagem}
                  </p>
                )}
            </form>
          )}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-xs [&_td]:p-3 [&_th]:p-3">
              <thead className="bg-[var(--muted)] text-[11px] uppercase">
                <tr>
                  {podeEditarPortaria && (
                    <th>
                      <input
                        type="checkbox"
                        aria-label="Selecionar todos os servidores filtrados"
                        disabled={!filtrados.length || pendente}
                        checked={
                          !!filtrados.length &&
                          selecionados.length === filtrados.length
                        }
                        onChange={(e) =>
                          marcar(
                            e.target.checked
                              ? filtrados.map((i) => i.servidorId)
                              : [],
                          )
                        }
                      />
                    </th>
                  )}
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
                      id={"servidor-" + item.servidorId}
                      className="scroll-mt-40 border-t hover:bg-[var(--muted)] target:bg-amber-100 dark:target:bg-blue-950"
                    >
                      {podeEditarPortaria && (
                        <td>
                          <input
                            type="checkbox"
                            disabled={pendente}
                            checked={selecao.has(item.servidorId)}
                            aria-label={"Selecionar " + item.nome}
                            onChange={(e) =>
                              marcar(
                                e.target.checked
                                  ? [...marcados, item.servidorId]
                                  : marcados.filter(
                                      (id) => id !== item.servidorId,
                                    ),
                              )
                            }
                          />
                          {selecao.has(item.servidorId) && (
                            <button
                              type="button"
                              className="block text-xs underline"
                              onClick={() =>
                                document
                                  .getElementById("chefia-em-lote")
                                  ?.scrollIntoView({ block: "start" })
                              }
                            >
                              Lote
                            </button>
                          )}
                        </td>
                      )}
                      <td>
                        <strong className="block">{item.nome}</strong>
                        {item.matricula}
                      </td>
                      <td>{item.unidade}</td>
                      <td>
                        {portarias.length === 1 ? (
                          portarias[0].numeroPortaria
                        ) : (
                          <div className="flex flex-col items-start gap-1.5">
                            <Link
                              prefetch={false}
                              className="font-semibold text-blue-800 hover:underline dark:text-blue-200"
                              href={linkServidor(
                                caminho,
                                item.servidorId,
                                portarias[0].id,
                              )}
                            >
                              Todas ({portarias.length})
                            </Link>
                            {portarias.map((p) => (
                              <Link
                                key={p.id}
                                prefetch={false}
                                className="underline underline-offset-2"
                                href={linkServidor(
                                  caminho,
                                  item.servidorId,
                                  p.id,
                                  true,
                                )}
                              >
                                {p.numeroPortaria}
                              </Link>
                            ))}
                          </div>
                        )}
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
                        <td className="w-px">
                          <div
                            role="group"
                            aria-label={"Ações de " + item.nome}
                            className="grid min-w-56 grid-cols-2 gap-1.5 text-[11px] [&>a]:inline-flex [&>a]:min-h-8 [&>a]:items-center [&>a]:justify-center [&>a]:gap-1 [&>a]:rounded-lg [&>a]:border [&>a]:px-1.5 [&>a]:text-center [&>a]:font-semibold [&_svg]:shrink-0"
                          >
                            <Link
                              prefetch={false}
                              className="border-blue-200 bg-blue-50 text-[#002f6c] hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200"
                              href={linkServidor(
                                caminho,
                                item.servidorId,
                                portarias[0].id,
                              )}
                            >
                              <Pencil size={14} />{" "}
                              {portarias.length > 1 ? "Convocações" : "Alterar"}
                            </Link>
                            {podeEditarPortaria && (
                              <Link
                                prefetch={false}
                                className="bg-[var(--card)] hover:bg-[var(--muted)]"
                                href={
                                  base +
                                  "/convocacoes?chefia=" +
                                  item.servidorId +
                                  "#chefia-ponto"
                                }
                              >
                                <UserCog size={15} /> Alterar chefia
                              </Link>
                            )}
                            <Link
                              prefetch={false}
                              className="bg-[var(--card)] hover:bg-[var(--muted)]"
                              href={
                                base + "/espelho?servidor=" + item.servidorId
                              }
                            >
                              <ClipboardList size={14} /> Espelho
                            </Link>
                            {podeEditarPortaria && (
                              <RemoverVinculo
                                recessoId={recesso.id}
                                servidorId={item.servidorId}
                                nome={item.nome}
                              />
                            )}
                          </div>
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
                ? "Nenhum convocado encontrado. Confira a data, o nome ou a matrícula."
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
