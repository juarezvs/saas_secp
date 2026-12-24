import { describe, expect, it } from "vitest";
import {
  cargaConvocada,
  apurarRecesso,
  chefiaDoMes,
  horas,
  minutos,
  periodo,
} from "./apuracao-recesso";
import {
  convocacaoRecessoSchema,
  convocadoRecessoLoteSchema,
} from "../schemas/recesso-forense.schema";
const data = (dia: number) => new Date(Date.UTC(2026, 11, dia));
const escala = (dia: number, escolha = "PECUNIA", minutosPrevistos = 360) => ({
  dataConvocacao: data(dia),
  chefiaId: "dez",
  minutosPrevistos,
  escolha,
  convocacao: { chefiaResponsavelId: "portaria", limiteDiarioMinutos: 480 },
});
const ponto = (dia: number, minutosTrabalhados: number) => ({
  dataReferencia: data(dia),
  minutosTrabalhados,
  primeiraEntrada: data(dia),
  ultimaSaida: new Date(+data(dia) + minutosTrabalhados * 60000),
});
describe("recesso por competência", () => {
  it("limita por data sem transferir sobras e conta uma folga mesmo parcial", () => {
    const r = apurarRecesso(
      2026,
      12,
      [
        escala(20),
        escala(21, "PECUNIA", 480),
        escala(22, "FOLGA"),
        escala(23, "FOLGA"),
      ],
      [ponto(20, 400), ponto(21, 300), ponto(22, 5), ponto(24, 120)],
      "2026-12-25",
    );
    expect(r).toMatchObject({ real: 825, valido: 665, excesso: 40, folgas: 1 });
    expect(r.pecunia.map((d) => d.valido)).toEqual([360, 300]);
    expect(r.dias.slice(0, 5).map((d) => d.situacao)).toEqual([
      "Convocado",
      "Convocado",
      "Convocado",
      "Falta",
      "Sem convocação",
    ]);
  });
  it("não paga falta, abono sem marcações, dia incompleto nem data futura", () => {
    const r = apurarRecesso(
      2026,
      12,
      [20, 21, 22, 23].map((i) => escala(i)),
      [
        { ...ponto(20, 360), primeiraEntrada: null, ultimaSaida: null },
        { ...ponto(21, 200), ultimaSaida: null },
      ],
      "2026-12-22",
    );
    expect(r.valido).toBe(0);
    expect(r.pecunia).toHaveLength(0);
    expect(r.dias.slice(0, 4).map((d) => d.situacao)).toEqual([
      "Falta",
      "Incompleto",
      "Aguardando",
      "Aguardando",
    ]);
  });
  it("isola a virada do ano e usa a chefia da portaria para legados", () => {
    const jan = { ...escala(32), chefiaId: "jan" };
    expect(chefiaDoMes([jan])).toBe("jan");
    expect(chefiaDoMes([{ ...jan, chefiaId: null }])).toBe("portaria");
    expect(chefiaDoMes([jan, escala(33)])).toBeNull();
    expect(periodo(2027, 1)).toEqual({ gte: data(32), lte: data(37) });
    expect(
      apurarRecesso(
        2027,
        1,
        [jan],
        [ponto(31, 50), ponto(32, 150), ponto(38, 100)],
        "2027-01-07",
      ).real,
    ).toBe(150);
  });
  it("valida a duração da portaria e limites individuais", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    const portaria = {
      recessoId: id,
      numeroPortaria: "10",
      limiteDiario: "06:00",
    };
    expect(convocacaoRecessoSchema.safeParse(portaria).success).toBe(true);
    expect(
      convocacaoRecessoSchema.safeParse({ ...portaria, limiteDiario: "00:00" })
        .success,
    ).toBe(false);
    expect(horas(minutos("08:15"))).toBe("08:15");
    const lote = {
      recessoId: id,
      convocacaoId: id,
      servidorId: id,
      anoRecesso: 2026,
      chefia1: "",
      chefia12: id,
      minutosPrevistos: 360,
    };
    const dia = {
      dataConvocacao: "2026-12-20",
      escolha: "PECUNIA",
      minutosPrevistos: 480,
    };
    expect(
      convocadoRecessoLoteSchema.safeParse({ ...lote, diasConvocados: [dia] })
        .success,
    ).toBe(true);
    expect(
      convocadoRecessoLoteSchema.safeParse({
        ...lote,
        diasConvocados: [{ ...dia, minutosPrevistos: 0 }],
      }).success,
    ).toBe(false);
  });
});

it("distingue as horas atuais do espelho e as horas válidas já fechadas", () => {
  const dia = {
    status: "CONVOCADO",
    minutosPrevistos: 360,
    minutosTrabalhados: 120,
  };
  expect(cargaConvocada(dia, 480, 420)).toEqual({
    previsto: 360,
    real: 420,
    valido: 360,
    excesso: 60,
  });
  expect(cargaConvocada({ ...dia, status: "DEVOLVIDO" }, 480, 90).valido).toBe(
    90,
  );
  expect(
    cargaConvocada({ ...dia, status: "ACEITO_SECAD" }, 480, 420).valido,
  ).toBe(120);
});
