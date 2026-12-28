import { it, expect } from "vitest";
import { gerarTxtFolha } from "./txt-folha";
import type { Linha } from "./dominio";

const chave = "2027-01-13",
  competencia = "2027-01";
function linha(matricula: string, total: number): Linha {
  return {
    lote: "l",
    estado: "CONFIRMADO",
    alerta: "",
    memoria: { matricula, total, competencia },
    folha: { chave, rubrica: 114050 },
  } as Linha;
}
const a = linha("AM0000001", 123456),
  b = linha("AM3", 5);
const cad = [
  { matricula: "AM0000001", seqdep: 0 },
  { matricula: "AM3", seqdep: 12 },
];
it("gera os bytes CP1252 sem BOM, com TAB e CRLF inclusive na última linha", () => {
  const bytes = gerarTxtFolha([a, b], cad, competencia, chave, "S");
  expect(bytes.toString("latin1")).toBe(
    "MAT\tSEQDEP\tRUBRICA\tVALOR\tANO\tMÊS\tSUBSTITUIR\r\nAM0000001\t0\t114050\t1234,56\t2027\t1\tS\r\nAM3\t12\t114050\t0,05\t2027\t1\tS\r\n",
  );
  expect([...bytes].filter((n) => n >= 128)).toEqual([0xca]);
});
it("não entrega um arquivo parcial ou com vínculo inventado", () => {
  for (const v of [[], [cad[0]], cad.concat(cad)])
    expect(() => gerarTxtFolha([a, b], v, competencia, chave, "I")).toThrow(
      /SEQDEP/,
    );
  expect(() => gerarTxtFolha([a, a], cad, competencia, chave, "I")).toThrow(
    /repetida/,
  );
  for (const l of [
    { ...a, alerta: "Bloqueada" },
    linha("AM\t1", 5),
    linha("AM3", null as unknown as number),
    linha("AM3", 1.5),
  ])
    expect(() => gerarTxtFolha([l], cad, competencia, chave, "I")).toThrow();
});
