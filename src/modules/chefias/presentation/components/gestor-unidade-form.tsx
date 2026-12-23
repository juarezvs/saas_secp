"use client";

import { JuizesSarh } from "./juizes-sarh";
import { useActionState, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { SearchableSelect } from "@/components/ui";
import { nomeServidor } from "@/modules/servidores/application/services/nome-servidor.service";
import {
  papeisGestao,
  type GestorUnidadeFormState,
} from "../../application/schemas/gestor-unidade.schema";

type UnidadeItem = {
  id: string;
  sigla: string;
  nome: string;
  tipo: string;
  orgaoId?: string;
};

type ServidorItem = {
  id: string;
  matricula: string;
  nomeFuncional?: string | null;
  usuario: {
    nome: string;
    email: string | null;
  };
  lotacoes: {
    unidade: {
      sigla: string;
    };
  }[];
};

type GestorUnidadeFormProps = {
  action: (
    state: GestorUnidadeFormState,
    formData: FormData,
  ) => Promise<GestorUnidadeFormState>;
  unidades: UnidadeItem[];
  servidores: ServidorItem[];
  unidadeFixaId?: string;
};

const estadoInicial: GestorUnidadeFormState = {
  sucesso: false,
  mensagem: null,
};

const rotulosPapel: Record<string, string> = {
  GESTOR_TITULAR: "Gestor titular",
  GESTOR_SUBSTITUTO: "Gestor substituto",
  DELEGADO_CHEFIA: "Delegado da chefia",
};

function obterErro(erros: Record<string, string[]> | undefined, campo: string) {
  return erros?.[campo]?.[0];
}

export function GestorUnidadeForm({
  action,
  unidades,
  servidores,
  unidadeFixaId,
}: GestorUnidadeFormProps) {
  const [estado, formAction, pendente] = useActionState(action, estadoInicial);

  const [unidadeId, setUnidade] = useState(
    unidadeFixaId ?? estado.campos?.unidadeId ?? "",
  );
  const [servidorId, setServidor] = useState(estado.campos?.servidorId ?? "");
  const orgaoId = unidades.find((u) => u.id === unidadeId)?.orgaoId;
  return (
    <form
      action={formAction}
      className="space-y-4 rounded-xl border bg-[var(--card)] p-5 text-[var(--card-foreground)] shadow-sm"
    >
      <div>
        <h2 className="text-lg font-bold">Vincular chefia</h2>
        <p className="mt-1 text-sm leading-6 text-[var(--muted-foreground)]">
          Cadastre gestor titular, substituto ou delegado responsável por
          validações e homologações da unidade.
        </p>
      </div>

      {estado.mensagem && (
        <div
          role="alert"
          className={`rounded-lg border p-3 text-sm ${
            estado.sucesso
              ? "border-green-200 bg-green-50 text-green-700 dark:border-green-900 dark:bg-green-950 dark:text-green-300"
              : "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
          }`}
        >
          {estado.mensagem}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2 md:col-span-2">
          <label htmlFor="unidadeId" className="text-sm font-semibold">
            Unidade
          </label>

          {unidadeFixaId && (
            <input type="hidden" name="unidadeId" value={unidadeFixaId} />
          )}

          <SearchableSelect
            id="unidadeId"
            name="unidadeId"
            value={unidadeId}
            onValueChange={(v) => {
              setUnidade(v);
              setServidor("");
            }}
            disabled={Boolean(unidadeFixaId)}
            required
            placeholder="Selecione a unidade"
            searchPlaceholder="Pesquisar por sigla, nome ou tipo..."
            options={unidades.map((unidade) => ({
              value: unidade.id,
              label: `${unidade.sigla} - ${unidade.nome}`,
              searchText: `${unidade.sigla} ${unidade.nome} ${unidade.tipo}`,
            }))}
          />

          {obterErro(estado.erros, "unidadeId") && (
            <p className="text-sm text-red-600">
              {obterErro(estado.erros, "unidadeId")}
            </p>
          )}
        </div>

        <div className="space-y-2 md:col-span-2">
          {orgaoId && (
            <JuizesSarh
              key={orgaoId}
              orgaoId={orgaoId}
              onIncluir={setServidor}
            />
          )}
          <label htmlFor="servidorId" className="text-sm font-semibold">
            Servidor ou juiz
          </label>

          <SearchableSelect
            id="servidorId"
            name="servidorId"
            value={servidorId}
            onValueChange={setServidor}
            required
            placeholder="Selecione o servidor"
            searchPlaceholder="Pesquisar por matrícula, nome ou lotação..."
            options={servidores.map((servidor) => {
              const lotacaoAtual = servidor.lotacoes[0]?.unidade.sigla;
              return {
                value: servidor.id,
                label: `${servidor.matricula} — ${nomeServidor(servidor)}${
                  lotacaoAtual ? ` (${lotacaoAtual})` : ""
                }`,
              };
            })}
          />

          {obterErro(estado.erros, "servidorId") && (
            <p className="text-sm text-red-600">
              {obterErro(estado.erros, "servidorId")}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="papel" className="text-sm font-semibold">
            Papel
          </label>

          <SearchableSelect
            id="papel"
            name="papel"
            defaultValue={estado.campos?.papel ?? "GESTOR_TITULAR"}
            placeholder="Selecione o papel"
            searchPlaceholder="Pesquisar papel..."
            emptyMessage="Nenhum papel encontrado."
            options={papeisGestao.map((papel) => ({
              value: papel,
              label: rotulosPapel[papel] ?? papel,
              searchText: papel,
            }))}
            required
          />

          {obterErro(estado.erros, "papel") && (
            <p className="text-sm text-red-600">
              {obterErro(estado.erros, "papel")}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="dataInicio" className="text-sm font-semibold">
            Data de início
          </label>

          <input
            id="dataInicio"
            name="dataInicio"
            type="date"
            defaultValue={estado.campos?.dataInicio ?? ""}
            className="h-11 w-full rounded-md border bg-[var(--card)] px-3 text-sm outline-none transition focus:border-blue-800 focus:ring-2 focus:ring-blue-800/20"
            required
          />

          {obterErro(estado.erros, "dataInicio") && (
            <p className="text-sm text-red-600">
              {obterErro(estado.erros, "dataInicio")}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="dataFim" className="text-sm font-semibold">
            Data final
          </label>

          <input
            id="dataFim"
            name="dataFim"
            type="date"
            defaultValue={estado.campos?.dataFim ?? ""}
            className="h-11 w-full rounded-md border bg-[var(--card)] px-3 text-sm outline-none transition focus:border-blue-800 focus:ring-2 focus:ring-blue-800/20"
          />

          {obterErro(estado.erros, "dataFim") && (
            <p className="text-sm text-red-600">
              {obterErro(estado.erros, "dataFim")}
            </p>
          )}
        </div>

        <label className="flex items-center gap-3 rounded-lg border bg-[var(--muted)] p-4 text-sm">
          <input
            type="checkbox"
            name="ativo"
            defaultChecked={estado.campos?.ativo ?? true}
            className="size-4 rounded border-slate-300"
          />

          <span>
            <span className="block font-semibold">Vínculo ativo</span>
            <span className="text-xs text-[var(--muted-foreground)]">
              Chefias ativas poderão ser usadas nas próximas etapas de aprovação
              e homologação.
            </span>
          </span>
        </label>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={pendente}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-blue-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-950 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {pendente ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Plus className="size-4" aria-hidden="true" />
          )}
          Vincular chefia
        </button>
      </div>
    </form>
  );
}
