// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ListaAcompanhamentoRecesso } from "./lista-acompanhamento-recesso";
vi.mock("../../application/actions/recesso-forense.actions", () => ({
  alterarChefiaRecessoAction: vi.fn(),
  enviarPeloServidorAction: vi.fn(),
  homologarRecessoAction: vi.fn(),
}));
afterEach(cleanup);
function periodo(texto: string) {
  return {
    dias: 1,
    minutosPrevistos: 360,
    situacao: "Prévia",
    conteudo: <p>{texto}</p>,
  };
}
const cartoes = [
  {
    id: "a",
    nome: "João Silva",
    matricula: "AM001",
    podeVerAusencia: true,
    periodos: { 12: periodo("Dez A"), 1: periodo("Jan A") },
  },
  {
    id: "b",
    nome: "Maria",
    matricula: "AM002",
    podeVerAusencia: true,
    periodos: { 1: periodo("Jan B") },
  },
  {
    id: "c",
    nome: "José",
    matricula: "AM003",
    podeVerAusencia: true,
    periodos: { 12: periodo("Dez C") },
  },
];
function lista() {
  return <ListaAcompanhamentoRecesso ano={2026} cartoes={cartoes} />;
}
it("busca sem acentos, combina nome e matrícula e mantém a busca ao atualizar", () => {
  const { rerender } = render(lista());
  const busca = screen.getByRole("searchbox", { name: "Localizar servidor" });
  fireEvent.change(busca, { target: { value: "joao am00" } });
  rerender(lista());
  expect(screen.getAllByRole("rowheader")).toHaveLength(1);
  expect(screen.getByRole("button", { name: /Janeiro.*João/ })).toBeTruthy();
  fireEvent.change(busca, { target: { value: "002" } });
  expect(screen.getByRole("button", { name: /Janeiro.*Maria/ })).toBeTruthy();
  fireEvent.click(screen.getByLabelText("Janeiro/2027"));
  expect(screen.getByRole("status").textContent).toContain("Nenhum servidor");
});
it("filtra cartões e colunas por período e restaura os dois meses", () => {
  render(lista());
  const dez = screen.getByLabelText("Dezembro/2026");
  const jan = screen.getByLabelText("Janeiro/2027");
  fireEvent.click(dez);
  expect(screen.getAllByRole("rowheader")).toHaveLength(2);
  expect(screen.queryByRole("columnheader", { name: /Dezembro/ })).toBeNull();
  expect(screen.queryByRole("button", { name: /Dezembro.*José/ })).toBeNull();
  fireEvent.click(jan);
  expect(screen.getByRole("status").textContent).toContain("Selecione");
  expect(screen.queryByRole("rowheader")).toBeNull();
  fireEvent.click(dez);
  expect(screen.getByRole("button", { name: /Dezembro.*José/ })).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Janeiro.*Maria/ })).toBeNull();
  fireEvent.click(screen.getByText("Limpar filtros"));
  expect(screen.getAllByRole("rowheader")).toHaveLength(3);
  expect(screen.getByRole("button", { name: /Janeiro.*João/ })).toBeTruthy();
});

it("abre só a competência escolhida e mantém o painel na atualização", () => {
  const { rerender } = render(lista());
  fireEvent.click(screen.getByRole("button", { name: /Janeiro.*João/ }));
  expect(screen.getByRole("dialog").textContent).toContain("Jan A");
  expect(screen.queryByText("Dez A")).toBeNull();
  rerender(lista());
  expect(screen.getByRole("dialog").textContent).toContain("Jan A");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("combina pendências por competência e permite trocar a chefia do mês pendente", () => {
  const itens = [
    {
      ...cartoes[0],
      periodos: {
        12: { ...periodo("Dez"), pendencia: "envio" as const },
        1: {
          ...periodo("Jan"),
          pendencia: "homologacao" as const,
          chefia: "Ana",
          troca: { recessoId: "r", atual: "x", versao: "v" },
        },
      },
    },
    cartoes[2],
  ];
  render(
    <ListaAcompanhamentoRecesso
      ano={2026}
      cartoes={itens}
      opcoes={[{ value: "x", label: "Ana" }]}
    />,
  );
  fireEvent.click(screen.getByLabelText("Falta enviar espelho"));
  expect(screen.getAllByRole("rowheader")).toHaveLength(1);
  expect(screen.queryByText("Alterar chefia")).toBeNull();
  fireEvent.click(screen.getByLabelText("Pendente de homologação pela chefia"));
  expect(screen.getByText(/Chefia · Ana/)).toBeTruthy();
  fireEvent.click(screen.getByText("Alterar chefia"));
  expect(screen.getByRole("dialog").textContent).toContain("Janeiro de 2027");
  expect(screen.getByRole("combobox")).toBeTruthy();
  fireEvent.keyDown(document, { key: "Escape" });
  fireEvent.click(screen.getByLabelText("Falta enviar espelho"));
  fireEvent.click(screen.getByLabelText("Janeiro/2027"));
  expect(screen.queryByRole("rowheader")).toBeNull();
  fireEvent.click(screen.getByText("Limpar filtros"));
  expect(screen.getAllByRole("rowheader")).toHaveLength(2);
});
it("preserva as previstas e alerta só a competência acima de 44h", () => {
  const servidor = {
    ...cartoes[0],
    periodos: {
      12: { ...periodo("Dez"), dias: 9, minutosPrevistos: 3240 },
      1: { ...periodo("Jan"), minutosPrevistos: 2640 },
    },
  };
  render(<ListaAcompanhamentoRecesso ano={2026} cartoes={[servidor]} />);
  const dez = screen.getByRole("button", { name: /Dezembro.*João/ });
  expect(dez.textContent).toContain("54:00 h");
  expect(dez.querySelector(".lucide-shield-alert")).toBeTruthy();
  expect(screen.getAllByText("Limite em pecúnia de 44h")).toHaveLength(1);
  expect(
    screen.getByRole("button", { name: /Janeiro.*João/ }).textContent,
  ).toContain("44:00 h");
});
