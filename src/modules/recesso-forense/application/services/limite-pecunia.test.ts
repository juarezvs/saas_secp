import { it, expect } from "vitest";
import {
  folgasConvertidas,
  converterExcedente,
  ratearPecunia,
} from "./limite-pecunia";
import { atrasoDisponivel, compensarAtraso } from "./compensar-atraso";

it.each([
  [2639, 0, 0],
  [2640, 0, 0],
  [2641, 0, 2],
  [2820, 1, 0],
  [2850, 1, 60],
  [2880, 1, 120],
  [3059, 2, 118],
])("converte %i minutos sem arredondar", (minutos, folgas, saldo) => {
  expect(converterExcedente(minutos)).toMatchObject({
    pagos: Math.min(minutos, 2640),
    folgas,
    saldo,
    credito: 360 * folgas + saldo,
  });
});
it("separa os meses e reparte o dia de corte em ordem cronológica", () => {
  const dias = [
    { data: "2027-01-02", n: 360 },
    { data: "2026-12-29", n: 360 },
    { data: "2026-12-28", n: 2520 },
  ];
  expect(
    ratearPecunia(dias, (d) => d.n).map((d) => [d.pagos, d.excedente]),
  ).toEqual([
    [2520, 0],
    [120, 240],
    [360, 0],
  ]);
});
const dia = {
  resultado: "DEBITO",
  minutosDebito: 30,
  primeiraEntrada: new Date("2027-01-15T12:40Z"),
  ultimaSaida: new Date("2027-01-15T18:10Z"),
  ocorrencias: [{ tipo: "DEBITO", minutos: 30 }],
} as Parameters<typeof compensarAtraso>[0];
it("limita pelo atraso local e pelo débito efetivo, sem cobrir falta", () => {
  expect(atrasoDisponivel(dia, "08:00", "America/Manaus")).toBe(30);
  expect(atrasoDisponivel(dia, "08:25", "America/Manaus")).toBe(15);
  expect(
    atrasoDisponivel({ ...dia, ultimaSaida: null }, "08:00", "America/Manaus"),
  ).toBe(0);
  expect(atrasoDisponivel(dia, "09:00", "America/Manaus")).toBe(0);
});
it("compensa parcial ou integralmente sem alterar marcações", () => {
  expect(compensarAtraso(dia, 15)).toMatchObject({
    resultado: "DEBITO",
    minutosDebito: 15,
    ocorrencias: [{ minutos: 15 }],
  });
  expect(compensarAtraso(dia, 30)).toMatchObject({
    resultado: "REGULAR",
    minutosDebito: 0,
    ocorrencias: [],
    primeiraEntrada: dia.primeiraEntrada,
  });
  expect(() => compensarAtraso(dia, 31)).toThrow();
  expect(dia.minutosDebito).toBe(30);
});
it("não junta resíduos de competências diferentes para criar dias", () => {
  const dias = [
    { data: "2026-12-29", excedente: 120 },
    { data: "2027-01-04", excedente: 120 },
  ];
  expect(folgasConvertidas(dias)).toBe(0);
  expect(
    folgasConvertidas([...dias, { data: "2026-12-30", excedente: 60 }]),
  ).toBe(1);
});
