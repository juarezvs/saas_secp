"use server";

import { revalidatePath } from "next/cache";

import {
  carregarMes,
  gravarResumo,
} from "@/modules/recesso-forense/application/services/fechamento-recesso";
import { auth } from "@/auth";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { buscarServidorSolicitantePorUsuarioId } from "@/modules/solicitacoes/infrastructure/repositories/solicitacao.repository";
import { resolverChefiaResponsavelDaUnidade } from "@/modules/chefias/application/services/resolver-chefia.service";
import { validarAssinaturaDocumento } from "@/modules/documentos-autenticacao/application/services/validar-assinatura-documento.service";
import { validarPendenciasHomologacaoServidor } from "../services/validar-pendencias-homologacao.service";
import { atualizarStatusFechamentoService } from "../services/atualizar-status-fechamento.service";

type AssinaturaActionState = {
  erro?: string | null;
  sucesso?: string | null;
};

export async function enviarEspelhoHomologacaoAction(
  _state: AssinaturaActionState,
  formData: FormData,
): Promise<AssinaturaActionState> {
  const session = await auth();

  if (!session?.user) {
    return { erro: "Sessão expirada. Faça login novamente." };
  }

  const permissoes = session.user.perfilAtivo?.permissoes ?? [];

  if (!permissoes.includes("espelho-ponto:visualizar:proprio")) {
    return { erro: "Você não possui permissão para enviar este espelho." };
  }

  const anoReferencia = Number(formData.get("anoReferencia") ?? 0);
  const mesReferencia = Number(formData.get("mesReferencia") ?? 0);
  const senhaAssinatura = String(formData.get("senhaAssinatura") ?? "");
  const cargoFuncaoAssinatura = String(
    formData.get("cargoFuncaoAssinatura") ?? "",
  ).trim();

  if (
    !Number.isInteger(anoReferencia) ||
    !Number.isInteger(mesReferencia) ||
    mesReferencia < 1 ||
    mesReferencia > 12
  ) {
    return { erro: "Competência inválida para envio." };
  }

  const servidor = await buscarServidorSolicitantePorUsuarioId(session.user.id);
  const lotacaoAtual = servidor?.lotacoes[0];

  if (!servidor || !lotacaoAtual) {
    return { erro: "Servidor ou lotação atual não encontrados." };
  }

  const assinatura = await validarAssinaturaDocumento({
    session,
    senha: senhaAssinatura,
  }).catch((error: unknown) => {
    if (error instanceof Error) {
      return { erro: error.message } as const;
    }

    return { erro: "Não foi possível validar a assinatura." } as const;
  });

  if ("erro" in assinatura) {
    return { erro: assinatura.erro };
  }

  const recesso = await carregarMes(
    prisma,
    servidor.id,
    anoReferencia,
    mesReferencia,
  ).catch((err: unknown) => ({
    erro:
      err instanceof Error &&
      (err.message.startsWith("Regularize") ||
        err.message.startsWith("Recesso em conferência"))
        ? err.message
        : "Falha ao conferir a convocação do recesso.",
  }));
  if (recesso && "erro" in recesso) return recesso;
  if (recesso?.escala.some((d) => d.escolha === "PENDENTE"))
    return {
      erro: "Escolha pecúnia ou folga no espelho de recesso antes de assinar.",
    };
  const chefia = await resolverChefiaResponsavelDaUnidade(
    lotacaoAtual.unidadeId,
  );
  const validacao = await validarPendenciasHomologacaoServidor({
    servidorId: servidor.id,
    anoReferencia,
    mesReferencia,
  });

  const homologacao = await prisma.$transaction(async (tx) => {
    if (recesso) await gravarResumo(tx, recesso, session.user.id);
    const fechamento = await tx.fechamentoMensalUnidade.upsert({
      where: {
        unidadeId_anoReferencia_mesReferencia: {
          unidadeId: lotacaoAtual.unidadeId,
          anoReferencia,
          mesReferencia,
        },
      },
      update: {
        status: "EM_HOMOLOGACAO",
        gestorResponsavelId: chefia?.gestorUnidadeId ?? null,
      },
      create: {
        unidadeId: lotacaoAtual.unidadeId,
        gestorResponsavelId: chefia?.gestorUnidadeId ?? null,
        anoReferencia,
        mesReferencia,
        status: "EM_HOMOLOGACAO",
        abertoPorUsuarioId: session.user.id,
        metadados: {
          origem: "ENVIO_ESPELHO_SERVIDOR",
        },
      },
    });
    const existente = await tx.homologacaoServidorMes.findUnique({
      where: {
        fechamentoId_servidorId: {
          fechamentoId: fechamento.id,
          servidorId: servidor.id,
        },
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (
      existente &&
      [
        "PENDENTE",
        "COM_PENDENCIAS",
        "HOMOLOGADO",
        "HOMOLOGADO_COM_RESSALVA",
      ].includes(existente.status)
    ) {
      const envioAnterior = await tx.auditoriaEvento.findFirst({
        where: {
          entidade: "HomologacaoServidorMes",
          entidadeId: existente.id,
          acao: "ESPELHO_PONTO_ENVIADO_CHEFIA",
        },
        select: {
          id: true,
        },
      });

      if (
        !envioAnterior &&
        !String(existente.status).startsWith("HOMOLOGADO")
      ) {
        if (recesso)
          await tx.homologacaoServidorMes.update({
            where: { id: existente.id },
            data: {
              ...validacao.totais,
              pendencias: validacao.pendencias,
              status: validacao.pendencias.length
                ? "COM_PENDENCIAS"
                : "PENDENTE",
            },
          });
        await tx.auditoriaEvento.create({
          data: {
            usuarioId: session.user.id,
            entidade: "HomologacaoServidorMes",
            entidadeId: existente.id,
            acao: "ESPELHO_PONTO_ENVIADO_CHEFIA",
            dadosDepois: {
              servidorId: servidor.id,
              fechamentoId: fechamento.id,
              anoReferencia,
              mesReferencia,
              status: existente.status,
              origem: "REGISTRO_EXISTENTE",
              assinatura: {
                usuarioId: assinatura.usuarioId,
                matricula: assinatura.matricula,
                nome: assinatura.nome,
                cargoFuncao: cargoFuncaoAssinatura || null,
                assinadoEm: assinatura.assinadoEm.toISOString(),
              },
            },
          },
        });
      }

      return { id: existente.id, fechamentoId: fechamento.id };
    }

    const saldoBanco = await tx.bancoHorasSaldo.findUnique({
      where: {
        servidorId: servidor.id,
      },
      select: {
        saldoMinutos: true,
      },
    });
    const salvo = await tx.homologacaoServidorMes.upsert({
      where: {
        fechamentoId_servidorId: {
          fechamentoId: fechamento.id,
          servidorId: servidor.id,
        },
      },
      update: {
        status: validacao.pendencias.length > 0 ? "COM_PENDENCIAS" : "PENDENTE",
        cargaPrevistaMinutos: validacao.totais.cargaPrevistaMinutos,
        minutosTrabalhados: validacao.totais.minutosTrabalhados,
        minutosCredito: validacao.totais.minutosCredito,
        minutosDebito: validacao.totais.minutosDebito,
        faltas: validacao.totais.faltas,
        saldoBancoAntesMinutos: saldoBanco?.saldoMinutos ?? 0,
        pendencias: validacao.pendencias,
        observacaoChefia: null,
        homologadoPorUsuarioId: null,
        homologadoEm: null,
      },
      create: {
        fechamentoId: fechamento.id,
        servidorId: servidor.id,
        status: validacao.pendencias.length > 0 ? "COM_PENDENCIAS" : "PENDENTE",
        cargaPrevistaMinutos: validacao.totais.cargaPrevistaMinutos,
        minutosTrabalhados: validacao.totais.minutosTrabalhados,
        minutosCredito: validacao.totais.minutosCredito,
        minutosDebito: validacao.totais.minutosDebito,
        faltas: validacao.totais.faltas,
        saldoBancoAntesMinutos: saldoBanco?.saldoMinutos ?? 0,
        pendencias: validacao.pendencias,
      },
    });

    await tx.auditoriaEvento.create({
      data: {
        usuarioId: session.user.id,
        entidade: "HomologacaoServidorMes",
        entidadeId: salvo.id,
        acao: "ESPELHO_PONTO_ENVIADO_CHEFIA",
        dadosDepois: {
          servidorId: servidor.id,
          fechamentoId: fechamento.id,
          anoReferencia,
          mesReferencia,
          status: salvo.status,
          totalPendencias: validacao.pendencias.length,
          assinatura: {
            usuarioId: assinatura.usuarioId,
            matricula: assinatura.matricula,
            nome: assinatura.nome,
            cargoFuncao: cargoFuncaoAssinatura || null,
            assinadoEm: assinatura.assinadoEm.toISOString(),
          },
        },
      },
    });

    return { id: salvo.id, fechamentoId: fechamento.id };
  });

  await atualizarStatusFechamentoService(homologacao.fechamentoId);

  if (recesso) revalidatePath("/recesso-forense", "layout");
  revalidatePath("/espelho-ponto");
  revalidatePath("/homologacao");
  revalidatePath(`/homologacao/${homologacao.fechamentoId}`);

  return {
    sucesso: recesso
      ? "Espelho assinado. O recesso foi encaminhado separadamente à chefia da convocação."
      : "Espelho assinado e enviado para homologação.",
  };
}
