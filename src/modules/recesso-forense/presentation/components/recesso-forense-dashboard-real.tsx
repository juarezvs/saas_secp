import type { ReactNode } from "react";
import {
  DataTableSelectionProvider,
  DataTableToolbar,
  StandardDataTable,
  type StandardDataTableRow,
} from "@/components/listagens";
import {
  formatarDataRecesso,
  formatarPeriodoRecesso,
} from "../../application/services/recesso-forense.service";
import { AcoesRecesso } from "./acoes-recesso";

type RecessoResumo = {
  id: string;
  ano: number;
  dataInicio: Date;
  dataFim: Date;
  status: string;
  observacao?: string | null;
  convocacoes?: { numeroPortaria: string }[];
  convocados: Array<{ dataConvocacao: Date; escolha: string }>;
  homologacoes: Array<{ status: string }>;
};
type Props = {
  filtros: ReactNode;
  recessos: RecessoResumo[];
  podeGerenciar: boolean;
  podeVerFolha?: boolean;
  podeHomologar?: boolean;
  somenteFolha?: boolean;
  proprio?: boolean;
  visualizacaoServidor?: boolean;
  podeGerenciarConvocacoes?: boolean;
};
const rotuloStatus: Record<string, string> = {
  EM_CONVOCACAO: "Em convocação",
  EM_EXECUCAO: "Em execução",
  CANCELADO: "Cancelado",
  PLANEJADO: "Planejado",
  RASCUNHO: "Rascunho",
  ABERTO: "Aberto",
  FECHADO: "Fechado",
  HOMOLOGADO: "Homologado",
  CONCLUIDO: "Concluido",
};

export function RecessoForenseDashboardReal({
  recessos,
  filtros,
  podeGerenciar,
  podeVerFolha,
  podeHomologar,
  somenteFolha,
  proprio,
  visualizacaoServidor = false,
  podeGerenciarConvocacoes = false,
}: Props) {
  const datas = (recesso: RecessoResumo, escolha: string) =>
    recesso.convocados
      .filter((item) => item.escolha === escolha)
      .map((item) => formatarDataRecesso(item.dataConvocacao))
      .join(", ") || "-";
  return (
    <section className="min-w-0 overflow-hidden rounded-2xl border bg-[var(--card)] shadow-sm">
      <header className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-[#002f6c] dark:text-blue-200">
            Recesso forense
          </h1>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-[#007a33]">
            {recessos.length} {recessos.length === 1 ? "registro" : "registros"}
          </span>
        </div>
        {filtros}
      </header>
      <DataTableSelectionProvider
        key={JSON.stringify(recessos.map((r) => r.id))}
      >
        <div className="border-y bg-[var(--muted)]/40 p-1">
          <DataTableToolbar
            filtros={[]}
            mostrarFiltros={false}
            novoHref={podeGerenciar ? "/recesso-forense/novo" : undefined}
            novoLabel="Novo recesso"
            acoesInicio={
              <AcoesRecesso
                recessos={recessos.map(
                  ({ id, ano, convocados, homologacoes, status }) => ({
                    id,
                    ano,
                    podeExcluir:
                      podeGerenciar &&
                      !convocados.length &&
                      !homologacoes.length &&
                      status !== "FECHADO",
                  }),
                )}
                podeGerenciar={podeGerenciar}
                podeGerenciarConvocacoes={podeGerenciarConvocacoes}
                podeVerFolha={podeVerFolha}
                podeHomologar={podeHomologar}
                proprio={proprio}
                somenteFolha={somenteFolha}
                visualizacaoServidor={visualizacaoServidor}
              />
            }
          />
        </div>
        <div className="overflow-x-auto [&_tr:has(input:checked)]:bg-blue-50 dark:[&_tr:has(input:checked)]:bg-blue-950">
          <StandardDataTable
            columns={
              visualizacaoServidor
                ? [
                    { key: "ano", label: "Ano" },
                    { key: "periodo", label: "Período" },
                    { key: "status", label: "Status" },
                    { key: "pecunia", label: "Pecúnia" },
                    { key: "folga", label: "Folga" },
                  ]
                : [
                    { key: "ano", label: "Ano" },
                    { key: "periodo", label: "Período" },
                    { key: "status", label: "Status" },
                    { key: "convocacoes", label: "Portarias" },
                    { key: "observacao", label: "Observação" },
                    { key: "dias", label: "Dias convocados" },
                    { key: "pendencias", label: "Pendências" },
                  ]
            }
            rows={recessos.map((recesso) => ({
              id: recesso.id,
              label: `Recesso ${recesso.ano}`,
              cells: (visualizacaoServidor
                ? {
                    ano: { value: recesso.ano },
                    periodo: {
                      value: formatarPeriodoRecesso(
                        recesso.dataInicio,
                        recesso.dataFim,
                      ),
                    },
                    status: {
                      value: rotuloStatus[recesso.status] ?? recesso.status,
                      tone:
                        recesso.status === "CONCLUIDO" ? "success" : "muted",
                    },
                    pecunia: { value: datas(recesso, "PECUNIA") },
                    folga: { value: datas(recesso, "FOLGA") },
                  }
                : {
                    ano: { value: recesso.ano },
                    periodo: {
                      value: formatarPeriodoRecesso(
                        recesso.dataInicio,
                        recesso.dataFim,
                      ),
                    },
                    status: {
                      value: rotuloStatus[recesso.status] ?? recesso.status,
                      tone:
                        recesso.status === "CONCLUIDO" ? "success" : "muted",
                    },
                    convocacoes: {
                      value:
                        recesso.convocacoes
                          ?.map((c) => c.numeroPortaria)
                          .join(", ") || "—",
                    },
                    observacao: { value: recesso.observacao || "—" },
                    dias: { value: recesso.convocados.length },
                    pendencias: {
                      value: recesso.homologacoes.filter(
                        (item) => item.status !== "ACEITO_SECAD",
                      ).length,
                    },
                  }) as StandardDataTableRow["cells"],
            }))}
            emptyMessage="Nenhum recesso encontrado. Confira os filtros e o perfil ativo."
            minWidth={visualizacaoServidor ? 590 : 820}
          />
        </div>
      </DataTableSelectionProvider>
    </section>
  );
}
