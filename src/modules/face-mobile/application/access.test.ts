import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ session: vi.fn(), current: vi.fn() }));
vi.mock("@/shared/infrastructure/database/prisma", () => ({ prisma: {} }));
vi.mock("@/shared/infrastructure/database/prisma-listagem", () => ({ prismaListagem: {} }));
vi.mock("@/modules/auth/application/services/permissao.service", () => ({ obterPermissoesDaSessao: mocks.session }));
vi.mock("@/modules/auth/infrastructure/repositories/usuario-auth.repository", () => ({ buscarUsuarioParaLoginPorMatricula: mocks.current }));
import { requireAdmin } from "./access";

describe("administrative Face/Mobile operations use current dynamic permissions", () => {
  const permission = "face-mobile:politicas:gerenciar";
  beforeEach(() => {
    mocks.session.mockReset(); mocks.current.mockReset();
    mocks.session.mockResolvedValue({ permitido: true, usuarioId: "operator", usuarioMatricula: "TEST", perfilAtivoId: "profile", permissoes: [permission], perfilAtivoEscopoGlobal: true });
  });
  it("denies a role removed after a cached session was loaded", async () => {
    mocks.current.mockResolvedValue({ perfis: [] });
    await expect(requireAdmin(permission, "org")).rejects.toThrow("ADMIN_SCOPE_DENIED");
    expect(mocks.current).toHaveBeenCalledWith("TEST", { ignorarCache: true });
  });
  it("denies a permission removed from the current profile", async () => {
    mocks.current.mockResolvedValue({ perfis: [{ id: "profile", permissoes: [], escopoGlobal: true }] });
    await expect(requireAdmin(permission, "org")).rejects.toThrow("ADMIN_SCOPE_DENIED");
  });
  it("does not reuse a stale global institutional scope", async () => {
    mocks.current.mockResolvedValue({ perfis: [{ id: "profile", permissoes: [permission], escopoGlobal: false, orgaos: [{ id: "other" }] }] });
    await expect(requireAdmin(permission, "org")).rejects.toThrow("ADMIN_SCOPE_DENIED");
  });
  it("allows the current authorized institution without matching fixed role names", async () => {
    mocks.current.mockResolvedValue({ perfis: [{ id: "profile", codigo: "CUSTOM_ROLE", permissoes: [permission], escopoGlobal: false, orgaos: [{ id: "org" }] }] });
    expect((await requireAdmin(permission, "org")).orgaoIds).toEqual(["org"]);
  });
});
