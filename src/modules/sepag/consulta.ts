import { regraFinanceiraRecesso } from "@/modules/recesso-forense/application/services/regra-financeira-recesso";
import { createHash } from "node:crypto";
import { aplicarBases } from "./bases";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { exigirPermissaoOuRedirecionar } from "@/modules/auth/application/services/permissao.service";
import { obterEscopoOrgaoDaSessao } from "@/modules/auth/application/services/escopo-orgao.service";
import { minutosDoEspelho } from "@/modules/recesso-forense/application/services/apuracao-recesso";
import { ativos } from "@/modules/recesso-forense/application/services/intervalo-recesso";
import { preencherBasesFolha } from "@/modules/recesso-forense/application/services/base-folha";
import {
  divisor,
  folhaServidor,
  type PessoaFolha,
  type BaseFolha,
} from "@/modules/recesso-forense/application/services/folha-recesso";
import { nomeServidor } from "@/modules/servidores/application/services/nome-servidor.service";
import {
  bloqueio,
  somenteFolgas,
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
  // Operações financeiras só podem ler a folha liberada, inclusive dentro da transação.
  return lerFolha(db, recessoId, orgaoId, false, consultadas, ids);
}

export function carregarCentral(
  db: Prisma.TransactionClient,
  recessoId: string,
  orgaoId: string,
  consultadas?: Map<string, BaseFolha | null>,
  ids?: string[],
) {
  return lerFolha(db, recessoId, orgaoId, true, consultadas, ids);
}

// O JSONB pode reordenar as chaves. Preservar os resumos dos lotes sem ajuste.
export function resumoMemoria(m?: Memoria) {
  const serializado = JSON.stringify(
    m ?? null,
    m?.ajustes
      ? (_, v) =>
          v && typeof v === "object" && !Array.isArray(v)
            ? Object.fromEntries(
                Object.keys(v)
                  .sort()
                  .map((k) => [k, v[k]]),
              )
            : v
      : undefined,
  );
  return createHash("sha256").update(serializado).digest("hex");
}

async function lerFolha(
  db: Prisma.TransactionClient,
  recessoId: string,
  orgaoId: string,
  permitirPrevia: boolean,
  consultadas?: Map<string, BaseFolha | null>,
  ids?: string[],
) {
  const r = await db.recessoForense.findFirst({
    where: {
      id: recessoId,
      orgaoId,
      status: { not: "CANCELADO" },
      ...(!permitirPrevia && { emConferencia: false }),
    },
    select: { emConferencia: true, dataInicio: true, dataFim: true },
  });
  if (!r || (r.emConferencia && !permitirPrevia))
    throw new Error("Recesso indisponível");
  const previa = r.emConferencia;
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
        ...(!previa && { status: "ACEITO_SECAD" as const }),
        escolha: { in: ["PECUNIA", "FOLGA"] },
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
              select: { unidadeId: true, unidade: { select: { sigla: true } } },
            },
          },
        },
      },
      orderBy: [{ dataConvocacao: "asc" }, { id: "asc" }],
    }),
    previa
      ? []
      : db.homologacaoRecesso.findMany({
          where: { recessoId, servidorId, status: "ACEITO_SECAD" },
          include: { homologadoPor: usuario, aceitoSecadPor: usuario },
        }),
    db.eventoSepag.findMany({
      where: { recessoId, orgaoId, servidorId },
      include: { usuario },
      orderBy: { versao: "desc" },
    }),
  ]);
  const pontos =
    (previa || (permitirPrevia && !ids && aceites.length > 0)) && dias.length
      ? await db.apuracaoDiaria.findMany({
          where: {
            servidorId: { in: [...new Set(dias.map((d) => d.servidorId))] },
            dataReferencia: { gte: r.dataInicio, lte: r.dataFim },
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
  const apurados = new Map(
    pontos.map((p) => [
      p.servidorId + ":" + p.dataReferencia.toISOString().slice(0, 10),
      minutosDoEspelho(p),
    ]),
  );
  const hs = new Map(
    aceites.map((h) => [h.servidorId + ":" + h.mesReferencia, h]),
  );
  const percentual = reg?.percentualCreditoRecesso ?? 100;
  const regras = new Map<
    string,
    Awaited<ReturnType<typeof regraFinanceiraRecesso>>
  >();
  const grupos = new Map<string, PessoaFolha>();
  for (const d of dias) {
    if (
      !previa &&
      !hs.has(d.servidorId + ":" + (d.dataConvocacao.getUTCMonth() + 1))
    )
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
    const unidade = d.convocacao.unidadeId ?? s.lotacoes[0]?.unidadeId;
    const mes = data.slice(0, 7);
    const chave = unidade + ":" + mes;
    if (d.escolha === "PECUNIA" && !regras.has(chave))
      regras.set(chave, await regraFinanceiraRecesso(orgaoId, unidade, mes));
    const regra = regras.get(chave);
    p.dias.push({
      data,
      chefia: nomeServidor(d.chefia ?? d.convocacao.chefiaResponsavel),
      portaria: d.convocacao.numeroPortaria,
      escolha: d.escolha,
      ...(d.escolha === "PECUNIA" &&
      (!regra ||
        regra.percentual !== percentual ||
        regra.divisorMinutos !== divisor)
        ? { regra: regra ?? null }
        : {}),
      status: d.status,
      fluxo: previa ? "EM_CONFERENCIA" : "ACEITO_SECAD",
      previsto: d.minutosPrevistos || d.convocacao.limiteDiarioMinutos,
      trabalhado: previa
        ? (apurados.get(d.servidorId + ":" + data) ?? 0)
        : Math.max(0, d.minutosTrabalhados),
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
  for (const id of new Set([...grupos.keys(), ...historicos.keys()])) {
    const p = grupos.get(id),
      hist = historicos.get(id) ?? [],
      ultimo = hist[0];
    let atual: Memoria | undefined;
    if (p) {
      const competencia = p.dias[0].data.slice(0, 7);
      const h = hs.get(p.id + ":" + Number(competencia.slice(5)));
      const base = bases.get(id) ?? null;
      for (const b of [base, ...Object.values(base?.porDia ?? {})])
        b?.rubricas.sort(
          (a, b) =>
            a.codigo - b.codigo ||
            a.centavos - b.centavos ||
            a.descricao.localeCompare(b.descricao),
        );
      const calculo = folhaServidor({ ...p, base }, percentual, false);
      if (previa) {
        // Nunca enviar consolidados financeiros ou projetar horas sem marcação.
        calculo.total = calculo.dezembro = calculo.janeiro = null;
        for (const dia of calculo.dias) if (!dia.minutos) dia.valor = null;
      }
      atual = {
        ...calculo,
        competencia,
        percentual,
        norma: reg?.numeroPortaria ?? "",
        homologacao: h
          ? assinatura(h.homologadoPor?.nome, h.homologadoEm)
          : "Pendente",
        aceite: h
          ? assinatura(h.aceitoSecadPor?.nome, h.aceitoSecadEm)
          : "Pendente",
        revisao: h ? h.id + ":" + h.atualizadoEm.toISOString() : "PREVIA",
      };
      const ajustes = (ultimo?.memoria as unknown as Memoria | undefined)
        ?.ajustes;
      if (ajustes) atual = aplicarBases(atual, ajustes);
    }
    const resumoAtual = resumoMemoria(atual);
    const lote = ultimo?.lote ?? null;
    if (previa && lote) continue;
    if (!atual && !lote) continue;
    const mudou = ultimo && ultimo.resumo !== resumoAtual;
    const memoria = lote ? (ultimo.memoria as unknown as Memoria) : atual!;
    const estado = (
      !ultimo || (!lote && mudou && ultimo.estado === "CONFERIDO")
        ? "AGUARDANDO"
        : ultimo.estado
    ) as Estado;
    // Ponto atual é informativo. A memória e o TXT continuam vinculados ao aceite.
    const ponto =
      !previa && p && pontos.length
        ? Object.fromEntries(
            p.dias.flatMap((d) => {
              const minutos = apurados.get(p.id + ":" + d.data);
              return minutos === undefined ? [] : [[d.data, minutos]];
            }),
          )
        : undefined;
    linhas.push({
      id,
      ponto,
      estado,
      versao: ultimo?.versao ?? 0,
      resumo: lote ? ultimo.resumo : resumoAtual,
      memoria,
      lote,
      folha: (ultimo?.folha as unknown as Folha) ?? null,
      alerta:
        !lote && somenteFolgas(memoria)
          ? "Somente folgas · sem lançamento financeiro"
          : !lote &&
              memoria.dias.some(
                (d) => d.regra === null && d.minutos > (d.excedente ?? 0),
              )
            ? "Regra financeira de recesso indisponível para a unidade."
            : memoria.conflitoBase && !lote
              ? bloqueio(memoria)
              : previa
                ? !memoria.base
                  ? "Base indisponível"
                  : ""
                : lote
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
    previa,
    linhas: linhas.sort(
      (a, b) =>
        a.memoria.nome.localeCompare(b.memoria.nome, "pt-BR") ||
        a.id.localeCompare(b.id),
    ),
    bases,
  };
}
