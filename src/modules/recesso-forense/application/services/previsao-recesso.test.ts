import { expect, it, vi } from "vitest";
import {
  basesPrevisao,
  previsao,
  taxaRecessoPorSegundo,
} from "./previsao-recesso";
import type { MesRecesso } from "./fechamento-recesso";
import { apurarRecesso } from "./apuracao-recesso";
const { remuneracao, politica, funcoes } = vi.hoisted(() => ({
  remuneracao: vi.fn(),
  politica: vi.fn(),
  funcoes: vi.fn().mockResolvedValue([]),
}));
vi.mock(
  "@/modules/contracheque/infrastructure/oracle/contracheque-oracle.repository",
  () => ({
    rubricasHorasExtrasSarh: remuneracao,
    funcoesHorasExtrasSarh: funcoes,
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
      [{
        dataConvocacao: new Date("2026-12-20"),
        servidor: { orgaoId: "o", matricula: "AM" + i },
      }],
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
