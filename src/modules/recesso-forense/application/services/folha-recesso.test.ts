import { expect, it, vi } from "vitest";
import { filtrarFolha, folhaServidor, type PessoaFolha } from "./folha-recesso";
import { csv, tabelasFolha, planilha } from "./exportar-folha";
import { strFromU8, unzipSync } from "fflate";

vi.mock(
  "@/modules/contracheque/infrastructure/oracle/contracheque-oracle.repository",
  () => ({}),
);
const dia = {
  data: "2026-12-22",
  escolha: "PECUNIA",
  previsto: 360,
  trabalhado: 480,
  portaria: "A & B",
  chefia: "Chefia",
  status: "ACEITO_SECAD",
  fluxo: "ACEITO_SECAD",
};
const p: PessoaFolha = {
  id: "1",
  nome: "João",
  matricula: "AM001",
  unidade: "SJAM",
  cargo: "Técnico",
  base: {
    centavos: 1000000,
    competencia: "2026-12",
    descricao: "Ordinária",
    rubricas: [],
  },
  bases: Object.fromEntries(
    ["2026-12", "2027-01"].map((competencia) => [
      competencia,
      { competencia, centavos: 1000000, descricao: "Ordinária", rubricas: [] },
    ]),
  ),
  dias: [
    dia,
    { ...dia, data: "2026-12-23", escolha: "FOLGA", trabalhado: 5 },
    { ...dia, data: "2026-12-24", trabalhado: 0 },
    { ...dia, data: "2026-12-25", escolha: "FOLGA", trabalhado: 0 },
    {
      ...dia,
      data: "2027-01-02",
      trabalhado: 30,
      status: "HOMOLOGADO",
      fluxo: "HOMOLOGADO",
    },
  ],
};
it("consolida o aceite por competência, limita o excesso e não paga faltas", () => {
  const [l] = filtrarFolha([p], 100, 0, true, false, "joao");
  expect(l).toMatchObject({
    minPecunia: 360,
    pecunia: 1,
    dezembro: 60000,
    janeiro: 0,
    total: 60000,
    folgas: 1,
    minFolga: 5,
  });
  expect(l.dias).toHaveLength(4);
  expect(filtrarFolha([p], 100, 1, true, false, "")).toHaveLength(0);
  expect(filtrarFolha([p], 100, 1, false, false, "001")[0].total).toBe(5000);
});
it("não libera dia nem competência isoladamente sem o outro aceite", () => {
  const falha = {
    ...p,
    dias: [
      { ...dia, fluxo: "PENDENTE" },
      { ...dia, status: "FECHADO" },
    ],
  };
  expect(filtrarFolha([falha], 100, 0, true, false, "")).toEqual([]);
});
it("isola horas previstas e crédito extra de folgas na simulação", () => {
  const sim = folhaServidor(p, 100, true);
  expect(sim).toMatchObject({
    total: 125000,
    folgas: 2,
    folgasComAdicional: 4,
  });
  expect(folhaServidor(p, 100, false)).toMatchObject({
    total: 65000,
    folgas: 1,
  });
  expect(
    folhaServidor({ ...p, base: null, bases: {} }, 100, false).total,
  ).toBeNull();
});
it("separa as bases mensais e dobra as folgas independentemente do percentual financeiro", () => {
  const bases = {
    "2026-12": p.base,
    "2027-01": { ...p.base!, competencia: "2027-01", centavos: 2000000 },
  };
  const l = folhaServidor({ ...p, bases }, 100, false);
  expect(l).toMatchObject({ dezembro: 60000, janeiro: 10000, total: 70000 });
  expect(
    folhaServidor({ ...p, bases: { "2026-12": p.base } }, 100, false).total,
  ).toBeNull();
  expect(folhaServidor(p, 50, false)).toMatchObject({
    folgas: 1,
    folgasComAdicional: 2,
    creditoFolga: 10,
  });
});
it("exporta duas abas e restringe o relatório de folga", () => {
  const linhas = filtrarFolha([p], 100, 0, true, false, "");
  const tabelas = tabelasFolha(linhas, "ACEITO SECAD", 100, true, false);
  const zip = unzipSync(planilha(tabelas));
  expect(strFromU8(zip["xl/worksheets/sheet2.xml"])).toContain("A &amp; B");
  expect(strFromU8(zip["xl/workbook.xml"])).toContain("Memória diária");
  expect(csv(tabelas.Consolidado)).not.toContain("Dias projetados");
  expect(csv([["=1+1"]])).toContain("'=1+1");
  expect(
    csv(tabelasFolha(linhas, "SECAP", 100, false, false).Consolidado),
  ).not.toContain("Base (R$)");
});
it("limita por competência, mesmo em portarias distintas e com alteração de base diária", () => {
  const dias = Array.from({ length: 9 }, (_, i) => ({
    ...dia,
    data: "2026-12-" + (20 + i),
    portaria: i > 5 ? "B" : "A",
  }));
  const linha = folhaServidor(
    {
      ...p,
      dias: [
        ...dias.reverse(),
        { ...dia, data: "2027-01-02" },
        { ...p.dias[1], data: "2026-12-29" },
      ],
    },
    100,
    false,
    { "2026-12-28": 2000000 },
  );
  expect(linha).toMatchObject({
    dezembro: 440000,
    janeiro: 60000,
    minPecunia: 3000,
    folgasComAdicional: 2,
  });
  const [cabecalho, itens] = tabelasFolha(
    [linha],
    "SECAP",
    100,
    false,
    false,
  ).Consolidado;
  expect(itens[cabecalho.indexOf("Folgas previstas (dias)")]).toBe(5);
  expect(itens[cabecalho.indexOf("Dias por excedente de 44h")]).toBe(3);
  expect(linha.dias[0]).toMatchObject({ excedente: 360, valor: 0 });
  expect(linha.dias[1]).toMatchObject({ excedente: 240, valor: 20000 });
  expect(
    folhaServidor({ ...linha, dias: [linha.dias[0]] }, 100, false).dias[0]
      .excedente,
  ).toBeUndefined();
});
