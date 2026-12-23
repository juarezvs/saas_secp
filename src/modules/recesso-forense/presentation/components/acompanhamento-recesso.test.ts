import { expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AcompanhamentoRecesso } from "./acompanhamento-recesso";
const consulta = vi.hoisted(() => vi.fn());
vi.mock("@/shared/infrastructure/database/prisma", () => ({
  prisma: {
    servidor: { findUnique: async () => ({ id: "eu", ativo: true }) },
    recessoForense: {
      findUnique: async () => ({
        ano: 2026,
        orgaoId: "orgao",
        emConferencia: true,
      }),
    },
    convocadoRecesso: { findMany: consulta },
    apuracaoDiaria: { findMany: async () => [] },
    homologacaoRecesso: { findMany: async () => [] },
  },
}));
vi.mock("@/modules/auth/application/services/permissao.service", () => ({
  exigirUmaDasPermissoesOuRedirecionar: async () => ({
    usuarioId: "usuario",
    perfilAtivoCodigo: "SERVIDOR",
    permissoes: ["recesso:consultar:proprio"],
  }),
}));
vi.mock("@/modules/auth/application/services/escopo-orgao.service", () => ({
  obterEscopoOrgaoDaSessao: async () => ({ global: false, orgaoIds: [] }),
}));
vi.mock("../../application/services/previsao-recesso", () => ({
  basesPrevisao: async () => new Map(),
  previsao: async () => 0,
}));
vi.mock("./atualizacao-recesso", () => ({ AtualizacaoRecesso: () => null }));
vi.mock("./homologacao-recesso-panel", () => ({
  HomologacaoRecessoPanel: () => null,
}));
function dia(servidorId: string, janeiro = false) {
  return {
    servidorId,
    servidor: {
      id: servidorId,
      matricula: servidorId,
      usuario: { nome: "Servidor " + servidorId },
      lotacoes: [],
    },
    dataConvocacao: new Date(janeiro ? "2027-01-04" : "2026-12-21"),
    escolha: "FOLGA",
    minutosPrevistos: janeiro ? 480 : 360,
    chefiaId: "chefe",
    chefia: { usuario: { nome: janeiro ? "Ana" : "Maria" } },
    convocacao: {},
  };
}
async function renderizar(homologar = false) {
  return renderToStaticMarkup(
    await AcompanhamentoRecesso({ id: "recesso", homologar }),
  );
}
it("agrupa por servidor e ordena dezembro e janeiro com chefias e limites independentes", async () => {
  consulta.mockResolvedValue([dia("eu", true), dia("eu"), dia("outro")]);
  const html = await renderizar();
  expect(html.match(/Rubricas Consideradas/g)).toHaveLength(2);
  expect(html.match(/<article/g)).toHaveLength(2);
  expect(html.match(/<section/g)).toHaveLength(4);
  expect(html).toMatch(
    /Dezembro . 2026[\s\S]*Maria[\s\S]*06:00[\s\S]*Janeiro . 2027[\s\S]*Ana[\s\S]*08:00/,
  );
  expect(html).toContain("Período indisponível neste perfil.");
});
it("mantém a coluna de dezembro quando só há convocação em janeiro", async () => {
  consulta.mockResolvedValue([dia("eu", true)]);
  expect(await renderizar()).toMatch(
    /Dezembro[\s\S]*Sem convocação neste período[\s\S]*Janeiro[\s\S]*Ana/,
  );
});
it("mantém a homologação separada por competência", async () => {
  consulta.mockResolvedValue([dia("eu"), dia("eu", true)]);
  expect(await renderizar(true)).not.toContain("Rubricas Consideradas");
  expect((await renderizar(true)).match(/<article/g)).toHaveLength(2);
});
