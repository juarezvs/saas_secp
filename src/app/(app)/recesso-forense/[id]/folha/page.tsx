import { rubricasConferidas } from "@/modules/recesso-forense/application/services/rubricas-conferidas";
import { notFound } from "next/navigation";
import { exigirUmaDasPermissoesOuRedirecionar } from "@/modules/auth/application/services/permissao.service";
import { obterEscopoOrgaoDaSessao } from "@/modules/auth/application/services/escopo-orgao.service";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { ativos } from "@/modules/recesso-forense/application/services/intervalo-recesso";
import { preencherBasesFolha } from "@/modules/recesso-forense/application/services/base-folha";
import type { PessoaFolha } from "@/modules/recesso-forense/application/services/folha-recesso";
import { nomeServidor } from "@/modules/servidores/application/services/nome-servidor.service";
import { FolhaRecesso } from "@/modules/recesso-forense/presentation/components/folha-recesso";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const acesso = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:relatorio:global",
    "recesso:relatorio:seccional",
    "recesso:folha:seccional",
    "recesso:gerenciar:global",
    "recesso:gerenciar:seccional",
  ]);
  const escopo = await obterEscopoOrgaoDaSessao();
  const gestor = acesso.permissoes.some((x) =>
    ["recesso:gerenciar:global", "recesso:gerenciar:seccional"].includes(x),
  );
  const financeiro =
    gestor ||
    acesso.permissoes.includes("recesso:folha:seccional") ||
    (acesso.permissoes.includes("recesso:relatorio:global") &&
      !acesso.permissoes.includes("recesso:relatorio:seccional"));
  const recesso = await prisma.recessoForense.findFirst({
    where: {
      id,
      status: { not: "CANCELADO" },
      ...(!escopo.global ? { orgaoId: { in: escopo.orgaoIds } } : {}),
    },
    include: { orgao: { select: { sigla: true, fusoHorario: true } } },
  });
  if (!recesso?.orgaoId || !recesso.orgao) notFound();
  const orgaoId = recesso.orgaoId;
  const pessoa = {
    select: { nomeFuncional: true, usuario: { select: { nome: true } } },
  };
  const [reg, dias, homologacoes] = await Promise.all([
    prisma.regulamentacaoPontoOrgao.findUnique({
      where: { orgaoId },
      select: { percentualCreditoRecesso: true, numeroPortaria: true },
    }),
    prisma.convocadoRecesso.findMany({
      where: {
        ...ativos,
        recessoId: id,
        servidor: { orgaoId },
        ...(!gestor ? { status: "ACEITO_SECAD" as const } : {}),
        ...(!financeiro ? { escolha: "FOLGA" as const } : {}),
      },
      include: {
        chefia: pessoa,
        convocacao: { include: { chefiaResponsavel: pessoa } },
        servidor: {
          select: {
            ...pessoa.select,
            matricula: true,
            cargo: { select: { descricao: true } },
            lotacoes: {
              where: { status: "ATIVO" },
              orderBy: { dataInicio: "desc" },
              take: 1,
              select: { unidade: { select: { sigla: true } } },
            },
          },
        },
      },
      orderBy: { dataConvocacao: "asc" },
    }),
    prisma.homologacaoRecesso.findMany({
      where: { recessoId: id },
      select: { servidorId: true, mesReferencia: true, status: true },
    }),
  ]);
  const mapa = new Map<string, PessoaFolha>();
  const fluxos = new Map(
    homologacoes.map((h) => [h.servidorId + "/" + h.mesReferencia, h.status]),
  );
  const pontos = gestor
    ? await prisma.apuracaoDiaria.findMany({
        where: {
          servidorId: { in: [...new Set(dias.map((d) => d.servidorId))] },
          dataReferencia: { gte: recesso.dataInicio, lte: recesso.dataFim },
        },
        select: {
          servidorId: true,
          dataReferencia: true,
          minutosTrabalhados: true,
          primeiraEntrada: true,
          ultimaSaida: true,
        },
      })
    : [];
  const apurados = new Map(
    pontos.map((p) => [
      p.servidorId + ":" + p.dataReferencia.toISOString().slice(0, 10),
      p.primeiraEntrada && p.ultimaSaida
        ? Math.max(0, p.minutosTrabalhados)
        : 0,
    ]),
  );
  for (const d of dias) {
    const fluxo =
      fluxos.get(d.servidorId + "/" + (d.dataConvocacao.getUTCMonth() + 1)) ??
      "NAO_FECHADO";
    if (!gestor && (fluxo !== "ACEITO_SECAD" || recesso.emConferencia))
      continue;
    const s = d.servidor;
    const p: PessoaFolha = mapa.get(d.servidorId) ?? {
      id: d.servidorId,
      nome: nomeServidor(s),
      matricula: s.matricula,
      cargo: s.cargo?.descricao ?? "—",
      unidade: s.lotacoes[0]?.unidade.sigla ?? recesso.orgao.sigla,
      dias: [],
      base: null,
    };
    const data = d.dataConvocacao.toISOString().slice(0, 10);
    p.dias.push({
      data,
      chefia:
        nomeServidor(d.chefia ?? d.convocacao.chefiaResponsavel) ||
        "Não definida",
      portaria: d.convocacao.numeroPortaria,
      escolha: d.escolha,
      status: d.status,
      fluxo,
      previsto: d.minutosPrevistos || d.convocacao.limiteDiarioMinutos,
      trabalhado: ["CONVOCADO", "DEVOLVIDO"].includes(d.status)
        ? (apurados.get(d.servidorId + ":" + data) ?? 0)
        : Math.max(0, d.minutosTrabalhados),
    });
    mapa.set(p.id, p);
  }
  const pessoas = [...mapa.values()].sort((a, b) =>
    a.nome.localeCompare(b.nome, "pt-BR"),
  );
  const bases =
    financeiro &&
    pessoas.some((p) => p.dias.some((d) => d.escolha === "PECUNIA"))
      ? rubricasConferidas(
          prisma,
          orgaoId,
          id,
          dias.filter(
            (d) =>
              gestor ||
              fluxos.get(
                d.servidorId + "/" + (d.dataConvocacao.getUTCMonth() + 1),
              ) === "ACEITO_SECAD",
          ),
          preencherBasesFolha(orgaoId, pessoas),
        )
      : undefined;
  return (
    <main className="space-y-4">
      <FolhaRecesso
        pessoas={pessoas}
        consulta={bases}
        ano={recesso.ano}
        orgao={recesso.orgao.sigla}
        percentual={reg?.percentualCreditoRecesso ?? 100}
        norma={reg?.numeroPortaria ?? ""}
        gestor={gestor}
        financeiro={financeiro}
        conferencia={recesso.emConferencia}
      />
    </main>
  );
}
