import { it, expect, vi } from "vitest";
import { validarAssinaturaDocumento } from "./validar-assinatura-documento.service";
import type { Session } from "next-auth";
const login = vi.hoisted(() => vi.fn());
vi.mock(
  "@/modules/auth/application/services/autenticar-usuario.service",
  () => ({ autenticarUsuarioPorCredenciais: login }),
);
it("assina usando a seccional da sessão do magistrado", async () => {
  const user = { id: "id", matricula: "JU123", seccionalId: "orgao" };
  login.mockResolvedValue(user);
  await validarAssinaturaDocumento({
    session: { user } as Session,
    senha: "teste",
  });
  expect(login).toHaveBeenCalledWith({
    matricula: "JU123",
    seccionalId: "orgao",
    senha: "teste",
  });
});
