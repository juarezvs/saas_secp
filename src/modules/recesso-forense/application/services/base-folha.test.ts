import { it, expect, vi } from "vitest";
import { preencherBasesFolha } from "./base-folha";
import { basesPrevisao } from "./previsao-recesso";
vi.mock("./previsao-recesso", () => ({
  basesPrevisao: vi.fn(async () => new Map()),
}));
it("consulta todas as datas de pecúnia da competência para identificar a vigência correta", async () => {
  const dias = ["2026-12-20", "2026-12-27", "2026-12-29", "2027-01-02"].map(
    (data, i) => ({
      data,
      escolha: i === 2 ? "FOLGA" : "PECUNIA",
      previsto: 360,
      trabalhado: 360,
      chefia: "C",
      portaria: "P" + i,
      status: "ACEITO_SECAD",
      fluxo: "ACEITO_SECAD",
    }),
  );
  await preencherBasesFolha("org", [
    {
      dias,
      id: "s",
      matricula: "AM1",
      base: null,
      cargo: "",
      nome: "",
      unidade: "",
    },
  ]);
  const grupos = vi.mocked(basesPrevisao).mock.calls[0][1];
  expect(grupos.get("s:2026-12")?.map((d) => d.dataConvocacao)).toEqual([
    new Date("2026-12-20"),
    new Date("2026-12-27"),
  ]);
  expect(grupos.get("s:2027-01")).toHaveLength(1);
});
