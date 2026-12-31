import { expect, it, vi, beforeEach } from "vitest";
import {
  alterarChefiaRecessoAction,
  convocarServidorRecessoEmLoteAction as salvar,
} from "./recesso-forense.actions";
const db = vi.hoisted(() => ({
  convocacaoRecesso: { findFirst: vi.fn() },
  servidor: { count: vi.fn(), findFirst: vi.fn() },
  recessoForense: { findUnique: vi.fn() },
  homologacaoRecesso: { findMany: vi.fn() },
  convocadoRecesso: {
    findMany: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    upsert: vi.fn(),
    deleteMany: vi.fn(),
  },
  espelhoRecesso: { upsert: vi.fn(), deleteMany: vi.fn() },
  auditoriaEvento: { create: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock("@/shared/infrastructure/database/prisma", () => ({ prisma: db }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/modules/auth/application/services/permissao.service", () => ({
  exigirUmaDasPermissoesOuRedirecionar: async () => ({ permissoes: [] }),
}));
vi.mock("@/modules/auth/application/services/escopo-orgao.service", () => ({
  obterEscopoOrgaoDaSessao: async () => ({ global: true }),
}));
vi.mock("../services/escopo-recesso-forense.service", () => ({
  resolverEscopoServidoresRecesso: async () => ({}),
  servidorEstaNoEscopoRecesso: () => true,
}));
const id = () => crypto.randomUUID();
const servidorId = id(),
  chefia12 = id(),
  convocacaoId = id(),
  origem = id();
const anterior = {
  id: id(),
  convocacaoId: origem,
  chefiaId: chefia12,
  atualizadoEm: new Date(),
  status: "CONVOCADO",
  convocacao: { numeroPortaria: "1" },
  dataConvocacao: new Date("2026-12-21"),
};
beforeEach(() => {
  vi.clearAllMocks();
  db.$transaction.mockImplementation((fn) => fn(db));
  db.servidor.count.mockResolvedValue(2);
  db.convocacaoRecesso.findFirst.mockResolvedValue({
    recesso: { orgaoId: id() },
  });
  db.homologacaoRecesso.findMany.mockResolvedValue([]);
  db.convocadoRecesso.findMany.mockResolvedValue([anterior]);
  db.convocadoRecesso.upsert.mockResolvedValue(anterior);
});
function enviar(dataConvocacao: string, confirmar = false, editar = false) {
  const form = new FormData();
  for (const [k, v] of Object.entries({
    recessoId: id(),
    servidorId,
    chefia12,
    convocacaoId,
    anoRecesso: "2026",
    minutosPrevistos: "360",
    diasConvocados: JSON.stringify([
      { dataConvocacao, minutosPrevistos: 360, escolha: "PECUNIA" },
    ]),
  }))
    form.set(k, v);
  if (confirmar)
    form.append(
      "transferir",
      anterior.id + ":" + origem + ":" + dataConvocacao,
    );
  if (editar) {
    form.set("editarServidor", servidorId);
    form.set("versaoDias", "[]");
  }
  return salvar({ sucesso: false, mensagem: null }, form);
}
it.each([origem, convocacaoId])(
  "preserva outros dias ao incluir uma data (%s)",
  async (portaria) => {
    db.convocadoRecesso.findMany.mockResolvedValue([
      { ...anterior, convocacaoId: portaria },
    ]);
    expect(await enviar("2026-12-22")).toMatchObject({ sucesso: true });
    expect(db.convocadoRecesso.deleteMany).not.toHaveBeenCalled();
    expect(db.espelhoRecesso.deleteMany).not.toHaveBeenCalled();
    expect(db.convocadoRecesso.upsert.mock.calls[0][0].create).toMatchObject({
      convocacaoId,
      minutosPrevistos: 360,
    });
  },
);
it("exige confirmação da portaria de origem", async () => {
  expect((await enviar("2026-12-21")).mensagem).toMatch(/Confirme/);
  expect(db.convocadoRecesso.update).not.toHaveBeenCalled();
});
it("transfere a data preservando o vínculo com o espelho e audita a origem", async () => {
  expect((await enviar("2026-12-21", true)).sucesso).toBe(true);
  expect(db.convocadoRecesso.update).toHaveBeenCalledWith({
    where: { id: anterior.id },
    data: { convocacaoId },
  });
  expect(
    db.auditoriaEvento.create.mock.calls[0][0].data.dadosDepois
      .transferencias[0].portariaAnterior,
  ).toBe(origem);
  expect(db.espelhoRecesso.upsert.mock.calls[0][0].update).not.toHaveProperty(
    "minutosTrabalhados",
  );
});
it("bloqueia a transferência em competência enviada", async () => {
  db.homologacaoRecesso.findMany.mockResolvedValue([{ mesReferencia: 12 }]);
  expect((await enviar("2026-12-21", true)).sucesso).toBe(false);
  expect(db.convocadoRecesso.update).not.toHaveBeenCalled();
});

it("impede que uma edição desatualizada exclua novas datas", async () => {
  db.convocadoRecesso.findMany.mockResolvedValue([
    { ...anterior, convocacaoId },
  ]);
  expect((await enviar("2026-12-22", false, true)).mensagem).toMatch(/mudou/);
  expect(db.convocadoRecesso.deleteMany).not.toHaveBeenCalled();
});

function troca(chefiaId: string, mes: number, atual = true) {
  const form = new FormData();
  const dias = [
    { ...anterior, status: "FECHADO" },
    { ...anterior, id: id(), convocacaoId: id(), status: "HOMOLOGADO" },
  ];
  const versao = JSON.stringify(
    dias
      .map((d) => d.id + ":" + d.atualizadoEm.toISOString() + ":" + d.chefiaId)
      .sort(),
  );
  for (const [k, v] of Object.entries({
    recessoId: id(),
    servidorId,
    chefiaId,
    mes: String(mes),
    versao: atual ? versao : "[]",
  }))
    form.set(k, v);
  db.recessoForense.findUnique.mockResolvedValue({ ano: 2026, orgaoId: id() });
  db.convocadoRecesso.findMany.mockResolvedValue(dias);
  return alterarChefiaRecessoAction({ sucesso: false, mensagem: null }, form);
}
it.each([
  [12, "2026-12-20", "2026-12-31"],
  [1, "2027-01-01", "2027-01-06"],
] as const)(
  "troca apenas a chefia do mês %i em todas as portarias, sem reabrir decisões",
  async (mes, inicio, fim) => {
    const chefiaId = id();
    db.servidor.findFirst.mockResolvedValue({ id: chefiaId });
    expect((await troca(chefiaId, mes)).sucesso).toBe(true);
    const filtro = db.servidor.findFirst.mock.calls[0][0].where;
    expect(filtro).toMatchObject({
      id: chefiaId,
      ativo: true,
      usuario: { ativo: true },
    });
    expect(filtro.OR[1].usuario.perfis.some).toMatchObject({
      orgaoId: expect.any(String),
      ativo: true,
      perfil: { codigo: "MAGISTRADO", ativo: true },
    });
    const { where, data } = db.convocadoRecesso.updateMany.mock.calls[0][0];
    expect(where.servidorId).toBe(servidorId);
    expect(where.dataConvocacao).toEqual({
      gte: new Date(inicio),
      lte: new Date(fim),
    });
    expect(where.convocacaoId).toBeUndefined();
    expect(data).toEqual({ chefiaId });
    expect(
      db.auditoriaEvento.create.mock.calls[0][0].data.dadosDepois.anteriores,
    ).toHaveLength(2);
  },
);
it("impede chefia própria, inativa ou troca com tela desatualizada", async () => {
  expect((await troca(servidorId, 12)).sucesso).toBe(false);
  db.servidor.findFirst.mockResolvedValue(null);
  expect((await troca(id(), 12)).sucesso).toBe(false);
  db.servidor.findFirst.mockResolvedValue({ id: id() });
  expect((await troca(id(), 12, false)).sucesso).toBe(false);
  expect(db.convocadoRecesso.updateMany).not.toHaveBeenCalled();
});

it("confere o lote inteiro e aplica as duas competências em uma única atualização", async () => {
  const outro = id(),
    chefe = id();
  const dias = [
    { ...anterior, servidorId },
    {
      ...anterior,
      id: id(),
      servidorId: outro,
      dataConvocacao: new Date("2027-01-02"),
    },
  ];
  db.convocadoRecesso.findMany.mockResolvedValue(dias);
  db.recessoForense.findUnique.mockResolvedValue({ ano: 2026, orgaoId: id() });
  db.servidor.findFirst.mockResolvedValue({ id: chefe });
  const form = new FormData();
  form.set("recessoId", id());
  form.append("servidorId", servidorId);
  form.append("servidorId", outro);
  form.set("mes", "ambas");
  const salvar = () =>
    alterarChefiaRecessoAction({ sucesso: false, mensagem: null }, form);
  form.set("chefiaId", outro);
  expect((await salvar()).mensagem).toMatch(/própria/);
  form.set("chefiaId", chefe);
  form.set("versao", "[]");
  expect((await salvar()).mensagem).toMatch(/mudou/);
  expect(db.convocadoRecesso.updateMany).not.toHaveBeenCalled();
  form.set(
    "versao",
    JSON.stringify(
      dias
        .map(
          (d) => d.id + ":" + d.atualizadoEm.toISOString() + ":" + d.chefiaId,
        )
        .sort(),
    ),
  );
  expect((await salvar()).sucesso).toBe(true);
  expect(db.convocadoRecesso.updateMany).toHaveBeenCalledTimes(1);
  expect(db.convocadoRecesso.updateMany.mock.calls[0][0]).toMatchObject({
    where: {
      servidorId: { in: [servidorId, outro] },
      dataConvocacao: {
        gte: new Date("2026-12-20"),
        lte: new Date("2027-01-06"),
      },
      status: { not: "CANCELADO" },
      convocacao: { status: "PUBLICADA" },
    },
    data: { chefiaId: chefe },
  });
  expect(
    db.auditoriaEvento.create.mock.calls[0][0].data.dadosDepois.anteriores,
  ).toMatchObject([
    { servidorId, mes: 12 },
    { servidorId: outro, mes: 1 },
  ]);
});
