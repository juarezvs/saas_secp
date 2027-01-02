import { aplicarPadrao } from "./padrao-recesso";
import { expect, it, vi } from "vitest";
import {
  basesPrevisao,
  previsao,
  taxaRecessoPorSegundo,
} from "./previsao-recesso";
import type { MesRecesso } from "./fechamento-recesso";
import { apurarRecesso } from "./apuracao-recesso";
const { remuneracao, politica, funcoes, movimentos } = vi.hoisted(() => ({
  movimentos: vi.fn(),
  remuneracao: vi.fn(),
  politica: vi.fn(),
  funcoes: vi.fn().mockResolvedValue([]),
}));
vi.mock(
  "@/modules/contracheque/infrastructure/oracle/contracheque-oracle.repository",
  () => ({
    rubricasHorasExtrasSarh: remuneracao,
    funcoesHorasExtrasSarh: funcoes,
    padroesHorasExtrasSarh: async (
      _org: string,
      mes: string,
      matriculas: string[],
    ) =>
      movimentos() ??
      matriculas.map((matricula) => ({
        matricula,
        nivel: "NS",
        classe: "A",
        padrao: "1",
        inicio: mes + "-01",
        fim: mes + "-31",
        vencimento: 100000,
        gaj: 140000,
      })),
  }),
);
vi.mock(
  "@/modules/horas-extras/application/services/calcular-autorizacao-horas-extras.service",
  () => ({ obterPoliticaFinanceira: politica }),
);
it("estima apenas a pecúnia limitada usando percentual, divisor e vigência do mês", async () => {
  const data = new Date("2027-01-02");
  const escala = [
    {
      dataConvocacao: data,
      escolha: "PECUNIA",
      minutosPrevistos: 360,
      chefiaId: "j",
      convocacao: {
        unidadeId: "u",
        limiteDiarioMinutos: 420,
        chefiaResponsavelId: null,
      },
    },
  ];
  const resumo = apurarRecesso(
    2027,
    1,
    escala,
    [
      {
        dataReferencia: data,
        primeiraEntrada: data,
        ultimaSaida: new Date("2027-01-02T08:00:00Z"),
        minutosTrabalhados: 480,
      },
    ],
    "2027-01-03",
  );
  const r = { resumo, escala, chave: { servidorId: "s" } } as MesRecesso;
  politica.mockResolvedValue({
    divisorMinutes: 12000,
    rateRules: [{ dayType: "RECESSO", ratePercent: 100 }],
  });
  const servidor = { orgaoId: "o", matricula: "am1" };
  const linha = {
    matricula: "AM1",
    codigo: 1,
    descricao: "A",
    folha: "NORMAL",
  };
  remuneracao
    .mockResolvedValueOnce([
      { ...linha, valor: 8000.25 },
      { ...linha, codigo: 2, valor: 1999.75 },
    ])
    .mockResolvedValueOnce([]);
  const bases = await basesPrevisao(
    "o",
    new Map([
      ["jan", [{ dataConvocacao: data, servidor }]],
      ["dez", [{ dataConvocacao: new Date("2026-12-20"), servidor }]],
      [
        "fora",
        [{ dataConvocacao: data, servidor: { orgaoId: "x", matricula: "X" } }],
      ],
    ]),
  );
  expect(remuneracao).toHaveBeenCalledWith("o", "2027-01", ["AM1"]);
  expect(bases.get("dez")).toBeNull();
  expect(bases.has("fora")).toBe(false);
  const base = bases.get("jan");
  expect(base?.rubricas.map((r) => r.centavos)).toEqual([800025, 199975]);
  expect(await previsao(r, "o", base)).toBe(60000);
  const taxa = await taxaRecessoPorSegundo("o", "u", "2027-01-02", base);
  expect(Math.round(taxa! * 360 * 60)).toBe(60000);
  expect(await taxaRecessoPorSegundo("o", "u", "2026-12-21", base)).toBeNull();
  expect(politica).toHaveBeenCalledWith({
    orgaoId: "o",
    unidadeId: "u",
    competencia: "2027-01",
  });
  expect(
    await previsao(r, "o", { ...base!, competencia: "2026-12" }),
  ).toBeNull();
  expect(await previsao(r, "o", null)).toBeNull();
  expect(
    await previsao({ ...r, resumo: { ...resumo, pecunia: [] } }, "o", null),
  ).toBe(0);
});

it("soma remuneração de origem, VPI e função uma vez e rejeita bases ambíguas", async () => {
  const casos = [
    [990089],
    [990089, 990090],
    [990090],
    [990089, 990089],
    [990089, 111100],
    [],
  ];
  const grupos = new Map(
    casos.map((_, i) => [
      String(i),
      [
        {
          dataConvocacao: new Date("2026-12-20"),
          servidor: { orgaoId: "o", matricula: "AM" + i },
        },
      ],
    ]),
  );
  remuneracao.mockReset().mockResolvedValueOnce(
    casos.flatMap((codigos, i) =>
      codigos.map((codigo) => ({
        matricula: "AM" + i,
        codigo,
        valor: codigo === 990089 ? 3000.01 : 50,
        descricao: "SARH",
        folha: "ORDINÁRIA",
      })),
    ),
  );
  funcoes.mockResolvedValueOnce(
    casos.map((_, i) => ({
      matricula: "AM" + i,
      categoria: "FC-04",
      referencia: "20/12/2026",
      opcao: 2000.02,
      codigo: 111124,
    })),
  );
  const bases = await basesPrevisao("o", grupos);
  expect(bases.get("0")?.centavos).toBe(500003);
  expect(bases.get("0")?.descricao).toContain("Conferir");
  expect(bases.get("1")?.centavos).toBe(505003);
  for (const chave of ["2", "3", "4", "5"]) expect(bases.get(chave)).toBeNull();
});

it("agrupa por competência e não aceita função isolada como base salarial", async () => {
  remuneracao.mockReset();
  funcoes.mockResolvedValueOnce([
    {
      matricula: "AM1",
      categoria: "FC-06",
      referencia: "21/12/2026",
      opcao: 100,
      codigo: 111126,
    },
  ]);
  const adicional = {
    matricula: "AM1",
    codigo: 111126,
    descricao: "FC (OPÇÃO) 06",
    valor: 100,
    folha: "ORDINÁRIA",
  };
  remuneracao
    .mockResolvedValueOnce([
      adicional,
      { ...adicional, codigo: 111100, valor: 1000 },
    ])
    .mockResolvedValueOnce([adicional]);
  const { preencherBasesFolha } = await import("./base-folha");
  const d = {
    escolha: "PECUNIA",
    previsto: 60,
    trabalhado: 60,
    portaria: "1",
    chefia: "c",
    status: "CONVOCADO",
    fluxo: "",
  };
  const pessoa = {
    id: "s",
    matricula: "AM1",
    nome: "Teste",
    cargo: "",
    unidade: "",
    base: null,
    dias: ["2026-12-20", "2026-12-21", "2027-01-02"].map((data) => ({
      ...d,
      data,
    })),
  };
  const mapa = await preencherBasesFolha("o", [pessoa]);
  expect(remuneracao).toHaveBeenCalledTimes(2);
  expect(mapa.get("s:2026-12")?.centavos).toBe(110000);
  expect(mapa.get("s:2027-01")).toBeNull();
});

it("reaproveita apenas a prévia do mesmo lote, sem misturar órgãos ou a folha", async () => {
  remuneracao.mockReset().mockResolvedValue([
    {
      matricula: "AM2",
      codigo: 111100,
      descricao: "Vencimento",
      valor: 1000,
      folha: "NORMAL",
    },
  ]);
  const grupo = (orgaoId: string) =>
    new Map([
      [
        "s",
        [
          {
            dataConvocacao: new Date("2026-12-21"),
            servidor: { orgaoId, matricula: "AM2" },
          },
        ],
      ],
    ]);
  await Promise.all([
    basesPrevisao("a", grupo("a"), true),
    basesPrevisao("a", grupo("a"), true),
  ]);
  expect(remuneracao).toHaveBeenCalledTimes(1);
  await basesPrevisao("b", grupo("b"), true);
  await basesPrevisao("a", grupo("a"));
  expect(remuneracao).toHaveBeenCalledTimes(3);
});

it("reconsulta o vínculo por matrícula e substitui FC por CJ sem somar parcelas proporcionais", async () => {
  const folha = {
    codigo: 111100,
    descricao: "Vencimento",
    valor: 1000,
    folha: "NORMAL",
  };
  const grupo = new Map(
    ["A", "B", "C", "D", "E"].map((matricula) => [
      matricula,
      [
        {
          dataConvocacao: new Date("2026-12-21"),
          servidor: { matricula, orgaoId: "org" },
        },
      ],
    ]),
  );
  remuneracao
    .mockReset()
    .mockResolvedValue([
      ...Array.from(grupo.keys(), (matricula) => ({ ...folha, matricula })),
      { ...folha, matricula: "A", codigo: 111126, valor: 3956.81 },
      { ...folha, matricula: "C", codigo: 111126, valor: 3956.81 },
    ]);
  const fc = {
    matricula: "A",
    categoria: "FC-06",
    codigo: 111126,
    referencia: "21/12/2026",
    opcao: 3956.81,
  };
  const cj = {
    ...fc,
    categoria: "CJ-03",
    codigo: 111129,
    opcao: 10832.33,
    integral: 16665.13,
  };
  funcoes
    .mockClear()
    .mockResolvedValueOnce([fc])
    .mockResolvedValueOnce([
      { ...cj, codigo: 111126 },
      cj,
      cj,
      { ...cj, matricula: "B", codigo: 111119 },
      { ...cj, matricula: "D", codigo: null },
      { ...cj, matricula: "E", codigo: 111119 },
      { ...cj, matricula: "E" },
    ]);
  const antes = await basesPrevisao("org", grupo, true);
  const depois = await basesPrevisao("org", grupo, true);
  expect(remuneracao).toHaveBeenCalledTimes(1);
  expect(funcoes).toHaveBeenCalledTimes(2);
  expect(antes.get("A")?.centavos).toBe(495681);
  expect(depois.get("A")?.rubricas.map((r) => r.codigo)).toEqual([
    111100, 111129,
  ]);
  expect(depois.get("A")?.centavos).toBe(1183233);
  expect(depois.get("B")?.centavos).toBe(1766513);
  expect(depois.get("C")?.centavos).toBe(100000);
  expect(depois.has("D")).toBe(false);
  expect(depois.has("E")).toBe(false);
});

it("usa a progressão a partir do dia de vigência, mesmo com a ficha anterior", async () => {
  const inicio = "2026-12-14";
  const antes = "2026-12-13";
  const depois = "2026-12-20";
  const servidor = { orgaoId: "progressao", matricula: "AM1" };
  const atual = {
    matricula: "AM1",
    nivel: "NI",
    classe: "C",
    padrao: "12",
    inicio,
    fim: "2026-12-31",
    vencimento: 593839,
    gaj: 831375,
    anuenios: 0,
  };
  movimentos.mockReturnValueOnce([
    atual,
    {
      ...atual,
      padrao: "11",
      inicio: "2026-12-01",
      fim: antes,
      vencimento: 576543,
      gaj: 807160,
    },
  ]);
  remuneracao.mockResolvedValueOnce(
    [
      [111101, 5765.43],
      [112039, 8071.6],
      [114100, 462.93],
      [114102, 771.55],
      [114102, 771.55],
    ].map(([codigo, valor]) => ({
      codigo,
      valor,
      matricula: "AM1",
      descricao: "Parcela",
      folha: "Ordinária",
    })),
  );
  politica.mockResolvedValue({
    divisorMinutes: 12000,
    rateRules: [{ dayType: "RECESSO", ratePercent: 100 }],
  });
  funcoes.mockResolvedValueOnce(
    [111129, 111126].map((codigo) => ({
      matricula: "AM1",
      categoria: "CJ-03",
      referencia: "31/12/2026",
      integral: 16665.13,
      opcao: 10832.33,
      codigo,
    })),
  );
  const datas = [antes, inicio, depois];
  const dias = datas.map((data) => ({
    servidor,
    dataConvocacao: new Date(data),
    escolha: "PECUNIA",
  }));
  const bases = await basesPrevisao(
    servidor.orgaoId,
    new Map([["s", dias]]),
    true,
  );
  const base = bases.get("s")!;
  const original = base.porDia![antes];
  expect(original.centavos).toBe(2667539);
  expect(base.porDia![inicio].centavos).toBe(2709050);
  expect(base.porDia![depois].rubricas.map((r) => r.centavos)).toEqual([
    593839, 831375, 46293, 77155, 77155, 1083233,
  ]);
  expect(base.descricao).toContain("C-12 vigente desde 14/12/2026");
  const mes = {
    escala: [],
    resumo: { pecunia: datas.map((data) => ({ data, valido: 60 })) },
  } as unknown as MesRecesso;
  expect(await previsao(mes, servidor.orgaoId, base, "u")).toBe(
    26675 + 27091 * 2,
  );
  expect(
    Math.round(
      (await taxaRecessoPorSegundo(servidor.orgaoId, "u", antes, base))! * 3600,
    ),
  ).toBe(26675);
  expect(
    aplicarPadrao(original, [depois], [{ ...atual, gaj: null }]),
  ).toBeUndefined();
  expect(
    aplicarPadrao(original, [depois], [{ ...atual, nivel: "NS" }]),
  ).toBeUndefined();
});

it("preserva a remuneração de origem e só atualiza adicionais integrais comprovados", () => {
  const inicio = "2026-12-20";
  const parcela = (codigo: number, centavos: number) => ({
    codigo,
    centavos,
    descricao: "Parcela",
  });
  const base = {
    competencia: "2026-12",
    descricao: "Ordinária",
    centavos: 100000,
    rubricas: [parcela(990089, 100000)],
  };
  expect(aplicarPadrao(base, [inicio], [])).toBe(base);
  const ficha = {
    ...base,
    centavos: 141500,
    rubricas: [
      parcela(111100, 100000),
      parcela(112099, 35000),
      parcela(114004, 5000),
      parcela(112100, 1500),
    ],
  };
  const p = {
    matricula: "AM1",
    nivel: "NS",
    classe: "C",
    padrao: "12",
    inicio,
    fim: inicio,
    vencimento: 110000,
    gaj: 154000,
    anuenios: 5,
  };
  expect(
    aplicarPadrao(ficha, [inicio], [p])?.rubricas.map((r) => r.centavos),
  ).toEqual([110000, 38500, 5500, 1500]);
});
