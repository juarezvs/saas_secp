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
