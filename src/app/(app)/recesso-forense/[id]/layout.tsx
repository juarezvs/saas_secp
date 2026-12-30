import { notFound } from "next/navigation";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { obterPermissoesDaSessao } from "@/modules/auth/application/services/permissao.service";
import { obterEscopoOrgaoDaSessao } from "@/modules/auth/application/services/escopo-orgao.service";
import { resolverEscopoServidoresRecesso } from "@/modules/recesso-forense/application/services/escopo-recesso-forense.service";
import { PainelRecesso } from "@/modules/recesso-forense/presentation/components/painel-recesso";
import { escopoEspelho } from "@/modules/recesso-forense/application/services/escopo-espelho";
import { ativos } from "@/modules/recesso-forense/application/services/intervalo-recesso";
import type { ReactNode } from "react";

export default async function Layout({
  params,
  children,
}: {
  params: Promise<{ id: string }>;
  children: ReactNode;
}) {
  const { id } = await params;
  const [p, org] = await Promise.all([
    obterPermissoesDaSessao(),
    obterEscopoOrgaoDaSessao(),
  ]);
  if (!p.usuarioId || !p.permissoes.some((x) => x.startsWith("recesso:")))
    notFound();

  const pode = (...acoes: string[]) =>
    acoes.some((a) => p.permissoes.includes("recesso:" + a));
  const [esc, eu] = await Promise.all([
    resolverEscopoServidoresRecesso(p),
    prisma.servidor.findUnique({
      where: { usuarioId: p.usuarioId },
      select: { id: true, ativo: true, orgaoId: true },
    }),
  ]);
  const atribuidas = eu?.ativo
    ? await prisma.convocadoRecesso.findMany({
        where: {
          ...ativos,
          ...(p.seccionalId
            ? { recesso: { ...ativos.recesso, orgaoId: p.seccionalId } }
            : {}),
          OR: [
            { chefiaId: eu.id },
            {
              chefiaId: null,
              convocacao: { status: "PUBLICADA", chefiaResponsavelId: eu.id },
            },
          ],
        },
        select: { recessoId: true },
        distinct: ["recessoId"],
      })
    : [];
  const ids = atribuidas.map((a) => a.recessoId);
  const orgaos = esc.restrito
    ? esc.orgaoIdsPermitidos
    : org.global
      ? undefined
      : org.orgaoIds;
  const anos = await prisma.recessoForense.findMany({
    where: p.seccionalId
      ? { orgaoId: p.seccionalId, id: { in: ids } }
      : orgaos
        ? { OR: [{ orgaoId: { in: orgaos } }, { id: { in: ids } }] }
        : {},
    select: {
      id: true,
      ano: true,
      orgaoId: true,
      orgao: { select: { sigla: true } },
      status: true,
      emConferencia: true,
    },
    orderBy: { ano: "desc" },
  });
  const atual = anos.find((r) => r.id === id);
  if (!atual) notFound();
  function acesso(alvo: (typeof anos)[number]) {
    const dentro =
      !!alvo.orgaoId && (org.global || org.orgaoIds.includes(alvo.orgaoId));
    const escopo = alvo.orgaoId
      ? escopoEspelho(p, org, eu, alvo.orgaoId)
      : null;
    const gestor =
      dentro &&
      !esc.restrito &&
      pode("gerenciar:global", "gerenciar:seccional");
    const convocar =
      dentro &&
      (gestor ||
        pode("convocacao:global", "convocacao:seccional", "homologar:chefia"));
    const aceitar = dentro && pode("aceitar:seccional");
    const folha =
      dentro &&
      !esc.restrito &&
      (gestor ||
        pode("relatorio:global", "relatorio:seccional", "folha:seccional"));
    return {
      gestor,
      convocar,
      folha,
      espelho: Boolean(
        escopo?.administrador ||
        (escopo?.chefia && ids.includes(alvo.id)) ||
        (escopo?.proprio &&
          pode("consultar:proprio", "fechar:proprio", "homologar:chefia")),
      ),
      homologar:
        gestor || aceitar || ids.includes(alvo.id) || pode("homologar:chefia"),
      acompanhar:
        (folha && pode("folha:seccional")) ||
        gestor ||
        aceitar ||
        ids.includes(alvo.id) ||
        pode(
          "consultar:proprio",
          "consultar:global",
          "consultar:seccional",
          "homologar:chefia",
        ),
    };
  }
  const { gestor, convocar, folha, espelho, homologar, acompanhar } =
    acesso(atual);
  const verEscala = gestor || convocar;
  const [portarias, dias] = verEscala
    ? await Promise.all([
        prisma.convocacaoRecesso.count({
          where: { recessoId: id, status: "PUBLICADA" },
        }),
        prisma.convocadoRecesso.findMany({
          where: {
            ...ativos,
            recessoId: id,
            ...(esc.restrito
              ? { servidorId: { in: esc.servidorIdsPermitidos ?? [] } }
              : {}),
          },
          select: { servidorId: true, status: true, dataConvocacao: true },
        }),
      ])
    : [0, []];
  const contarPeriodos = (status: string) =>
    new Set(
      dias
        .filter((d) => d.status === status)
        .map((d) => d.servidorId + "/" + d.dataConvocacao.getUTCMonth()),
    ).size;
  const aguardandoSecad = contarPeriodos("HOMOLOGADO");
  const pendentes = contarPeriodos("FECHADO") + aguardandoSecad;
  return (
    <div className="space-y-4 min-w-0">
      <PainelRecesso
        id={id}
        anos={anos.map((r) => ({
          id: r.id,
          ano: r.ano,
          sigla: r.orgao?.sigla ?? "—",
          acesso: acesso(r),
        }))}
        gestor={gestor}
        convocar={convocar}
        espelho={espelho}
        homologar={homologar}
        folha={folha}
        acompanhar={acompanhar}
        portarias={portarias}
        servidores={new Set(dias.map((d) => d.servidorId)).size}
        pendentes={pendentes}
        aguardandoSecad={aguardandoSecad}
        autorizados={contarPeriodos("ACEITO_SECAD")}
        concluido={
          dias.length > 0 && dias.every((d) => d.status === "ACEITO_SECAD")
        }
        conferencia={atual.emConferencia}
        status={atual.status}
      />
      {children}
    </div>
  );
}
