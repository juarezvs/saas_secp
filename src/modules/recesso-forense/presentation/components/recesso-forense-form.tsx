"use client";

import { useActionState, useState } from "react";
import { Loader2, Save } from "lucide-react";

import type { RecessoFormState } from "../../application/schemas/recesso-forense.schema";

type RecessoForenseFormProps = {
  inicial?: {
    id?: string;
    ano: number;
    status: string;
    orgaoId: string | null;
    observacao: string | null;
  };
  action: (
    state: RecessoFormState,
    formData: FormData,
  ) => Promise<RecessoFormState>;
  orgaos: Array<{
    id: string;
    sigla: string;
    nome: string;
  }>;
};

const estadoInicial: RecessoFormState = {
  sucesso: false,
  mensagem: null,
};

function erro(estado: RecessoFormState, campo: string) {
  return estado.erros?.[campo]?.[0];
}

export function RecessoForenseForm({
  action,
  orgaos,
  inicial,
}: RecessoForenseFormProps) {
  const [estado, formAction, pendente] = useActionState(action, estadoInicial);
  const [ano, setAno] = useState(
    String(inicial?.ano ?? new Date().getFullYear()),
  );
  const valido =
    /^\d{4}$/.test(ano) && Number(ano) >= 2024 && Number(ano) <= 2100;
  const orgaoPadrao = String(
    estado.campos?.orgaoId ?? inicial?.orgaoId ?? orgaos[0]?.id ?? "",
  );

  return (
    <form action={formAction} className="space-y-6">
      {inicial?.id ? (
        <input type="hidden" name="id" value={inicial.id} />
      ) : (
        inicial && (
          <p>
            O novo cadastro copia a seccional e a observação. Portarias,
            servidores e homologações permanecem no ano de origem.
          </p>
        )
      )}
      {estado.mensagem && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          {estado.mensagem}
        </div>
      )}

      <section className="rounded-xl border bg-[var(--card)] p-6 shadow-sm">
        <h2 className="text-lg font-bold text-[#002f6c] dark:text-blue-200">
          Dados do recesso
        </h2>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          O período será definido automaticamente de 20/12 do ano informado a
          06/01 do ano seguinte.
        </p>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="orgaoId" className="text-sm font-semibold">
              Seccional
            </label>
            <select
              id="orgaoId"
              name="orgaoId"
              defaultValue={orgaoPadrao}
              className="h-10 w-full rounded-xl border bg-[var(--card)] px-3 text-sm outline-none focus:border-blue-800 focus:ring-2 focus:ring-blue-800/20"
              required
            >
              {orgaos.map((orgao) => (
                <option key={orgao.id} value={orgao.id}>
                  {orgao.sigla} - {orgao.nome}
                </option>
              ))}
            </select>
            {erro(estado, "orgaoId") && (
              <p className="text-sm text-red-600">{erro(estado, "orgaoId")}</p>
            )}
          </div>
          <div className="space-y-2">
            <label htmlFor="ano" className="text-sm font-semibold">
              Ano de referência
            </label>
            <input
              id="ano"
              name="ano"
              type="number"
              min={2024}
              max={2100}
              value={ano}
              onChange={(e) => setAno(e.target.value)}
              aria-describedby="periodos-recesso"
              className="h-11 w-full rounded-xl border bg-[var(--card)] px-3 text-sm outline-none focus:border-blue-800 focus:ring-2 focus:ring-blue-800/20"
              required
            />
            {erro(estado, "ano") && (
              <p className="text-sm text-red-600">{erro(estado, "ano")}</p>
            )}
          </div>

          <div
            id="periodos-recesso"
            aria-live="polite"
            className="rounded-xl border bg-[var(--muted)]/50 p-3 text-sm md:col-span-2"
          >
            {valido ? (
              <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
                <strong>Fechamentos mensais</strong>
                <span>20 a 31/12/{ano}</span>
                <span>01 a 06/01/{Number(ano) + 1}</span>
              </div>
            ) : (
              "Informe um ano entre 2024 e 2100 para conferir as datas."
            )}
          </div>

          <div className="space-y-2 md:col-span-2">
            {inicial?.id && (
              <label className="block text-sm font-semibold">
                Situação
                <select
                  name="status"
                  className="mt-2 block w-full rounded-xl border bg-[var(--card)] p-3"
                  defaultValue={inicial.status}
                >
                  {(inicial.status === "FECHADO"
                    ? ["FECHADO"]
                    : [
                        "PLANEJADO",
                        "ABERTO",
                        "EM_CONVOCACAO",
                        "EM_EXECUCAO",
                        "CANCELADO",
                      ]
                  ).map((s) => (
                    <option key={s} value={s}>
                      {s.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label htmlFor="observacao" className="text-sm font-semibold">
              Observação
            </label>
            <textarea
              id="observacao"
              name="observacao"
              rows={4}
              defaultValue={String(
                estado.campos?.observacao ?? inicial?.observacao ?? "",
              )}
              className="w-full rounded-xl border bg-[var(--card)] px-3 py-2 text-sm outline-none focus:border-blue-800 focus:ring-2 focus:ring-blue-800/20"
            />
          </div>
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={pendente}
          className="inline-flex items-center gap-2 rounded-xl bg-[#007a33] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-900 disabled:opacity-70"
        >
          {pendente ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="size-4" aria-hidden="true" />
          )}
          {inicial?.id ? "Salvar alterações" : "Criar recesso"}
        </button>
      </div>
    </form>
  );
}
