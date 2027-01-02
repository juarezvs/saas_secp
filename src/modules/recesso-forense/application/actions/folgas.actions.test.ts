import { vi, it, expect, beforeEach } from "vitest";
import { usarSaldoRecesso, devolverPeriodoSepag } from "./folgas.actions";
import { acessoFolgas, conferirFolgas } from "../services/folgas-recesso";
import { relatorioFolgas } from "../services/relatorio-folgas";
const tx = vi.hoisted(() => ({
  recessoForense: { findUnique: vi.fn() },
  convocadoRecesso: { findMany: vi.fn(), updateMany: vi.fn() },
  homologacaoRecesso: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
  },
  espelhoRecesso: { updateMany: vi.fn() },
  eventoSepag: { findFirst: vi.fn() },
  auditoriaEvento: { create: vi.fn() },
  apuracaoDiaria: { findUnique: vi.fn(), findMany: vi.fn() },
  usoSaldoRecesso: { create: vi.fn(), findUniqueOrThrow: vi.fn() },
}));
const mocks = vi.hoisted(() => ({
  perfil: vi.fn(),
  escopo: vi.fn(),
  recalcular: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/shared/infrastructure/database/prisma", () => ({
  prisma: { $transaction: (fn: (db: unknown) => unknown) => fn(tx) },
}));
vi.mock("@/modules/auth/application/services/permissao.service", () => ({
  exigirPermissaoOuRedirecionar: mocks.perfil,
  exigirUmaDasPermissoesOuRedirecionar: mocks.perfil,
}));
vi.mock("@/modules/auth/application/services/escopo-orgao.service", () => ({
  obterEscopoOrgaoDaSessao: () => ({ orgaoIds: ["AM"] }),
}));
vi.mock("../services/escopo-recesso-forense.service", () => ({
  resolverEscopoServidoresRecesso: mocks.escopo,
}));
vi.mock(
  "@/modules/recalculo/application/services/recalcular-dia-servidor.service",
  () => ({ recalcularDiaServidorService: mocks.recalcular }),
);
vi.mock(
  "@/modules/boletim-frequencia/application/services/bloquear-periodo-homologado.service",
  () => ({ PeriodoHomologadoError: class extends Error {} }),
);
const recesso = crypto.randomUUID(),
  servidor = crypto.randomUUID(),
  homologacao = crypto.randomUUID();
const rec = {
  orgaoId: "AM",
  ano: 2024,
  emConferencia: false,
  status: "ABERTO",
};
const h = {
  id: homologacao,
  servidorId: servidor,
  mesReferencia: 12,
  recesso: rec,
  status: "ACEITO_SECAD",
  usosSaldo: [],
  atualizadoEm: new Date(),
};
const form = () => {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    recesso,
    servidor,
    homologacao,
    motivo: "Acordo",
    minutos: "20",
    data: "2025-01-10",
    versao: h.atualizadoEm.toISOString(),
  }))
    f.set(k, v);
  return f;
};
const ponto = {
  id: "dia",
  resultado: "DEBITO",
  minutosDebito: 30,
  status: "INCONSISTENTE",
  movimentoBancoHoras: [],
};
const consulta = async () =>
  conferirFolgas(
    tx as unknown as Parameters<typeof conferirFolgas>[0],
    await acessoFolgas(),
    recesso,
    servidor,
  );
beforeEach(() => {
  vi.resetAllMocks();
  mocks.perfil.mockResolvedValue({
    usuarioId: "gestor",
    perfilAtivoCodigo: "CHEFIA",
    permissoes: ["recesso:homologar:chefia"],
  });
  mocks.escopo.mockResolvedValue({
    restrito: true,
    perfilChefiaAtivo: true,
    servidorIdsPermitidos: [servidor],
  });
  tx.recessoForense.findUnique.mockResolvedValue(rec);
  tx.homologacaoRecesso.findMany.mockResolvedValue([h]);
  tx.convocadoRecesso.findMany.mockResolvedValue(
    Array.from({ length: 8 }, (_, i) => ({
      servidorId: servidor,
      servidor: {
        usuarioId: "pessoa",
        matricula: "AM001",
        nomeFuncional: "Ana",
      },
      escolha: "PECUNIA",
      status: h.status,
      dataConvocacao: new Date(Date.UTC(2024, 11, 20 + i)),
      minutosPrevistos: 360,
      minutosTrabalhados: 360,
      convocacao: { numeroPortaria: i < 4 ? "P1" : "P2" },
    })),
  );
  tx.apuracaoDiaria.findUnique.mockResolvedValue(ponto);
  tx.usoSaldoRecesso.create.mockResolvedValue({ id: "uso" });
  tx.usoSaldoRecesso.findUniqueOrThrow.mockResolvedValue({ minutos: 20 });
  mocks.recalcular.mockResolvedValue({ apuracao: { minutosDebito: 10 } });
  tx.homologacaoRecesso.findFirst.mockResolvedValue(h);
});
it("separa resíduo do assento e informa a origem do crédito", async () => {
  const dados = (await consulta())!;
  expect(dados.linhas[0]).toMatchObject({
    disponivel: 120,
    folgas: 1,
    credito: 480,
  });
  const csv = relatorioFolgas(dados, "2024-12");
  expect(csv).toContain("27/12/2024 · P2");
  expect(csv).toContain('"08:00";"1";"0";"1";"02:00"');
  expect(relatorioFolgas(dados, "2025-01")).not.toContain("Ana");
  tx.homologacaoRecesso.findMany.mockResolvedValue([]);
  const pendentes = (await consulta())!;
  expect(pendentes.linhas[0].disponivel).toBe(0);
  expect(relatorioFolgas(pendentes, "")).not.toContain("Ana");
});
it("debita apenas o acordo e registra a redução do ponto", async () => {
  expect(await usarSaldoRecesso(form())).toHaveProperty("ok");
  expect(mocks.recalcular).toHaveBeenCalledWith(
    expect.objectContaining({ servidorId: servidor }),
    tx,
  );
  expect(tx.auditoriaEvento.create).toHaveBeenCalledOnce();
});
it("bloqueia autoabono, saldo insuficiente, equipe alheia e duplicidade", async () => {
  const f = form();
  f.set("minutos", "121");
  expect(await usarSaldoRecesso(f)).toHaveProperty("erro");
  tx.apuracaoDiaria.findUnique.mockResolvedValue({
    ...ponto,
    usoSaldoRecesso: { id: "uso" },
  });
  expect(await usarSaldoRecesso(form())).toHaveProperty("erro");
  mocks.perfil.mockResolvedValue({
    usuarioId: "pessoa",
    permissoes: ["recesso:homologar:chefia"],
  });
  expect((await consulta())!.linhas[0].podeUsar).toBe(false);
  mocks.escopo.mockResolvedValue({
    restrito: true,
    perfilChefiaAtivo: true,
    servidorIdsPermitidos: [],
  });
  expect(await consulta()).toBeNull();
  expect(tx.usoSaldoRecesso.create).not.toHaveBeenCalled();
});
it("só a SEPAG devolve a competência aceita, sem lote nem uso", async () => {
  expect(await devolverPeriodoSepag(form())).toHaveProperty("erro");
  mocks.perfil.mockResolvedValue({
    usuarioId: "sep",
    perfilAtivoCodigo: "SEPAG",
  });
  tx.eventoSepag.findFirst.mockResolvedValueOnce({ lote: "L" });
  expect(await devolverPeriodoSepag(form())).toHaveProperty("erro");
  tx.homologacaoRecesso.findFirst.mockResolvedValueOnce({
    ...h,
    usosSaldo: [{ minutos: 1 }],
  });
  expect(await devolverPeriodoSepag(form())).toHaveProperty("erro");
  expect(tx.homologacaoRecesso.update).not.toHaveBeenCalled();
  expect(await devolverPeriodoSepag(form())).toHaveProperty("ok");
  expect(tx.convocadoRecesso.updateMany).toHaveBeenCalledWith({
    where: expect.objectContaining({
      servidorId: servidor,
      status: "ACEITO_SECAD",
      dataConvocacao: {
        gte: new Date("2024-12-20"),
        lte: new Date("2024-12-31"),
      },
    }),
    data: { status: "DEVOLVIDO" },
  });
});
