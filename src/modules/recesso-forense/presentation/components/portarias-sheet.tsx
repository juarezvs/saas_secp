"use client";

import { useState } from "react";
import Link from "next/link";
import { FileText, Pencil, Plus, UserPlus, X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
  SheetDescription,
  SheetClose,
} from "@/components/ui/sheet";
import {
  criarConvocacaoRecessoAction,
  atualizarConvocacaoRecessoAction,
} from "../../application/actions/recesso-forense.actions";
import { formatarDataRecesso } from "../../application/services/recesso-forense.service";
import { horas } from "../../application/services/apuracao-recesso";
import { ConvocacaoRecessoForm } from "./convocacao-recesso-form";
import type { ConvocacoesRecessoPanelProps } from "./convocacoes-recesso-panel";
import { RemoverVinculo } from "./remover-vinculo";
import { RecessoStatusBadge } from "./recesso-status-badge";

type Props = Pick<
  ConvocacoesRecessoPanelProps,
  | "recesso"
  | "unidades"
  | "chefias"
  | "podeEditarPortaria"
  | "podeGerenciarConvocados"
>;

export function PortariasSheet({
  recesso,
  unidades,
  chefias,
  podeEditarPortaria,
  podeGerenciarConvocados,
}: Props) {
  const [edicao, editar] = useState<string | null>(null);
  const selecionada = recesso.convocacoes.find((p) => p.id === edicao);
  const btn =
    "inline-flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold hover:bg-[var(--muted)]";
  return (
    <Sheet
      onOpenChange={(aberta) => {
        if (!aberta) editar(null);
      }}
    >
      <SheetTrigger asChild>
        <button id="portaria" type="button" className={btn + " scroll-mt-32"}>
          <FileText size={16} />
          Mostrar Portaria
        </button>
      </SheetTrigger>
      <SheetContent
        exibirFechar={false}
        overlayClassName="z-[64]"
        className="right-0 left-auto z-[65] w-full max-w-5xl border-l border-r-0 data-[state=closed]:translate-x-full"
      >
        <header className="flex items-center justify-between gap-3 border-b p-4 sm:p-6">
          <div>
            <SheetTitle className="text-lg font-bold">
              Portarias de convocação
            </SheetTitle>
            <SheetDescription className="text-sm text-[var(--muted-foreground)]">
              Recesso {recesso.ano}/{recesso.ano + 1} ·{" "}
              {recesso.convocacoes.length} portaria(s)
            </SheetDescription>
          </div>
          <SheetClose className={btn}>
            <X size={16} />
            Fechar
          </SheetClose>
        </header>
        <div
          key={edicao ?? "lista"}
          className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6"
        >
          {podeEditarPortaria && edicao ? (
            <ConvocacaoRecessoForm
              recessoId={recesso.id}
              action={
                selecionada
                  ? atualizarConvocacaoRecessoAction
                  : criarConvocacaoRecessoAction
              }
              anteriores={recesso.convocacoes
                .filter(
                  (p) => p.status === "PUBLICADA" && p.id !== selecionada?.id,
                )
                .map((p) => p.numeroPortaria)}
              unidades={unidades}
              servidores={chefias}
              convocacao={selecionada}
              onCancelar={() => editar(null)}
            />
          ) : (
            <>
              {podeEditarPortaria && (
                <button
                  type="button"
                  className="mb-4 inline-flex items-center gap-2 rounded-xl bg-[#007a33] px-4 py-2 text-sm font-bold text-white"
                  onClick={() => editar("nova")}
                >
                  <Plus size={16} />
                  Nova portaria
                </button>
              )}
              {recesso.convocacoes.length === 0 ? (
                <p className="rounded-xl border p-8 text-center text-sm">
                  Nenhuma portaria de convocação cadastrada para este recesso.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border">
                  <table
                    aria-label="Portarias do recesso"
                    className="w-full min-w-[680px] text-left text-sm [&_td]:p-3 [&_th]:p-3"
                  >
                    <thead className="bg-[var(--muted)] text-xs uppercase">
                      <tr>
                        <th>Portaria</th>
                        <th>Unidade e chefia</th>
                        <th>Limite diário</th>
                        <th>Status</th>
                        {(podeEditarPortaria || podeGerenciarConvocados) && (
                          <th>Ações</th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {recesso.convocacoes.map((p) => (
                        <tr key={p.id} className="border-t align-top">
                          <td>
                            <strong className="block">
                              {p.numeroPortaria}
                            </strong>
                            <span className="text-xs">
                              {p.dataPortaria
                                ? formatarDataRecesso(p.dataPortaria)
                                : "Sem data"}{" "}
                              ·{" "}
                              {/RETIF/i.test(
                                (p.descricao ?? "") + " " + p.numeroPortaria,
                              )
                                ? "Retificadora"
                                : "Original"}
                            </span>
                            {p.descricao && (
                              <p className="mt-2 max-w-sm break-words text-xs text-[var(--muted-foreground)]">
                                {p.descricao}
                              </p>
                            )}
                          </td>
                          <td>
                            {p.unidade?.sigla ?? "Unidade não informada"}
                            <p className="text-xs">
                              {p.chefiaResponsavel?.usuario.nome ??
                                "Sem chefia padrão"}
                            </p>
                          </td>
                          <td>{horas(p.limiteDiarioMinutos)}</td>
                          <td>
                            <RecessoStatusBadge status={p.status} />
                          </td>
                          {(podeEditarPortaria || podeGerenciarConvocados) && (
                            <td>
                              <div className="flex min-w-36 flex-col items-start gap-2 text-xs font-semibold">
                                {podeEditarPortaria && (
                                  <button
                                    type="button"
                                    className="inline-flex items-center gap-1.5 hover:underline"
                                    onClick={() => editar(p.id)}
                                  >
                                    <Pencil size={14} />
                                    Editar portaria
                                  </button>
                                )}
                                {podeGerenciarConvocados &&
                                  p.status === "PUBLICADA" && (
                                    <SheetClose asChild>
                                      <Link
                                        prefetch={false}
                                        className="inline-flex items-center gap-1.5 hover:underline"
                                        href={`/recesso-forense/${recesso.id}/convocacoes?portaria=${p.id}#nova-convocacao`}
                                      >
                                        <UserPlus size={15} />
                                        Convocar servidor
                                      </Link>
                                    </SheetClose>
                                  )}
                                {podeEditarPortaria && (
                                  <RemoverVinculo
                                    recessoId={recesso.id}
                                    convocacaoId={p.id}
                                    nome={p.numeroPortaria}
                                  />
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
