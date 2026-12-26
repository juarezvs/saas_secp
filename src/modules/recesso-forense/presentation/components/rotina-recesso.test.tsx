// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { HomologacaoRecessoPanel } from "./homologacao-recesso-panel";
import { RecessoForenseForm } from "./recesso-forense-form";
import { FolhaRecesso } from "./folha-recesso";

vi.mock("../../application/actions/recesso-forense.actions", () => ({
  aceitarRecessoSecadAction: vi.fn(),
  devolverHomologacaoRecessoAction: vi.fn(),
  homologarRecessoAction: vi.fn(),
}));
afterEach(cleanup);

const envio = {
  id: "a",
  nome: "João",
  matricula: "EX001",
  mesReferencia: 12,
  demonstrativo: <p>Apuração de dezembro</p>,
  podeHomologar: true,
  podeAceitarSecad: false,
  status: "PENDENTE",
  totalDiasConvocados: 3,
  diasPecunia: 1,
  diasFolga: 2,
  minutosTrabalhados: 420,
};
const envios = [
  envio,
  {
    ...envio,
    id: "b",
    nome: "Ana",
    matricula: "EX002",
    mesReferencia: 1,
    status: "ACEITO_SECAD",
    podeHomologar: false,
    demonstrativo: <p>Apuração de janeiro</p>,
  },
];

it("combina as pendências do perfil com o mês e permite limpar os filtros", () => {
  render(<HomologacaoRecessoPanel homologacoes={envios} />);
  fireEvent.click(screen.getByLabelText(/Aguardando minha análise/));
  expect(screen.queryByText("Ana")).toBeNull();
  expect(screen.queryByText("Autorizar para a SEPAG")).toBeNull();
  fireEvent.change(screen.getByLabelText("Filtrar mês"), {
    target: { value: "1" },
  });
  expect(screen.getByText(/Nenhum período corresponde/)).toBeTruthy();
  fireEvent.click(screen.getByText("Limpar filtros"));
  expect(screen.getByText("Ana")).toBeTruthy();
  expect(screen.getByText("João")).toBeTruthy();
});

it("abre o demonstrativo certo sem perder a busca e a observação ao atualizar", () => {
  const tela = <HomologacaoRecessoPanel homologacoes={envios} />;
  const { rerender } = render(tela);
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "joao ex001" },
  });
  fireEvent.change(screen.getByLabelText("Observação da chefia"), {
    target: { value: "Revisado" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: /Demonstrativo de João/ }),
  );
  rerender(<HomologacaoRecessoPanel homologacoes={[...envios]} />);
  expect(screen.getByRole("dialog").textContent).toContain(
    "Apuração de dezembro",
  );
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByText("Ana")).toBeNull();
  expect(screen.getByDisplayValue("Revisado")).toBeTruthy();
});

it("mostra os dois fechamentos quando o ano do cadastro muda", () => {
  render(<RecessoForenseForm action={vi.fn()} orgaos={[]} />);
  fireEvent.change(screen.getByLabelText("Ano de referência"), {
    target: { value: "2028" },
  });
  expect(screen.getByText("20 a 31/12/2028")).toBeTruthy();
  expect(screen.getByText("01 a 06/01/2029")).toBeTruthy();
});

it("encerra o carregamento e indica como recuperar a consulta do SARH", async () => {
  render(
    <FolhaRecesso
      pessoas={[]}
      consulta={Promise.reject(new Error("offline"))}
      ano={2026}
      orgao="Teste"
      percentual={100}
      norma=""
      gestor={false}
      conferencia={false}
      financeiro
    />,
  );
  expect(await screen.findByText(/Falha ao consultar o SARH/)).toBeTruthy();
  expect(screen.queryByText(/Consultando rubricas/)).toBeNull();
  expect(screen.getByText("Exportar XLSX").hasAttribute("disabled")).toBe(true);
});
