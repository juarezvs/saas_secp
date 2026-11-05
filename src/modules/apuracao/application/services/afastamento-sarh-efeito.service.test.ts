import { describe, expect, it } from "vitest";
import { afastamentoSarhDeveImpactarApuracao } from "./afastamento-sarh-efeito.service";

describe("efeito de afastamentos no espelho e no banco de horas", () => {
  it("considera a concessão compensatória válida", () => {
    expect(afastamentoSarhDeveImpactarApuracao({ ativo: true, categoria: "AUSENCIA_FOLGA", origemTabela: "RH_LICENCA/RH_PERIODO_LICENCA", tipoDescricao: "CONCESSAO COMPENSATORIA" })).toBe(true);
  });
  it.each(["ADIADA", "INTERROMPIDA", "SUSPENSA", "INDISPONIBILIZADA", "CANCELADA", "ANTECIPADA"])("não abona férias %s", (tipoDescricao) => {
    expect(afastamentoSarhDeveImpactarApuracao({ ativo: true, categoria: "FERIAS", origemTabela: "RH_FERIAS/RH_PERIODO_FERIAS", tipoDescricao })).toBe(false);
  });
  it.each(["MARCADA", "GOZADA"])("considera férias %s e preserva a inativação explícita", (tipoDescricao) => {
    const ferias = { categoria: "FERIAS", origemTabela: "RH_FERIAS/RH_PERIODO_FERIAS", tipoDescricao };
    expect(afastamentoSarhDeveImpactarApuracao({ ...ferias, ativo: true })).toBe(true);
    expect(afastamentoSarhDeveImpactarApuracao({ ...ferias, ativo: false })).toBe(false);
  });
});
