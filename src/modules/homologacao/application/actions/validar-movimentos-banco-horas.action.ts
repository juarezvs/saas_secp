"use server";
import { situacaoBancoRecesso } from "@/modules/recesso-forense/application/services/intervalo-recesso";

import { revalidatePath } from "next/cache";
import { auth } from "@/auth";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { calcularSaldoBancoHoras } from "@/modules/banco-horas/application/services/calcular-banco-horas.service";
import { usuarioPossuiAlgumaPermissaoNoPerfil } from "@/modules/auth/application/services/permissao.service";

export async function validarMovimentosBancoHorasHomologacaoAction(
  formData: FormData,
) {
  const session = await auth();

  if (!session?.user) {
    return;
  }

  const podeValidar = usuarioPossuiAlgumaPermissaoNoPerfil(
    session.user.perfilAtivo?.codigo,
    session.user.perfilAtivo?.permissoes,
    ["homologacao:gerenciar:chefia", "homologacao:gerenciar:global"],
  );

  if (!podeValidar) {
    return;
  }

  const servidorId = String(formData.get("servidorId") ?? "");
  const fechamentoId = String(formData.get("fechamentoId") ?? "");
  const anoReferencia = Number(formData.get("anoReferencia") ?? 0);
  const mesReferencia = Number(formData.get("mesReferencia") ?? 0);

  if (!servidorId || !fechamentoId || !anoReferencia || !mesReferencia) {
    return;
  }

  await prisma.$transaction(async (tx) => {
    const recesso = await situacaoBancoRecesso(
      { servidorId, anoReferencia, mesReferencia },
      tx,
    );
    if (recesso?.emConferencia) return;
    const intervalo = recesso?.intervalo;
    await tx.movimentoBancoHoras.updateMany({
      where: {
        servidorId,
        anoReferencia,
        mesReferencia,
        ...(intervalo ? { NOT: { dataReferencia: intervalo } } : {}),
        status: "PENDENTE",
        autorizacaoBancoHorasId: null,
      },
      data: {
        autorizadoPorUsuarioId: session.user.id,
        autorizadoEm: new Date(),
      },
    });

    await tx.movimentoBancoHoras.updateMany({
      where: {
        servidorId,
        anoReferencia,
        mesReferencia,
        ...(intervalo ? { NOT: { dataReferencia: intervalo } } : {}),
        status: "PENDENTE",
      },
      data: {
        status: "VALIDADO",
      },
    });

    const movimentos = await tx.movimentoBancoHoras.findMany({
      where: {
        servidorId,
      },
      orderBy: {
        dataReferencia: "asc",
      },
    });
    const saldoAtual = await tx.bancoHorasSaldo.findUnique({
      where: {
        servidorId,
      },
      select: {
        competenciaInicioControle: true,
      },
    });

    const saldo = calcularSaldoBancoHoras(movimentos, {
      competenciaInicioControle: saldoAtual?.competenciaInicioControle,
    });

    await tx.bancoHorasSaldo.upsert({
      where: {
        servidorId,
      },
      update: saldo,
      create: {
        servidorId,
        ...saldo,
      },
    });

    await tx.homologacaoServidorMes.updateMany({
      where: {
        fechamentoId,
        servidorId,
      },
      data: {
        saldoBancoDepoisMinutos: saldo.saldoMinutos,
      },
    });

    await tx.auditoriaEvento.create({
      data: {
        usuarioId: session.user.id,
        entidade: "MovimentoBancoHoras",
        entidadeId: servidorId,
        acao: "MOVIMENTOS_BANCO_HORAS_VALIDADOS_NA_HOMOLOGACAO",
        dadosDepois: {
          servidorId,
          anoReferencia,
          mesReferencia,
          fechamentoId,
          saldo,
        },
      },
    });
  });

  revalidatePath(`/homologacao/${fechamentoId}`);
  revalidatePath("/banco-horas");
}
