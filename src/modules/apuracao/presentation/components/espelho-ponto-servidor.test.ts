import { describe, expect, it } from "vitest";
import { selecionarServidorDoEspelho } from "./espelho-ponto-servidor";

const proprio = { id: "A", matricula: "AM200401" };
const outro = { id: "B", matricula: "AM200421" };
const params = { servidoresPermitidos: [proprio, outro], servidorProprio: proprio, perfilProprioAtivo: false, perfilChefiaAtivo: false };
describe("servidor alvo do espelho e da sincronização", () => {
  it("no perfil Servidor usa somente a pessoa logada, mesmo com outro ID na URL", () => {
    expect(selecionarServidorDoEspelho({ ...params, perfilProprioAtivo: true, servidorId: "B" })).toBe(proprio);
  });
  it.each([false, true])("em outro perfil usa o selecionado, inclusive chefia=%s", perfilChefiaAtivo => {
    expect(selecionarServidorDoEspelho({ ...params, perfilChefiaAtivo, servidorId: "B" })).toBe(outro);
  });
  it("não inicia carga coletiva quando não há seleção válida", () => {
    expect(selecionarServidorDoEspelho(params)).toBeNull();
    expect(selecionarServidorDoEspelho({ ...params, servidorId: "fora-do-escopo" })).toBeNull();
  });
});
