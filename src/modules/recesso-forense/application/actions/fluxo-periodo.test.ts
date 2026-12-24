import { beforeEach, expect, it, vi } from "vitest";
import { aceitarRecessoSecadAction } from "./recesso-forense.actions";
const db = vi.hoisted(() => ({
  homologacaoRecesso: { findUniqueOrThrow: vi.fn(), update: vi.fn() },
  convocadoRecesso: { updateMany: vi.fn() },
  espelhoRecesso: { updateMany: vi.fn() },
  auditoriaEvento: { create: vi.fn() },
  $transaction: vi.fn(),
  exigir: vi.fn(),
}));
vi.mock("@/shared/infrastructure/database/prisma", () => ({ prisma: db }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/modules/auth/application/services/permissao.service", () => ({
  exigirUmaDasPermissoesOuRedirecionar: db.exigir,
}));
vi.mock("@/modules/auth/application/services/escopo-orgao.service", () => ({
  obterEscopoOrgaoDaSessao: async () => ({ global: false, orgaoIds: ["am"] }),
}));
vi.mock("../services/escopo-recesso-forense.service", () => ({}));
const id = crypto.randomUUID();
const form = new FormData();
form.set("homologacaoId", id);
const h = {
  id,
  servidorId: "servidor",
  recessoId: "r",
  recesso: { orgaoId: "am", ano: 2026, emConferencia: false },
  homologadoPorUsuarioId: "chefia",
  status: "HOMOLOGADO",
};
beforeEach(() => {
  vi.clearAllMocks();
  db.$transaction.mockImplementation((fn) => fn(db));
  db.exigir.mockResolvedValue({ usuarioId: "secad" });
});
it.each([
  [12, "2026-12-20", "2026-12-31"],
  [1, "2027-01-01", "2027-01-06"],
] as const)(
  "autoriza exclusivamente o período %i e identifica o responsável na SECAD",
  async (mesReferencia, inicio, fim) => {
    db.homologacaoRecesso.findUniqueOrThrow.mockResolvedValue({
      ...h,
      mesReferencia,
    });
    db.homologacaoRecesso.update.mockResolvedValue({
      ...h,
      mesReferencia,
      status: "ACEITO_SECAD",
    });
    await aceitarRecessoSecadAction(form);
    expect(db.exigir).toHaveBeenCalledWith(["recesso:aceitar:seccional"]);
    expect(db.homologacaoRecesso.update).toHaveBeenCalledWith({
      where: { id, status: "HOMOLOGADO" },
      data: expect.objectContaining({
        status: "ACEITO_SECAD",
        aceitoSecadPorUsuarioId: "secad",
      }),
    });
    const intervalo = { gte: new Date(inicio), lte: new Date(fim) };
    expect(db.convocadoRecesso.updateMany.mock.calls[0][0].where).toMatchObject(
      {
        servidorId: h.servidorId,
        recessoId: h.recessoId,
        dataConvocacao: intervalo,
      },
    );
    expect(
      db.espelhoRecesso.updateMany.mock.calls[0][0].where.dataReferencia,
    ).toEqual(intervalo);
  },
);
it.each(["PENDENTE", "DEVOLVIDO", "ACEITO_SECAD"])(
  "não libera a competência em situação %s",
  async (status) => {
    db.homologacaoRecesso.findUniqueOrThrow.mockResolvedValue({
      ...h,
      status,
      mesReferencia: 12,
    });
    await expect(aceitarRecessoSecadAction(form)).rejects.toThrow(/homologar/);
    expect(db.homologacaoRecesso.update).not.toHaveBeenCalled();
  },
);
