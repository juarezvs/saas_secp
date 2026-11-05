import { Worker, type Job } from "bullmq";

import { executarComExclusaoDadosEspelho, sincronizarDadosEspelho } from "@/modules/integracoes/sarh/application/services/sincronizar-dados-espelho.service";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { recalcularMesServidorService } from "../services/recalcular-mes-servidor.service";
import {
  RECALCULAR_ESPELHO_PONTO_QUEUE_NAME,
  recalcularEspelhoPontoConnection,
  type RecalcularEspelhoPontoJob,
} from "../queues/recalcular-espelho-ponto-queue";

async function atualizarEstado(
  job: Job<RecalcularEspelhoPontoJob>,
  data: Record<string, unknown>,
) {
  await prisma.processamentoEspelhoPonto.updateMany({
    where: {
      servidorId: job.data.servidorId,
      anoReferencia: job.data.anoReferencia,
      mesReferencia: job.data.mesReferencia,
      jobId: job.id,
    },
    data,
  });
}

export async function processar(job: Job<RecalcularEspelhoPontoJob>) {
  await atualizarEstado(job, {
    status: "PROCESSANDO",
    iniciadoEm: new Date(),
    erro: null,
  });

  try {
    const servidor = await prisma.servidor.findUniqueOrThrow({
      where: { id: job.data.servidorId }, select: { matricula: true, orgaoId: true },
    });
    await job.updateProgress({ etapa: "Aguardando outras atualizações funcionais" });
    const resultado = await executarComExclusaoDadosEspelho(servidor.matricula, async (verificarLock) => {
      if (job.data.sincronizarSarh) {
        await sincronizarDadosEspelho({
          matricula: servidor.matricula,
          orgaoId: servidor.orgaoId,
          usuarioId: job.data.solicitadoPorId,
          atualizarProgresso: async (progresso) => {
            verificarLock();
            await job.updateProgress(progresso);
          },
        });
      }
      verificarLock();
      await job.updateProgress({ etapa: "Recalculando apurações, ocorrências e banco de horas" });
      return recalcularMesServidorService({
        servidorId: job.data.servidorId,
        anoReferencia: job.data.anoReferencia,
        mesReferencia: job.data.mesReferencia,
        usuarioIdAuditoria: job.data.solicitadoPorId ?? undefined,
        origem: `FILA_ESPELHO_${job.data.motivo}`,
        registrarProcessamento: false,
      });
    });

    await atualizarEstado(job, {
      status: "ATUALIZADO",
      concluidoEm: new Date(),
      erro: null,
    });
    return resultado;
  } catch (error) {
    const vaiTentarNovamente = (job.attemptsMade ?? 0) + 1 < (job.opts?.attempts ?? 1);
    if (vaiTentarNovamente) {
      await job.updateProgress({ etapa: "A atualização falhou. Aguardando nova tentativa de sincronização" });
    }
    await atualizarEstado(job, {
      status: vaiTentarNovamente ? "PENDENTE" : "FALHA",
      concluidoEm: vaiTentarNovamente ? null : new Date(),
      erro: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}

export function criarRecalcularEspelhoPontoWorker() {
  const worker = new Worker<RecalcularEspelhoPontoJob>(
    RECALCULAR_ESPELHO_PONTO_QUEUE_NAME,
    processar,
    {
      connection: recalcularEspelhoPontoConnection,
      concurrency: Number(process.env.ESPELHO_PONTO_WORKER_CONCURRENCY ?? "2"),
    },
  );

  worker.on("ready", () => console.log("[ESPELHO PONTO] Worker pronto."));
  worker.on("failed", (job, error) =>
    console.error("[ESPELHO PONTO] Job falhou:", job?.id, error),
  );
  worker.on("error", (error) =>
    console.error("[ESPELHO PONTO] Erro no worker:", error),
  );

  return worker;
}
