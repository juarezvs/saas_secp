import { beforeEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import Page from "@/app/(app)/recesso-forense/[id]/folha/page";
const ctx = vi.hoisted(() => ({
  permissoes: ["recesso:relatorio:global"],
  base: vi.fn(),
  dias: vi.fn(),
  recesso: vi.fn(),
  hom: vi.fn(),
}));
vi.mock("@/modules/auth/application/services/permissao.service", () => ({
  exigirUmaDasPermissoesOuRedirecionar: async () => ({
    permissoes: ctx.permissoes,
  }),
}));
vi.mock("@/modules/auth/application/services/escopo-orgao.service", () => ({
  obterEscopoOrgaoDaSessao: async () => ({
    global: false,
    orgaoIds: ["orgao"],
  }),
}));
vi.mock("./base-folha", () => ({ baseSarh: ctx.base }));
vi.mock("@/shared/infrastructure/database/prisma", () => ({
  prisma: {
    recessoForense: { findFirst: ctx.recesso },
    regulamentacaoPontoOrgao: {
      findUnique: async () => ({ percentualCreditoRecesso: 100 }),
    },
    convocadoRecesso: { findMany: ctx.dias },
    homologacaoRecesso: { findMany: ctx.hom },
  },
}));
const rec = {
  ano: 2026,
  orgaoId: "orgao",
  orgao: { sigla: "SJAM" },
  emConferencia: false,
};
const dia = {
  dataConvocacao: new Date("2026-12-21"),
  convocacao: { numeroPortaria: "123" },
  servidorId: "s",
  servidor: {
    matricula: "AM001",
    usuario: { nome: "Servidor teste" },
    lotacoes: [],
  },
  minutosTrabalhados: 180,
  minutosPrevistos: 360,
  escolha: "PECUNIA",
  status: "ACEITO_SECAD",
};
const render = async () =>
  renderToStaticMarkup(
    await Page({ params: Promise.resolve({ id: "recesso" }) }),
  );
beforeEach(() => {
  vi.clearAllMocks();
  ctx.permissoes = ["recesso:folha:seccional"];
  ctx.recesso.mockResolvedValue(rec);
  ctx.base.mockResolvedValue({
    centavos: 1000000,
    competencia: "2026-12",
    descricao: "Ordinária",
    rubricas: [],
  });
  ctx.dias.mockResolvedValue([
    dia,
    { ...dia, dataConvocacao: new Date("2027-01-03") },
  ]);
  ctx.hom.mockResolvedValue([
    { servidorId: "s", mesReferencia: 12, status: "ACEITO_SECAD" },
    { servidorId: "s", mesReferencia: 1, status: "HOMOLOGADO" },
  ]);
});
it("entrega à SEPAG somente a competência aceita no escopo da sessão", async () => {
  const html = await render();
  expect(ctx.recesso.mock.calls[0][0].where.orgaoId).toEqual({ in: ["orgao"] });
  expect(ctx.dias.mock.calls[0][0].where.status).toBe("ACEITO_SECAD");
  expect(html).toContain("21/12/2026");
  expect(html).not.toContain("03/01/2027");
  expect(ctx.base).toHaveBeenCalledTimes(1);
});
it("não consulta contracheques para o relatório de folgas da SECAP", async () => {
  ctx.permissoes = ["recesso:relatorio:seccional", "recesso:relatorio:global"];
  ctx.dias.mockResolvedValue([{ ...dia, escolha: "FOLGA" }]);
  const html = await render();
  expect(ctx.dias.mock.calls[0][0].where.escolha).toBe("FOLGA");
  expect(html).toContain("Servidor teste");
  expect(html).not.toContain("SARH");
  expect(ctx.base).not.toHaveBeenCalled();
});
it("não disponibiliza nenhum dado para SEPAG durante conferência", async () => {
  ctx.recesso.mockResolvedValue({ ...rec, emConferencia: true });
  expect(await render()).not.toContain("Servidor teste");
  expect(ctx.base).not.toHaveBeenCalled();
});
