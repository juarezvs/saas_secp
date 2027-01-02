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
vi.mock(
  "@/modules/recesso-forense/application/services/regra-financeira-recesso",
  () => ({
    regraFinanceiraRecesso: async (_: string, u?: string) =>
      u === "sem-regra"
        ? null
        : {
            percentual: 100,
            divisorMinutos: u === "u2" ? 10800 : 12000,
          },
  }),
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
    escolha: { in: ["PECUNIA", "FOLGA"] },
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
it("mantém o bruto do acompanhamento na prévia, no aceite e no TXT com progressão, folga e mudança de unidade", async () => {
  const { previsao } = await import(
    "../recesso-forense/application/services/previsao-recesso"
  );
  const { resumoHoras, estimativaTeste } = await import("./dominio");
  const { gerarTxtFolha } = await import("./txt-folha");
  const { ajustar, baseDia } = await import("./bases");
  const escala = Array.from({ length: 10 }, (_, i) => ({
    servidorId,
    servidor: { matricula: "AM01", nomeFuncional: "Teste", lotacoes: [] },
    dataConvocacao: new Date(Date.UTC(2026, 11, 20 + i)),
    convocacao: {
      numeroPortaria: i < 7 ? "1" : "2",
      unidadeId: i < 7 ? "u1" : "u2",
    },
    status: "ACEITO_SECAD",
    escolha: i === 9 ? "FOLGA" : "PECUNIA",
    minutosPrevistos: 360,
    minutosTrabalhados: 360,
  }));
  const datas = escala
    .slice(0, 9)
    .map((d) => d.dataConvocacao.toISOString().slice(0, 10));
  const competencia = "2026-12";
  const fonte = (centavos: number) => ({
    centavos,
    competencia,
    descricao: "SARH",
    rubricas: [{ codigo: 111100, centavos, descricao: "Vencimento" }],
  });
  const base = {
    ...fonte(1080000),
    porDia: Object.fromEntries(
      datas.map((data, i) => [data, fonte(i < 7 ? 1000000 : 1080000)]),
    ),
  };
  const bases = new Map([[servidorId + ":" + competencia, base]]);
  const mes = {
    escala,
    resumo: { pecunia: datas.map((data) => ({ data, valido: 360 })) },
  } as unknown as Parameters<typeof previsao>[0];
  const valor = await previsao(mes, orgaoId, base);
  expect(valor).toBe(444000);
  const db = banco(true);
  db.convocadoRecesso.findMany.mockResolvedValue(escala);
  db.apuracaoDiaria.findMany.mockResolvedValue(
    escala.map((d) => ({
      servidorId,
      dataReferencia: d.dataConvocacao,
      primeiraEntrada: d.dataConvocacao,
      ultimaSaida: d.dataConvocacao,
      minutosTrabalhados: 385,
    })),
  );
  const tx = db as unknown as Prisma.TransactionClient;
  const previa = (await carregarCentral(tx, recesso, orgaoId, bases)).linhas[0];
  expect(estimativaTeste(previa)).toBe(valor);
  expect(previa.memoria.total).toBeNull();
  db.recessoForense.findFirst.mockResolvedValue({ emConferencia: false });
  db.homologacaoRecesso.findMany.mockResolvedValue([
    { id: "h", mesReferencia: 12, servidorId, atualizadoEm: new Date() },
  ]);
  const linha = (await carregar(tx, recesso, orgaoId, bases)).linhas[0];
  expect(linha.memoria.total).toBe(valor);
  expect(resumoHoras(linha.memoria)).toMatchObject({
    diasFolga: 5,
    limite: { pagos: 2640, credito: 1200, folgas: 3, saldo: 120 },
  });
  const chave = "2026-12-30";
  const lote = {
    ...linha,
    lote: "l",
    estado: "CONFIRMADO" as const,
    folha: { chave, rubrica: 114050 },
  } as typeof linha;
  for (const l of [previa, lote]) {
    const txt = gerarTxtFolha(
      [l],
      [{ matricula: "AM01", seqdep: 1 }],
      competencia,
      chave,
      "I",
      competencia,
      l === previa,
    ).toString("latin1");
    expect(txt).toContain("114050\t4440,00");
    expect(txt).toContain("511001\t1221,00");
  }
  const antigo = { ...lote, memoria: { ...lote.memoria, minPecunia: 54 * 60 } };
  expect(() =>
    gerarTxtFolha(
      [antigo],
      [{ matricula: "AM01", seqdep: 1 }],
      competencia,
      chave,
      "I",
      competencia,
    ),
  ).toThrow(/bloqueado/);
  const ajustada = ajustar(linha.memoria, {
    tipo: "fixo",
    data: datas[7],
    centavos: 900000,
  }).memoria;
  expect(baseDia(ajustada, datas[0])).toBe(1000000);
  expect(ajustada.total).toBe(440000);
  escala[0].convocacao.unidadeId = "sem-regra";
  const bloqueada = (await carregar(tx, recesso, orgaoId, bases)).linhas[0];
  expect(bloqueada.memoria.total).toBeNull();
  expect(bloqueada.alerta).toMatch(/Regra financeira/);
});
