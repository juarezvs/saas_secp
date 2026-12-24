// @vitest-environment jsdom
import { afterEach, it, expect, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { EspelhoRecessoReal } from "./espelho-recesso-real";
import { situacaoPeriodo } from "./fluxo-periodo";
import { permissoesRecesso } from "@/modules/auth/application/services/permissoes-recesso";
vi.mock("../../application/actions/recesso-forense.actions", () => ({
  escolherCompensacaoRecessoAction: vi.fn(),
  fecharRecessoServidorAction: vi.fn(),
}));
afterEach(cleanup);
const servidor = { id: "s", matricula: "AM01", usuario: { nome: "Ana" } };
const dia = (data: string, nome: string) => ({
  id: data,
  dataReferencia: new Date(data),
  status: "CONVOCADO",
  escolha: "FOLGA",
  minutosTrabalhados: 60,
  previsto: 90,
  real: 60,
  marcacoes: "",
  convocado: {
    id: data,
    status: "CONVOCADO",
    chefia: { id: nome, nomeFuncional: null, usuario: { nome } },
    convocacao: {
      numeroPortaria: "1",
      status: "PUBLICADA",
      chefiaResponsavel: null,
    },
  },
});
const dados = {
  servidor,
  recesso: {
    id: "r",
    ano: 2026,
    emConferencia: false,
    dataInicio: new Date("2026-12-20"),
    dataFim: new Date("2027-01-06"),
  },
  dias: [dia("2026-12-23", "Maria"), dia("2027-01-04", "José")],
  homologacoes: [],
};
it("cada envio identifica a chefia e leva somente o mês selecionado", () => {
  render(<EspelhoRecessoReal {...dados} />);
  for (const [mes, nome, numero] of [
    ["dezembro", "Maria", "12"],
    ["janeiro", "José", "1"],
  ]) {
    const botao = screen.getByRole("button", {
      name: "Enviar " + mes + " à chefia",
    });
    expect(botao.closest("section")?.textContent).toContain(nome);
    const form = new FormData(botao.closest("form")!);
    expect(form.getAll("mesReferencia")).toEqual([numero]);
  }
});
it("dezembro autorizado não impede nem envia janeiro", () => {
  render(
    <EspelhoRecessoReal
      {...dados}
      homologacoes={[
        {
          mesReferencia: 12,
          status: "ACEITO_SECAD",
          observacaoChefia: null,
          observacaoSecad: null,
        },
      ]}
    />,
  );
  expect(screen.queryByRole("button", { name: /Enviar dezembro/ })).toBeNull();
  expect(screen.getByText(/Autorizado pela SECAD · Disponível/)).toBeTruthy();
  expect(screen.getByRole("button", { name: /Enviar janeiro/ })).toBeTruthy();
});
it("não permite envio em conferência nem para o mês sem convocação", () => {
  render(
    <EspelhoRecessoReal
      {...dados}
      dias={dados.dias.slice(0, 1)}
      recesso={{ ...dados.recesso, emConferencia: true }}
    />,
  );
  expect(
    screen
      .getByRole("button", { name: /Enviar dezembro/ })
      .hasAttribute("disabled"),
  ).toBe(true);
  expect(screen.queryByRole("button", { name: /Enviar janeiro/ })).toBeNull();
});
it("indica o responsável por cada decisão e só libera a folha após a SECAD", () => {
  expect(situacaoPeriodo("PENDENTE")).toContain("homologação da chefia");
  expect(situacaoPeriodo("HOMOLOGADO")).toContain("autorização da SECAD");
  expect(situacaoPeriodo("DEVOLVIDO")).toContain("reenvie");
  expect(situacaoPeriodo("ACEITO_SECAD")).toContain("Disponível para a SEPAG");
});
it("a SEPAG antiga recebe apenas acesso à folha e mantém as permissões de outros módulos", () => {
  const permissoes = [
    "dashboard:visualizar:proprio",
    "recesso:gerenciar:seccional",
    "recesso:aceitar:seccional",
  ];
  expect(permissoesRecesso("SEPAG", permissoes)).toEqual([
    "dashboard:visualizar:proprio",
    "recesso:folha:seccional",
  ]);
  expect(permissoesRecesso("SECAD", permissoes)).toEqual(permissoes);
  expect(permissoesRecesso("SEPAG", [])).toEqual([]);
});

it("omite a seção da competência fora do escopo da chefia", () => {
  render(
    <EspelhoRecessoReal {...dados} somenteLeitura dias={dados.dias.slice(1)} />,
  );
  expect(screen.queryByText(/Dezembro de/)).toBeNull();
  expect(screen.getByText(/Janeiro de/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Enviar/ })).toBeNull();
});
