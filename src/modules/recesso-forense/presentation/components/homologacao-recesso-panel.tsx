"use client";
import { useState, type ReactNode } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Search, FileText } from "lucide-react";
import {
  diasDeFolga,
  horas,
} from "../../application/services/apuracao-recesso";
import {
  aceitarRecessoSecadAction,
  devolverHomologacaoRecessoAction,
  homologarRecessoAction,
} from "../../application/actions/recesso-forense.actions";
import { situacaoPeriodo } from "./fluxo-periodo";

type HomologacaoRecessoPanelProps = {
  homologacoes: Array<{
    id: string;
    mesReferencia: number;
    demonstrativo: ReactNode;
    nome: string;
    matricula: string;
    podeHomologar: boolean;
    podeAceitarSecad: boolean;
    status: string;
    totalDiasConvocados: number;
    diasPecunia: number;
    diasFolga: number;
    minutosTrabalhados: number;
  }>;
};

function normalizar(valor: string) {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function HomologacaoRecessoPanel({
  homologacoes,
}: HomologacaoRecessoPanelProps) {
  const [busca, setBusca] = useState("");
  const [mes, setMes] = useState("");
  const [pendentes, setPendentes] = useState(false);
  const termos = normalizar(busca).split(/\s+/);
  const tarefas = homologacoes.filter(
    (h) => h.podeHomologar || h.podeAceitarSecad,
  );
  const filtradas = homologacoes.filter((h) => {
    if (mes && String(h.mesReferencia) !== mes) return false;
    if (pendentes && !h.podeHomologar && !h.podeAceitarSecad) return false;
    const texto = normalizar(h.nome + " " + h.matricula);
    return termos.every((t) => texto.includes(t));
  });
  const exibirAcoes = filtradas.some(
    (h) => h.podeHomologar || h.podeAceitarSecad,
  );

  return (
    <section className="@container rounded-xl border bg-[var(--card)] shadow-sm">
      <div className="space-y-3 border-b p-4">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-bold text-[#002f6c] dark:text-blue-200">
            Períodos enviados
          </h2>
          <span
            role="status"
            className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-[#007a33]"
          >
            {filtradas.length} de {homologacoes.length}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex h-9 min-w-0 flex-1 basis-56 items-center gap-2 rounded-xl border px-3 focus-within:ring-2 focus-within:ring-blue-500">
            <Search size={16} aria-hidden />
            <input
              type="search"
              aria-label="Pesquisar por nome ou matrícula"
              placeholder="Nome ou matrícula"
              className="min-w-0 flex-1 bg-transparent outline-none"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </label>
          <select
            aria-label="Filtrar mês"
            value={mes}
            onChange={(e) => setMes(e.target.value)}
            className="h-9 rounded-xl border bg-[var(--card)] px-3"
          >
            <option value="">Ambos os meses</option>
            <option value="12">Dezembro</option>
            <option value="1">Janeiro</option>
          </select>
          {(tarefas.length > 0 || pendentes) && (
            <label className="flex min-h-9 items-center gap-2 rounded-xl border px-3 font-semibold">
              <input
                type="checkbox"
                checked={pendentes}
                onChange={(e) => setPendentes(e.target.checked)}
              />
              Aguardando minha análise ({tarefas.length})
            </label>
          )}
          {(busca || mes || pendentes) && (
            <button
              type="button"
              className="h-9 rounded-xl border px-3 font-semibold"
              onClick={() => {
                setBusca("");
                setMes("");
                setPendentes(false);
              }}
            >
              Limpar filtros
            </button>
          )}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table
          aria-label="Períodos enviados"
          className="w-full text-left text-xs @max-[60rem]:block"
        >
          <thead className="@max-[60rem]:sr-only border-b bg-[var(--muted)] text-xs uppercase text-[var(--muted-foreground)]">
            <tr>
              <th className="px-3 py-3">Servidor</th>
              <th className="px-3 py-3">Período</th>
              <th className="px-3 py-3">Carga</th>
              <th className="px-3 py-3">Status</th>
              <th className="px-3 py-3">Dias</th>
              <th className="px-3 py-3">Pecúnia</th>
              <th className="px-3 py-3">Folgas previstas</th>
              {exibirAcoes && <th className="px-3 py-3">Deliberação</th>}
            </tr>
          </thead>
          <tbody className="@max-[60rem]:block">
            {filtradas.map((homologacao) => (
              <tr
                key={homologacao.id}
                className="border-b align-top hover:bg-[var(--muted)]/30 last:border-b-0 @max-[60rem]:grid @max-[60rem]:grid-cols-6 @max-[60rem]:gap-y-3 @max-[60rem]:p-3 @max-[60rem]:[&>td]:p-0"
              >
                <td className="px-3 py-3 @max-[60rem]:col-span-4">
                  <div className="font-semibold break-words">
                    {homologacao.nome}
                  </div>
                  <div className="font-mono text-xs text-[var(--muted-foreground)]">
                    {homologacao.matricula}
                  </div>
                </td>
                <td className="px-3 py-3 @max-[60rem]:col-span-2">
                  {homologacao.mesReferencia === 12 ? "Dezembro" : "Janeiro"}
                </td>
                <td className="px-3 py-3 @max-[60rem]:col-span-3">
                  <span className="block text-[11px] text-[var(--muted-foreground)] @min-[60rem]:hidden">
                    Carga
                  </span>
                  {horas(homologacao.minutosTrabalhados)}
                  <Sheet>
                    <SheetTrigger asChild>
                      <button
                        type="button"
                        aria-label={`Demonstrativo de ${homologacao.nome} · ${homologacao.mesReferencia === 12 ? "Dezembro" : "Janeiro"}`}
                        className="mt-1 flex items-center gap-1 font-semibold text-[#002f6c] underline dark:text-blue-200"
                      >
                        <FileText size={14} /> Demonstrativo
                      </button>
                    </SheetTrigger>
                    <SheetContent className="right-0 left-auto w-full max-w-4xl border-l data-[state=closed]:translate-x-full">
                      <header className="border-b p-4 pr-14">
                        <SheetTitle className="text-lg font-bold">
                          {homologacao.nome}
                        </SheetTitle>
                        <SheetDescription>
                          {homologacao.matricula} ·{" "}
                          {homologacao.mesReferencia === 12
                            ? "Dezembro"
                            : "Janeiro"}
                        </SheetDescription>
                      </header>
                      <div className="@container min-h-0 flex-1 overflow-y-auto p-4">
                        {homologacao.demonstrativo}
                      </div>
                    </SheetContent>
                  </Sheet>
                </td>
                <td className="px-3 py-3 @max-[60rem]:col-span-3">
                  <span className="text-xs font-semibold">
                    {situacaoPeriodo(homologacao.status)}
                  </span>
                </td>
                <td className="px-3 py-3 @max-[60rem]:col-span-2">
                  <span className="block text-[11px] text-[var(--muted-foreground)] @min-[60rem]:hidden">
                    Dias
                  </span>
                  {homologacao.totalDiasConvocados}
                </td>
                <td className="px-3 py-3 @max-[60rem]:col-span-2">
                  <span className="block text-[11px] text-[var(--muted-foreground)] @min-[60rem]:hidden">
                    Pecúnia
                  </span>
                  {homologacao.diasPecunia}
                </td>
                <td className="px-3 py-3 @max-[60rem]:col-span-2">
                  <span className="block text-[11px] text-[var(--muted-foreground)] @min-[60rem]:hidden">
                    Folgas previstas
                  </span>
                  {diasDeFolga(homologacao.diasFolga)} dia(s)
                </td>
                {exibirAcoes && (
                  <td className="px-3 py-3 @max-[60rem]:col-span-6">
                    <div className="flex flex-col gap-2">
                      {homologacao.podeHomologar && (
                        <>
                          <form
                            action={homologarRecessoAction}
                            className="flex gap-2 @max-[22rem]:flex-col"
                          >
                            <input
                              type="hidden"
                              name="homologacaoId"
                              value={homologacao.id}
                            />
                            <input
                              className="min-h-9 min-w-32 flex-1 rounded-lg border bg-transparent px-2"
                              name="observacaoChefia"
                              maxLength={2000}
                              aria-label="Observação da chefia"
                              placeholder="Observação da chefia"
                            />
                            <button className="rounded-xl bg-[#002f6c] px-3 py-1 text-xs font-semibold text-white">
                              Homologar e enviar à SECAD
                            </button>
                          </form>
                          <form
                            action={devolverHomologacaoRecessoAction}
                            className="flex gap-2 @max-[22rem]:flex-col"
                          >
                            <input
                              type="hidden"
                              name="homologacaoId"
                              value={homologacao.id}
                            />
                            <input
                              className="min-h-9 min-w-32 flex-1 rounded-lg border bg-transparent px-2"
                              name="observacaoChefia"
                              required
                              maxLength={2000}
                              aria-label="Motivo da devolução"
                              placeholder="Motivo da devolução"
                            />
                            <button className="rounded-xl border border-rose-200 px-3 py-1 text-xs font-semibold text-rose-700 dark:text-rose-300">
                              Devolver
                            </button>
                          </form>
                        </>
                      )}
                      {homologacao.podeAceitarSecad && (
                        <form
                          action={aceitarRecessoSecadAction}
                          className="flex gap-2 @max-[22rem]:flex-col"
                        >
                          <input
                            type="hidden"
                            name="homologacaoId"
                            value={homologacao.id}
                          />
                          <input
                            className="min-h-9 min-w-32 flex-1 rounded-lg border bg-transparent px-2"
                            name="observacaoSecad"
                            maxLength={2000}
                            aria-label="Observação da SECAD"
                            placeholder="Observação da SECAD"
                          />
                          <button className="rounded-xl bg-[#002f6c] px-3 py-1 text-xs font-semibold text-white hover:bg-blue-950">
                            Autorizar para a SEPAG
                          </button>
                        </form>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {filtradas.length === 0 && (
              <tr>
                <td
                  colSpan={exibirAcoes ? 8 : 7}
                  className="px-5 py-10 text-center text-[var(--muted-foreground)]"
                >
                  Nenhum período corresponde aos filtros selecionados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
