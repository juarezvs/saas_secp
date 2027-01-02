// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { RubricasConsideradas } from "./rubricas-consideradas";

it("abre o demonstrativo do período, distingue ausência e erro e fecha por Escape", () => {
  const props = { servidor: "Pessoa · AM1", periodo: "Janeiro / 2027" };
  const base = {
    competencia: "2027-01",
    descricao: "Folha ordinária",
    centavos: 123456,
    rubricas: [{ codigo: 101, descricao: "Vencimento", centavos: 123456 }],
  };
  const view = render(<RubricasConsideradas {...props} base={base} />);
  fireEvent.click(
    screen.getByRole("button", { name: "Rubricas Consideradas" }),
  );
  const modal = screen.getByRole("dialog");
  expect(modal.textContent).toContain(props.periodo);
  expect(modal.textContent).toContain("Vencimento");
  expect(modal.textContent).toContain("1.234,56");
  const mensal = {
    ...base,
    porDia: {
      "2027-01-01": { ...base, descricao: "Padrão C-11" },
      "2027-01-02": { ...base, descricao: "Padrão C-12" },
    },
  };
  view.rerender(<RubricasConsideradas {...props} base={mensal} />);
  expect(modal.textContent).toContain("Padrão C-11");
  fireEvent.change(screen.getByRole("combobox"), {
    target: { value: "2027-01-02" },
  });
  expect(modal.textContent).toContain("Padrão C-12");
  view.rerender(<RubricasConsideradas {...props} base={null} />);
  expect(modal.textContent).toContain("Nenhuma rubrica");
  view.rerender(<RubricasConsideradas {...props} base={undefined} />);
  expect(modal.textContent).toContain("Não foi possível consultar");
  fireEvent.keyDown(document, { key: "Escape" });
  expect(screen.queryByRole("dialog")).toBeNull();
  view.unmount();
});
