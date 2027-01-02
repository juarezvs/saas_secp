import { beforeEach, it, expect, vi } from "vitest";
import { executarSepag, folhasRecesso } from "./acoes";
import { permissao, folhaSarh, chaveSarh, mascararFolha } from "./dominio";
const db = vi.hoisted(() => ({
  contexto: vi.fn(),
  carregar: vi.fn(),
  findMany: vi.fn(),
  createMany: vi.fn(),
  sarh: vi.fn(),
  listar: vi.fn(),
}));
vi.mock("./consulta", () => ({ contexto: db.contexto, carregar: db.carregar }));
vi.mock(
  "@/modules/contracheque/infrastructure/oracle/contracheque-oracle.repository",
  () => ({ consultarSepag: db.sarh, listarFolhasRecessoSarh: db.listar }),
);
vi.mock("@/shared/infrastructure/database/prisma", () => ({
  prisma: {
    $transaction: (f: (tx: unknown) => unknown) => f({ eventoSepag: db }),
  },
}));
const recesso = "10000000-0000-4000-8000-000000000001",
  servidorId = "20000000-0000-4000-8000-000000000002",
  competencia = "2025-12";
const item = {
  id: servidorId + ":" + competencia,
  versao: 3,
  resumo: "a".repeat(64),
};
const linha = {
  ...item,
  memoria: { id: servidorId, competencia, matricula: "AM1" },
  estado: "CONFIRMADO",
  lote: "lote-original",
  folha: { chave: "2026-01-15", rubrica: 161094 },
};
const pedido = {
  recesso,
  itens: [item],
  motivo: "Revisar portaria",
  acao: "desconfirmar",
};
const sessao = {
  acesso: { usuarioId: "autor", permissoes: [permissao("confirmar")] },
  recessos: [{ id: recesso, orgaoId: "org", ano: 2025, emConferencia: false }],
};
beforeEach(() => {
  vi.resetAllMocks();
  db.contexto.mockResolvedValue(sessao);
  db.carregar.mockResolvedValue({ linhas: [linha] });
  db.sarh.mockResolvedValue([]);
  db.findMany.mockResolvedValue([{ servidorId, competencia }]);
});
it("desconfirma em nova versão, sem excluir o histórico", async () => {
  expect(await executarSepag(pedido)).toHaveProperty("ok");
  expect(db.createMany.mock.calls[0][0].data[0]).toMatchObject({
    estado: "CONFERIDO",
    versao: 4,
    lote: null,
    folha: undefined,
    usuarioId: "autor",
    memoria: linha.memoria,
    motivo: expect.stringContaining("lote-original"),
  });
});
it("cancela a conferência com permissão própria e sem alterar a folha", async () => {
  const cancelar = { ...pedido, acao: "cancelarConferencia" };
  expect(await executarSepag(cancelar)).toHaveProperty("erro");
  db.contexto.mockResolvedValue({
    ...sessao,
    acesso: { usuarioId: "autor", permissoes: [permissao("conferir")] },
  });
  expect(await executarSepag(cancelar)).toHaveProperty("erro");
  db.carregar.mockResolvedValue({
    linhas: [{ ...linha, lote: null, folha: null, estado: "CONFERIDO" }],
  });
  expect(await executarSepag(cancelar)).toHaveProperty("ok");
  expect(db.createMany.mock.calls[0][0].data[0]).toMatchObject({
    estado: "AGUARDANDO",
    versao: 4,
    lote: null,
    usuarioId: "autor",
  });
  expect(db.sarh).not.toHaveBeenCalled();
});
it("bloqueia reversão parcial, concorrente ou sem motivo", async () => {
  expect(await executarSepag({ ...pedido, motivo: " " })).toHaveProperty(
    "erro",
  );
  db.findMany.mockResolvedValueOnce([
    { servidorId, competencia },
    { servidorId: "outro", competencia },
  ]);
  expect(await executarSepag(pedido)).toEqual({
    erro: expect.stringContaining("lote completo"),
  });
  db.carregar
    .mockResolvedValueOnce({ linhas: [linha] })
    .mockResolvedValueOnce({ linhas: [{ ...linha, versao: 4 }] });
  expect(await executarSepag(pedido)).toHaveProperty("erro");
  expect(db.createMany).not.toHaveBeenCalled();
});
it("desconfirma apenas no SECP e orienta a exclusão manual no SARH", async () => {
  db.carregar.mockResolvedValue({
    linhas: [{ ...linha, estado: "CONCILIADO" }],
  });
  expect(await executarSepag(pedido)).toMatchObject({
    ok: expect.stringContaining("diretamente no SARH"),
  });
  expect(db.sarh).not.toHaveBeenCalled();
  expect(db.createMany).toHaveBeenCalledTimes(1);
});
it("limita as folhas ao recesso autorizado", async () => {
  db.listar.mockResolvedValue([]);
  expect(await folhasRecesso(recesso, competencia)).toEqual({ folhas: [] });
  expect(await folhasRecesso(recesso, "2027-01")).toHaveProperty("erro");
  expect(await folhasRecesso("outro", competencia)).toHaveProperty("erro");
  expect(db.listar).toHaveBeenCalledExactlyOnceWith(
    "org",
    competencia,
    undefined,
  );
});
it("mostra a chave no formato do carregador de TXT", () => {
  expect(folhaSarh("2026-12-30")).toBe("12/2026-30");
  expect(folhaSarh("2027-01-03")).toBe("01/2027-03");
});
it("valida o número na representação Oracle da chave", () => {
  expect(chaveSarh(mascararFolha("12202630"))).toBe("2026-12-30");
  expect(chaveSarh("02/2026-30")).toBe("");
  expect(chaveSarh("13/2026-01")).toBe("");
});
it("reconfere a descrição antes de gravar e impede confirmação obsoleta ou duplicada", async () => {
  db.carregar.mockResolvedValue({
    linhas: [{ ...linha, estado: "CONFERIDO", lote: null, folha: null }],
  });
  const folha = {
    chave: "2025-12-30",
    descricao: "TESTE",
    pagamento: "2026-01",
    rubrica: 161094,
    processo: "",
    empenho: "",
  };
  const dados = { ...pedido, acao: "confirmar", folha };
  db.sarh
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce([{ matricula: "AM1", chave: folha.chave }]);
  expect(await executarSepag(dados)).toHaveProperty("erro");
  expect(await executarSepag(dados)).toHaveProperty("erro");
  expect(db.createMany).not.toHaveBeenCalled();
  expect(await executarSepag(dados)).toHaveProperty("ok");
  expect(db.sarh).toHaveBeenCalledWith(
    "org",
    folha.chave,
    competencia,
    161094,
    ["AM1"],
    "TESTE",
    "2026-01",
  );
});
