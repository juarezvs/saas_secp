import { expect, it } from "vitest";
import { folhaServidor } from "@/modules/recesso-forense/application/services/folha-recesso";
import { ajustar, aplicarBases, baseDia, ErroAjuste } from "./bases";
import { bloqueio, origem, type Memoria } from "./dominio";

it("isola alterações manuais e identifica a parcela excluída mesmo com reordenação", () => {
  const a = { codigo: 12, descricao: "A", centavos: 10000 };
  const b = { codigo: 13, descricao: "B", centavos: 20000 };
  const mes = ajustar(memoria(), {
    tipo: "rubricas",
    data: null,
    valores: [800000, 200000, a, b],
  }).memoria;
  const dia = ajustar(mes, {
    tipo: "rubricas",
    data,
    valores: [800000, 200000, b],
  });
  expect(dia.descricao).toContain("Excluída 12");
  expect(dia.descricao).not.toContain("Excluída 13");
  expect(dia.memoria.dias.map((d) => d.valor)).toEqual([10200, 10300]);
  const editada = ajustar(dia.memoria, {
    tipo: "rubricas",
    data: null,
    valores: [800000, 200000, { ...a, descricao: "A2", centavos: 40000 }],
  }).memoria;
  expect(editada.dias.map((d) => d.valor)).toEqual([10200, 10400]);
  expect(ajustar(editada, { tipo: "restaurar", data }).memoria.total).toBe(
    20800,
  );
  for (const invalida of [
    { ...a, codigo: 1 },
    { ...a, codigo: 0 },
    { ...a, descricao: " " },
    { ...a, centavos: -1 },
  ])
    expect(() =>
      ajustar(mes, {
        tipo: "rubricas",
        data,
        valores: [800000, 200000, invalida],
      }),
    ).toThrow(ErroAjuste);
});
const data = "2025-12-21",
  competencia = "2025-12";
function memoria(valor = 800000): Memoria {
  const p = folhaServidor(
    {
      id: "s",
      matricula: "AM",
      nome: "Teste",
      cargo: "",
      unidade: "",
      dias: [data, "2025-12-22"].map((data) => ({
        data,
        portaria: "1",
        chefia: "",
        escolha: "PECUNIA",
        status: "ACEITO_SECAD",
        fluxo: "ACEITO_SECAD",
        previsto: 60,
        trabalhado: 90,
      })),
      base: {
        competencia,
        descricao: "SARH",
        centavos: valor + 200000,
        rubricas: [
          { codigo: 1, descricao: "A", centavos: valor },
          { codigo: 990089, descricao: "B", centavos: 200000 },
        ],
      },
    },
    100,
    false,
  );
  return {
    ...p,
    competencia,
    percentual: 100,
    norma: "",
    homologacao: "",
    aceite: "",
    revisao: "1",
  };
}
it("preserva exceções, limita o tempo e restaura cada escopo", () => {
  const m = memoria();
  const dia = ajustar(m, {
    tipo: "rubricas",
    data,
    valores: [750000, null],
  }).memoria;
  const mes = ajustar(dia, {
    tipo: "rubricas",
    data: null,
    valores: [800000, null],
  }).memoria;
  expect(mes.base?.rubricas).toHaveLength(1);
  expect(origem(mes)).toBe(true);
  expect(mes.dias.map((d) => d.valor)).toEqual([7500, 8000]);
  expect(mes.total).toBe(15500);
  const normal = ajustar(mes, { tipo: "restaurar", data }).memoria;
  expect(normal.total).toBe(16000);
  const restaurada = ajustar(normal, { tipo: "restaurar", data: null }).memoria;
  expect(restaurada).toEqual(m);
});
it("não totaliza a prévia e rejeita dias sem trabalho ou fora da competência", () => {
  const m = memoria();
  m.revisao = "PREVIA";
  const fixo = { tipo: "fixo" as const, data, centavos: 900050 };
  const dia = ajustar(m, fixo).memoria;
  expect(dia.dias[0].valor).toBe(9001);
  expect([dia.total, dia.dezembro, dia.janeiro]).toEqual([null, null, null]);
  expect(() => ajustar(m, { ...fixo, data: "2026-01-02" })).toThrow(ErroAjuste);
  m.dias[0].minutos = 0;
  expect(() => ajustar(m, fixo)).toThrow(ErroAjuste);
});
it("bloqueia ajuste incompatível até restaurar a origem atual", () => {
  const { ajustes } = ajustar(memoria(), {
    tipo: "fixo",
    data,
    centavos: 700000,
  }).memoria;
  const conflito = aplicarBases(memoria(900000), ajustes);
  expect(bloqueio(conflito)).toContain("origem");
  expect(baseDia(conflito, data)).toBeNull();
  expect(conflito.total).toBeNull();
  expect(ajustar(conflito, { tipo: "descartar", data: null }).memoria).toEqual(
    memoria(900000),
  );
  const mudou = memoria();
  mudou.dias[0].portaria = "2";
  expect(aplicarBases(mudou, ajustes).conflitoBase).toBe(true);
});
it("recusa bases inválidas e alterações sem efeito", () => {
  for (const valores of [
    [null, null],
    [1],
    [-10, 200000],
    [NaN, null],
    [1.1, null],
    [800000, 200000],
    [1e12, null],
  ]) {
    expect(() =>
      ajustar(memoria(), { tipo: "rubricas", data, valores }),
    ).toThrow(ErroAjuste);
  }
});
