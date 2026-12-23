import { JuizesSarh } from "@/modules/chefias/presentation/components/juizes-sarh";
import { filtroChefiaAtiva } from "@/modules/chefias/application/services/filtro-magistrado";
import Link from "next/link";
import {
  minutosDoEspelho,
  cargaConvocada,
} from "@/modules/recesso-forense/application/services/apuracao-recesso";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { notFound } from "next/navigation";

import { obterEscopoOrgaoDaSessao } from "@/modules/auth/application/services/escopo-orgao.service";
import { exigirUmaDasPermissoesOuRedirecionar } from "@/modules/auth/application/services/permissao.service";
import { resolverEscopoServidoresRecesso } from "@/modules/recesso-forense/application/services/escopo-recesso-forense.service";
import {
  atualizarConvocacaoRecessoAction,
  criarConvocacaoRecessoAction,
} from "@/modules/recesso-forense/application/actions/recesso-forense.actions";
import {
  buscarRecessoForensePorId,
  listarServidoresParaRecesso,
  listarUnidadesParaRecesso,
} from "@/modules/recesso-forense/infrastructure/repositories/recesso-forense.repository";
import { ConvocacaoRecessoForm } from "@/modules/recesso-forense/presentation/components/convocacao-recesso-form";
import { ConvocacoesRecessoPanel } from "@/modules/recesso-forense/presentation/components/convocacoes-recesso-panel";

type RecessoConvocacoesPageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    janela?: string;
    chefia?: string;
    nova?: string;
    lote?: string;
    portaria?: string;
    convocacao?: string;
    servidor?: string;
  }>;
};

export default async function RecessoConvocacoesPage({
  params,
  searchParams,
}: RecessoConvocacoesPageProps) {
  const permissao = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:convocacao:global",
    "recesso:convocacao:seccional",
    "recesso:gerenciar:global",
    "recesso:gerenciar:seccional",
    "recesso:homologar:chefia",
  ]);

  const { id } = await params;
  const filtros = await searchParams;
  const escopoRecesso = await resolverEscopoServidoresRecesso(permissao);
  const escopoOrgao = await obterEscopoOrgaoDaSessao();
  const orgaoIdsPermitidos = escopoOrgao.global
    ? undefined
    : escopoOrgao.orgaoIds.length
      ? escopoOrgao.orgaoIds
      : ["00000000-0000-4000-8000-000000000000"];
  const podeGerenciarPortarias =
    !escopoRecesso.restrito &&
    (permissao.permissoes.includes("recesso:convocacao:global") ||
      permissao.permissoes.includes("recesso:convocacao:seccional") ||
      permissao.permissoes.includes("recesso:gerenciar:global") ||
      permissao.permissoes.includes("recesso:gerenciar:seccional"));
  const [recesso, unidades, servidores] = await Promise.all([
    buscarRecessoForensePorId(id, {
      servidorIdsPermitidos: escopoRecesso.servidorIdsPermitidos,
      orgaoIdsPermitidos,
      exibirTodasConvocacoes: !escopoRecesso.perfilServidor,
    }),
    listarUnidadesParaRecesso({ orgaoIdsPermitidos }),
    listarServidoresParaRecesso({
      servidorIdsPermitidos: escopoRecesso.servidorIdsPermitidos,
      orgaoIdsPermitidos,
    }),
  ]);

  if (!recesso) {
    notFound();
  }

  const ids = [
    ...new Set(
      recesso.convocacoes
        .filter((p) => p.status === "PUBLICADA")
        .flatMap((p) =>
          p.convocados
            .filter((d) => d.status !== "CANCELADO")
            .map((d) => d.servidor.id),
        ),
    ),
  ];
  const pontos = ids.length
    ? await prisma.apuracaoDiaria.findMany({
        where: {
          servidorId: { in: ids },
          dataReferencia: { gte: recesso.dataInicio, lte: recesso.dataFim },
        },
        select: {
          servidorId: true,
          dataReferencia: true,
          primeiraEntrada: true,
          ultimaSaida: true,
          minutosTrabalhados: true,
        },
      })
    : [];
  const porDia = new Map(
    pontos.map((p) => [
      p.servidorId + ":" + p.dataReferencia.getTime(),
      minutosDoEspelho(p),
    ]),
  );
  const convocacoes = recesso.convocacoes.map((p) => ({
    ...p,
    convocados: p.convocados.map((d) => ({
      ...d,
      carga: cargaConvocada(
        d,
        p.limiteDiarioMinutos,
        porDia.get(d.servidor.id + ":" + d.dataConvocacao.getTime()) ?? 0,
      ),
    })),
  }));
  const chefias = recesso.orgaoId
    ? await prisma.servidor.findMany({
        where: filtroChefiaAtiva(recesso.orgaoId),
        select: {
          id: true,
          nomeFuncional: true,
          matricula: true,
          usuario: { select: { nome: true } },
        },
        orderBy: { usuario: { nome: "asc" } },
      })
    : [];
  const convocacaoSelecionada =
    podeGerenciarPortarias && !filtros.servidor
      ? (recesso.convocacoes.find(
          (convocacao) => convocacao.id === filtros.convocacao,
        ) ?? null)
      : null;

  return (
    <div className="space-y-6">
      {recesso.orgaoId && podeGerenciarPortarias && (
        <JuizesSarh key={recesso.orgaoId} orgaoId={recesso.orgaoId} />
      )}
      {!filtros.janela && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-[var(--card)] p-4 shadow-sm">
          <div>
            <h2 className="font-extrabold text-[#002f6c] dark:text-blue-200">
              Portarias de Convocação do Recesso
            </h2>
            <p className="text-xs text-[var(--muted-foreground)]">
              Cadastre a portaria original e as retificações antes de convocar
              os servidores.
            </p>
          </div>
          {podeGerenciarPortarias && (
            <Link
              className="rounded-xl bg-[#007a33] px-4 py-2 text-xs font-bold text-white"
              href={`/recesso-forense/${id}/convocacoes?nova=1#portaria`}
            >
              + Nova portaria
            </Link>
          )}
        </div>
      )}
      {podeGerenciarPortarias &&
        (filtros.nova ||
          convocacaoSelecionada ||
          !recesso.convocacoes.length) && (
          <div id="portaria" className="scroll-mt-24">
            <ConvocacaoRecessoForm
              key={convocacaoSelecionada?.id ?? "nova"}
              recessoId={recesso.id}
              action={
                convocacaoSelecionada
                  ? atualizarConvocacaoRecessoAction
                  : criarConvocacaoRecessoAction
              }
              anteriores={recesso.convocacoes
                .filter(
                  (p) =>
                    p.id !== convocacaoSelecionada?.id &&
                    p.status === "PUBLICADA",
                )
                .map((p) => p.numeroPortaria)}
              unidades={unidades}
              servidores={chefias}
              convocacao={convocacaoSelecionada ?? undefined}
            />
          </div>
        )}

      <ConvocacoesRecessoPanel
        janela={filtros.janela}
        mostrarLote={!!(filtros.portaria || filtros.lote)}
        alterarChefiaDe={podeGerenciarPortarias ? filtros.chefia : undefined}
        portariaInicial={filtros.portaria}
        recesso={{ ...recesso, convocacoes }}
        servidores={servidores}
        chefias={chefias}
        podeEditarPortaria={podeGerenciarPortarias}
        podeGerenciarConvocados={!escopoRecesso.perfilServidor}
        edicao={{
          convocacaoId: filtros.convocacao,
          servidorId: filtros.servidor,
        }}
      />
    </div>
  );
}
