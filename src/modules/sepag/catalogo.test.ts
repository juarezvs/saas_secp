import { it, expect } from "vitest";
import { pesquisar, prepararCatalogo } from "./catalogo";

const c = prepararCatalogo({
  rubricas: [
    { codigo: 111119, descricao: "REMUNERAÇÃO CJ 03" },
    { codigo: 111129, descricao: "CJ (OPÇÃO) 03" },
    { codigo: 111125, descricao: "FC (OPÇÃO) 05" },
    { codigo: 114100, descricao: "AQ - TREINAMENTO" },
    { codigo: 114103, descricao: "AQ - MESTRADO" },
    { codigo: 114002, descricao: "ADICIONAL DE QUALIFICAÇÃO - TÍTULOS" },
    { codigo: 111101, descricao: "VENCIMENTO TÉCNICO" },
  ],
  tabela: [
    { nivel: 261, referencia: "2026-12", integral: 1187000, opcao: 771550 },
    { nivel: 263, referencia: "2026-12", integral: 1666513, opcao: 1083233 },
    { nivel: 255, referencia: "2026-12", integral: 287502, opcao: 287502 },
  ],
});
const buscar = (s: string) => pesquisar(c, s, "2026-12", false);
it("acha FC e CJ com ou sem hífen e distingue a opção da remuneração integral", () => {
  expect(buscar("cj-03").map((r) => r.opcoes[0].centavos)).toEqual([
    1666513, 1083233,
  ]);
  expect(buscar("fc05")[0].codigo).toBe(111125);
  expect(buscar("opcao cj")[0].codigo).toBe(111129);
  expect(buscar("tecnico")[0].opcoes).toEqual([]);
  expect(pesquisar(c, "11112", "2026-12", true)).toEqual([]);
});
it("oferece as modalidades de AQ, sem atribuir um valor tabelado anterior a 2026", () => {
  expect(buscar("aq treinamento")[0].opcoes.map((o) => o.centavos)).toEqual([
    15431, 30862, 46293,
  ]);
  expect(buscar("aq titulos")[0].opcoes.map((o) => o.centavos)).toEqual([
    77155, 154310, 270043, 385775,
  ]);
  expect(pesquisar(c, "114103", "2026-12", true)[0].opcoes[0].centavos).toBe(
    270043,
  );
  expect(pesquisar(c, "114103", "2025-12", true)[0].opcoes).toEqual([]);
});
