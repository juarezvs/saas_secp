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
  const bytes = gerarTxtFolha(
    [a, b],
    cad,
    competencia,
    chave,
    "S",
    competencia,
  );
  expect(bytes.toString("latin1")).toBe(
    "MAT\tSEQDEP\tRUBRICA\tVALOR\tANO\tMÊS\tSUBSTITUIR\r\nAM0000001\t0\t114050\t1234,56\t2027\t1\tS\r\nAM0000001\t0\t511001\t339,50\t2027\t1\tS\r\nAM3\t12\t114050\t0,05\t2027\t1\tS\r\nAM3\t12\t511001\t0,01\t2027\t1\tS\r\n",
  );
  expect([...bytes].filter((n) => n >= 128)).toEqual([0xca]);
});
it("permite a folha de teste de dezembro com rubrica definida pelo pagamento de janeiro", () => {
  const l = linha("AM3", 749599);
  l.memoria.competencia = "2026-12";
  const destino = "2026-12-30";
  l.folha = {
    ...l.folha!,
    chave: destino,
    descricao: "FOLHA TESTE",
    pagamento: "2027-01",
    rubrica: 161094,
  };
  const txt = gerarTxtFolha(
    [l],
    cad,
    "2026-12",
    destino,
    "I",
    "2027-01",
  ).toString("latin1");
  expect(txt).toContain("161094\t7495,99");
  expect(txt).toContain("511157\t1152,67");
});

it.each(["I", "S"] as const)(
  "omite só IR RRA zerado, inclusive na operação %s",
  (operacao) => {
    const grupo = [linha("AM3", 242880), linha("AM0000001", 749599)];
    for (const l of grupo) {
      l.memoria.competencia = "2026-12";
      l.folha!.rubrica = 161094;
    }
    expect(
      gerarTxtFolha(grupo, cad, "2026-12", chave, operacao, "2027-01")
        .toString("latin1")
        .split("\r\n")
        .slice(1),
    ).toEqual([
      "AM3\t12\t161094\t2428,80\t2026\t12\t" + operacao,
      "AM0000001\t0\t161094\t7495,99\t2026\t12\t" + operacao,
      "AM0000001\t0\t511157\t1152,67\t2026\t12\t" + operacao,
      "",
    ]);
  },
);

it("aplica NM na prévia sem adicionar coluna ao TXT", () => {
  const l = linha("AM3", 1499198);
  const previa = {
    ...l,
    lote: null,
    memoria: {
      ...l.memoria,
      competencia: "2026-12",
      total: null,
      revisao: "PREVIA",
      base: {},
      dias: [{ data: "2026-12-20", minutos: 60, valor: 1499198 }],
    },
  } as unknown as Linha;
  expect(
    gerarTxtFolha(
      [previa],
      cad,
      "2026-12",
      "2026-12-01",
      "I",
      "2027-01",
      true,
      2,
    )
      .toString("latin1")
      .split("\r\n")
      .slice(1),
  ).toEqual([
    "AM3\t12\t161094\t14991,98\t2026\t12\tI",
    "AM3\t12\t511157\t2305,33\t2026\t12\tI",
    "",
  ]);
});
it("não entrega um arquivo parcial ou com vínculo inventado", () => {
  for (const v of [[], [cad[0]], cad.concat(cad)])
    expect(() =>
      gerarTxtFolha([a, b], v, competencia, chave, "I", competencia),
    ).toThrow(/SEQDEP/);
  expect(() =>
    gerarTxtFolha([a, a], cad, competencia, chave, "I", competencia),
  ).toThrow(/repetida/);
  for (const l of [
    { ...a, alerta: "Bloqueada" },
    linha("AM\t1", 5),
    linha("AM3", null as unknown as number),
    linha("AM3", 1.5),
  ])
    expect(() =>
      gerarTxtFolha([l], cad, competencia, chave, "I", competencia),
    ).toThrow();
});
it.each([
  ["2026-12", "2026-12", 114050, 511001, 409931, "4099,31", "1127,31"],
  ["2027-01", "2027-01", 114050, 511001, 409931, "4099,31", "1127,31"],
  ["2026-12", "2027-01", 161094, 511157, 749599, "7495,99", "1152,67"],
  ["2026-12", "2027-02", 161094, 511157, 1440468, "14404,68", "3052,56"],
] as const)(
  "gera os bytes para %s pago em %s",
  (ref, pag, codigo, ir, bruto, valor, desconto) => {
    const l = linha("AM3", bruto);
    l.memoria.competencia = ref;
    l.folha!.rubrica = codigo;
    l.folha!.chave = pag + "-13";
    const bytes = gerarTxtFolha([l], cad, ref, l.folha!.chave, "I", pag);
    const [ano, mes] = ref.split("-");
    const fim = "\t" + ano + "\t" + Number(mes) + "\tI";
    const linhas = [
      "MAT\tSEQDEP\tRUBRICA\tVALOR\tANO\tMÊS\tSUBSTITUIR",
      "AM3\t12\t" + codigo + "\t" + valor + fim,
      "AM3\t12\t" + ir + "\t" + desconto + fim,
      "",
    ];
    expect(bytes).toEqual(Buffer.from(linhas.join("\r\n"), "latin1"));
    expect(
      bytes
        .toString("latin1")
        .split("\r\n")
        .map((x) => x.length),
    ).toEqual(linhas.map((x) => x.length));
  },
);
it("não mistura pagamento de outro exercício com lote normal", () => {
  expect(() =>
    gerarTxtFolha([a], cad, competencia, chave, "I", "2028-01"),
  ).toThrow(/lote/);
});
it("exige o mês de pagamento válido a partir da competência", () => {
  for (const valor of ["", "2026-12", "2027-13", "2027-1"])
    expect(() =>
      gerarTxtFolha([a], cad, competencia, chave, "I", valor),
    ).toThrow(/pagamento/);
});
