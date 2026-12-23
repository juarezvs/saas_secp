import { expect, it, vi } from "vitest";
import { previsao } from "./previsao-recesso";
import type { MesRecesso } from "./fechamento-recesso";
import { apurarRecesso } from "./apuracao-recesso";
const { remuneracao, politica } = vi.hoisted(() => ({
  remuneracao: vi.fn(),
  politica: vi.fn(),
}));
vi.mock(
  "@/modules/horas-extras/infrastructure/integrations/contracheque-remuneracao.provider",
  () => ({
    ContrachequeSarhRemuneracaoProvider: class {
      obterVigenciasRemuneratorias = remuneracao;
    },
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
  remuneracao.mockResolvedValue([
    {
      id: "v",
      inicio: "2027-01-01",
      fim: "2027-01-31",
      origem: "SARH",
      remuneracaoBaseCentavos: 1000000,
    },
  ]);
  expect(await previsao(r, "o")).toBe(60000);
  expect(politica).toHaveBeenCalledWith({
    orgaoId: "o",
    unidadeId: "u",
    competencia: "2027-01",
  });
  remuneracao.mockRejectedValueOnce(new Error("Sem contracheque"));
  expect(await previsao(r, "o")).toBeNull();
  expect(
    await previsao({ ...r, resumo: { ...resumo, pecunia: [] } }, "o"),
  ).toBe(0);
});
