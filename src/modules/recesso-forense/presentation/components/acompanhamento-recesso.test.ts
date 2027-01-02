// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AcompanhamentoRecesso } from "./acompanhamento-recesso";
vi.mock("@/modules/recesso-forense/application/actions/folgas.actions", () => ({
  devolverPeriodoSepag: vi.fn(),
}));
vi.mock("../../application/actions/recesso-forense.actions", () => ({
  alterarChefiaRecessoAction: vi.fn(),
  enviarPeloServidorAction: vi.fn(),
  homologarRecessoAction: vi.fn(),
}));
afterEach(() => {
  cleanup();
  sepag.ativo = false;
  vi.useRealTimers();
});
const sepag = vi.hoisted(() => ({
  ativo: false,
  homologacoes: vi.fn().mockResolvedValue([]),
}));
const consulta = vi.hoisted(() => vi.fn());
const pontos = vi.hoisted(() => vi.fn().mockResolvedValue([]));
vi.mock("@/shared/infrastructure/database/prisma", () => ({
  prisma: {
    eventoSepag: { findMany: async () => [] },
    servidor: { findUnique: async () => ({ id: "eu", ativo: true }) },
    recessoForense: {
      findUnique: async () => ({
        ano: 2026,
        orgaoId: "orgao",
        emConferencia: !sepag.ativo,
      }),
    },
    convocadoRecesso: { findMany: consulta },
    apuracaoDiaria: { findMany: pontos },
    homologacaoRecesso: { findMany: sepag.homologacoes },
  },
}));
vi.mock("@/modules/auth/application/services/permissao.service", () => ({
  exigirUmaDasPermissoesOuRedirecionar: async () => ({
    usuarioId: "usuario",
    perfilAtivoCodigo: sepag.ativo ? "SEPAG" : "SERVIDOR",
    permissoes: sepag.ativo
      ? ["recesso:folha:seccional", "recesso:gerenciar:seccional"]
      : ["recesso:consultar:proprio"],
  }),
}));
vi.mock("@/modules/auth/application/services/escopo-orgao.service", () => ({
  obterEscopoOrgaoDaSessao: async () => ({
    global: false,
    orgaoIds: sepag.ativo ? ["orgao"] : [],
  }),
}));
vi.mock(
  "@/modules/contracheque/infrastructure/oracle/contracheque-oracle.repository",
  () => ({
    funcoesHorasExtrasSarh: async () => [],
    padroesHorasExtrasSarh: async () => [],
    rubricasHorasExtrasSarh: async () => [
      {
        matricula: "EU",
        valor: 10000,
        codigo: 1,
        descricao: "Base",
        folha: "NORMAL",
      },
    ],
  }),
);
vi.mock(
  "@/modules/horas-extras/application/services/calcular-autorizacao-horas-extras.service",
  () => ({
    obterPoliticaFinanceira: async () => ({
      divisorMinutes: 12000,
      rateRules: [{ dayType: "RECESSO", ratePercent: 100 }],
    }),
  }),
);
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
  render(await AcompanhamentoRecesso({ id: "recesso" }));
  expect(screen.getAllByRole("rowheader")).toHaveLength(2);
  expect(screen.getByText("Período indisponível neste perfil.")).toBeTruthy();
  for (const [nome, chefe, carga] of [
    [/Dezembro.*Servidor eu/, "Maria", "06:00"],
    [/Janeiro.*Servidor eu/, "Ana", "08:00"],
  ] as const) {
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: nome }));
    });
    const painel = screen.getByRole("dialog").textContent;
    expect(painel).toContain(chefe);
    expect(painel).toContain(carga);
    expect(painel).toContain("Rubricas Consideradas");
    fireEvent.keyDown(document, { key: "Escape" });
  }
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: /Dezembro.*outro/ }));
  });
  expect(screen.getByRole("dialog").textContent).not.toContain(
    "Rubricas Consideradas",
  );
});
it("mantém a coluna de dezembro quando só há convocação em janeiro", async () => {
  consulta.mockResolvedValue([dia("eu", true)]);
  render(await AcompanhamentoRecesso({ id: "recesso" }));
  expect(
    screen.getByRole("columnheader", { name: "Dezembro/2026" }),
  ).toBeTruthy();
  expect(screen.getByText("Sem convocação neste período.")).toBeTruthy();
  expect(
    screen.getByRole("button", { name: /Janeiro.*Servidor eu/ }),
  ).toBeTruthy();
});
it("mantém a homologação separada por competência", async () => {
  consulta.mockResolvedValue([dia("eu"), dia("eu", true)]);
  expect(await renderizar(true)).not.toContain("Rubricas Consideradas");
  expect((await renderizar(true)).match(/<article/g)).toHaveLength(2);
});

it("abre o turno incompleto e atualiza a previsão da competência com a base do mês", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-21T13:00:00Z"));
  const escala = dia("eu");
  consulta.mockResolvedValue([
    {
      ...escala,
      escolha: "PECUNIA",
      convocacao: { unidadeId: "u" },
      servidor: { ...escala.servidor, orgaoId: "orgao" },
    },
  ]);
  pontos.mockResolvedValueOnce([
    {
      servidorId: "eu",
      dataReferencia: escala.dataConvocacao,
      primeiraEntrada: new Date("2026-12-21T12:00:00Z"),
      ultimaSaida: null,
      minutosTrabalhados: 0,
    },
  ]);
  render(await AcompanhamentoRecesso({ id: "recesso" }));
  await act(async () => {
    fireEvent.click(
      screen.getByRole("button", { name: /Dezembro.*Servidor eu/ }),
    );
  });
  expect(screen.getByText(/100,00/)).toBeTruthy();
  expect(screen.getByText("Incompleto")).toBeTruthy();
  act(() => vi.advanceTimersByTime(1000));
  expect(screen.getByText("01:00:01")).toBeTruthy();
  expect(screen.getByText(/100,03/)).toBeTruthy();
});

it("SEPAG acompanha chefias e subordinados por mês sem consultar ponto e só paga pecúnia autorizada", async () => {
  sepag.ativo = true;
  pontos.mockClear();
  const aceito = {
    ...dia("A", true),
    status: "ACEITO_SECAD",
    escolha: "PECUNIA",
    minutosTrabalhados: 120,
  };
  consulta.mockResolvedValueOnce([
    dia("A"),
    dia("A"),
    aceito,
    dia("B"),
    { ...dia("C"), status: "ACEITO_SECAD", minutosTrabalhados: 60 },
    dia("D"),
  ]);
  sepag.homologacoes.mockResolvedValueOnce([
    { servidorId: "A", mesReferencia: 12, status: "PENDENTE" },
    { servidorId: "A", mesReferencia: 1, status: "ACEITO_SECAD" },
    { servidorId: "C", mesReferencia: 12, status: "ACEITO_SECAD" },
    { servidorId: "D", mesReferencia: 12, status: "HOMOLOGADO" },
  ]);
  render(await AcompanhamentoRecesso({ id: "recesso", filaSepag: true }));
  expect(pontos).not.toHaveBeenCalled();
  expect(screen.getAllByRole("rowheader")).toHaveLength(5);
  const filtro = screen.getByRole("button", {
    name: /Pendente de homologação/,
  });
  fireEvent.click(filtro);
  expect(screen.getAllByRole("rowheader")).toHaveLength(1);
  expect(screen.getByRole("table").textContent).toContain("Maria");
  expect(screen.getByRole("table").textContent).toContain("Servidor A");
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "1" } });
  expect(screen.queryByRole("table")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Apto para a folha/ }));
  expect(screen.getByRole("table").textContent).toContain("Ana");
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "" } });
  expect(screen.getAllByRole("rowheader")).toHaveLength(1);
  expect(screen.queryByText("Alterar chefia")).toBeNull();
});

it("abre a visão administrativa para a SEPAG e oferece a fila financeira", async () => {
  sepag.ativo = true;
  consulta.mockResolvedValueOnce([]);
  render(await AcompanhamentoRecesso({ id: "recesso" }));
  expect(screen.getByText("Acompanhamento do Recesso Forense")).toBeTruthy();
  expect(
    screen.getByRole("link", { name: "Fila da SEPAG" }).getAttribute("href"),
  ).toContain("visao=sepag");
});
