"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { exigirPermissaoOuRedirecionar } from "@/modules/auth/application/services/permissao.service";
import { obterEscopoOrgaoDaSessao } from "@/modules/auth/application/services/escopo-orgao.service";
import { recalcularDiaServidorService } from "@/modules/recalculo/application/services/recalcular-dia-servidor.service";
import { PeriodoHomologadoError } from "@/modules/boletim-frequencia/application/services/bloquear-periodo-homologado.service";
import { acessoFolgas, conferirFolgas } from "../services/folgas-recesso";
import { ativos } from "../services/intervalo-recesso";
import { periodo } from "../services/apuracao-recesso";

type Resultado = { erro: string } | { ok: string };
class Aviso extends Error {}
const falha = (erro: unknown) => ({
  erro:
    erro instanceof Aviso || erro instanceof PeriodoHomologadoError
      ? erro.message
      : "Não foi possível concluir. Atualize a página e confira o saldo e o período.",
});
const dados = z.object({
  recesso: z.uuid(),
  homologacao: z.uuid(),
  motivo: z.string().trim().min(1).max(500),
});
export async function usarSaldoRecesso(form: FormData): Promise<Resultado> {
  const entrada = dados
    .extend({
      servidor: z.uuid(),
      data: z.iso.date(),
      minutos: z.coerce.number().int().min(1).max(359),
    })
    .safeParse(Object.fromEntries(form));
  if (!entrada.success)
    return { erro: "Confira a data, os minutos e a justificativa." };
  const acesso = await acessoFolgas();
  const usuarioId = acesso.p.usuarioId;
  if (!usuarioId || !acesso.chefia)
    return { erro: "Apenas a chefia responsável pode compensar um atraso." };
  const { recesso, homologacao, servidor, data, minutos, motivo } =
    entrada.data;
  try {
    await prisma.$transaction(
      async (tx) => {
        const saldo = await conferirFolgas(tx, acesso, recesso, servidor);
        const linha = saldo?.linhas.find(
          (l) => l.homologacaoId === homologacao,
        );
        if (!saldo || !linha?.podeUsar || linha.disponivel < minutos)
          throw new Aviso("Saldo insuficiente ou servidor fora da sua equipe.");
        const hoje = new Intl.DateTimeFormat("sv-SE", {
          timeZone: saldo.fuso,
        }).format(new Date());
        if (data >= hoje || data.slice(0, 7) <= linha.competencia)
          throw new Aviso(
            "Informe um dia já encerrado, após a competência de origem.",
          );
        const dataReferencia = new Date(data);
        const dia = await tx.apuracaoDiaria.findUnique({
          where: {
            servidorId_dataReferencia: { servidorId: servidor, dataReferencia },
          },
          select: {
            id: true,
            status: true,
            resultado: true,
            minutosDebito: true,
            usoSaldoRecesso: true,
            movimentoBancoHoras: {
              where: { status: { in: ["PENDENTE", "VALIDADO"] } },
              select: { id: true },
              take: 1,
            },
          },
        });
        if (
          !dia ||
          dia.resultado !== "DEBITO" ||
          dia.minutosDebito < minutos ||
          !["CALCULADA", "INCONSISTENTE"].includes(dia.status)
        )
          throw new Aviso(
            "O dia precisa estar aberto para ajustes e ter débito suficiente no ponto.",
          );
        if (dia.usoSaldoRecesso || dia.movimentoBancoHoras.length)
          throw new Aviso(
            "Já existe compensação ou movimento de banco de horas neste dia.",
          );
        const uso = await tx.usoSaldoRecesso.create({
          data: {
            homologacaoId: homologacao,
            apuracaoId: dia.id,
            usuarioId,
            minutos,
            autorizados: minutos,
            motivo,
          },
        });
        const { apuracao } = await recalcularDiaServidorService(
          {
            servidorId: servidor,
            dataReferencia,
            usuarioIdAuditoria: usuarioId,
            origem: "SALDO_RECESSO",
          },
          tx,
        );
        const atualizado = await tx.usoSaldoRecesso.findUniqueOrThrow({
          where: { id: uso.id },
        });
        if (
          atualizado.minutos !== minutos ||
          apuracao.minutosDebito !== dia.minutosDebito - minutos
        )
          throw new Aviso(
            "O atraso de entrada não comporta esses minutos ou o ponto mudou. Confira a jornada e a apuração.",
          );
        await tx.auditoriaEvento.create({
          data: {
            usuarioId,
            entidade: "UsoSaldoRecesso",
            entidadeId: uso.id,
            acao: "RECESSO_COMPENSACAO_ATRASO",
            dadosDepois: {
              ...entrada.data,
              competencia: linha.competencia,
              debitoAntes: dia.minutosDebito,
              debitoDepois: apuracao.minutosDebito,
            },
          },
        });
      },
      { isolationLevel: "Serializable", timeout: 20000 },
    );
  } catch (e) {
    return falha(e);
  }
  revalidatePath("/recesso-forense/" + recesso, "layout");
  return { ok: "Atraso compensado e saldo atualizado." };
}

export async function devolverPeriodoSepag(form: FormData): Promise<Resultado> {
  const entrada = dados
    .extend({ versao: z.iso.datetime() })
    .safeParse(Object.fromEntries(form));
  if (!entrada.success) return { erro: "Informe o motivo da devolução." };
  const p = await exigirPermissaoOuRedirecionar("recesso:gerenciar:seccional");
  const usuarioId = p.usuarioId;
  if (!usuarioId || p.perfilAtivoCodigo !== "SEPAG")
    return { erro: "Operação exclusiva da SEPAG." };
  const org = await obterEscopoOrgaoDaSessao();
  const { recesso, homologacao, motivo } = entrada.data;
  try {
    await prisma.$transaction(
      async (tx) => {
        const h = await tx.homologacaoRecesso.findFirst({
          where: {
            id: homologacao,
            recessoId: recesso,
            atualizadoEm: new Date(entrada.data.versao),
            status: "ACEITO_SECAD",
          },
          include: {
            recesso: true,
            usosSaldo: { where: { minutos: { gt: 0 } }, take: 1 },
          },
        });
        if (
          !h?.recesso.orgaoId ||
          (!org.global && !org.orgaoIds.includes(h.recesso.orgaoId)) ||
          (p.seccionalId && p.seccionalId !== h.recesso.orgaoId) ||
          h.recesso.emConferencia ||
          ["FECHADO", "CANCELADO"].includes(h.recesso.status)
        )
          throw new Aviso("Período indisponível para devolução.");
        if (h.usosSaldo.length)
          throw new Aviso(
            "O saldo deste período já foi utilizado no ponto. Regularize o usufruto antes de devolver.",
          );
        const ano = h.recesso.ano + Number(h.mesReferencia === 1);
        const competencia =
          ano + "-" + String(h.mesReferencia).padStart(2, "0");
        const ultimo = await tx.eventoSepag.findFirst({
          where: {
            orgaoId: h.recesso.orgaoId,
            recessoId: recesso,
            servidorId: h.servidorId,
            competencia,
          },
          orderBy: { versao: "desc" },
        });
        if (ultimo?.lote)
          throw new Aviso(
            "Desconfirme o lote na Central SEPAG e confira os lançamentos no SARH antes de devolver.",
          );
        const intervalo = periodo(ano, h.mesReferencia);
        const filtro = { recessoId: recesso, servidorId: h.servidorId };
        await tx.homologacaoRecesso.update({
          where: {
            id: h.id,
            status: "ACEITO_SECAD",
            atualizadoEm: h.atualizadoEm,
          },
          data: {
            status: "DEVOLVIDO",
            observacaoSecad: "Devolvido pela SEPAG. " + motivo,
            homologadoPorUsuarioId: null,
            homologadoEm: null,
            aceitoSecadPorUsuarioId: null,
            aceitoSecadEm: null,
          },
        });
        await tx.convocadoRecesso.updateMany({
          where: {
            ...ativos,
            ...filtro,
            dataConvocacao: intervalo,
            status: "ACEITO_SECAD",
          },
          data: { status: "DEVOLVIDO" },
        });
        await tx.espelhoRecesso.updateMany({
          where: {
            ...filtro,
            dataReferencia: intervalo,
            status: "ACEITO_SECAD",
          },
          data: { status: "CONVOCADO" },
        });
        await tx.auditoriaEvento.create({
          data: {
            usuarioId,
            entidade: "HomologacaoRecesso",
            entidadeId: h.id,
            acao: "RECESSO_DEVOLVIDO_SEPAG",
            dadosAntes: {
              status: h.status,
              homologadoPor: h.homologadoPorUsuarioId,
              homologadoEm: h.homologadoEm?.toISOString() ?? null,
              aceitoPor: h.aceitoSecadPorUsuarioId,
              aceitoEm: h.aceitoSecadEm?.toISOString() ?? null,
              observacao: h.observacaoSecad,
            },
            dadosDepois: {
              ...filtro,
              competencia,
              motivo,
              status: "DEVOLVIDO",
            },
          },
        });
      },
      { isolationLevel: "Serializable" },
    );
  } catch (e) {
    return falha(e);
  }
  revalidatePath("/recesso-forense/" + recesso, "layout");
  revalidatePath("/central-sepag");
  return { ok: "Devolvido ao servidor para novo envio." };
}
