import { expect, it } from "vitest";
import {
  bloqueio,
  comparar,
  rubrica,
  type Memoria,
  type Registro,
} from "./dominio";
import { folhaServidor } from "@/modules/recesso-forense/application/services/folha-recesso";

const competencia = "2025-12",
  matricula = "TESTE";
const folha = {
  chave: "2026-01-15",
  rubrica: 161094,
  processo: "",
  empenho: "",
};
const m: Memoria = {
  ...folhaServidor(
    {
      id: "s",
      nome: "Teste",
      matricula,
      cargo: "",
      unidade: "",
      base: { competencia, descricao: "", centavos: 1000000, rubricas: [] },
      dias: [
        {
          data: "2025-12-21",
          portaria: "1",
          chefia: "",
          escolha: "PECUNIA",
          previsto: 60,
          trabalhado: 120,
          fluxo: "ACEITO_SECAD",
          status: "ACEITO_SECAD",
        },
      ],
    },
    100,
    false,
  ),
  competencia,
  percentual: 100,
  norma: "",
  aceite: "",
  homologacao: "",
  revisao: "1",
};
const d: Registro = {
  matricula,
  etapa: "Digitação",
  chave: folha.chave,
  rubrica: 161094,
  valor: 10000,
  sequencia: 1,
  ano: null,
  mes: null,
};
const f = { ...d, etapa: "Ficha" };
it("considera o limite diário e separa os exercícios", () => {
  expect(m.total).toBe(10000);
  expect(rubrica(competencia, "2025-12-29")).toBe(114050);
  expect(rubrica(competencia, folha.chave)).toBe(161094);
  expect(rubrica("2026-01", folha.chave)).toBe(114050);
  expect(rubrica("2026-01", "2025-12-29")).toBe(0);
});
it("bloqueia falta de base e datas sobrepostas", () => {
  expect(bloqueio(m)).toBe("");
  expect(bloqueio({ ...m, base: null })).toBeTruthy();
  expect(bloqueio({ ...m, dias: [...m.dias, ...m.dias] })).toBeTruthy();
});
it("confere digitação e ficha mesmo sem mês/ano, exigindo correspondência quando preenchidos", () => {
  expect(comparar(m, folha, [d, f]).ok).toBe(true);
  expect(comparar(m, folha, [d, { ...f, ano: 2025, mes: 12 }]).ok).toBe(true);
});
it("sinaliza falta, duplicidade ou diferença sem somar valores", () => {
  for (const grupo of [
    [],
    [d],
    [f],
    [d, d, f],
    [d, f, f],
    [d, f, { ...f, chave: "2026-01-17" }],
  ])
    expect(comparar(m, folha, grupo).ok).toBe(false);
  for (const diferenca of [
    { matricula: "OUTRO" },
    { valor: null },
    { valor: 9999 },
    { chave: "2026-01-17" },
    { rubrica: 114050 },
    { ano: 2026 },
    { mes: 1 },
    { sequencia: 2 },
  ])
    expect(comparar(m, folha, [d, { ...f, ...diferenca }]).ok).toBe(false);
});
