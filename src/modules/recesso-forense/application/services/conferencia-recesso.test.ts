import { expect, it, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { regerarBancoHorasMesService } from "@/modules/recalculo/application/services/regerar-banco-horas-mes.service";
import {
  situacaoBancoRecesso,
  intervaloRecessoConvocado,
  temConferenciaAtiva,
} from "./intervalo-recesso";
vi.mock("@/shared/infrastructure/database/prisma", () => ({ prisma: { $extends: () => ({}) } }));
const p = { servidorId: "servidor", anoReferencia: 2026, mesReferencia: 12 };
function banco(emConferencia: boolean) {
  const registro = { recesso: { emConferencia } };
  const db = {
    convocadoRecesso: {
      findMany: vi.fn(async () => [registro]),
      findFirst: vi.fn(async () => registro),
    },
    bancoHorasSaldo: {
      findUnique: vi
        .fn<() => Promise<{ saldoMinutos: number } | null>>()
        .mockResolvedValue({ saldoMinutos: -73 }),
      upsert: vi.fn(),
    },
    movimentoBancoHoras: {
      deleteMany: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    auditoriaEvento: { create: vi.fn() },
  };
  return { db, tx: db as unknown as Prisma.TransactionClient };
}
it.each([
  [2026, 12, "2026-12-20", "2026-12-31"],
  [2027, 1, "2027-01-01", "2027-01-06"],
] as const)(
  "preserva saldo e movimentos em %i/%i",
  async (anoReferencia, mesReferencia, inicio, fim) => {
    const { db, tx } = banco(true);
    const r = await regerarBancoHorasMesService(
      { ...p, anoReferencia, mesReferencia },
      tx,
    );
    expect(r).toMatchObject({
      emConferencia: true,
      saldo: { saldoMinutos: -73 },
      movimentosCriados: 0,
    });
    expect(db.convocadoRecesso.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          servidorId: p.servidorId,
          dataConvocacao: { gte: new Date(inicio), lte: new Date(fim) },
          status: { not: "CANCELADO" },
          convocacao: { status: "PUBLICADA" },
        }),
      }),
    );
    expect(db.bancoHorasSaldo.upsert).not.toHaveBeenCalled();
    for (const operacao of Object.values(db.movimentoBancoHoras))
      expect(operacao).not.toHaveBeenCalled();
    expect(db.auditoriaEvento.create).not.toHaveBeenCalled();
  },
);
it("não materializa saldo ausente", async () => {
  const { db, tx } = banco(true);
  db.bancoHorasSaldo.findUnique.mockResolvedValue(null);
  expect((await regerarBancoHorasMesService(p, tx)).saldo.saldoMinutos).toBe(0);
  expect(db.bancoHorasSaldo.upsert).not.toHaveBeenCalled();
});
it("só aplica a separação definitiva após liberação", async () => {
  const { db, tx } = banco(true);
  expect(await intervaloRecessoConvocado(p, tx)).toBeNull();
  expect(await temConferenciaAtiva(tx, p.servidorId)).toBe(true);
  db.convocadoRecesso.findMany.mockResolvedValue([
    { recesso: { emConferencia: false } },
  ]);
  expect(await intervaloRecessoConvocado(p, tx)).toEqual({
    gte: new Date("2026-12-20"),
    lte: new Date("2026-12-31"),
  });
  db.convocadoRecesso.findMany.mockResolvedValue([]);
  expect(await situacaoBancoRecesso(p, tx)).toBeNull();
  db.convocadoRecesso.findMany.mockClear();
  expect(await situacaoBancoRecesso({ ...p, mesReferencia: 2 }, tx)).toBeNull();
  expect(db.convocadoRecesso.findMany).not.toHaveBeenCalled();
});
