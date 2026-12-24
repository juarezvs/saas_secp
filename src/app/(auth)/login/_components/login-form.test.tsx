// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { it, expect, vi, afterEach } from "vitest";
import { LoginForm } from "./login-form";
vi.mock("@/modules/auth/application/actions/login.action", () => ({
  loginAction: vi.fn(),
}));
afterEach(cleanup);
it("exige escolha explícita para JU e remove a seccional ao voltar à matrícula comum", () => {
  render(
    <LoginForm
      seccionais={[
        { id: "am", sigla: "SJAM", nome: "Amazonas" },
        { id: "rr", sigla: "SJRR", nome: "Roraima" },
      ]}
    />,
  );
  const input = screen.getByLabelText("Matrícula");
  expect(screen.queryByRole("combobox")).toBeNull();
  fireEvent.change(input, { target: { value: " ju123" } });
  const select = screen.getByRole("combobox") as HTMLSelectElement;
  expect(select.checkValidity()).toBe(false);
  expect(select.options).toHaveLength(3);
  fireEvent.change(select, { target: { value: "rr" } });
  expect(new FormData(select.form!).get("seccionalId")).toBe("rr");
  fireEvent.change(input, { target: { value: "AM123" } });
  expect(screen.queryByRole("combobox")).toBeNull();
  expect(new FormData(input.closest("form")!).has("seccionalId")).toBe(false);
});
