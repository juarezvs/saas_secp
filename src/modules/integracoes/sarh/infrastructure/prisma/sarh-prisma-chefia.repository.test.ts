import { describe, expect, it, vi } from "vitest";
import { SarhPrismaRepository } from "./sarh-prisma.repository";

vi.mock("@/modules/jornadas/application/services/garantir-jornada-padrao-servidor.service", () => ({}));
vi.mock("@/modules/marcacoes-brutas/application/services/vincular-marcacoes-brutas-servidor.service", () => ({}));

function preparar(manual: boolean, encerrado = false) {
  const unidade = { id: "u", codigoExternoSarh: 360 };
  const gestor = { id: "g", unidade, servidorId: "s", ativo: true };
  const update = vi.fn();
  const create = vi.fn().mockResolvedValue({ id: "novo" });
  const evento = vi.fn().mockResolvedValue(manual ? { id: "a" } : null);
  const db = {
    orgao: { findFirst: async () => ({ id: "o" }) },
    servidor: { findFirst: async () => ({ id: "s" }) },
    unidadeOrganizacional: { findFirst: async () => unidade },
    gestorUnidade: {
      findFirst: vi.fn().mockResolvedValueOnce(encerrado ? null : gestor)
        .mockResolvedValue({ ...gestor, ativo: !encerrado }),
      findMany: async () => [gestor], update, create,
    },
    mapeamentoExterno: { upsert: vi.fn() },
    auditoriaEvento: { findFirst: evento },
  };
  const repo = new SarhPrismaRepository(db as unknown as ConstructorParameters<typeof SarhPrismaRepository>[0]);
  const registrar = vi.spyOn(repo, "registrarItem")
    .mockResolvedValue({} as Awaited<ReturnType<typeof repo.registrarItem>>);
  return { repo, update, registrar, evento, create };
}

const params = { execucaoId: "e", matricula: "AM123456", modoSimulacao: false };

describe("chefias ausentes no SARH", () => {
  it.each([true, false])("sincroniza por matricula com origem manual=%s", async (manual) => {
    const { repo, update, registrar, evento } = preparar(manual);
    const resultado = await repo.encerrarChefiasAusentesServidorSarh({
      ...params, lotacoesVigentesSarh: [],
    });
    expect(evento).toHaveBeenCalledWith(expect.objectContaining({
      where: { entidade: "GestorUnidade", entidadeId: "g", acao: "GESTOR_UNIDADE_VINCULADO" },
    }));
    expect(resultado).toEqual([manual ? "IGNORAR" : "INATIVAR"]);
    expect(update).toHaveBeenCalledTimes(manual ? 0 : 1);
    expect(registrar.mock.calls[0][2].status).toBe(manual ? "IGNORADO" : "PROCESSADO");
  });

  it.each([true, false])("processa funcao inativa com origem manual=%s", async (manual) => {
    const { repo, update } = preparar(manual);
    const resultado = await repo.processarChefia({
      ...params, payload: {
        matricula: params.matricula, idFuncaoLotacao: 1, lotacaoId: 360,
        flagAtiva: false, flagOcupado: false, situacao: null, dataInicio: null,
        lotacaoSigla: null, lotacaoDescricao: null, funcaoDescricao: null,
        funcaoCategoria: null, funcaoCodigo: null, nome: null,
      },
    });
    expect(resultado).toBe(manual ? "IGNORAR" : "INATIVAR");
    expect(update).toHaveBeenCalledTimes(manual ? 0 : 1);
  });

  it("simula o encerramento sem gravar", async () => {
    const { repo, update } = preparar(false);
    expect(await repo.encerrarChefiasAusentesServidorSarh({
      ...params, modoSimulacao: true, lotacoesVigentesSarh: [],
    })).toEqual(["INATIVAR"]);
    expect(update).not.toHaveBeenCalled();
  });
  it("cria novo vinculo ao importar titular com designacao manual encerrada", async () => {
    const { repo, create, update } = preparar(true, true);
    vi.spyOn(repo, "obterOuCriarIntegracaoSarh").mockResolvedValue(
      { id: "i" } as Awaited<ReturnType<typeof repo.obterOuCriarIntegracaoSarh>>,
    );
    await repo.processarChefia({
      ...params, payload: {
        matricula: params.matricula, idFuncaoLotacao: 1, lotacaoId: 360,
        flagAtiva: true, flagOcupado: true, situacao: "TITULAR", dataInicio: null,
        lotacaoSigla: null, lotacaoDescricao: null, funcaoDescricao: null,
        funcaoCategoria: null, funcaoCodigo: null, nome: null,
      },
    });
    expect(create).toHaveBeenCalledTimes(1);
    expect(update).not.toHaveBeenCalled();
  });
});
