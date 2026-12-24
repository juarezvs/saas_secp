// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GestorUnidadeForm } from "./gestor-unidade-form";

vi.mock("../../application/actions/juizes.action", () => ({
  consultarJuizesAction: vi.fn(),
  incluirJuizAction: vi.fn(),
}));
const unidade = {
  id: "742ddbc5-27d6-4432-adc3-2c4a1726b22e",
  sigla: "SEC",
  nome: "Secretaria",
  tipo: "SECRETARIA",
};

const action = async () => ({ sucesso: false, mensagem: null });

beforeEach(() => vi.stubGlobal("React", React));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("envia o ID da unidade fixa mesmo com o seletor desabilitado", () => {
  render(
    <GestorUnidadeForm
      action={action}
      unidades={[unidade]}
      servidores={[]}
      unidadeFixaId={unidade.id}
    />,
  );

  const seletor = screen.getByRole<HTMLButtonElement>("combobox", {
    name: "Unidade",
  });

  expect(seletor.disabled).toBe(true);
  expect(new FormData(seletor.form!).getAll("unidadeId")).toEqual([unidade.id]);
});

it("envia o ID selecionado na tela de vinculação geral", () => {
  const { container } = render(
    <GestorUnidadeForm action={action} unidades={[unidade]} servidores={[]} />,
  );

  const seletor = container.querySelector<HTMLSelectElement>(
    "select[name='unidadeId']",
  )!;
  fireEvent.change(seletor, { target: { value: unidade.id } });

  expect(new FormData(seletor.form!).getAll("unidadeId")).toEqual([unidade.id]);
});
