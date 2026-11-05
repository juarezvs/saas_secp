import { beforeEach, describe, expect, it, vi } from "vitest";
import { SarhOracleClient } from "./sarh-oracle-client";

const oracle = vi.hoisted(() => ({
  execute: vi.fn(),
  close: vi.fn(),
}));

vi.mock("oracledb", () => ({
  default: {
    OUT_FORMAT_OBJECT: 4002,
    getConnection: vi.fn(async () => oracle),
  },
}));

beforeEach(() => vi.clearAllMocks());

describe("consulta de afastamentos especiais SARH", () => {
  it("inclui a fonte de afastamentos especiais no mesmo escopo dos demais eventos", async () => {
    oracle.execute.mockResolvedValue({ rows: [] });
    const client = new SarhOracleClient({
      username: "teste", password: "teste", connectString: "teste",
      oracleHome: "", siglaLocalidade: "AM",
    });
    await client.buscarAfastamentos({ matricula: "am200401" });

    const [sql, binds] = oracle.execute.mock.calls[0];
    expect(sql).toContain("from sarh.rh_frequencia_especial e");
    expect(sql).toContain("sb.sigla = e.freq_func_sigla_secao_subsecao");
    expect(sql).toContain("sb.cod_funcionario = e.freq_func_cod_funcionario");
    expect(sql).toContain("where e.freq_tipo = '1'");
    expect(sql).toContain("'VIAGEM A SERVICO' as tipo_descricao");
    expect(sql).not.toContain("rh_afastamento_juiz");
    expect(binds).toEqual({ matricula: "AM200401", siglaLocalidade: "AM" });
    expect(oracle.close).toHaveBeenCalledOnce();
  });
});

describe("matrículas das substituições SARH", () => {
  it("filtra chefias e substituições por matrícula já na consulta Oracle", async () => {
    oracle.execute.mockResolvedValue({ rows: [] });
    const client = new SarhOracleClient({ username: "teste", password: "teste", connectString: "teste", oracleHome: "", siglaLocalidade: "AM" });
    await client.buscarChefias({ matricula: "am200401" });
    await client.buscarSubstituicoes({ matricula: "am200401" });
    for (const [sql, binds] of oracle.execute.mock.calls) {
      expect(sql).toContain(":matricula");
      expect(binds.matricula).toBe("AM200401");
    }
    expect(oracle.execute.mock.calls[1][0]).toContain('ltrim(substr("substitutoMatricula", 3)');
  });
  it("preserva matrículas de sete dígitos na seleção e nas junções", async () => {
    oracle.execute.mockResolvedValue({ rows: [{ id: "substituicao", tipo: "AUTOMATICA", titularMatricula: "AM200401", substitutoMatricula: "AM8500006" }] });
    const client = new SarhOracleClient({ username: "teste", password: "teste", connectString: "teste", oracleHome: "", siglaLocalidade: "AM" });
    const itens = await client.buscarSubstituicoes();
    const [sql] = oracle.execute.mock.calls[0];
    for (const coluna of ["sbau.sbau_func_cod_func_exerc", "sufu.sufu_cod_funcionario", "sufu.sufu_cod_func_substituto"]) {
      expect(sql).toContain(`lpad(to_char(${coluna}), greatest(6, length(to_char(${coluna}))), '0')`);
      expect(sql).not.toContain(`lpad(${coluna}, 6, '0')`);
    }
    expect(itens[0].substitutoMatricula).toBe("AM8500006");
  });
});
