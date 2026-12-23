// @vitest-environment jsdom
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { FolhaRecesso } from "./folha-recesso";
afterEach(cleanup);
const dia = {
  data: "2026-12-22",
  escolha: "PECUNIA",
  previsto: 360,
  trabalhado: 0,
  portaria: "Portaria A",
  chefia: "Chefia",
  status: "ACEITO_SECAD",
  fluxo: "ACEITO_SECAD",
};
const pessoa = {
  id: "1",
  nome: "Servidor de teste",
  matricula: "AM001",
  unidade: "SJAM",
  cargo: "Técnico",
  base: null,
  dias: [
    dia,
    {
      ...dia,
      data: "2027-01-02",
      trabalhado: 30,
      status: "HOMOLOGADO",
      fluxo: "HOMOLOGADO",
    },
  ],
};
function tela(gestor = true, conferencia = false) {
  render(
    <FolhaRecesso
      pessoas={[pessoa]}
      ano={2026}
      orgao="SJAM"
      percentual={100}
      norma="Norma"
      gestor={gestor}
      conferencia={conferencia}
      financeiro
    />,
  );
}
it("inicia no aceite e identifica simulações com previsão ou sem aceite", () => {
  tela();
  expect(screen.queryByText("02/01/2027")).toBeNull();
  fireEvent.click(screen.getByLabelText("Somente autorizados pela SECAD"));
  expect(screen.getByText("02/01/2027")).toBeTruthy();
  expect(screen.getByText(/Não utilizar para lançamento/)).toBeTruthy();
  fireEvent.click(screen.getByLabelText("Somente autorizados pela SECAD"));
  fireEvent.change(screen.getByLabelText("Base de cálculo"), {
    target: { value: "1" },
  });
  expect(screen.getByText("Previsto")).toBeTruthy();
  expect(screen.getByText(/Não utilizar para lançamento/)).toBeTruthy();
});
it("bloqueia exportação oficial sem remuneração e oculta controles de simulação para a folha", () => {
  render(
    <FolhaRecesso
      pessoas={[{ ...pessoa, dias: [{ ...dia, trabalhado: 60 }] }]}
      ano={2026}
      orgao="SJAM"
      percentual={100}
      norma=""
      gestor={false}
      conferencia={false}
      financeiro
    />,
  );
  expect(screen.queryByLabelText("Base de cálculo")).toBeNull();
  expect(screen.getByText("Exportar XLSX").hasAttribute("disabled")).toBe(true);
});
it("mantém o aviso em conferência mesmo com o filtro de aceite", () => {
  tela(true, true);
  fireEvent.click(screen.getByLabelText("Somente autorizados pela SECAD"));
  expect(screen.getByText(/Não utilizar para lançamento/)).toBeTruthy();
});

it("abre o demonstrativo individual a partir da linha do servidor", () => {
  tela();
  const dialog = document.querySelector("dialog")!;
  dialog.showModal = () => dialog.setAttribute("open", "");
  fireEvent.click(screen.getByRole("button", { name: "Memória de cálculo" }));
  expect(dialog.open).toBe(true);
  expect(dialog.getAttribute("aria-label")).toContain(pessoa.nome);
});
