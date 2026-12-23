import Link from "next/link";
import { CalendarDays, CalendarRange } from "lucide-react";

import { Breadcrumb } from "@/components/layout/breadcrumb";
import { PageHeader } from "@/components/layout/page-header";
import {
  DataTableShell,
  DataTableToolbar,
  StandardDataTable,
  type StandardDataTableRow,
} from "@/components/listagens";
import {
  formatarDataRecesso,
  formatarPeriodoRecesso,
} from "../../application/services/recesso-forense.service";
import { excluirRecessoForenseAction } from "../../application/actions/recesso-forense.actions";
import { ExcluirRecessoForenseButton } from "./excluir-recesso-forense-button";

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
  podeGerenciar,
  podeVerFolha,
  podeHomologar,
  somenteFolha,
  proprio,
  visualizacaoServidor = false,
  podeGerenciarConvocacoes = false,
}: Props) {
  const ativo = recessos[0];
  const datas = (recesso: RecessoResumo, escolha: string) =>
    recesso.convocados
      .filter((item) => item.escolha === escolha)
      .map((item) => formatarDataRecesso(item.dataConvocacao))
      .join(", ") || "-";
  return (
    <div className="space-y-3">
      <PageHeader
        icon={CalendarRange}
        titulo="Recesso forense"
        contexto={
          <Breadcrumb embedded items={[{ label: "Recesso forense" }]} />
        }
        variant="blade"
      />
      <DataTableShell
        title="Recessos"
        total={recessos.length}
        pagina={1}
        totalPaginas={1}
        itensPorPagina={Math.max(recessos.length, 10)}
        montarHrefPagina={() => "/recesso-forense"}
        toolbar={
          <DataTableToolbar
            filtros={[]}
            mostrarFiltros={false}
            novoHref={podeGerenciar ? "/recesso-forense/novo" : undefined}
            novoLabel="Novo recesso"
            acoes={
              podeGerenciarConvocacoes && ativo
                ? [
                    {
                      href: `/recesso-forense/${ativo.id}/convocacoes`,
                      label: "Gerenciar convocações",
                    },
                  ]
                : []
            }
          />
        }
      >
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
            visualizarHref: somenteFolha
              ? "/recesso-forense/" + recesso.id + "/folha"
              : visualizacaoServidor
                ? `/recesso-forense/${recesso.id}/acompanhamento`
                : `/recesso-forense/${recesso.id}`,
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
                    tone: recesso.status === "CONCLUIDO" ? "success" : "muted",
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
                    tone: recesso.status === "CONCLUIDO" ? "success" : "muted",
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
            actionItems: (
              <>
                {podeGerenciar && (
                  <>
                    <Link
                      className="flex px-2 py-1.5 text-xs"
                      href={"/recesso-forense/novo?editar=" + recesso.id}
                    >
                      Editar recesso
                    </Link>
                    <Link
                      className="flex px-2 py-1.5 text-xs"
                      href={"/recesso-forense/novo?clonar=" + recesso.id}
                    >
                      Clonar cadastro anual
                    </Link>
                  </>
                )}
                {proprio && (
                  <Link
                    className="flex px-2 py-1.5 text-xs"
                    href={"/recesso-forense/" + recesso.id + "/espelho"}
                  >
                    Meu espelho do recesso
                  </Link>
                )}
                {podeHomologar && (
                  <Link
                    className="flex px-2 py-1.5 text-xs"
                    href={"/recesso-forense/" + recesso.id + "/homologacao"}
                  >
                    Homologação e autorização da SECAD
                  </Link>
                )}
                {podeVerFolha && (
                  <Link
                    className="flex px-2 py-1.5 text-xs font-bold"
                    href={"/recesso-forense/" + recesso.id + "/folha"}
                  >
                    Folha SEPAG / SECAP
                  </Link>
                )}
                {!somenteFolha && (
                  <Link
                    className="flex px-2 py-1.5 text-xs"
                    href={`/recesso-forense/${recesso.id}/acompanhamento`}
                  >
                    Acompanhamento do Recesso Forense
                  </Link>
                )}
                {podeGerenciarConvocacoes ? (
                  <Link
                    href={`/recesso-forense/${recesso.id}/convocacoes`}
                    className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-xs hover:bg-[var(--muted)]"
                  >
                    <CalendarDays className="size-3.5" />
                    Portarias e servidores
                  </Link>
                ) : null}
                {podeGerenciar &&
                !recesso.convocados.length &&
                !recesso.homologacoes.length &&
                recesso.status !== "FECHADO" ? (
                  <div className="px-1 py-1">
                    <ExcluirRecessoForenseButton
                      action={excluirRecessoForenseAction}
                      recessoId={recesso.id}
                      ano={recesso.ano}
                    />
                  </div>
                ) : null}
              </>
            ),
          }))}
          emptyMessage="Nenhum recesso cadastrado."
          minWidth={900}
        />
      </DataTableShell>
    </div>
  );
}
