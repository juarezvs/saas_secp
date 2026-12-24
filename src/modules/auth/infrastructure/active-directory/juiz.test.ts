import { expect, it, vi } from "vitest";
const config = vi.hoisted(() => vi.fn());
vi.mock(
  "@/modules/integracoes/application/services/ldap-active-directory-config.service",
  () => ({ configuracaoAdExclusiva: config }),
);
import { autenticarAdDaSeccional } from "./active-directory-auth.service";
it("falha sem configuração específica ou se a origem não pertence à seccional", async () => {
  config
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ orgaoId: "outra", ativo: true });
  expect(await autenticarAdDaSeccional("JU123", "teste", "am")).toBe(false);
  expect(await autenticarAdDaSeccional("JU123", "teste", "am")).toBe(false);
  expect(config.mock.calls).toEqual([["am"], ["am"]]);
});
