import { it, expect } from "vitest";
import { unidadesDaSessao } from "./escopo-juiz";
import { loginSchema } from "@/modules/auth/application/schemas/login.schema";
const gestores = ["am", "rr"].map((orgaoId) => ({
  unidadeId: "vara-" + orgaoId,
  unidade: { orgaoId },
  servidor: { matricula: "JU001" },
}));
it("mantém apenas unidades da seccional escolhida, mesmo com duas chefias", () => {
  expect(unidadesDaSessao(gestores, "rr")).toEqual(["vara-rr"]);
  expect(unidadesDaSessao(gestores, "am")).toEqual(["vara-am"]);
  expect(unidadesDaSessao(gestores)).toEqual([]);
});
it("valida seleção no servidor somente para matrícula JU", () => {
  const dados = { matricula: " ju01", senha: "exemplo" };
  expect(loginSchema.safeParse(dados).success).toBe(false);
  expect(loginSchema.safeParse({ ...dados, seccionalId: "am" }).success).toBe(
    false,
  );
  expect(
    loginSchema.safeParse({
      ...dados,
      seccionalId: "d5312345-6ea5-4cc7-9281-7519f3150993",
    }).success,
  ).toBe(true);
  expect(loginSchema.safeParse({ ...dados, matricula: "AM01" }).success).toBe(
    true,
  );
});
