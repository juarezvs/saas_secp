import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { exigirPermissaoOuRedirecionar } from "@/modules/auth/application/services/permissao.service";
import { obterEscopoOrgaoDaSessao } from "@/modules/auth/application/services/escopo-orgao.service";
import { ativos } from "@/modules/recesso-forense/application/services/intervalo-recesso";
import { preencherBasesFolha } from "@/modules/recesso-forense/application/services/base-folha";
import {
  folhaServidor,
  type PessoaFolha,
  type BaseFolha,
} from "@/modules/recesso-forense/application/services/folha-recesso";
import { nomeServidor } from "@/modules/servidores/application/services/nome-servidor.service";
import {
  bloqueio,
  permissao,
  type Estado,
  type Folha,
  type Linha,
  type Memoria,
  type Resultado,
} from "./dominio";

export async function contexto() {
  const acesso = await exigirPermissaoOuRedirecionar(permissao("consultar"));
  const escopo = await obterEscopoOrgaoDaSessao();
  const recessos = await prisma.recessoForense.findMany({
    where: {
      status: { not: "CANCELADO" },
      orgaoId: { in: escopo.orgaoIds },
      orgao: { ativo: true },
    },
    orderBy: [{ ano: "desc" }, { orgaoId: "asc" }],
    select: {
      id: true,
      ano: true,
      orgaoId: true,
      emConferencia: true,
      orgao: { select: { sigla: true } },
    },
  });
  return { acesso, recessos };
}
const pessoa = {
  select: { nomeFuncional: true, usuario: { select: { nome: true } } },
};
const usuario = { select: { nome: true } };
const assinatura = (nome?: string, data?: Date | null) =>
  [nome, data?.toISOString()].filter(Boolean).join(" · ") ||
  "Sem identificação";
export async function carregar(
  db: Prisma.TransactionClient,
  recessoId: string,
  orgaoId: string,
  consultadas?: Map<string, BaseFolha | null>,
  ids?: string[],
) {
  const r = await db.recessoForense.findFirst({
    where: {
      id: recessoId,
      orgaoId,
      status: { not: "CANCELADO" },
      emConferencia: false,
    },
    select: { id: true },
  });
  if (!r) throw new Error("Recesso indisponível");
  const servidorId = ids ? { in: ids } : undefined;
  const [reg, dias, aceites, eventos] = await Promise.all([
    db.regulamentacaoPontoOrgao.findUnique({
      where: { orgaoId },
      select: { percentualCreditoRecesso: true, numeroPortaria: true },
    }),
    db.convocadoRecesso.findMany({
      where: {
        ...ativos,
        recessoId,
        servidorId,
        servidor: { orgaoId },
        status: "ACEITO_SECAD",
        escolha: "PECUNIA",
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
      orderBy: [{ dataConvocacao: "asc" }, { id: "asc" }],
    }),
    db.homologacaoRecesso.findMany({
      where: { recessoId, servidorId, status: "ACEITO_SECAD" },
      include: { homologadoPor: usuario, aceitoSecadPor: usuario },
    }),
    db.eventoSepag.findMany({
      where: { recessoId, orgaoId, servidorId },
      include: { usuario },
      orderBy: { versao: "desc" },
    }),
  ]);
  const hs = new Map(
    aceites.map((h) => [h.servidorId + ":" + h.mesReferencia, h]),
  );
  const grupos = new Map<string, PessoaFolha>();
  for (const d of dias) {
    if (!hs.has(d.servidorId + ":" + (d.dataConvocacao.getUTCMonth() + 1)))
      continue;
    const data = d.dataConvocacao.toISOString().slice(0, 10),
      s = d.servidor,
      key = d.servidorId + ":" + data.slice(0, 7);
    const p: PessoaFolha = grupos.get(key) ?? {
      id: d.servidorId,
      matricula: s.matricula,
      nome: nomeServidor(s),
      cargo: s.cargo?.descricao ?? "—",
      unidade: s.lotacoes[0]?.unidade.sigla ?? "—",
      base: null,
      dias: [],
    };
    p.dias.push({
      data,
      chefia: nomeServidor(d.chefia ?? d.convocacao.chefiaResponsavel),
      portaria: d.convocacao.numeroPortaria,
      escolha: d.escolha,
      status: d.status,
      fluxo: "ACEITO_SECAD",
      previsto: d.minutosPrevistos || d.convocacao.limiteDiarioMinutos,
      trabalhado: Math.max(0, d.minutosTrabalhados),
    });
    grupos.set(key, p);
  }
  const bases =
    consultadas ?? (await preencherBasesFolha(orgaoId, [...grupos.values()]));
  const historicos = new Map<string, typeof eventos>();
  for (const e of eventos) {
    const id = e.servidorId + ":" + e.competencia;
    const lista = historicos.get(id) ?? [];
    lista.push(e);
    historicos.set(id, lista);
  }
  const linhas: Linha[] = [];
  const percentual = reg?.percentualCreditoRecesso ?? 100;
  for (const id of new Set([...grupos.keys(), ...historicos.keys()])) {
    const p = grupos.get(id),
      hist = historicos.get(id) ?? [],
      ultimo = hist[0];
    let atual: Memoria | undefined;
    if (p) {
      const competencia = p.dias[0].data.slice(0, 7);
      const h = hs.get(p.id + ":" + Number(competencia.slice(5)))!;
      const base = bases.get(id) ?? null;
      base?.rubricas.sort(
        (a, b) =>
          a.codigo - b.codigo ||
          a.centavos - b.centavos ||
          a.descricao.localeCompare(b.descricao),
      );
      atual = {
        ...folhaServidor({ ...p, base }, percentual, false),
        competencia,
        percentual,
        norma: reg?.numeroPortaria ?? "",
        homologacao: assinatura(h.homologadoPor?.nome, h.homologadoEm),
        aceite: assinatura(h.aceitoSecadPor?.nome, h.aceitoSecadEm),
        revisao: h.id + ":" + h.atualizadoEm.toISOString(),
      };
    }
    const resumoAtual = createHash("sha256")
      .update(JSON.stringify(atual ?? null))
      .digest("hex");
    const lote = ultimo?.lote ?? null;
    if (!atual && !lote) continue;
    const mudou = ultimo && ultimo.resumo !== resumoAtual;
    const memoria = lote ? (ultimo.memoria as unknown as Memoria) : atual!;
    const estado = (
      !ultimo || (!lote && mudou && ultimo.estado === "CONFERIDO")
        ? "AGUARDANDO"
        : ultimo.estado
    ) as Estado;
    linhas.push({
      id,
      estado,
      versao: ultimo?.versao ?? 0,
      resumo: lote ? ultimo.resumo : resumoAtual,
      memoria,
      lote,
      folha: (ultimo?.folha as unknown as Folha) ?? null,
      alerta: lote
        ? mudou
          ? "Origem alterada ou indisponível. Exibindo o lote original."
          : ""
        : bloqueio(memoria),
      historico: hist.map((e) => ({
        autor: e.usuario.nome,
        data: e.criadoEm.toISOString(),
        estado: e.estado as Estado,
        motivo: e.motivo,
        resultado: e.resultado as unknown as Resultado | null,
      })),
    });
  }
  return {
    linhas: linhas.sort(
      (a, b) =>
        a.memoria.nome.localeCompare(b.memoria.nome, "pt-BR") ||
        a.id.localeCompare(b.id),
    ),
    bases,
  };
}
