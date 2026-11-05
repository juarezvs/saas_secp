import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Job } from "bullmq";
import type { RecalcularEspelhoPontoJob } from "../queues/recalcular-espelho-ponto-queue";

const mocks = vi.hoisted(() => ({
  sincronizar: vi.fn(), recalcular: vi.fn(), estado: vi.fn(),
}));
vi.mock("bullmq", () => ({ Worker: vi.fn() }));
vi.mock("../queues/recalcular-espelho-ponto-queue", () => ({
  RECALCULAR_ESPELHO_PONTO_QUEUE_NAME: "teste", recalcularEspelhoPontoConnection: {},
}));
vi.mock("@/shared/infrastructure/database/prisma", () => ({ prisma: {
  processamentoEspelhoPonto: { updateMany: mocks.estado },
  servidor: { findUniqueOrThrow: vi.fn().mockResolvedValue({ matricula: "AM200401", orgaoId: "orgao" }) },
} }));
vi.mock("@/modules/integracoes/sarh/application/services/sincronizar-dados-espelho.service", () => ({
  executarComExclusaoDadosEspelho: async (_matricula: string, operacao: (verificar: () => void) => Promise<unknown>) => operacao(() => {}),
  sincronizarDadosEspelho: mocks.sincronizar,
}));
vi.mock("../services/recalcular-mes-servidor.service", () => ({ recalcularMesServidorService: mocks.recalcular }));
import { processar } from "./recalcular-espelho-ponto-worker-runtime";

function job(sincronizarSarh = true) {
  return { id: "job", data: { servidorId: "servidor", anoReferencia: 2026, mesReferencia: 11,
    motivo: "ACESSO_ESPELHO_DESATUALIZADO", sincronizarSarh }, updateProgress: vi.fn().mockResolvedValue(undefined),
  } as unknown as Job<RecalcularEspelhoPontoJob>;
}

describe("sincronização antes do recálculo do espelho", () => {
  beforeEach(() => { vi.clearAllMocks(); mocks.sincronizar.mockResolvedValue({}); mocks.recalcular.mockResolvedValue({}); });

  it("aguarda todos os dados SARH antes de recalcular e concluir", async () => {
    let concluir!: () => void;
    mocks.sincronizar.mockImplementationOnce(() => new Promise<void>((resolve) => { concluir = resolve; }));
    const processamento = processar(job());
    await vi.waitFor(() => expect(mocks.sincronizar).toHaveBeenCalledOnce());
    expect(mocks.recalcular).not.toHaveBeenCalled();
    expect(mocks.estado).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ status: "ATUALIZADO" }));
    concluir();
    await processamento;
    expect(mocks.recalcular).toHaveBeenCalledOnce();
    expect(mocks.estado.mock.calls.at(-1)?.[0].data.status).toBe("ATUALIZADO");
  });

  it("não recalcula nem anuncia sucesso se a sincronização falhar", async () => {
    mocks.sincronizar.mockRejectedValueOnce(new Error("SARH indisponível"));
    await expect(processar(job())).rejects.toThrow("SARH indisponível");
    expect(mocks.recalcular).not.toHaveBeenCalled();
    expect(mocks.estado.mock.calls.at(-1)?.[0].data.status).toBe("FALHA");
  });

  it("publica a etapa real de cada endpoint antes do recálculo", async () => {
    const tarefa = job();
    mocks.sincronizar.mockImplementationOnce(async ({ atualizarProgresso }) => {
      for (const etapa of ["Buscando afastamentos", "Processando férias", "Processando calendários institucionais"]) {
        await atualizarProgresso({ etapa });
      }
    });
    await processar(tarefa);
    expect(tarefa.updateProgress).toHaveBeenCalledWith({ etapa: "Processando férias" });
    expect(tarefa.updateProgress).toHaveBeenLastCalledWith({ etapa: "Recalculando apurações, ocorrências e banco de horas" });
  });

  it("reutiliza a sincronização concluída pelo login", async () => {
    await processar(job(false));
    expect(mocks.sincronizar).not.toHaveBeenCalled();
    expect(mocks.recalcular).toHaveBeenCalledOnce();
  });

  it("sincroniza e recalcula o servidor do job, mesmo quando o solicitante é outro usuário", async () => {
    const tarefa = job();
    tarefa.data.solicitadoPorId = "administrador-B";
    await processar(tarefa);
    expect(mocks.sincronizar).toHaveBeenCalledWith(expect.objectContaining({ matricula: "AM200401", usuarioId: "administrador-B" }));
    expect(mocks.recalcular).toHaveBeenCalledWith(expect.objectContaining({ servidorId: "servidor", usuarioIdAuditoria: "administrador-B" }));
  });

  it("mantém o acompanhamento pendente enquanto existe uma nova tentativa automática", async () => {
    mocks.sincronizar.mockRejectedValueOnce(new Error("SARH indisponível"));
    const tarefa = job();
    tarefa.opts = { attempts: 2 };
    tarefa.attemptsMade = 0;
    await expect(processar(tarefa)).rejects.toThrow("SARH indisponível");
    expect(mocks.recalcular).not.toHaveBeenCalled();
    expect(mocks.estado.mock.calls.at(-1)?.[0].data).toMatchObject({ status: "PENDENTE", concluidoEm: null });
  });
});
