import { expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { carregarMes, gravarResumo } from "./fechamento-recesso";
vi.mock(
  "@/modules/servidores/application/services/fuso-horario-servidor.service",
  () => ({ resolverFusoHorarioServidorNoBanco: async () => "America/Manaus" }),
);
function banco() {
  const data = new Date("2026-12-20T00:00:00Z");
  const dia = {
    id: "dia",
    recessoId: "r",
    recesso: { emConferencia: false },
    chefiaId: "dez",
    dataConvocacao: data,
    escolha: "PECUNIA",
    minutosPrevistos: 360,
    convocacao: { chefiaResponsavelId: "geral", limiteDiarioMinutos: 480 },
  };
  const db = {
    convocadoRecesso: { findMany: vi.fn(async () => [dia]), update: vi.fn() },
    apuracaoDiaria: {
      findMany: vi.fn(async () => [
        {
          dataReferencia: data,
          primeiraEntrada: data,
          ultimaSaida: new Date(+data + 420 * 60000),
          minutosTrabalhados: 420,
        },
      ]),
    },
    homologacaoRecesso: {
      findUnique: vi
        .fn<() => Promise<null | { status: string }>>()
        .mockResolvedValue(null),
      upsert: vi.fn().mockResolvedValue({ id: "h" }),
    },
    espelhoRecesso: { updateMany: vi.fn() },
    auditoriaEvento: { create: vi.fn() },
  };
  return { db, tx: db as unknown as Prisma.TransactionClient, dia };
}
it("encaminha só dezembro, preserva a chefia específica e grava os minutos limitados", async () => {
  const { db, tx } = banco();
  const mes = await carregarMes(tx, "s", 2026, 12);
  expect(mes?.chefiaId).toBe("dez");
  await gravarResumo(tx, mes!, "u");
  expect(db.homologacaoRecesso.upsert).toHaveBeenCalledWith(
    expect.objectContaining({
      create: expect.objectContaining({
        mesReferencia: 12,
        servidorId: "s",
        minutosTrabalhados: 360,
        diasPecunia: 1,
      }),
    }),
  );
  expect(db.convocadoRecesso.update).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        chefiaId: "dez",
        minutosTrabalhados: 360,
      }),
    }),
  );
  expect(db.auditoriaEvento.create).toHaveBeenCalledOnce();
});
it("não gera recesso para competência sem escala", async () => {
  const { db, tx } = banco();
  db.convocadoRecesso.findMany.mockResolvedValue([]);
  expect(await carregarMes(tx, "s", 2027, 1)).toBeNull();
  expect(db.apuracaoDiaria.findMany).not.toHaveBeenCalled();
});
it("não reabre homologação e não aceita chefias conflitantes", async () => {
  const { db, tx, dia } = banco();
  const mes = await carregarMes(tx, "s", 2026, 12);
  db.homologacaoRecesso.findUnique.mockResolvedValue({ status: "HOMOLOGADO" });
  await gravarResumo(tx, mes!, "u");
  expect(db.homologacaoRecesso.upsert).not.toHaveBeenCalled();
  db.convocadoRecesso.findMany.mockResolvedValue([
    dia,
    { ...dia, chefiaId: "outra", dataConvocacao: new Date("2026-12-21") },
  ]);
  await expect(carregarMes(tx, "s", 2026, 12)).rejects.toThrow(/chefia/);
});

it("bloqueia fechamento oficial durante a conferência", async () => {
  const { dia, tx, db } = banco();
  dia.recesso.emConferencia = true;
  await expect(carregarMes(tx, "s", 2026, 12)).rejects.toThrow(
    /em conferência/,
  );
  expect(db.homologacaoRecesso.upsert).not.toHaveBeenCalled();
  expect(db.convocadoRecesso.update).not.toHaveBeenCalled();
});
