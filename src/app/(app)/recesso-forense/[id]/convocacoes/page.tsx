import { JuizesSarh } from "@/modules/chefias/presentation/components/juizes-sarh";
import { filtroChefiaAtiva } from "@/modules/chefias/application/services/filtro-magistrado";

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
  carregarEditorRecesso,
  listarServidoresParaRecesso,
  listarUnidadesParaRecesso,
} from "@/modules/recesso-forense/infrastructure/repositories/recesso-forense.repository";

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

  const [{ id }, filtros, escopoRecesso, escopoOrgao] = await Promise.all([
    params,
    searchParams,
    resolverEscopoServidoresRecesso(permissao),
    obterEscopoOrgaoDaSessao(),
  ]);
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
  const recesso = await carregarEditorRecesso(id, {
    servidorIdsPermitidos: escopoRecesso.servidorIdsPermitidos,
    orgaoIdsPermitidos,
    exibirTodasConvocacoes: !escopoRecesso.perfilServidor,
  });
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
  const orgaos = recesso.orgaoId ? [recesso.orgaoId] : orgaoIdsPermitidos;
  const [unidades, servidores, chefias, pontos] = await Promise.all([
    listarUnidadesParaRecesso({ orgaoIdsPermitidos: orgaos }),
    listarServidoresParaRecesso({
      servidorIdsPermitidos: escopoRecesso.servidorIdsPermitidos,
      orgaoIdsPermitidos: orgaos,
    }),
    recesso.orgaoId
      ? prisma.servidor.findMany({
          where: filtroChefiaAtiva(recesso.orgaoId),
          select: {
            id: true,
            nomeFuncional: true,
            matricula: true,
            usuario: { select: { nome: true } },
          },
          orderBy: { usuario: { nome: "asc" } },
        })
      : [],
    ids.length
      ? prisma.apuracaoDiaria.findMany({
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
      : [],
  ]);
  const porDia = new Map(
    pontos.map((p) => [
      p.servidorId + ":" + p.dataReferencia.getTime(),
      minutosDoEspelho(p),
    ]),
  );
  const porId = new Map(unidades.map((u) => [u.id, u]));
  const caminhos: Record<string, string> = {};
  for (const portaria of recesso.convocacoes)
    for (const { servidor } of portaria.convocados) {
      const id = servidor.lotacoes[0]?.unidade.id;
      if (!id || caminhos[id]) continue;
      const visitadas = new Set<string>();
      const partes: string[] = [];
      let unidade = porId.get(id);
      while (unidade && !visitadas.has(unidade.id)) {
        visitadas.add(unidade.id);
        partes.push(unidade.sigla, unidade.nome);
        unidade = porId.get(unidade.unidadePaiId ?? "");
      }
      caminhos[id] = partes.join(" ");
    }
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
  return (
    <div className="space-y-6">
      {recesso.orgaoId && podeGerenciarPortarias && (
        <JuizesSarh key={recesso.orgaoId} orgaoId={recesso.orgaoId} />
      )}
      <ConvocacoesRecessoPanel
        janela={filtros.janela}
        unidades={podeGerenciarPortarias ? unidades : []}
        caminhos={caminhos}
        recesso={{ ...recesso, convocacoes }}
        servidores={servidores}
        chefias={chefias}
        podeEditarPortaria={podeGerenciarPortarias}
        podeGerenciarConvocados={!escopoRecesso.perfilServidor}
      />
    </div>
  );
}
