import { expect, it, vi, beforeEach } from "vitest";
import {
  enviarPeloServidorAction,
  homologarRecessoAction,
} from "./recesso-forense.actions";

const ctx = vi.hoisted(() => ({
  permissao: vi.fn(),
  carregarMes: vi.fn(),
  gravarResumo: vi.fn(),
  usuario: vi.fn(),
  auditoria: vi.fn(),
  atualizar: vi.fn(),
  recesso: vi.fn(),
  homologacao: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: () => {
    throw new Error("negado");
  },
}));
vi.mock("@/modules/auth/application/services/permissao.service", () => ({
  exigirUmaDasPermissoesOuRedirecionar: ctx.permissao,
}));
vi.mock("@/modules/auth/application/services/escopo-orgao.service", () => ({
  obterEscopoOrgaoDaSessao: () => ({ global: true, orgaoIds: ["AM"] }),
}));
vi.mock("../services/escopo-recesso-forense.service", () => ({}));
vi.mock("../services/fechamento-recesso", () => ({
  ativos: {},
  carregarMes: ctx.carregarMes,
  gravarResumo: ctx.gravarResumo,
}));
vi.mock("@/shared/infrastructure/database/prisma", () => ({
  prisma: {
    $transaction: (fn: (tx: unknown) => unknown) =>
      fn({
        servidor: { findUnique: ctx.usuario },
        recessoForense: { findUniqueOrThrow: ctx.recesso },
        homologacaoRecesso: {
          findUniqueOrThrow: ctx.homologacao,
          update: ctx.atualizar,
        },
        convocadoRecesso: { updateMany: vi.fn() },
        espelhoRecesso: { updateMany: vi.fn() },
        auditoriaEvento: { create: ctx.auditoria },
      }),
  },
}));
const servidorId = crypto.randomUUID(),
  recessoId = crypto.randomUUID(),
  homologacaoId = crypto.randomUUID();
const admin = {
  perfilAtivoCodigo: "ADMIN",
  usuarioId: "autor",
  seccionalId: "AM",
  permissoes: ["recesso:gerenciar:global"],
};
const recesso = {
  ano: 2026,
  orgaoId: "AM",
  status: "EM_EXECUCAO",
  emConferencia: false,
};
const h = {
  id: homologacaoId,
  servidorId,
  recessoId,
  recesso,
  mesReferencia: 12,
  status: "PENDENTE",
};
const form = new FormData();
for (const [k, v] of Object.entries({
  servidorId,
  recessoId,
  homologacaoId,
  mesReferencia: "12",
  chefiaId: "chefia",
}))
  form.set(k, v);
beforeEach(() => {
  vi.clearAllMocks();
  ctx.permissao.mockResolvedValue(admin);
  ctx.usuario.mockResolvedValue({ id: "outro", ativo: true, orgaoId: "AM" });
  ctx.recesso.mockResolvedValue(recesso);
  ctx.homologacao.mockResolvedValue(h);
  ctx.atualizar.mockResolvedValue(h);
  ctx.carregarMes.mockResolvedValue({
    chefiaId: "chefia",
    escala: [{ status: "CONVOCADO", escolha: "FOLGA" }],
    chave: { servidorId, recessoId, mesReferencia: 12 },
  });
  ctx.gravarResumo.mockResolvedValue(h);
});
it.each(["ADMIN", "CHEFIA", "SEPAG"])(
  "registra o autor real do envio e da homologação por %s",
  async (papel) => {
    if (papel === "SEPAG") {
      ctx.permissao.mockResolvedValue({
        ...admin,
        perfilAtivoCodigo: papel,
        permissoes: ["recesso:gerenciar:seccional"],
      });
    }
    if (papel === "CHEFIA") {
      ctx.usuario.mockResolvedValue({
        id: "chefia",
        ativo: true,
        orgaoId: "AM",
      });
      ctx.permissao.mockResolvedValue({
        ...admin,
        perfilAtivoCodigo: papel,
        permissoes: ["recesso:homologar:chefia"],
      });
    }
    await enviarPeloServidorAction(form);
    expect(ctx.atualizar).not.toHaveBeenCalled();
    await homologarRecessoAction(form);
    expect(ctx.atualizar.mock.calls[0][0].data).toMatchObject({
      homologadoPorUsuarioId: "autor",
      status: "HOMOLOGADO",
    });
    for (const [evento] of ctx.auditoria.mock.calls)
      expect(evento.data).toMatchObject({
        usuarioId: "autor",
        dadosDepois: {
          papel: papel === "SEPAG" ? "ADMIN" : papel,
          chefiaId: "chefia",
        },
      });
    expect(ctx.auditoria).toHaveBeenCalledTimes(2);
  },
);
it.each([
  "proprio",
  "outra seccional",
  "chefia anterior",
  "conferencia",
  "somente leitura",
])("impede decisão por %s", async (caso) => {
  if (caso === "proprio")
    ctx.usuario.mockResolvedValue({
      id: servidorId,
      ativo: true,
      orgaoId: "AM",
    });
  if (caso === "outra seccional")
    ctx.permissao.mockResolvedValue({ ...admin, seccionalId: "RR" });
  if (caso === "chefia anterior")
    ctx.permissao.mockResolvedValue({
      ...admin,
      perfilAtivoCodigo: "CHEFIA",
      permissoes: ["recesso:homologar:chefia"],
    });
  if (caso === "somente leitura")
    ctx.permissao.mockResolvedValue({
      ...admin,
      permissoes: ["recesso:consultar:global"],
    });
  if (caso === "conferencia") {
    ctx.recesso.mockResolvedValue({ ...recesso, emConferencia: true });
    ctx.homologacao.mockResolvedValue({
      ...h,
      recesso: { ...recesso, emConferencia: true },
    });
  }
  await expect(enviarPeloServidorAction(form)).rejects.toThrow(
    /negado|conferência/,
  );
  await expect(homologarRecessoAction(form)).rejects.toThrow(
    /negado|conferência/,
  );
  expect(ctx.gravarResumo).not.toHaveBeenCalled();
  expect(ctx.atualizar).not.toHaveBeenCalled();
});
