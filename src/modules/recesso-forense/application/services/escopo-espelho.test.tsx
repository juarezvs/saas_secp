import { beforeEach, expect, it, vi } from "vitest";
import Page from "@/app/(app)/recesso-forense/[id]/espelho/page";
import { escopoEspelho, mesesDoEspelho } from "./escopo-espelho";

const db = vi.hoisted(() => ({
  servidor: { findUnique: vi.fn(), findMany: vi.fn() },
  recessoForense: { findUnique: vi.fn() },
  marcacao: { findMany: vi.fn().mockResolvedValue([]) },
  apuracaoDiaria: { findMany: vi.fn().mockResolvedValue([]) },
  homologacaoRecesso: { findMany: vi.fn().mockResolvedValue([]) },
}));
const sessao = vi.hoisted(() => vi.fn());
const espelhos = vi.hoisted(() => vi.fn().mockResolvedValue([]));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw Error("404");
  },
}));
vi.mock("@/shared/infrastructure/database/prisma", () => ({ prisma: db }));
vi.mock("@/modules/auth/application/services/permissao.service", () => ({
  exigirUmaDasPermissoesOuRedirecionar: sessao,
}));
vi.mock("@/modules/auth/application/services/escopo-orgao.service", () => ({
  obterEscopoOrgaoDaSessao: () => ({ global: true, orgaoIds: [] }),
}));
vi.mock("../../infrastructure/repositories/recesso-forense.repository", () => ({
  listarEspelhoRecessoPorServidor: espelhos,
}));
vi.mock("../../presentation/components/espelho-recesso-real", () => ({
  EspelhoRecessoReal: () => null,
}));
vi.mock("../../presentation/components/inspecionar-espelho", () => ({
  InspecionarEspelho: () => null,
}));

const eu = { id: "eu", ativo: true, orgaoId: "AM" };
const org = { global: true, orgaoIds: [] };
const acesso = (perfilAtivoCodigo: string) => ({
  permitido: true,
  usuarioId: "u",
  perfilAtivoCodigo,
  permissoes: ["recesso:gerenciar:global", "recesso:homologar:chefia"],
});

it("restringe a gestão da SEPAG à seccional autorizada e à permissão de gestão", () => {
  const p = {
    ...acesso("SEPAG"),
    seccionalId: "AM",
    permissoes: ["recesso:gerenciar:seccional"],
  };
  const am = { global: false, orgaoIds: ["AM"] };
  expect(escopoEspelho(p, am, eu, "AM")?.administrador).toBe(true);
  expect(escopoEspelho(p, am, eu, "RR")).toBeNull();
  expect(
    escopoEspelho(
      { ...p, permissoes: ["recesso:folha:seccional"] },
      am,
      eu,
      "AM",
    )?.administrador,
  ).toBeFalsy();
  expect(
    escopoEspelho(p, { global: false, orgaoIds: [] }, eu, "AM")?.administrador,
  ).toBeFalsy();
});
const dia = (data: string, chefiaId: string | null) => ({
  dataConvocacao: new Date(data),
  chefiaId,
  convocacao: { chefiaResponsavelId: "eu" },
});
const escala = [dia("2026-12-23", null), dia("2027-01-03", "outra")];
const abrir = (servidor?: string) =>
  Page({
    params: Promise.resolve({ id: "r" }),
    searchParams: Promise.resolve({ servidor }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  db.servidor.findUnique.mockResolvedValue(eu);
  db.recessoForense.findUnique.mockResolvedValue({
    id: "r",
    orgaoId: "AM",
    ano: 2026,
    dataInicio: new Date("2026-12-20"),
    dataFim: new Date("2027-01-06"),
  });
  db.servidor.findMany.mockResolvedValue([
    { id: "s", convocadosRecesso: escala },
  ]);
  sessao.mockResolvedValue(acesso("CHEFIA"));
});

it("servidor com outras permissões não acessa terceiros pela URL", async () => {
  sessao.mockResolvedValue(acesso("SERVIDOR"));
  await expect(abrir("s")).rejects.toThrow("404");
  expect(
    db.servidor.findMany.mock.calls[0][0].where.convocadosRecesso.some,
  ).toMatchObject({
    servidorId: "eu",
    recessoId: "r",
    status: { not: "CANCELADO" },
    convocacao: { status: "PUBLICADA" },
  });
  expect(espelhos).not.toHaveBeenCalled();
});
it("chefia da portaria vê dezembro, mas não janeiro com chefia específica", async () => {
  await abrir("s");
  const datas: Date[] = espelhos.mock.calls[0][2];
  expect(datas).toHaveLength(12);
  expect(datas.every((d) => d.getUTCMonth() === 11)).toBe(true);
  for (const tabela of [db.marcacao, db.apuracaoDiaria])
    expect(tabela.findMany.mock.calls[0][0].where.dataReferencia).toEqual({
      in: datas,
    });
  expect(
    db.homologacaoRecesso.findMany.mock.calls[0][0].where.mesReferencia,
  ).toEqual({ in: [12] });
});
it("restringe janeiro à sua chefia e recusa meses com chefias divergentes", () => {
  const e = escopoEspelho(acesso("CHEFIA"), org, eu, "AM")!;
  expect(
    mesesDoEspelho(e, "s", [...escala, dia("2026-12-24", "outra")]),
  ).toEqual([]);
  expect(mesesDoEspelho(e, "s", [dia("2027-01-04", "eu")])).toEqual([1]);
  expect(mesesDoEspelho(e, "eu", escala)).toEqual([12, 1]);
  expect(mesesDoEspelho(e, "eu", [])).toEqual([]);
});
it("administrador consulta os convocados da própria seccional, mesmo com permissão global", async () => {
  sessao.mockResolvedValue(acesso("ADMIN"));
  await abrir("s");
  expect(espelhos.mock.calls[0][2]).toHaveLength(18);
  expect(db.servidor.findMany.mock.calls[0][0].where.orgaoId).toBe("AM");
  expect(escopoEspelho(acesso("ADMIN"), org, eu, "RR")).toBeNull();
  expect(escopoEspelho(acesso("ADMIN"), org, null, "RR")).toBeNull();
});
