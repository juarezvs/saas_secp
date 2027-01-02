import { expect, it, vi } from "vitest";
import { basesPrevisao, previsao } from "./previsao-recesso";
import { preencherBasesFolha } from "./base-folha";
import { folhaServidor, type BaseFolha } from "./folha-recesso";
import { rubricasConferidas } from "./rubricas-conferidas";
import { ajustar } from "@/modules/sepag/bases";
import { gerarTxtFolha } from "@/modules/sepag/txt-folha";
import type { Linha, Memoria } from "@/modules/sepag/dominio";
const { padroes, ordinaria } = vi.hoisted(() => ({
  padroes: vi.fn(),
  ordinaria: vi.fn(),
}));
vi.mock(
  "@/modules/contracheque/infrastructure/oracle/contracheque-oracle.repository",
  () => ({
    rubricasHorasExtrasSarh: ordinaria,
    padroesHorasExtrasSarh: padroes,
    funcoesHorasExtrasSarh: async () => [
      {
        matricula: "AM1",
        categoria: "FC-05",
        codigo: 111125,
        opcao: 1200,
        referencia: "31/12/2026",
      },
    ],
  }),
);
vi.mock("./regra-financeira-recesso", () => ({
  regraFinanceiraRecesso: async () => ({
    divisorMinutos: 12000,
    percentual: 100,
  }),
}));
const competencia = "2026-12";
const servidor = { orgaoId: "o", matricula: "AM1" };
const datas = ["2026-12-20", "2026-12-24"];
const chave = "s:" + competencia;
const dias = datas.map((data) => ({
  data,
  escolha: "PECUNIA",
  portaria: "A",
  chefia: "C",
  previsto: 360,
  trabalhado: 360,
  status: "ACEITO_SECAD",
  fluxo: "ACEITO_SECAD",
}));
const pessoa = {
  id: "s",
  matricula: "AM1",
  nome: "Teste",
  unidade: "U",
  cargo: "T",
  dias,
  base: null,
};
const escala = datas.map((data) => ({
  dataConvocacao: new Date(data),
  servidorId: "s",
  servidor,
  escolha: "PECUNIA",
  convocacao: { numeroPortaria: "A", unidadeId: "u" },
}));
const ficha = [
  [111101, 5000],
  [112039, 7000],
  [111125, 999],
  [114102, 80],
  [114102, 80],
].map(([codigo, valor]) => ({
  codigo,
  valor,
  matricula: "AM1",
  folha: "Ordinária",
  descricao: "Parcela",
}));
const carreira = [
  {
    inicio: "2026-12-01",
    fim: "2026-12-21",
    vencimento: 500000,
    gaj: 700000,
    padrao: "11",
  },
  {
    inicio: "2026-12-22",
    fim: "2026-12-31",
    vencimento: 550000,
    gaj: 770000,
    padrao: "12",
  },
].map((p) => ({
  ...p,
  matricula: "AM1",
  nivel: "NI",
  classe: "C",
  anuenios: 0,
}));
const obter = async () =>
  (await preencherBasesFolha("o", [pessoa])).get(chave)!;
function memoria(base: BaseFolha): Memoria {
  return {
    ...folhaServidor({ ...pessoa, base }, 100, false),
    competencia,
    percentual: 100,
    norma: "",
    aceite: "",
    homologacao: "",
    revisao: "h",
  };
}
it("usa no TXT as mesmas rubricas do servidor, com progressão, função tabelada e AQ em duas parcelas", async () => {
  ordinaria.mockResolvedValue(ficha);
  padroes.mockResolvedValue(carreira);
  const acompanhamento = (
    await basesPrevisao("o", new Map([[chave, escala]]), true)
  ).get(chave)!;
  const folha = await obter();
  expect(folha).toEqual(acompanhamento);
  expect(folha.porDia![datas[0]].centavos).toBe(1336000);
  expect(folha.porDia![datas[1]].centavos).toBe(1456000);
  expect(folha.porDia![datas[1]].rubricas[0].descricao).toContain("C-12");
  const m = memoria(folha);
  const mes = {
    escala,
    resumo: { pecunia: datas.map((data) => ({ data, valido: 360 })) },
  } as unknown as Parameters<typeof previsao>[0];
  expect(await previsao(mes, "o", acompanhamento)).toBe(m.total);
  const destino = "2026-12-30";
  const linha = {
    memoria: m,
    estado: "CONFIRMADO",
    lote: "l",
    alerta: "",
    folha: { chave: destino, rubrica: 114050 },
  } as Linha;
  expect(
    gerarTxtFolha(
      [linha],
      [{ matricula: "AM1", seqdep: 1 }],
      competencia,
      destino,
      "I",
      competencia,
    ).toString("latin1"),
  ).toContain("114050\t1675,20");
});
it("não reutiliza o vencimento da ficha na folha quando falta vigência para um dos dias", async () => {
  ordinaria.mockResolvedValue(ficha);
  padroes.mockResolvedValue([carreira[0]]);
  expect(await obter()).toBeUndefined();
});
it("reproduz ajustes conferidos sem expor rascunhos, motivos ou dados de outro servidor", async () => {
  const base = {
    competencia,
    descricao: "SARH",
    centavos: 100000,
    rubricas: [{ codigo: 1, descricao: "A", centavos: 100000 }],
  };
  const mensal = ajustar(memoria(base), {
    tipo: "rubricas",
    data: null,
    valores: [null, { codigo: 2, descricao: "B", centavos: 150000 }],
  }).memoria;
  const m = ajustar(mensal, {
    tipo: "fixo",
    data: datas[1],
    centavos: 180000,
  }).memoria;
  const findMany = vi.fn();
  const db = { eventoSepag: { findMany } } as unknown as Parameters<
    typeof rubricasConferidas
  >[0];
  async function consultar(estado: string) {
    findMany.mockResolvedValue([
      { estado, servidorId: "s", competencia, memoria: m, motivo: "reservado" },
    ]);
    return (
      await rubricasConferidas(
        db,
        "o",
        "r",
        escala,
        Promise.resolve(new Map([[chave, base]])),
      )
    ).get(chave)!;
  }
  expect(await consultar("PENDENTE")).toEqual(base);
  const visto = await consultar("CONFERIDO");
  expect(visto.porDia![datas[0]].rubricas).toEqual([
    { codigo: 2, descricao: "B", centavos: 150000 },
  ]);
  expect(visto.porDia![datas[1]]).toMatchObject({
    rubricas: [],
    centavos: 180000,
  });
  expect(memoria(visto).total).toBe(m.total);
  expect(JSON.stringify(visto)).not.toContain("reservado");
  expect(findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { orgaoId: "o", recessoId: "r", servidorId: { in: ["s"] } },
    }),
  );
});
