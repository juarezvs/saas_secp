import { it, expect, vi } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { carregarCentral, carregar } from "./consulta";
import { executarSepag } from "./acoes";

const recesso = "00000000-0000-4000-8000-000000000001";
const servidorId = "00000000-0000-4000-8000-000000000002";
const orgaoId = "orgao";
const dados = vi.hoisted(() => ({ listar: vi.fn(), sarh: vi.fn() }));
vi.mock("@/shared/infrastructure/database/prisma", () => ({
  prisma: { recessoForense: { findMany: dados.listar } },
}));
vi.mock("@/modules/auth/application/services/permissao.service", () => ({
  exigirPermissaoOuRedirecionar: async () => ({
    usuarioId: "u",
    permissoes: ["conferir", "confirmar", "conciliar", "exportar"].map(
      (a) => "sepag:" + a + ":seccional",
    ),
  }),
}));
vi.mock("@/modules/auth/application/services/escopo-orgao.service", () => ({
  obterEscopoOrgaoDaSessao: async () => ({ orgaoIds: [orgaoId] }),
}));
vi.mock(
  "@/modules/contracheque/infrastructure/oracle/contracheque-oracle.repository",
  () => ({ consultarSepag: dados.sarh }),
);
vi.mock("@/modules/recesso-forense/application/services/base-folha", () => ({
  preencherBasesFolha: async () =>
    new Map([
      [
        servidorId + ":2026-12",
        {
          competencia: "2026-12",
          centavos: 1000000,
          descricao: "Teste",
          rubricas: [],
        },
      ],
    ]),
}));
const datas = [new Date("2026-12-21"), new Date("2026-12-22")];
function banco(emConferencia: boolean) {
  return {
    recessoForense: {
      findFirst: vi.fn().mockResolvedValue({
        emConferencia,
        dataInicio: datas[0],
        dataFim: datas[1],
      }),
    },
    regulamentacaoPontoOrgao: { findUnique: vi.fn().mockResolvedValue(null) },
    convocadoRecesso: {
      findMany: vi.fn().mockResolvedValue(
        datas.map((dataConvocacao) => ({
          dataConvocacao,
          servidorId,
          servidor: { matricula: "T", nomeFuncional: "Pessoa", lotacoes: [] },
          convocacao: { numeroPortaria: "1" },
          status: "CONVOCADO",
          escolha: "PECUNIA",
          minutosPrevistos: 60,
          minutosTrabalhados: 0,
        })),
      ),
    },
    homologacaoRecesso: { findMany: vi.fn().mockResolvedValue([]) },
    eventoSepag: { findMany: vi.fn().mockResolvedValue([]) },
    apuracaoDiaria: {
      findMany: vi.fn().mockResolvedValue(
        datas.map((dataReferencia, i) => ({
          servidorId,
          dataReferencia,
          primeiraEntrada: dataReferencia,
          ultimaSaida: i ? null : dataReferencia,
          minutosTrabalhados: 90,
        })),
      ),
    },
  };
}
it("usa a escala publicada e ponto completo limitado, sem simular nem totalizar", async () => {
  const db = banco(true);
  const { linhas, previa } = await carregarCentral(
    db as unknown as Prisma.TransactionClient,
    recesso,
    orgaoId,
  );
  expect(previa).toBe(true);
  expect(db.convocadoRecesso.findMany.mock.calls[0][0].where).toMatchObject({
    recessoId: recesso,
    servidor: { orgaoId },
    escolha: "PECUNIA",
    status: { not: "CANCELADO" },
    convocacao: { status: "PUBLICADA" },
  });
  expect(db.eventoSepag.findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({ recessoId: recesso, orgaoId }),
    }),
  );
  expect(linhas[0].memoria).toMatchObject({
    total: null,
    dezembro: null,
    janeiro: null,
    minPecunia: 60,
    dias: [
      { valor: 10000, minutos: 60 },
      { valor: null, minutos: 0 },
    ],
  });
  await expect(
    carregar(db as unknown as Prisma.TransactionClient, recesso, orgaoId),
  ).rejects.toThrow();
});
it("após a liberação exige aceite diário e mensal, sem aproveitar prévias", async () => {
  const db = banco(false);
  const res = await carregarCentral(
    db as unknown as Prisma.TransactionClient,
    recesso,
    orgaoId,
  );
  expect(res.previa).toBe(false);
  expect(res.linhas).toHaveLength(0);
  for (const repo of [db.convocadoRecesso, db.homologacaoRecesso])
    expect(repo.findMany.mock.calls[0][0].where.status).toBe("ACEITO_SECAD");
  expect(db.apuracaoDiaria.findMany).not.toHaveBeenCalled();
});
it("recusa todas as operações por chamada direta na prévia", async () => {
  dados.listar.mockResolvedValue([
    { id: recesso, orgaoId, emConferencia: true },
  ]);
  for (const acao of [
    "conferir",
    "pendencia",
    "confirmar",
    "conciliar",
    "exportar",
  ]) {
    expect(
      await executarSepag({
        acao,
        recesso,
        itens: [
          { id: servidorId + ":2026-12", versao: 0, resumo: "a".repeat(64) },
        ],
      }),
    ).toEqual({ erro: "Operação sem autorização." });
  }
  expect(dados.sarh).not.toHaveBeenCalled();
});
