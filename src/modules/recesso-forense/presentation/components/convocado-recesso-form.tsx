"use client";

import { useActionState, useMemo, useState } from "react";
import {
  Loader2,
  Search,
  UserPlus,
  X,
  Save,
  CheckCircle2,
  CirclePlus,
  Banknote,
  CalendarDays,
  UserRound,
} from "lucide-react";
import {
  diasDeFolga,
  horas,
  minutos,
} from "../../application/services/apuracao-recesso";
import { SearchableSelect } from "@/components/ui";
import Link from "next/link";

import { nomeServidor } from "@/modules/servidores/application/services/nome-servidor.service";
import type { RecessoFormState } from "../../application/schemas/recesso-forense.schema";

type ServidorOption = {
  id: string;
  matricula: string;
  nomeFuncional?: string | null;
  usuario: {
    nome: string;
  };
};

type EscolhaRecesso = "PECUNIA" | "FOLGA";

type DiaRecesso = {
  iso: string;
  rotulo: string;
  semana: string;
};

type DiaConvocadoInicial = {
  versao: string;
  minutosPrevistos: number;
  chefiaId: string | null;
  dataConvocacao: Date | string;
  escolha: EscolhaRecesso;
};

type Portaria = {
  id: string;
  numero: string;
  limite: number;
  chefiaPadrao: string | null;
  data: string;
  unidade?: string;
};
type Vinculo = {
  id: string;
  servidorId: string;
  portariaId: string;
  numero: string;
  data: string;
};
export function NovaConvocacao({
  portarias,
  inicial,
  ...props
}: Omit<
  ConvocadoRecessoFormProps,
  "convocacaoId" | "numero" | "limite" | "chefiaPadrao"
> & { portarias: Portaria[]; inicial?: string }) {
  const [id, setId] = useState(
    inicial ?? (portarias.length === 1 ? portarias[0].id : ""),
  );
  const selecionada = portarias.find((p) => p.id === id);
  return (
    <section id="nova-convocacao" className="space-y-3 scroll-mt-24">
      <label className="block text-sm font-semibold">
        Portaria da convocação
        <select
          className="mt-2 block w-full rounded-md border bg-[var(--card)] p-3"
          value={selecionada?.id ?? ""}
          onChange={(e) => setId(e.target.value)}
        >
          <option value="" disabled>
            Selecione a portaria para convocar o servidor
          </option>
          {portarias.map((p) => (
            <option key={p.id} value={p.id}>
              {[p.numero, p.data, p.unidade, horas(p.limite) + " por dia"]
                .filter(Boolean)
                .join(" · ")}
            </option>
          ))}
        </select>
      </label>
      {selecionada && (
        <ConvocadoRecessoForm
          key={
            selecionada.id +
            "-" +
            selecionada.limite +
            "-" +
            selecionada.chefiaPadrao
          }
          {...props}
          numero={selecionada.numero}
          convocacaoId={selecionada.id}
          limite={selecionada.limite}
          chefiaPadrao={selecionada.chefiaPadrao}
        />
      )}
    </section>
  );
}

type ConvocadoRecessoFormProps = {
  numero: string;
  vinculos?: Vinculo[];
  limite: number;
  chefiaPadrao: string | null;
  recessoId: string;
  convocacaoId: string;
  anoRecesso: number;
  dataInicio: Date | string;
  dataFim: Date | string;
  chefias: ServidorOption[];
  servidores: ServidorOption[];
  servidorIdInicial?: string;
  diasIniciais?: DiaConvocadoInicial[];
  action: (
    state: RecessoFormState,
    formData: FormData,
  ) => Promise<RecessoFormState>;
};

const estadoInicial: RecessoFormState = {
  sucesso: false,
  mensagem: null,
};

function erro(estado: RecessoFormState, campo: string) {
  return estado.erros?.[campo]?.[0];
}

function criarDataUtc(data: Date | string) {
  const iso = typeof data === "string" ? data : data.toISOString();
  const [ano, mes, dia] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, dia));
}

function formatarDia(data: Date) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(data);
}

function formatarSemana(data: Date) {
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    timeZone: "UTC",
  }).format(data);
}

function gerarDiasRecesso(dataInicio: Date | string, dataFim: Date | string) {
  const dias: DiaRecesso[] = [];
  const cursor = criarDataUtc(dataInicio);
  const fim = criarDataUtc(dataFim);

  while (cursor <= fim) {
    dias.push({
      iso: cursor.toISOString().slice(0, 10),
      rotulo: formatarDia(cursor),
      semana: formatarSemana(cursor),
    });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return dias;
}

function mapearDiasIniciais(dias: DiaConvocadoInicial[] | undefined) {
  return (dias ?? []).reduce<Record<string, EscolhaRecesso>>((acc, dia) => {
    acc[criarDataUtc(dia.dataConvocacao).toISOString().slice(0, 10)] =
      dia.escolha;
    return acc;
  }, {});
}

function rotuloServidor(servidor: ServidorOption) {
  return `${servidor.matricula} - ${nomeServidor(servidor)}`;
}

export function ConvocadoRecessoForm({
  recessoId,
  numero,
  vinculos = [],
  convocacaoId,
  anoRecesso,
  dataInicio,
  dataFim,
  servidores,
  chefias,
  limite,
  chefiaPadrao,
  servidorIdInicial,
  diasIniciais,
  action,
}: ConvocadoRecessoFormProps) {
  const [estado, formAction, pendente] = useActionState(action, estadoInicial);
  const servidorInicial = servidores.find(
    (servidor) => servidor.id === servidorIdInicial,
  );
  const [servidorId, setServidorId] = useState(servidorIdInicial ?? "");
  const [servidorBusca, setServidorBusca] = useState(
    servidorInicial ? rotuloServidor(servidorInicial) : "",
  );
  const [listaServidoresAberta, setListaServidoresAberta] = useState(false);
  const [tabelaMontada, setTabelaMontada] = useState(
    Boolean(servidorIdInicial),
  );
  const [diasSelecionados, setDiasSelecionados] = useState<
    Record<string, EscolhaRecesso>
  >(() => mapearDiasIniciais(diasIniciais));

  const diasRecesso = useMemo(
    () => gerarDiasRecesso(dataInicio, dataFim),
    [dataInicio, dataFim],
  );

  const [padrao, setPadrao] = useState(horas(limite));
  const [limites, setLimites] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      (diasIniciais ?? []).map((d) => [
        criarDataUtc(d.dataConvocacao).toISOString().slice(0, 10),
        horas(d.minutosPrevistos || limite),
      ]),
    ),
  );
  const diasConvocados = useMemo(
    () =>
      Object.entries(diasSelecionados).map(([dataConvocacao, escolha]) => ({
        dataConvocacao,
        minutosPrevistos: minutos(limites[dataConvocacao] ?? padrao),
        escolha,
      })),
    [diasSelecionados, limites, padrao],
  );

  const opcoesChefia = useMemo(
    () =>
      chefias
        .filter((s) => s.id !== servidorId)
        .map((s) => ({ value: s.id, label: rotuloServidor(s) })),
    [chefias, servidorId],
  );
  const folgasPrevistas = diasDeFolga(
    diasConvocados.filter(
      (d) => d.escolha === "FOLGA" && d.minutosPrevistos > 0,
    ).length,
  );
  const minutosPecunia = diasConvocados.reduce(
    (n, d) => n + (d.escolha === "PECUNIA" ? d.minutosPrevistos || 0 : 0),
    0,
  );

  const servidoresFiltrados = useMemo(() => {
    const termo = servidorBusca.trim().toLocaleLowerCase("pt-BR");

    if (!termo) {
      return servidores.slice(0, 12);
    }

    return servidores
      .filter((servidor) =>
        `${servidor.matricula} ${nomeServidor(servidor)}`
          .toLocaleLowerCase("pt-BR")
          .includes(termo),
      )
      .slice(0, 12);
  }, [servidorBusca, servidores]);

  const existentes = vinculos.filter(
    (v) => v.servidorId === servidorId && diasSelecionados[v.data],
  );
  function selecionarServidor(servidor: ServidorOption) {
    setLimites({});
    setPadrao(horas(limite));
    setServidorId(servidor.id);
    setServidorBusca(rotuloServidor(servidor));
    setListaServidoresAberta(false);
    setTabelaMontada(true);
    setDiasSelecionados({});
  }

  function alternarData(data: string) {
    setDiasSelecionados((atual) => {
      const proximo = { ...atual };

      if (proximo[data]) {
        delete proximo[data];
      } else {
        proximo[data] = "PECUNIA";
      }

      return proximo;
    });
  }

  function alternarEscolha(data: string) {
    setDiasSelecionados((atual) => ({
      ...atual,
      [data]: atual[data] === "FOLGA" ? "PECUNIA" : "FOLGA",
    }));
  }

  const servidorSelecionado = servidores.find(
    (servidor) => servidor.id === servidorId,
  );
  const podeSalvar = servidorId && diasConvocados.length > 0 && !pendente;

  return (
    <form
      action={formAction}
      className="rounded-xl border bg-[var(--card)] p-5 shadow-sm"
    >
      {servidorIdInicial && (
        <input type="hidden" name="editarServidor" value={servidorIdInicial} />
      )}
      {servidorIdInicial && (
        <input
          type="hidden"
          name="versaoDias"
          value={JSON.stringify(diasIniciais?.map((d) => d.versao).sort())}
        />
      )}
      <input type="hidden" name="recessoId" value={recessoId} />
      <input type="hidden" name="convocacaoId" value={convocacaoId} />
      <input type="hidden" name="anoRecesso" value={anoRecesso} />
      <input
        type="hidden"
        name="diasConvocados"
        value={JSON.stringify(diasConvocados)}
      />
      <input type="hidden" name="servidorId" value={servidorId} />

      <div
        id={servidorIdInicial ? undefined : `convocado-form-${convocacaoId}`}
        className="flex scroll-mt-24 flex-col gap-3 md:flex-row md:items-start md:justify-between"
      >
        <div>
          <h3 className="font-bold">
            {servidorIdInicial
              ? "Editar servidor convocado"
              : "Convocar servidor em lote"}{" "}
            · Portaria {numero}
          </h3>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            {servidorIdInicial
              ? "Ajuste as datas convocadas e alterne entre Pecúnia e Folga antes de salvar."
              : "Selecione o servidor e marque as datas da convocação no calendário."}
          </p>
        </div>
        <div className="rounded-md border bg-[var(--muted)] px-3 py-2 text-sm font-semibold">
          {diasConvocados.length} data(s) selecionada(s)
        </div>
      </div>

      {servidorIdInicial && servidorSelecionado && (
        <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-100">
          <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
            <div>
              <p className="font-semibold">Modo edição ativo</p>
              <p className="mt-1">
                Editando a convocação de {nomeServidor(servidorSelecionado)}.
                Desmarcar uma data remove o servidor daquele dia do recesso.
              </p>
            </div>
            <Link
              href={`/recesso-forense/${recessoId}/convocacoes`}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm font-semibold text-[var(--foreground)] hover:bg-[var(--muted)] focus-visible:ring-2"
            >
              <X size={16} /> Cancelar edição
            </Link>
          </div>
        </div>
      )}

      {estado.mensagem && (
        <p
          className={`mt-3 rounded-md border p-3 text-sm ${
            estado.sucesso
              ? "border-green-200 bg-green-50 text-green-700"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {estado.mensagem}
        </p>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-[minmax(0,1fr)_160px_180px]">
        <div className="space-y-2">
          <label
            htmlFor={`servidor-${convocacaoId}`}
            className="text-sm font-semibold"
          >
            Servidor
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
            <input
              id={`servidor-${convocacaoId}`}
              type="search"
              value={servidorBusca}
              disabled={Boolean(servidorIdInicial)}
              onChange={(event) => {
                setServidorBusca(event.target.value);
                setServidorId("");
                setTabelaMontada(false);
                setDiasSelecionados({});
                setListaServidoresAberta(true);
              }}
              onFocus={() => {
                if (!servidorIdInicial) {
                  setListaServidoresAberta(true);
                }
              }}
              className="h-11 w-full rounded-md border bg-[var(--card)] pl-9 pr-3 text-sm disabled:cursor-not-allowed disabled:opacity-70"
              placeholder="Pesquise por matrícula ou nome"
              aria-label="Pesquisar servidor por matrícula ou nome"
              autoComplete="off"
              required={!servidorIdInicial}
            />

            {listaServidoresAberta && !servidorIdInicial && (
              <div className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-md border bg-[var(--card)] shadow-lg">
                {servidoresFiltrados.map((servidor) => (
                  <button
                    key={servidor.id}
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => selecionarServidor(servidor)}
                    className="flex w-full flex-col px-3 py-2 text-left text-sm transition hover:bg-[var(--muted)] focus:bg-[var(--muted)] focus:outline-none"
                  >
                    <span className="font-semibold">
                      <UserRound size={14} className="mr-1 inline" />
                      {nomeServidor(servidor)}
                    </span>
                    <span className="font-mono text-xs text-[var(--muted-foreground)]">
                      {servidor.matricula}
                    </span>
                  </button>
                ))}

                {servidoresFiltrados.length === 0 && (
                  <div className="px-3 py-4 text-sm text-[var(--muted-foreground)]">
                    Nenhum servidor encontrado.
                  </div>
                )}
              </div>
            )}
          </div>
          {!servidorId && servidorBusca && !servidorIdInicial && (
            <p className="text-xs text-[var(--muted-foreground)]">
              Selecione um servidor na lista para habilitar a convocação.
            </p>
          )}
          {erro(estado, "servidorId") && (
            <p className="text-sm text-red-600">{erro(estado, "servidorId")}</p>
          )}
        </div>

        <div className="space-y-2">
          <label
            htmlFor={`minutos-${convocacaoId}`}
            className="text-sm font-semibold"
          >
            Limite para todos os dias
          </label>
          <input
            id={`minutos-${convocacaoId}`}
            type="time"
            required
            min="00:01"
            value={padrao}
            onChange={(e) => {
              setPadrao(e.target.value);
              setLimites({});
            }}
            className="h-11 w-full rounded-md border bg-[var(--card)] px-3 text-sm"
          />
        </div>

        <div className="flex items-end">
          <Link
            className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm"
            href={"/recesso-forense/" + recessoId + "/convocacoes"}
          >
            <X size={16} /> Fechar
          </Link>
        </div>
      </div>

      <div className="mt-4 space-y-2">
        <label
          htmlFor={`observacao-${convocacaoId}`}
          className="text-sm font-semibold"
        >
          Observação
        </label>
        <textarea
          id={`observacao-${convocacaoId}`}
          name="observacao"
          rows={2}
          className="w-full rounded-md border bg-[var(--card)] px-3 py-2 text-sm"
          placeholder="Informação administrativa opcional sobre a convocação."
        />
      </div>

      <input
        type="hidden"
        name="minutosPrevistos"
        value={minutos(padrao) || 0}
      />
      {tabelaMontada && (
        <div className="my-4 grid gap-4 md:grid-cols-2">
          {[12, 1].map((mes) => (
            <div key={mes}>
              <label
                className="text-sm font-semibold"
                htmlFor={convocacaoId + mes}
              >
                Chefia de ponto · {mes === 12 ? "Dezembro" : "Janeiro"}
              </label>
              <SearchableSelect
                key={servidorId + mes}
                id={convocacaoId + mes}
                name={"chefia" + mes}
                defaultValue={
                  diasIniciais?.find(
                    (d) =>
                      criarDataUtc(d.dataConvocacao).getUTCMonth() + 1 === mes,
                  )?.chefiaId ??
                  chefiaPadrao ??
                  ""
                }
                placeholder="Selecionar chefia"
                options={opcoesChefia}
              />
            </div>
          ))}
        </div>
      )}
      {tabelaMontada && servidorSelecionado && (
        <div className="mt-5 overflow-hidden rounded-lg border">
          <div className="border-b bg-[var(--muted)] px-4 py-3">
            <p className="text-sm font-semibold">
              Datas do recesso para {nomeServidor(servidorSelecionado)}
            </p>
            <p className="text-xs text-[var(--muted-foreground)]">
              Selecione as datas e alterne entre Pecúnia e Folga. O limite
              diário pode ser ajustado em cada data.
            </p>
            <p
              aria-live="polite"
              className="mt-2 text-sm font-semibold tabular-nums"
            >
              Se cumprir a escala · {folgasPrevistas} dia(s) de folga ·{" "}
              {horas(minutosPecunia)} em pecúnia
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-3 md:grid-cols-6 xl:grid-cols-9">
            {diasRecesso.map((dia) => {
              const escolha = diasSelecionados[dia.iso];
              return (
                <div
                  key={dia.iso}
                  className={
                    "space-y-2 rounded-xl border p-2 text-center text-xs " +
                    (escolha === "PECUNIA"
                      ? "border-blue-400 bg-blue-50 text-blue-950"
                      : escolha === "FOLGA"
                        ? "border-emerald-400 bg-emerald-50 text-emerald-950"
                        : "border-slate-200")
                  }
                >
                  <button
                    type="button"
                    aria-pressed={!!escolha}
                    aria-label={"Convocar em " + dia.rotulo}
                    className="w-full"
                    onClick={() => alternarData(dia.iso)}
                  >
                    <strong className="block text-base">
                      {dia.rotulo.slice(0, 5)}
                    </strong>
                    <span className="block capitalize">
                      {dia.semana.slice(0, 3)} ·{" "}
                      {dia.iso.slice(5, 7) === "12" ? "DEZ" : "JAN"}
                    </span>
                    <span className="mt-2 inline-flex flex-wrap items-center justify-center gap-1 text-[11px]">
                      {escolha ? (
                        <CheckCircle2 size={12} />
                      ) : (
                        <CirclePlus size={12} />
                      )}
                      {escolha ? "Selecionado" : "Selecionar"}
                    </span>
                  </button>
                  {escolha && (
                    <>
                      <button
                        type="button"
                        aria-label={"Alternar opção de " + dia.rotulo}
                        onClick={() => alternarEscolha(dia.iso)}
                        className={
                          "w-full rounded-lg py-1 font-bold text-white " +
                          (escolha === "PECUNIA"
                            ? "bg-[#002f6c]"
                            : "bg-[#007a33]")
                        }
                      >
                        {escolha === "FOLGA" ? (
                          <CalendarDays className="mr-1 inline" size={13} />
                        ) : (
                          <Banknote className="mr-1 inline" size={13} />
                        )}
                        {escolha === "FOLGA" ? "Folga" : "Pecúnia"}
                      </button>
                      <input
                        type="time"
                        className="w-full min-w-0 rounded-md border bg-white p-1 text-xs"
                        aria-label={"Limite de " + dia.rotulo}
                        min="00:01"
                        required
                        value={limites[dia.iso] ?? padrao}
                        onChange={(e) =>
                          setLimites({ ...limites, [dia.iso]: e.target.value })
                        }
                      />
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {erro(estado, "diasConvocados") && (
        <p className="mt-3 text-sm text-red-600">
          {erro(estado, "diasConvocados")}
        </p>
      )}

      {existentes.map((v) =>
        v.portariaId === convocacaoId ? (
          <p className="mt-3 text-sm text-amber-800" key={v.id}>
            O dia {v.data.split("-").reverse().join("/")} já consta nesta
            portaria. Desmarque a data ou use Editar na lista de servidores.
          </p>
        ) : (
          <label
            key={v.id + v.portariaId}
            className="mt-3 flex gap-2 rounded border border-amber-400 p-3 text-sm"
          >
            <input
              type="checkbox"
              name="transferir"
              required
              value={v.id + ":" + v.portariaId + ":" + v.data}
            />
            Confirmo a transferência de {v.data.split("-").reverse().join("/")}{" "}
            da portaria {v.numero} para {numero}, com os limites, a chefia e o
            tipo de compensação selecionados.
          </label>
        ),
      )}
      <div className="mt-4 flex justify-end">
        <button
          type="submit"
          disabled={!podeSalvar}
          className="inline-flex items-center gap-2 rounded-md border px-4 py-2 text-sm font-semibold transition hover:bg-[var(--muted)] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {pendente ? (
            <Loader2 className="size-4 animate-spin" />
          ) : servidorIdInicial ? (
            <Save className="size-4" />
          ) : (
            <UserPlus className="size-4" />
          )}
          {servidorIdInicial ? "Salvar alterações" : "Salvar convocação"}
        </button>
      </div>
    </form>
  );
}
