// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DataTableSelectionProvider } from "@/components/listagens/data-table-selection";
import { StandardDataTable } from "@/components/listagens/standard-data-table";
import { AcoesRecesso } from "./acoes-recesso";

vi.mock("../../application/actions/recesso-forense.actions", () => ({
  excluirRecessoForenseAction: vi.fn(),
}));

afterEach(cleanup);

function montar(gestor = false) {
  const recessos = [
    { id: "a", ano: 2025, podeExcluir: false },
    { id: "b", ano: 2026, podeExcluir: true },
  ];
  render(
    <DataTableSelectionProvider>
      <AcoesRecesso
        recessos={recessos}
        podeGerenciar={gestor}
        podeGerenciarConvocacoes={gestor}
        visualizacaoServidor={!gestor}
        proprio={!gestor}
      />
      <StandardDataTable
        columns={[{ key: "ano", label: "Ano" }]}
        rows={recessos.map(({ id, ano }) => ({
          id,
          label: String(ano),
          cells: { ano: { value: ano } },
        }))}
        emptyMessage="Sem dados"
      />
    </DataTableSelectionProvider>,
  );
}

function marcar(ano: number) {
  fireEvent.click(screen.getByLabelText(`Selecionar ${ano}`));
}

it("ativa as ações do servidor somente com um recesso marcado", () => {
  montar();
  expect(screen.queryByRole("link")).toBeNull();
  expect(
    screen.getByRole("button", { name: "Visualizar" }).hasAttribute("disabled"),
  ).toBe(true);
  expect(screen.queryByText("Editar recesso")).toBeNull();
  expect(screen.queryByRole("button", { name: /Acoes para/ })).toBeNull();
  marcar(2026);
  expect(screen.getByText("Visualizar").getAttribute("href")).toBe(
    "/recesso-forense/b/acompanhamento",
  );
  expect(screen.getByText("Meu espelho do recesso").getAttribute("href")).toBe(
    "/recesso-forense/b/espelho",
  );
  expect(
    screen.getByText("Acompanhamento do Recesso Forense").getAttribute("href"),
  ).toBe("/recesso-forense/b/acompanhamento");
  marcar(2025);
  expect(screen.queryAllByRole("link")).toHaveLength(0);
  marcar(2026);
  expect(screen.getByText("Meu espelho do recesso").getAttribute("href")).toBe(
    "/recesso-forense/a/espelho",
  );
});

it("usa o recesso marcado nas convocações e respeita o bloqueio de exclusão", () => {
  montar(true);
  const excluir = screen.getByRole("button", {
    name: "Excluir",
  }) as HTMLButtonElement;
  expect(excluir.disabled).toBe(true);
  marcar(2025);
  expect(excluir.disabled).toBe(true);
  marcar(2025);
  marcar(2026);
  expect(excluir.disabled).toBe(false);
  expect(new FormData(excluir.form!).get("recessoId")).toBe("b");
  expect(screen.getByText("Portarias e servidores").getAttribute("href")).toBe(
    "/recesso-forense/b/convocacoes",
  );
});
