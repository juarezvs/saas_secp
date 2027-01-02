"use client";

import { useState, type ReactElement } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Modal } from "@/components/ui/modal";
import { AlterarChefiaRecesso } from "./alterar-chefia-recesso";
import { horas } from "../../application/services/apuracao-recesso";
import { limiteMensal } from "../../application/services/limite-pecunia";
import { AvisoLimiteRecesso } from "./aviso-limite-recesso";
import { ChevronRight, Search } from "lucide-react";

export type CompetenciaRecesso = {
  pendencia?: "envio" | "homologacao";
  chefia?: string;
  troca?: { recessoId: string; atual: string; versao: string };
  dias: number;
  minutosPrevistos: number;
  situacao: string;
  conteudo: ReactElement;
};

type Cartao = {
  id: string;
  nome: string;
  matricula: string;
  podeVerAusencia: boolean;
  periodos: Partial<Record<12 | 1, CompetenciaRecesso>>;
};
function normalizar(valor: string) {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}
export function ListaAcompanhamentoRecesso({
  ano,
  cartoes,
  opcoes = [],
}: {
  ano: number;
  cartoes: Cartao[];
  opcoes?: { value: string; label: string }[];
}) {
  const [busca, setBusca] = useState("");
  const [dezembro, setDezembro] = useState(true);
  const [janeiro, setJaneiro] = useState(true);
  const [envio, setEnvio] = useState(false);
  const [homologacao, setHomologacao] = useState(false);
  const [editar, setEditar] = useState<{ id: string; mes: 12 | 1 } | null>(
    null,
  );
  const alvo = cartoes.find((c) => c.id === editar?.id);
  const troca = editar && alvo?.periodos[editar.mes]?.troca;
  function corresponde(p?: CompetenciaRecesso) {
    return (
      p &&
      ((!envio && !homologacao) ||
        (envio && p.pendencia === "envio") ||
        (homologacao && p.pendencia === "homologacao"))
    );
  }
  const meses = ([12, 1] as const).filter((m) =>
    m === 12 ? dezembro : janeiro,
  );
  const termos = normalizar(busca).split(/\s+/);
  const filtrados = cartoes.filter((c) => {
    if (!meses.some((m) => corresponde(c.periodos[m]))) return false;
    const texto = normalizar(c.nome + " " + c.matricula);
    return termos.every((t) => texto.includes(t));
  });
  return (
    <>
      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-[var(--card)] p-4">
        <label className="min-w-0 flex-auto basis-52 space-y-1.5 text-xs font-semibold">
          <span>Localizar servidor</span>
          <span className="relative block">
            <Search
              aria-hidden="true"
              className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted-foreground)]"
            />
            <input
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Nome ou matrícula"
              className="h-10 w-full rounded-xl border bg-[var(--card)] pl-9 pr-3 font-normal"
            />
          </span>
        </label>
        <fieldset className="min-w-0 text-xs">
          <legend className="mb-1.5 font-semibold">Períodos do recesso</legend>
          <div className="flex flex-wrap gap-x-5">
            <label className="flex h-10 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                className="size-4"
                checked={dezembro}
                onChange={(e) => setDezembro(e.target.checked)}
              />
              Dezembro/{ano}
            </label>
            <label className="flex h-10 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                className="size-4"
                checked={janeiro}
                onChange={(e) => setJaneiro(e.target.checked)}
              />
              Janeiro/{ano + 1}
            </label>
          </div>
        </fieldset>
        <fieldset className="text-xs">
          <legend className="mb-1.5 font-semibold">Pendências</legend>
          <div className="flex flex-wrap gap-x-5">
            <label className="flex h-10 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                className="size-4"
                checked={envio}
                onChange={(e) => setEnvio(e.target.checked)}
              />
              Falta enviar espelho
            </label>
            <label className="flex h-10 cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                className="size-4"
                checked={homologacao}
                onChange={(e) => setHomologacao(e.target.checked)}
              />
              Pendente de homologação pela chefia
            </label>
          </div>
        </fieldset>
        <button
          type="button"
          disabled={!busca && dezembro && janeiro && !envio && !homologacao}
          onClick={() => {
            setBusca("");
            setEnvio(false);
            setHomologacao(false);
            setDezembro(true);
            setJaneiro(true);
          }}
          className="h-10 rounded-xl border px-3 text-xs font-semibold disabled:opacity-50"
        >
          Limpar filtros
        </button>
      </div>
      {editar && alvo && troca && (
        <Modal
          open
          onOpenChange={(open) => {
            if (!open) setEditar(null);
          }}
          title="Alterar chefia"
          description={
            alvo.nome +
            " · " +
            alvo.matricula +
            " · Todas as portarias desta competência"
          }
        >
          <AlterarChefiaRecesso
            {...troca}
            servidorId={alvo.id}
            mes={editar.mes}
            ano={ano + Number(editar.mes === 1)}
            opcoes={opcoes.filter((o) => o.value !== alvo.id)}
          />
        </Modal>
      )}
      <p role="status" className="text-sm text-[var(--muted-foreground)]">
        {!meses.length
          ? "Selecione pelo menos um período."
          : !cartoes.length
            ? "Nenhuma competência disponível neste perfil."
            : !filtrados.length
              ? "Nenhum servidor encontrado com os filtros selecionados."
              : filtrados.length === 1
                ? "1 servidor"
                : filtrados.length + " servidores"}
      </p>
      {filtrados.length > 0 && (
        <div className="overflow-x-auto rounded-xl border bg-[var(--card)] shadow-sm">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">
              Convocados por competência do recesso
            </caption>
            <thead className="bg-[var(--muted)]">
              <tr>
                <th scope="col" className="min-w-44 px-4 py-3">
                  Servidor
                </th>
                {meses.map((m) => (
                  <th
                    scope="col"
                    key={m}
                    className="min-w-48 border-l px-4 py-3"
                  >
                    {competencia(ano, m)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtrados.map((c) => (
                <tr key={c.id} className="border-t hover:bg-[var(--muted)]/30">
                  <th scope="row" className="px-4 py-3 font-semibold">
                    {c.nome}
                    <span className="mt-1 block text-xs font-normal text-[var(--muted-foreground)]">
                      {c.matricula}
                    </span>
                  </th>
                  {meses.map((m) => {
                    const periodo = c.periodos[m];
                    const rotulo = competencia(ano, m);
                    const ultrapassou =
                      periodo && periodo.minutosPrevistos > limiteMensal;
                    return (
                      <td key={m} className="border-l p-0">
                        {periodo && corresponde(periodo) ? (
                          <>
                            <Sheet>
                              <SheetTrigger asChild>
                                <button
                                  type="button"
                                  aria-label={
                                    rotulo +
                                    " · " +
                                    c.nome +
                                    " · " +
                                    c.matricula +
                                    (ultrapassou
                                      ? ` · Previsão acima do limite de ${limiteMensal / 60}h em pecúnia`
                                      : "")
                                  }
                                  className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left hover:bg-blue-500/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600"
                                >
                                  <span>
                                    <span className="font-semibold tabular-nums text-blue-800 dark:text-blue-300">
                                      {periodo.dias}{" "}
                                      {periodo.dias === 1 ? "dia" : "dias"} ·{" "}
                                      {horas(periodo.minutosPrevistos)} h
                                      {ultrapassou && <AvisoLimiteRecesso />}
                                    </span>
                                    {periodo.chefia && (
                                      <span className="ml-2 inline-block text-xs font-medium">
                                        Chefia · {periodo.chefia}
                                      </span>
                                    )}
                                    <span className="mt-1 block text-xs text-[var(--muted-foreground)]">
                                      {periodo.situacao}
                                    </span>
                                  </span>
                                  <ChevronRight
                                    aria-hidden
                                    className="size-4 shrink-0"
                                  />
                                </button>
                              </SheetTrigger>
                              <SheetContent className="right-0 left-auto w-full max-w-4xl border-r-0 border-l data-[state=closed]:translate-x-full">
                                <div className="border-b px-5 py-4 pr-14">
                                  <SheetTitle className="text-lg font-bold">
                                    {c.nome}
                                  </SheetTitle>
                                  <SheetDescription className="text-sm text-[var(--muted-foreground)]">
                                    {c.matricula} · {rotulo}
                                  </SheetDescription>
                                </div>
                                <section className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
                                  {periodo.conteudo}
                                </section>
                              </SheetContent>
                            </Sheet>
                            {periodo.troca && (
                              <button
                                type="button"
                                className="mb-3 ml-4 rounded-lg border px-3 py-1.5 text-xs font-semibold hover:bg-blue-500/10"
                                onClick={() => setEditar({ id: c.id, mes: m })}
                              >
                                Alterar chefia
                              </button>
                            )}
                          </>
                        ) : (
                          <span className="block px-4 py-3 text-xs text-[var(--muted-foreground)]">
                            {periodo
                              ? "—"
                              : c.podeVerAusencia
                                ? "Sem convocação neste período."
                                : "Período indisponível neste perfil."}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
function competencia(ano: number, mes: 12 | 1) {
  return mes === 12 ? "Dezembro/" + ano : "Janeiro/" + (ano + 1);
}
