import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  transaction,
  buscarSolicitacao,
  recalcularDia,
  regerarBancoHoras,
  revalidatePath,
} = vi.hoisted(() => ({
  transaction: vi.fn(),
  buscarSolicitacao: vi.fn(),
  recalcularDia: vi.fn(),
  regerarBancoHoras: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/auth", () => ({
  auth: async () => ({
    user: {
      id: "chefia",
      perfilAtivo: { permissoes: ["solicitacoes:analisar:chefia"] },
    },
  }),
}));
vi.mock("@/shared/infrastructure/database/prisma", () => ({
  prisma: { $transaction: transaction },
}));
vi.mock("@/modules/calendario-institucional/application/services/classificar-dia-institucional.service", () => ({
  classificarDiaInstitucional: vi.fn(),
}));
vi.mock("../../infrastructure/repositories/solicitacao.repository", () => ({
  buscarSolicitacaoPorId: buscarSolicitacao,
  usuarioPodeAcessarSolicitacaoComoChefia: async () => true,
}));
vi.mock("@/modules/boletim-frequencia/application/services/bloquear-periodo-homologado.service", () => ({
  verificarPeriodoHomologado: async () => {},
  PeriodoHomologadoError: class extends Error {},
}));
vi.mock("@/modules/servidores/application/services/fuso-horario-servidor.service", () => ({
  resolverFusoHorarioServidorNoBanco: async () => "America/Manaus",
}));
vi.mock("@/modules/procedimentos-frequencia/application/services/motor-procedimentos-frequencia.service", () => ({
  ProcedimentoFrequenciaError: class extends Error {},
  validarERegistrarProcedimentoFrequencia: async () => ({
    procedimento: { id: "procedimento", codigo: "AJUSTE_BANCO_ABERTO" },
  }),
}));
vi.mock("@/modules/recalculo/application/services/recalcular-dia-servidor.service", () => ({
  recalcularDiaServidorService: recalcularDia,
}));
vi.mock("@/modules/recalculo/application/services/regerar-banco-horas-mes.service", () => ({
  regerarBancoHorasMesService: regerarBancoHoras,
}));

import { analisarSolicitacaoAction } from "./analisar-solicitacao.action";

const solicitacao = {
  id: "solicitacao",
  servidorId: "servidor",
  tipo: "ABONO_JUSTIFICATIVA",
  status: "ENVIADA",
  dataReferencia: null,
  dataInicio: new Date("2026-10-31T04:00:00Z"),
  dataFim: new Date("2026-11-01T04:00:00Z"),
  atualizadoEm: new Date("2026-10-30T12:00:00Z"),
};

function deferir() {
  const dados = new FormData();
  dados.set("resultado", "DEFERIR");
  dados.set("justificativaAnalise", "Justificativa aceita pela chefia.");
  return analisarSolicitacaoAction(solicitacao.id, { sucesso: false, mensagem: null }, dados);
}

function prepararTransacao(tipo: string) {
  let statusPersistido = solicitacao.status;
  let statusNaTransacao = statusPersistido;
  const tx = {
    $executeRaw: vi.fn(),
    marcacao: { findFirst: vi.fn().mockResolvedValue(null) },
    solicitacao: {
      updateMany: vi.fn(async ({ data }: { data: { status: string } }) => {
        statusNaTransacao = data.status;
        return { count: 1 };
      }),
      findUnique: vi.fn(async () => ({ ...solicitacao, tipo, status: statusNaTransacao })),
    },
    solicitacaoEvento: { create: vi.fn() },
    auditoriaEvento: { create: vi.fn() },
  };
  buscarSolicitacao.mockResolvedValue({ ...solicitacao, tipo });
  transaction.mockImplementation(async (executar) => {
    const resultado = await executar(tx);
    statusPersistido = statusNaTransacao;
    return resultado;
  });
  return { tx, obterStatusPersistido: () => statusPersistido };
}

describe("deferimento pela chefia", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    recalcularDia.mockResolvedValue({
      apuracao: { id: "apuracao", dataReferencia: new Date("2026-10-31") },
    });
    regerarBancoHoras.mockResolvedValue({ movimentosCriados: 0 });
  });

  it.each([
    "ABONO_JUSTIFICATIVA",
    "ATIVIDADE_EXTERNA",
    "VIAGEM_SERVICO",
    "CAPACITACAO",
  ])("defere %s e recalcula na mesma transação", async (tipo) => {
    const { tx, obterStatusPersistido } = prepararTransacao(tipo);

    expect(await deferir()).toMatchObject({ sucesso: true });
    expect(obterStatusPersistido()).toBe("DEFERIDA");
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(recalcularDia).toHaveBeenCalledWith(
      expect.objectContaining({ dataReferencia: new Date("2026-10-31") }),
      tx,
    );
    expect(regerarBancoHoras).toHaveBeenCalledTimes(1);
    expect(regerarBancoHoras).toHaveBeenCalledWith(
      expect.objectContaining({ anoReferencia: 2026, mesReferencia: 10 }),
      tx,
    );
    expect(tx.solicitacaoEvento.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ tipo: "EFEITO_APLICADO" }) }),
    );
    expect(revalidatePath).toHaveBeenCalledWith("/espelho-ponto");
  });

  it("reverte o deferimento quando o recálculo falha", async () => {
    const { obterStatusPersistido } = prepararTransacao("ABONO_JUSTIFICATIVA");
    regerarBancoHoras.mockRejectedValue(new Error("Falha no banco de horas"));
    const registrarErro = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      expect(await deferir()).toMatchObject({
        sucesso: false,
        mensagem: expect.stringContaining("concluir o deferimento e o recálculo"),
      });
      expect(obterStatusPersistido()).toBe("ENVIADA");
      expect(revalidatePath).not.toHaveBeenCalled();
    } finally {
      registrarErro.mockRestore();
    }
  });

  it("retorna a falha de um efeito obrigatório antes de iniciar o recálculo", async () => {
    const { obterStatusPersistido } = prepararTransacao("EXCLUSAO_MARCACAO");

    expect(await deferir()).toMatchObject({
      sucesso: false,
      mensagem: "Marcação não encontrada ou já cancelada.",
    });
    expect(obterStatusPersistido()).toBe("ENVIADA");
    expect(recalcularDia).not.toHaveBeenCalled();
  });
});
