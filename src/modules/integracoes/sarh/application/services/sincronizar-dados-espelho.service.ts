import { randomUUID } from "node:crypto";
import { prisma } from "@/shared/infrastructure/database/prisma";
import type { SarhSyncProgress } from "../../domain/sarh.types";
import { chaveSincronizacaoEspelho, obterRedisSarhLogin } from "../queues/sarh-login-sync-queue";
import { SincronizarSarhUseCase } from "../use-cases/sincronizar-sarh.use-case";

// Login e espelho usam o mesmo lock, inclusive entre processos/containers.
export async function executarComExclusaoDadosEspelho<T>(
  matricula: string,
  operacao: (verificarLock: () => void) => Promise<T>,
): Promise<T> {
  const redis = await obterRedisSarhLogin();
  const chave = `secp:espelho:servidor:${matricula.trim().toUpperCase()}`;
  const token = randomUUID();
  const inicio = Date.now();
  const ttl = 300000;
  while ((await redis.set(chave, token, "PX", ttl, "NX")) !== "OK") {
    if (Date.now() - inicio > 120000) {
      throw new Error("Há outra atualização funcional em andamento. Tente novamente em instantes.");
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  let perdeuLock = false;
  const verificarLock = () => {
    if (perdeuLock) throw new Error("A exclusividade da atualização foi perdida. O espelho precisa ser atualizado novamente.");
  };
  const renovar = setInterval(() => {
    void redis.eval(
      'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("pexpire", KEYS[1], ARGV[2]) end return 0',
      1, chave, token, String(ttl),
    ).then((resultado) => { if (resultado !== 1) perdeuLock = true; })
      .catch(() => { perdeuLock = true; });
  }, 30000);
  renovar.unref();
  try {
    const resultado = await operacao(verificarLock);
    verificarLock();
    return resultado;
  } finally {
    clearInterval(renovar);
    await redis.eval(
      'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) end return 0',
      1, chave, token,
    );
  }
}

export async function sincronizarDadosEspelho(params: {
  matricula: string;
  orgaoId: string | null;
  usuarioId?: string | null;
  atualizarProgresso: (progresso: SarhSyncProgress) => Promise<void>;
}) {
  const matricula = params.matricula.trim().toUpperCase();
  if (!matricula) throw new Error("Selecione um servidor para sincronizar o espelho.");
  const endpointPessoa = matricula.endsWith("ES") ? "estagiarios" : matricula.endsWith("PS") ? "prestadores" : matricula.endsWith("VO") ? "voluntarios" : "servidores";
  const resultado = await new SincronizarSarhUseCase(prisma).execute({
    somenteServidorSelecionado: true,
    tipo: "SINCRONIZACAO_INCREMENTAL",
    modoSimulacao: false,
    orgaoId: params.orgaoId,
    matricula,
    iniciadoPorUsuarioId: params.usuarioId,
    atualizarProgresso: params.atualizarProgresso,
    endpoints: ["lotacoes", "cargos", endpointPessoa, "lotacoesServidores",
      "tiposAfastamento", "afastamentos", "ferias", "chefias", "substituicoes", "calendarios"],
  });
  const execucao = await prisma.integracaoSarhExecucao.findUnique({
    where: { id: resultado.execucaoId }, select: { status: true },
  });
  if (resultado.totalErros > 0 || resultado.totalConflitos > 0 || execucao?.status !== "CONCLUIDA") {
    throw new Error("A sincronização SARH não foi concluída integralmente. O recálculo não foi iniciado.");
  }
  await (await obterRedisSarhLogin()).set(chaveSincronizacaoEspelho(matricula), JSON.stringify({
    execucaoId: resultado.execucaoId, concluidaEm: new Date().toISOString(),
  }), "EX", 300);
  return resultado;
}
