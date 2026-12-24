import { expect, it, vi } from "vitest";
import {
  basesPrevisao,
  previsao,
  taxaRecessoPorSegundo,
} from "./previsao-recesso";
import type { MesRecesso } from "./fechamento-recesso";
import { apurarRecesso } from "./apuracao-recesso";
const { remuneracao, politica } = vi.hoisted(() => ({
  remuneracao: vi.fn(),
  politica: vi.fn(),
}));
vi.mock(
  "@/modules/contracheque/infrastructure/oracle/contracheque-oracle.repository",
  () => ({ rubricasHorasExtrasSarh: remuneracao }),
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

it("agrupa por competência e não aceita função isolada como base salarial", async () => {
  remuneracao.mockReset();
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
  remuneracao
    .mockReset()
    .mockResolvedValue([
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
