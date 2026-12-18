import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ execute: vi.fn(), status: vi.fn(), locks: new Map<string, string>() }));
vi.mock("@/shared/infrastructure/database/prisma", () => ({ prisma: {
  integracaoSarhExecucao: { findUnique: mocks.status },
} }));
vi.mock("../use-cases/sincronizar-sarh.use-case", () => ({
  SincronizarSarhUseCase: class { execute = mocks.execute; },
}));
vi.mock("../queues/sarh-login-sync-queue", () => ({
  chaveSincronizacaoEspelho: () => "sincronizado",
  obterRedisSarhLogin: async () => ({
  set: async (key: string, token: string) => {
    if (mocks.locks.has(key)) return null;
    mocks.locks.set(key, token); return "OK";
  },
  eval: async (_script: string, _count: number, key: string, token: string) => {
    if (mocks.locks.get(key) !== token) return 0;
    mocks.locks.delete(key); return 1;
  },
}) }));
import { executarComExclusaoDadosEspelho, sincronizarDadosEspelho } from "./sincronizar-dados-espelho.service";

describe("dados funcionais do espelho", () => {
  beforeEach(() => {
    vi.clearAllMocks(); mocks.locks.clear();
    mocks.execute.mockResolvedValue({ execucaoId: "execucao", totalErros: 0, totalConflitos: 0 });
    mocks.status.mockResolvedValue({ status: "CONCLUIDA" });
  });

  it.each(["CANCELADA", "CONCLUIDA_COM_ERROS", "FALHOU"])("rejeita execução %s", async (status) => {
    mocks.status.mockResolvedValue({ status });
    await expect(sincronizarDadosEspelho({ matricula: "AM200401", orgaoId: "orgao", atualizarProgresso: vi.fn() }))
      .rejects.toThrow("não foi concluída integralmente");
  });

  it.each(["totalErros", "totalConflitos"])("rejeita sincronização com %s", async (campo) => {
    mocks.execute.mockResolvedValue({ execucaoId: "execucao", totalErros: 0, totalConflitos: 0, [campo]: 1 });
    await expect(sincronizarDadosEspelho({ matricula: "AM200401", orgaoId: "orgao", atualizarProgresso: vi.fn() }))
      .rejects.toThrow("não foi concluída integralmente");
  });

  it("registra a validade dos dados somente após a conclusão integral do SARH", async () => {
    await sincronizarDadosEspelho({ matricula: "AM200401", orgaoId: "orgao", atualizarProgresso: vi.fn() });
    expect(JSON.parse(mocks.locks.get("sincronizado")!)).toMatchObject({ execucaoId: "execucao", concluidaEm: expect.any(String) });
    mocks.locks.clear();
    mocks.status.mockResolvedValue({ status: "CANCELADA" });
    await expect(sincronizarDadosEspelho({ matricula: "AM200401", orgaoId: "orgao", atualizarProgresso: vi.fn() })).rejects.toThrow();
    expect(mocks.locks.has("sincronizado")).toBe(false);
  });

  it("proíbe sincronização sem matrícula e exige o escopo individual", async () => {
    await expect(sincronizarDadosEspelho({ matricula: "  ", orgaoId: "orgao", atualizarProgresso: vi.fn() })).rejects.toThrow("Selecione um servidor");
    expect(mocks.execute).not.toHaveBeenCalled();
    await sincronizarDadosEspelho({ matricula: " am200401 ", orgaoId: "orgao", usuarioId: "administrador", atualizarProgresso: vi.fn() });
    expect(mocks.execute).toHaveBeenCalledWith(expect.objectContaining({
      matricula: "AM200401", somenteServidorSelecionado: true, iniciadoPorUsuarioId: "administrador",
    }));
  });

  it("não permite sincronizar e recalcular a mesma matrícula simultaneamente", async () => {
    let liberar!: () => void;
    const primeira = executarComExclusaoDadosEspelho("am200401", () => new Promise<void>((resolve) => { liberar = resolve; }));
    await vi.waitFor(() => expect(liberar).toBeTypeOf("function"));
    const operacao = vi.fn().mockResolvedValue("recalculado");
    const segunda = executarComExclusaoDadosEspelho("AM200401", operacao);
    expect(operacao).not.toHaveBeenCalled();
    liberar(); await primeira;
    await expect(segunda).resolves.toBe("recalculado");
    expect(operacao).toHaveBeenCalledOnce();
  });
});
