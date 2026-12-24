"use client";

import { horas } from "../../application/services/apuracao-recesso";

import { useActionState, useState } from "react";
import { X, Loader2, Pencil, Save, UserPlus } from "lucide-react";
import { SearchableSelect } from "@/components/ui";
import { nomeServidor } from "@/modules/servidores/application/services/nome-servidor.service";

import type { RecessoFormState } from "../../application/schemas/recesso-forense.schema";

type UnidadeOption = {
  id: string;
  sigla: string;
  nome: string;
};

type ServidorOption = {
  id: string;
  matricula: string;
  nomeFuncional?: string | null;
  usuario: {
    nome: string;
  };
};

type ConvocacaoRecessoFormProps = {
  onCancelar?: () => void;
  anteriores?: string[];
  recessoId: string;
  action: (
    state: RecessoFormState,
    formData: FormData,
  ) => Promise<RecessoFormState>;
  unidades: UnidadeOption[];
  servidores: ServidorOption[];
  convocacao?: {
    id: string;
    numeroPortaria: string;
    dataPortaria: Date | null;
    unidadeId: string | null;
    limiteDiarioMinutos: number;
    chefiaResponsavelId: string | null;
    descricao: string | null;
  };
};

const estadoInicial: RecessoFormState = {
  sucesso: false,
  mensagem: null,
};

function erro(estado: RecessoFormState, campo: string) {
  return estado.erros?.[campo]?.[0];
}

export function ConvocacaoRecessoForm({
  recessoId,
  action,
  unidades,
  onCancelar,
  anteriores = [],
  servidores,
  convocacao,
}: ConvocacaoRecessoFormProps) {
  const [estado, formAction, pendente] = useActionState(action, estadoInicial);
  const editando = Boolean(convocacao);
  const numeroPortaria = String(
    estado.campos?.numeroPortaria ?? convocacao?.numeroPortaria ?? "",
  );
  const dataPortaria = String(
    estado.campos?.dataPortaria ??
      convocacao?.dataPortaria?.toISOString().slice(0, 10) ??
      "",
  );
  const unidadeId = String(
    estado.campos?.unidadeId ?? convocacao?.unidadeId ?? "",
  );
  const chefiaResponsavelId = String(
    estado.campos?.chefiaResponsavelId ?? convocacao?.chefiaResponsavelId ?? "",
  );
  const descricao = String(
    estado.campos?.descricao ?? convocacao?.descricao ?? "",
  );

  const prefixo = descricao.match(/^\[RETIFICADORA(?: de ([^\]]+))?\]\s*/i);
  const [retifica, setRetifica] = useState(Boolean(prefixo));
  const [origem, setOrigem] = useState(prefixo?.[1] ?? "");
  const [ementa, setEmenta] = useState(
    descricao.slice(prefixo?.[0].length ?? 0),
  );
  return (
    <form
      action={formAction}
      className="rounded-xl border bg-[var(--card)] p-6 shadow-sm"
    >
      <input type="hidden" name="recessoId" value={recessoId} />
      {convocacao && (
        <input type="hidden" name="convocacaoId" value={convocacao.id} />
      )}

      <div className="flex items-center gap-2">
        {editando ? (
          <Pencil className="size-5 text-blue-900 dark:text-blue-300" />
        ) : (
          <UserPlus className="size-5 text-blue-900 dark:text-blue-300" />
        )}
        <h2 className="text-lg font-bold">
          {editando
            ? "Editar portaria de convocação"
            : "Nova portaria de convocação"}
        </h2>
      </div>

      {!editando && (
        <p className="mt-2 text-sm">
          Cadastre cada nova portaria, inclusive as de alteração, sem substituir
          o ato anterior.
        </p>
      )}
      {estado.mensagem && (
        <p className="mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {estado.mensagem}
        </p>
      )}

      <input
        type="hidden"
        name="descricao"
        value={
          (retifica
            ? "[RETIFICADORA" + (origem ? " de " + origem : "") + "] "
            : "") + ementa
        }
      />
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <label className="text-sm font-semibold">
          Natureza da portaria
          <select
            value={retifica ? "retificadora" : "original"}
            onChange={(e) => setRetifica(e.target.value === "retificadora")}
            className="mt-2 block h-11 w-full rounded-xl border bg-[var(--card)] px-3"
          >
            <option value="original">Portaria original</option>
            <option value="retificadora">Portaria retificadora</option>
          </select>
        </label>
        {retifica ? (
          <label className="text-sm font-semibold">
            Retifica qual portaria?
            <select
              className="mt-2 block h-11 w-full rounded-xl border bg-[var(--card)] px-3"
              value={origem}
              onChange={(e) => setOrigem(e.target.value)}
            >
              <option value="">Não informada</option>
              {[
                ...new Set([
                  ...anteriores,
                  ...(prefixo?.[1] ? [prefixo[1]] : []),
                ]),
              ].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div />
        )}
        <div className="space-y-2">
          <label htmlFor="numeroPortaria" className="text-sm font-semibold">
            Número da portaria
          </label>
          <input
            id="numeroPortaria"
            name="numeroPortaria"
            defaultValue={numeroPortaria}
            className="h-11 w-full rounded-md border bg-[var(--card)] px-3 text-sm"
            required
          />
          {erro(estado, "numeroPortaria") && (
            <p className="text-sm text-red-600">
              {erro(estado, "numeroPortaria")}
            </p>
          )}
        </div>

        <div className="space-y-2">
          <label htmlFor="dataPortaria" className="text-sm font-semibold">
            Data da portaria
          </label>
          <input
            id="dataPortaria"
            name="dataPortaria"
            type="date"
            defaultValue={dataPortaria}
            className="h-11 w-full rounded-md border bg-[var(--card)] px-3 text-sm"
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="unidadeId" className="text-sm font-semibold">
            Unidade
          </label>
          <SearchableSelect
            key={`unidade-${convocacao?.id ?? "nova"}-${unidadeId}`}
            id="unidadeId"
            name="unidadeId"
            defaultValue={unidadeId}
            placeholder="Todas / não informada"
            searchPlaceholder="Pesquisar por sigla ou nome..."
            emptyMessage="Nenhuma unidade encontrada."
            options={unidades.map((unidade) => ({
              value: unidade.id,
              label: `${unidade.sigla} - ${unidade.nome}`,
              searchText: `${unidade.sigla} ${unidade.nome}`,
            }))}
          />
        </div>

        <div className="space-y-2">
          <label
            htmlFor="chefiaResponsavelId"
            className="text-sm font-semibold"
          >
            Chefia do recesso
          </label>
          <SearchableSelect
            key={`chefia-${convocacao?.id ?? "nova"}-${chefiaResponsavelId}`}
            id="chefiaResponsavelId"
            name="chefiaResponsavelId"
            defaultValue={chefiaResponsavelId}
            placeholder="Definir depois"
            searchPlaceholder="Pesquisar por matrícula ou nome..."
            options={servidores.map((servidor) => ({
              value: servidor.id,
              label: `${servidor.matricula} — ${nomeServidor(servidor)}`,
            }))}
          />
        </div>

        <div className="space-y-2 md:col-span-2">
          <label className="block text-sm font-semibold">
            Limite diário por servidor
            <input
              className="ml-3 rounded-md border p-2"
              type="time"
              name="limiteDiario"
              min="00:01"
              required
              defaultValue={String(
                estado.campos?.limiteDiario ??
                  horas(convocacao?.limiteDiarioMinutos ?? 420),
              )}
            />
          </label>
          <label htmlFor="descricao" className="text-sm font-semibold">
            Ementa / Observação
          </label>
          <textarea
            id="descricao"
            onChange={(e) => setEmenta(e.target.value)}
            rows={3}
            value={ementa}
            className="w-full rounded-md border bg-[var(--card)] px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="mt-5 flex justify-end gap-3">
        {onCancelar && (
          <button
            type="button"
            onClick={onCancelar}
            className="inline-flex items-center gap-2 rounded-md border px-4 py-2 text-sm font-semibold hover:bg-[var(--muted)]"
          >
            <X size={16} />
            Cancelar
          </button>
        )}
        <button
          type="submit"
          disabled={pendente}
          className="inline-flex items-center gap-2 rounded-md bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-950 disabled:opacity-70"
        >
          {pendente ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Save className="size-4" />
          )}
          {editando ? "Atualizar portaria" : "Cadastrar nova portaria"}
        </button>
      </div>
    </form>
  );
}
