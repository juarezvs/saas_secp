import { Queue } from "bullmq";
import type Redis from "ioredis";

export const SARH_LOGIN_SYNC_QUEUE_NAME = "sarh-login-sync";

export type AtualizarServidorSarhLoginJob = {
  matricula: string;
  usuarioId?: string | null;
};

export const sarhLoginSyncConnection = {
  host: process.env.REDIS_HOST ?? "127.0.0.1",
  port: Number(process.env.REDIS_PORT ?? "6379"),
  maxRetriesPerRequest: null,
};

let sarhLoginSyncQueueInstance: Queue<AtualizarServidorSarhLoginJob> | null =
  null;

export function obterSarhLoginSyncQueue() {
  sarhLoginSyncQueueInstance ??= new Queue<AtualizarServidorSarhLoginJob>(
    SARH_LOGIN_SYNC_QUEUE_NAME,
    {
      connection: sarhLoginSyncConnection,
      defaultJobOptions: {
        attempts: 2,
        backoff: {
          type: "exponential",
          delay: 10000,
        },
        removeOnComplete: {
          age: 60 * 60 * 24,
          count: 1000,
        },
        removeOnFail: {
          age: 60 * 60 * 24 * 7,
          count: 5000,
        },
      },
    },
  );

  return sarhLoginSyncQueueInstance;
}

export async function obterRedisSarhLogin(): Promise<Redis> {
  return await obterSarhLoginSyncQueue().client as unknown as Redis;
}

export function chaveSincronizacaoEspelho(matricula: string) {
  return `secp:sarh:espelho:sincronizado:v2:${matricula.trim().toUpperCase()}`;
}

export async function dadosSarhEspelhoRecentes(matricula: string) {
  const valor = await (await obterRedisSarhLogin()).get(chaveSincronizacaoEspelho(matricula));
  if (!valor) return null;
  try {
    const dados: unknown = JSON.parse(valor);
    if (dados && typeof dados === "object" && "execucaoId" in dados && "concluidaEm" in dados &&
      typeof dados.execucaoId === "string" && typeof dados.concluidaEm === "string" && Number.isFinite(Date.parse(dados.concluidaEm))) {
      return { execucaoId: dados.execucaoId, concluidaEm: dados.concluidaEm };
    }
  } catch { /* Um marcador antigo/inválido exige nova sincronização individual. */ }
  return null;
}

export async function enfileirarAtualizacaoSarhLogin(params: {
  matricula: string;
  usuarioId?: string | null;
}) {
  const matricula = params.matricula.trim().toUpperCase();

  if (!matricula) {
    return null;
  }

  const fila = obterSarhLoginSyncQueue();
  const job = await fila.add(
    "atualizar-servidor-login",
    {
      matricula,
      usuarioId: params.usuarioId ?? null,
    },
    {
      jobId: `sarh-login-${matricula}-${Date.now()}`,
      delay: Number(process.env.SARH_LOGIN_SYNC_DELAY_MS ?? "5000"),
    },
  );
  await (await obterRedisSarhLogin()).set(`secp:sarh-login:ultimo:${matricula}`, job.id!, "EX", 604800);
  return job;
}

export type EstadoAtualizacaoSarhLogin =
  | "AGUARDANDO"
  | "SINCRONIZANDO"
  | "FALHA"
  | null;

export async function obterEstadoAtualizacaoSarhLogin(
  matriculaInformada: string,
  atualizadoApos?: Date | null,
): Promise<EstadoAtualizacaoSarhLogin> {
  const matricula = matriculaInformada.trim().toUpperCase();
  if (!matricula) return null;

  const fila = obterSarhLoginSyncQueue();
  const ultimoId = await (await fila.client).get(`secp:sarh-login:ultimo:${matricula}`);
  const ultimo = ultimoId ? await fila.getJob(ultimoId) : null;
  if (ultimo && await ultimo.getState() === "failed" &&
    (!atualizadoApos || (ultimo.finishedOn ?? ultimo.timestamp) > atualizadoApos.getTime())) {
    return "FALHA";
  }
  const [ativos, aguardando] = await Promise.all([
    fila.getJobs(["active"], 0, -1, false),
    fila.getJobs(["waiting", "delayed", "prioritized"], 0, -1, false),
  ]);

  if (ativos.some((job) => job.data.matricula === matricula)) {
    return "SINCRONIZANDO";
  }

  return aguardando.some((job) => job.data.matricula === matricula)
    ? "AGUARDANDO"
    : null;
}

export async function obterEtapaAtualizacaoSarhLogin(matricula: string) {
  const fila = obterSarhLoginSyncQueue();
  const id = await (await fila.client).get(`secp:sarh-login:ultimo:${matricula.trim().toUpperCase()}`);
  const job = id ? await fila.getJob(id) : null;
  if (job?.failedReason) return job.failedReason;
  const progresso = job?.progress;
  return progresso && typeof progresso === "object" && "etapa" in progresso && typeof progresso.etapa === "string"
    ? progresso.etapa : null;
}
