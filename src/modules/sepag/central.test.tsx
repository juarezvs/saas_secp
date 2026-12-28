// @vitest-environment jsdom
import { it, vi, expect, afterEach } from "vitest";
import { render, fireEvent, screen, cleanup } from "@testing-library/react";
import { Central } from "./central";
import { permissao, type Linha } from "./dominio";
import { folhaServidor } from "@/modules/recesso-forense/application/services/folha-recesso";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("./acoes", () => ({ executarSepag: vi.fn() }));
afterEach(cleanup);
function linha(competencia: string): Linha {
  const p = folhaServidor(
    {
      id: "1",
      matricula: "AMTESTE",
      nome: "João",
      cargo: "Teste",
      unidade: "UN",
      dias: [
        {
          data: competencia + "-02",
          chefia: "Chefe",
          portaria: "234",
          escolha: "PECUNIA",
          previsto: 60,
          trabalhado: 60,
          fluxo: "ACEITO_SECAD",
          status: "ACEITO_SECAD",
        },
      ],
      base: {
        competencia,
        centavos: 1000000,
        descricao: "Base de teste",
        rubricas: [],
      },
    },
    100,
    false,
  );
  return {
    id: "1:" + competencia,
    memoria: {
      ...p,
      competencia,
      percentual: 100,
      aceite: "SECAD",
      homologacao: "Chefia",
      norma: "",
      revisao: "",
    },
    estado: "AGUARDANDO",
    versao: 0,
    resumo: "",
    alerta: "",
    lote: null,
    folha: null,
    historico: [],
  };
}
it("habilita a barra por permissão e competência e abre a memória", () => {
  render(
    <Central
      linhas={[linha("2025-12"), linha("2026-01")]}
      recesso="r"
      permissoes={[permissao("conferir")]}
    />,
  );
  const botao = screen.getByRole("button", {
    name: "Conferir",
  }) as HTMLButtonElement;
  expect(botao.disabled).toBe(true);
  expect(screen.queryByText("Confirmar lote")).toBeNull();
  fireEvent.click(screen.getByLabelText("Selecionar João 2025-12"));
  expect(botao.disabled).toBe(false);
  fireEvent.click(screen.getByLabelText("Selecionar João 2026-01"));
  expect(botao.disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("Competência"), {
    target: { value: "2026-01" },
  });
  fireEvent.click(screen.getByText("João"));
  expect(screen.getByText("Base de teste")).toBeTruthy();
  expect(screen.getByText("Histórico da SEPAG")).toBeTruthy();
});
it("mostra a tarja e a memória provisória sem expor operações nem totais", () => {
  render(
    <Central
      previa
      recesso="r"
      linhas={[linha("2026-12")]}
      permissoes={["conferir", "confirmar", "conciliar", "exportar"].map(
        (a) => "sepag:" + a + ":seccional",
      )}
    />,
  );
  expect(screen.getByRole("note").textContent).toContain("PRÉVIA");
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(
    screen.queryByText(
      /Confirmar lote|Conferir|Exportar|Conciliar SARH|Registrar pendência|Conciliado/,
    ),
  ).toBeNull();
  expect(screen.getByText("Horas previstas")).toBeTruthy();
  fireEvent.click(screen.getByText("João"));
  expect(screen.getByText(/Valores diários provisórios/)).toBeTruthy();
  expect(screen.queryByText(/^Total ·/)).toBeNull();
  expect(screen.queryByText("Histórico da SEPAG")).toBeNull();
});
