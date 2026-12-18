import { describe, expect, it } from "vitest";

import { processamentoAtualizadoHoje, processamentoEspelhoRecente, processamentoPosteriorASincronizacao } from "./processamento-espelho-ponto.service";

describe("processamentoAtualizadoHoje", () => {
  it("respeita a virada do dia no fuso de Manaus", () => {
    const agora = new Date("2026-09-18T01:00:00.000Z");
    const processamento = {
      status: "ATUALIZADO",
      concluidoEm: new Date("2026-09-17T12:00:00.000Z"),
    };

    expect(
      processamentoAtualizadoHoje(processamento, "America/Manaus", agora),
    ).toBe(true);
  });

  it("considera pendencias e falhas como desatualizadas", () => {
    const agora = new Date("2026-09-17T18:00:00.000Z");

    expect(
      processamentoAtualizadoHoje(
        { status: "PENDENTE", concluidoEm: agora },
        "America/Manaus",
        agora,
      ),
    ).toBe(false);
  });
});

describe("janela de atualização automática do espelho", () => {
  const agora = new Date("2026-11-05T13:00:00Z");
  it("reutiliza somente uma conclusão recente bem sucedida", () => {
    expect(processamentoEspelhoRecente({ status: "ATUALIZADO", concluidoEm: new Date("2026-11-05T12:56:00Z") }, agora)).toBe(true);
    expect(processamentoEspelhoRecente({ status: "ATUALIZADO", concluidoEm: new Date("2026-11-05T12:55:00Z") }, agora)).toBe(false);
    expect(processamentoEspelhoRecente({ status: "FALHA", concluidoEm: agora }, agora)).toBe(false);
    expect(processamentoEspelhoRecente(null, agora)).toBe(false);
  });

  it("exige novo recálculo quando o SARH foi sincronizado depois do cálculo, mesmo na mesma competência", () => {
    const processamento = { status: "ATUALIZADO", concluidoEm: new Date("2026-11-05T12:59:00Z") };
    expect(processamentoPosteriorASincronizacao(processamento, { concluidaEm: "2026-11-05T12:59:30Z" })).toBe(false);
    expect(processamentoPosteriorASincronizacao(processamento, { concluidaEm: "2026-11-05T12:58:30Z" })).toBe(true);
    expect(processamentoPosteriorASincronizacao(processamento, null)).toBe(false);
  });
});
