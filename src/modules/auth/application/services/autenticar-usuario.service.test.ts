import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  compararSenhaComHash: vi.fn(),
  registrarMagistrado: vi.fn(),
  autenticarAdDaSeccional: vi.fn(),
  autenticarNoActiveDirectory: vi.fn(),
  buscarUsuarioParaLoginPorMatricula: vi.fn(),
}));

vi.mock("./magistrado.service", () => ({
  registrarMagistrado: mocks.registrarMagistrado,
}));
vi.mock("./senha-hash.service", () => ({
  compararSenhaComHash: mocks.compararSenhaComHash,
}));

vi.mock(
  "../../infrastructure/active-directory/active-directory-auth.service",
  () => ({
    autenticarAdDaSeccional: mocks.autenticarAdDaSeccional,
    autenticarNoActiveDirectory: mocks.autenticarNoActiveDirectory,
  }),
);

vi.mock("../../infrastructure/repositories/usuario-auth.repository", () => ({
  buscarUsuarioParaLoginPorMatricula: mocks.buscarUsuarioParaLoginPorMatricula,
}));

import { autenticarUsuarioPorCredenciais } from "./autenticar-usuario.service";

function usuarioBase(overrides: Record<string, unknown> = {}) {
  return {
    id: "usuario-1",
    matricula: "AM123",
    nome: "Usuario",
    email: "usuario@example.test",
    tipo: "SERVIDOR",
    preferenciasAcessibilidade: {},
    senhaHash: null,
    orgaoId: "orgao-am",
    orgaoIdsAutenticacao: ["orgao-am"],
    perfis: [{ id: "perfil-1", codigo: "SERVIDOR", permissoes: [] }],
    perfilAtivo: { id: "perfil-1", codigo: "SERVIDOR", permissoes: [] },
    ...overrides,
  };
}

describe("autenticarUsuarioPorCredenciais", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.AUTH_LOCAL_PASSWORD_FIRST;
    mocks.autenticarNoActiveDirectory.mockResolvedValue(true);
    mocks.compararSenhaComHash.mockResolvedValue(false);
  });

  it("autentica usuario comum no AD do orgao principal", async () => {
    mocks.buscarUsuarioParaLoginPorMatricula.mockResolvedValue(usuarioBase());

    const usuario = await autenticarUsuarioPorCredenciais({
      matricula: "am123",
      senha: "senha",
    });

    expect(usuario?.matricula).toBe("AM123");
    expect(mocks.autenticarNoActiveDirectory).toHaveBeenCalledWith(
      "AM123",
      "senha",
      ["orgao-am"],
    );
  });

  it("autentica usuario comum nos ADs dos orgaos vinculados quando nao ha orgao principal", async () => {
    mocks.buscarUsuarioParaLoginPorMatricula.mockResolvedValue(
      usuarioBase({
        orgaoId: null,
        orgaoIdsAutenticacao: ["orgao-go"],
      }),
    );

    const usuario = await autenticarUsuarioPorCredenciais({
      matricula: "go123",
      senha: "senha",
    });

    expect(usuario?.matricula).toBe("AM123");
    expect(mocks.autenticarNoActiveDirectory).toHaveBeenCalledWith(
      "AM123",
      "senha",
      ["orgao-go"],
    );
  });

  it("recusa JU sem seccional antes de consultar qualquer diretório", async () => {
    expect(
      await autenticarUsuarioPorCredenciais({
        matricula: " ju123 ",
        senha: "teste",
      }),
    ).toBeNull();
    expect(mocks.autenticarAdDaSeccional).not.toHaveBeenCalled();
    expect(mocks.autenticarNoActiveDirectory).not.toHaveBeenCalled();
  });
  it("não tenta senha local nem outro AD quando o AD escolhido recusa", async () => {
    mocks.autenticarAdDaSeccional.mockResolvedValue(false);
    mocks.compararSenhaComHash.mockResolvedValue(true);
    expect(
      await autenticarUsuarioPorCredenciais({
        matricula: "JU123",
        senha: "teste",
        seccionalId: "df",
      }),
    ).toBeNull();
    expect(mocks.autenticarAdDaSeccional).toHaveBeenCalledExactlyOnceWith(
      "JU123",
      "teste",
      "df",
    );
    expect(mocks.autenticarNoActiveDirectory).not.toHaveBeenCalled();
    expect(mocks.compararSenhaComHash).not.toHaveBeenCalled();
    expect(mocks.registrarMagistrado).not.toHaveBeenCalled();
  });
  it("carrega o juiz ativo exclusivamente na seccional autenticada", async () => {
    mocks.autenticarAdDaSeccional.mockResolvedValue(true);
    mocks.registrarMagistrado.mockResolvedValue("id");
    mocks.buscarUsuarioParaLoginPorMatricula.mockResolvedValue(
      usuarioBase({ matricula: "JU123" }),
    );
    expect(
      await autenticarUsuarioPorCredenciais({
        matricula: " ju123 ",
        senha: "teste",
        seccionalId: "am",
      }),
    ).toMatchObject({ matricula: "JU123", seccionalId: "am" });
    expect(mocks.buscarUsuarioParaLoginPorMatricula).toHaveBeenCalledWith(
      "JU123",
      { seccionalId: "am" },
    );
  });
  it("recusa magistrado inativo mesmo com AD válido", async () => {
    mocks.autenticarAdDaSeccional.mockResolvedValue(true);
    mocks.registrarMagistrado.mockResolvedValue(null);
    expect(
      await autenticarUsuarioPorCredenciais({
        matricula: "JU123",
        senha: "teste",
        seccionalId: "am",
      }),
    ).toBeNull();
  });
  it("mantém a autenticação local de matrícula comum mesmo com seccional enviada", async () => {
    mocks.buscarUsuarioParaLoginPorMatricula.mockResolvedValue(
      usuarioBase({ senhaHash: "hash" }),
    );
    mocks.compararSenhaComHash.mockResolvedValue(true);
    const resultado = await autenticarUsuarioPorCredenciais({
      matricula: "AM123",
      senha: "teste",
      seccionalId: "df",
    });
    expect(resultado?.matricula).toBe("AM123");
    expect(resultado?.seccionalId).toBeUndefined();
    expect(mocks.autenticarAdDaSeccional).not.toHaveBeenCalled();
  });
});
