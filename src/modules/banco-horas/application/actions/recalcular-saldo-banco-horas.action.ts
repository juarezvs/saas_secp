"use server";

import { revalidatePath } from "next/cache";
import { temConferenciaAtiva } from "@/modules/recesso-forense/application/services/intervalo-recesso";
import { auth } from "@/auth";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { usuarioPossuiPermissaoNoPerfil } from "@/modules/auth/application/services/permissao.service";
import { calcularSaldoBancoHoras } from "../services/calcular-banco-horas.service";

export async function recalcularSaldoBancoHorasAction(formData: FormData) {
  const session = await auth();

  if (!session?.user) {
    return;
  }

  if (
    !usuarioPossuiPermissaoNoPerfil(
      session.user.perfilAtivo?.codigo,
      session.user.perfilAtivo?.permissoes,
      "banco-horas:gerenciar:global",
    )
  ) {
    return;
  }

  const servidorId = String(formData.get("servidorId") ?? "");

  if (!servidorId) {
    return;
  }

  const movimentos = await prisma.movimentoBancoHoras.findMany({
    where: {
      servidorId,
    },
    orderBy: {
      dataReferencia: "asc",
    },
  });
  const saldoAtual = await prisma.bancoHorasSaldo.findUnique({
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

  await prisma.$transaction(async (tx) => {
    if (await temConferenciaAtiva(tx, servidorId)) return;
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

    await tx.auditoriaEvento.create({
      data: {
        usuarioId: session.user.id,
        entidade: "BancoHorasSaldo",
        entidadeId: servidorId,
        acao: "BANCO_HORAS_SALDO_RECALCULADO",
        dadosDepois: {
          servidorId,
          ...saldo,
        },
      },
    });
  });

  revalidatePath("/banco-horas");
}
