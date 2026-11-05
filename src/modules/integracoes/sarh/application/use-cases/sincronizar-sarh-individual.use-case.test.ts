import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const nomes = ["criarExecucao", "finalizarExecucao", "registrarLog", "registrarPayloadBruto", "processarEmpresa", "processarUnidade", "corrigirPaisDasUnidadesSarh", "processarCargo", "processarServidor", "processarLotacaoServidor", "processarTipoAfastamento", "prepararCacheAfastamentos", "processarAfastamento", "processarChefia", "encerrarChefiasAusentesServidorSarh", "processarSubstituicaoFuncao", "processarCalendario"];
  const repo = Object.fromEntries(nomes.map(n => [n, vi.fn()]));
  return { repo };
});
vi.mock("../services/sarh-oracle-config.service", () => ({ obterIntegracaoSarhConfigurada: async () => ({ integracao: { id: "integracao" }, config: { siglaLocalidade: "AM" } }) }));
vi.mock("../../infrastructure/prisma/sarh-prisma.repository", () => ({ SarhPrismaRepository: class {
  constructor() { Object.assign(this, mocks.repo); }
  novoContadores() { return { totalRecebidos: 0, totalCriados: 0, totalAtualizados: 0, totalInativados: 0, totalIgnorados: 0, totalErros: 0, totalConflitos: 0 }; }
  incrementar(contadores: { totalRecebidos: number }) { contadores.totalRecebidos++; }
} }));
import { SincronizarSarhUseCase } from "./sincronizar-sarh.use-case";

function cliente() {
  return {
    buscarEmpresas: vi.fn().mockResolvedValue([]),
    buscarLotacoes: vi.fn().mockResolvedValue([
      { id: 1, idPai: null }, { id: 10, idPai: 1 }, { id: 11, idPai: 10 }, { id: 20, idPai: 1 },
    ]),
    buscarCargos: vi.fn().mockResolvedValue([{ id: 5 }, { id: 6 }]),
    // Mesmo que um provider devolva outra pessoa por engano, ela nunca é persistida.
    buscarServidores: vi.fn().mockResolvedValue([
      { matricula: "AM200401", locatacaoId: 10, cargoId: 5 },
      { matricula: "AM200421", locatacaoId: 20, cargoId: 6 },
    ]),
    buscarLotacoesServidores: vi.fn().mockResolvedValue([
      { matricula: "AM200401", lotacaoId: 10, cargoId: 5 },
      { matricula: "AM200421", lotacaoId: 20, cargoId: 6 },
    ]),
    buscarTiposAfastamento: vi.fn().mockResolvedValue([{ codigo: 7 }, { codigo: 8 }]),
    buscarAfastamentos: vi.fn().mockResolvedValue([
      { id: "LICENCA:A", matricula: "AM200401", categoria: "LICENCA", tipoCodigo: 7 },
      { id: "FERIAS:A", matricula: "AM200401", categoria: "FERIAS", tipoCodigo: 1 },
      { id: "LICENCA:B", matricula: "AM200421", categoria: "LICENCA", tipoCodigo: 8 },
      { id: "FERIAS:B", matricula: "AM200421", categoria: "FERIAS", tipoCodigo: 2 },
    ]),
    buscarChefias: vi.fn().mockResolvedValue([{ matricula: "AM200401", lotacaoId: 10 }, { matricula: "AM200421", lotacaoId: 20 }]),
    buscarSubstituicoes: vi.fn().mockResolvedValue([
      { id: "A", titularMatricula: "AM200401", substitutoMatricula: "AM8500006", lotacaoId: 10 },
      { id: "B", titularMatricula: "AM200421", substitutoMatricula: "AM8500010", lotacaoId: 20 },
    ]),
    buscarCalendarios: vi.fn().mockResolvedValue([
      { id: "nacional", abrangencia: "NACIONAL" },
      { id: "unidade-A", abrangencia: "UNIDADE", codigoLotacaoSarh: 10 },
      { id: "unidade-B", abrangencia: "UNIDADE", codigoLotacaoSarh: 20 },
    ]),
  };
}

describe("sincronização restrita ao servidor do espelho", () => {
  beforeEach(() => {
    for (const metodo of Object.values(mocks.repo)) metodo.mockReset().mockResolvedValue("ATUALIZAR");
    mocks.repo.encerrarChefiasAusentesServidorSarh.mockResolvedValue([]);
    mocks.repo.criarExecucao.mockResolvedValue({ id: "execucao", iniciadoEm: new Date() });
    mocks.repo.registrarPayloadBruto.mockResolvedValue({ id: "bruto" });
    mocks.repo.prepararCacheAfastamentos.mockResolvedValue({ servidoresPorMatricula: new Map([["AM200401", { id: "A" }]]), servidoresPorCpf: new Map(), tiposPorCodigo: new Map(), afastamentosPorCodigo: new Map() });
  });

  it("grava só a matrícula solicitada e suas referências, mesmo se quem solicitou for outro usuário", async () => {
    const provider = cliente();
    const useCase = new SincronizarSarhUseCase({} as ConstructorParameters<typeof SincronizarSarhUseCase>[0], provider);
    await useCase.execute({ somenteServidorSelecionado: true, matricula: " am200401 ", iniciadoPorUsuarioId: "administrador-B", modoSimulacao: false, verificarCancelamento: () => false });
    const payloads = (metodo: string) => mocks.repo[metodo].mock.calls.map(([params]) => params.payload);
    expect(payloads("processarServidor").map(p => p.matricula)).toEqual(["AM200401"]);
    expect(payloads("processarLotacaoServidor").map(p => p.matricula)).toEqual(["AM200401"]);
    expect(payloads("processarAfastamento").map(p => p.id)).toEqual(["LICENCA:A", "FERIAS:A"]);
    expect(payloads("processarUnidade").map(p => p.id)).toEqual([1, 10]);
    for (const [parametros] of mocks.repo.processarUnidade.mock.calls) expect(parametros.consolidarDuplicadas).toBe(false);
    expect(payloads("processarCargo").map(p => p.id)).toEqual([5]);
    expect(payloads("processarTipoAfastamento").map(p => p.codigo)).toEqual([7]);
    expect(payloads("processarChefia").map(p => p.matricula)).toEqual(["AM200401"]);
    expect(payloads("processarSubstituicaoFuncao").map(p => p.id)).toEqual(["A"]);
    expect(payloads("processarCalendario").map(p => p.id)).toEqual(["nacional", "unidade-A"]);
    expect(mocks.repo.corrigirPaisDasUnidadesSarh).toHaveBeenCalledWith([10, 1]);
    for (const metodo of [provider.buscarServidores, provider.buscarLotacoesServidores, provider.buscarChefias, provider.buscarSubstituicoes]) {
      expect(metodo).toHaveBeenCalledWith({ matricula: "AM200401" });
    }
    expect(provider.buscarAfastamentos).toHaveBeenCalledOnce();
    expect(provider.buscarAfastamentos).toHaveBeenCalledWith({ matricula: "AM200401", matriculas: undefined });
    expect(mocks.repo.processarEmpresa).not.toHaveBeenCalled();
  });

  it("bloqueia a carga coletiva se a matrícula vier vazia", async () => {
    const provider = cliente();
    await expect(new SincronizarSarhUseCase({} as ConstructorParameters<typeof SincronizarSarhUseCase>[0], provider)
      .execute({ somenteServidorSelecionado: true, matricula: " " })).rejects.toThrow("exige a matrícula");
    expect(mocks.repo.criarExecucao).not.toHaveBeenCalled();
    expect(provider.buscarServidores).not.toHaveBeenCalled();
  });

  it("não grava terceiros quando o servidor selecionado não é retornado", async () => {
    const provider = cliente();
    provider.buscarServidores.mockResolvedValue([{ matricula: "AM200421", locatacaoId: 20, cargoId: 6 }]);
    await expect(new SincronizarSarhUseCase({} as ConstructorParameters<typeof SincronizarSarhUseCase>[0], provider)
      .execute({ somenteServidorSelecionado: true, matricula: "AM200401", verificarCancelamento: () => false })).rejects.toThrow("Carga coletiva bloqueada");
    expect(mocks.repo.processarServidor).not.toHaveBeenCalled();
    expect(mocks.repo.processarUnidade).not.toHaveBeenCalled();
  });
});
