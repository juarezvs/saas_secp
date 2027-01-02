import { it, expect } from "vitest";
import { calcularIR } from "./irrf";

it.each([
  ["2024-12", "2025-01", 648494, 89600, 88736],
  ["2024-12", "2025-04", 648494, 89600, 88736],
  ["2024-12", "2025-05", 648494, 90873, 87463],
  ["2026-12", "2027-01", 749599, 90873, 115267],
  ["2026-12", "2027-01", 1440468, 90873, 305256],
] as const)(
  "aplica a tabela do pagamento %s → %s sobre %i centavos",
  (ref, pag, bruto, deducao, imposto) => {
    expect(calcularIR(bruto, ref, pag)).toEqual({
      codigo: 511157,
      incluirIR: true,
      nm: 1,
      aliquota: 27.5,
      deducao,
      imposto,
      liquido: bruto - imposto,
    });
  },
);
it("mantém o IR do próprio exercício", () => {
  for (const mes of ["2027-01", "2026-12"])
    expect(calcularIR(409931, mes, mes)).toMatchObject({
      codigo: 511001,
      imposto: 112731,
      deducao: 0,
    });
});
it("multiplica limites e deduções sem arredondar uma parcela mensal", () => {
  const calcular = (bruto: number) =>
    calcularIR(bruto, "2026-12", "2027-01", 2);
  expect(calcular(485760).imposto).toBe(0);
  expect(calcular(485761).aliquota).toBe(7.5);
  expect(calcular(565330).aliquota).toBe(7.5);
  expect(calcular(565331).aliquota).toBe(15);
  expect(calcular(750210).aliquota).toBe(15);
  expect(calcular(750211).aliquota).toBe(22.5);
  expect(calcular(932936).aliquota).toBe(22.5);
  expect(calcular(932937).aliquota).toBe(27.5);
  expect(calcular(1499198)).toMatchObject({ deducao: 181746, imposto: 230533 });
  expect(calcularIR(500020, "2026-12", "2027-01").imposto).toBe(46633);
});
it("rejeita NM inválido e tabela ausente", () => {
  for (const nm of [0, -1, 1.5, NaN])
    expect(() => calcularIR(749599, "2026-12", "2027-01", nm)).toThrow();
  expect(() => calcularIR(749599, "2023-12", "2024-01")).toThrow(/tabela/);
});
