// @vitest-environment jsdom
import { it, vi, expect, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  within,
} from "@testing-library/react";
import { JanelaRecesso } from "./janela-recesso";
import {
  ConvocacoesRecessoPanel,
  type ConvocacoesRecessoPanelProps,
} from "./convocacoes-recesso-panel";
import { GradeRecessos } from "./grade-recessos";
import { PainelRecesso } from "./painel-recesso";
import { ConvocadoRecessoForm } from "./convocado-recesso-form";
import { ConvocacaoRecessoForm } from "./convocacao-recesso-form";
import { InspecionarEspelho } from "./inspecionar-espelho";
const acesso = {
  convocar: true,
  espelho: true,
  homologar: true,
  folha: true,
  acompanhar: true,
};
const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(window.location.search),
  usePathname: () => "/recesso-forense/r/folha",
}));
vi.mock("../../application/actions/recesso-forense.actions", () => ({
  criarConvocacaoRecessoAction: vi.fn(),
  atualizarConvocacaoRecessoAction: vi.fn(),
  convocarServidorRecessoEmLoteAction: vi.fn(),
  removerVinculoRecessoAction: vi.fn(),
  alterarChefiaRecessoAction: vi.fn(),
  excluirRecessoForenseAction: vi.fn(),
}));
vi.mock("@/components/ui", () => ({
  SearchableSelect: ({
    id,
    value,
    options,
    onValueChange,
  }: {
    id: string;
    value: string;
    options: { label: string; value: string }[];
    onValueChange: (value: string) => void;
  }) => (
    <select
      aria-label={id}
      value={value}
      onChange={(e) => onValueChange(e.target.value)}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  ),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const acao = async () => ({ sucesso: false, mensagem: null });
const r = {
  id: "r",
  ano: 2026,
  orgao: "SJAM",
  portarias: "123",
  inicio: "20/12/2026",
  fim: "06/01/2027",
  status: "ABERTO",
  obs: "Convocação",
  excluir: false,
};
it("exige seleção única e portaria antes de convocar", () => {
  render(
    <GradeRecessos
      registros={[r, { ...r, id: "s", ano: 2025, portarias: "" }]}
      gestor
      convocar
      folha
      homologar
      somenteFolha={false}
      acompanhar
      statusInicial=""
      buscaInicial=""
    />,
  );
  const botao = screen.getByRole("button", { name: "Servidores" });
  expect(botao.hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByLabelText("Selecionar recesso 2025"));
  expect(botao.hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByLabelText("Selecionar recesso 2026"));
  expect(botao.hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByLabelText("Selecionar recesso 2025"));
  fireEvent.click(botao);
  expect(push).toHaveBeenCalledWith(
    "/cadastros/recessos-forenses?servidores=r",
  );
  fireEvent.change(screen.getByLabelText("Pesquisar neste cadastro"), {
    target: { value: "123" },
  });
  expect(screen.queryByText("2025")).toBeNull();
});
it("oferece as etapas e a conferência de folgas e orienta o cadastro da primeira portaria", () => {
  render(
    <PainelRecesso
      id="r"
      anos={[{ id: "r", ano: 2026, sigla: "SJAM", acesso }]}
      gestor
      convocar
      espelho
      homologar
      folha
      acompanhar
      portarias={0}
      servidores={0}
      pendentes={0}
      concluido={false}
      conferencia
      status="ABERTO"
    />,
  );
  const abas = screen.getByRole("navigation").querySelectorAll("a");
  expect(abas).toHaveLength(5);
  expect(abas[4].textContent).toContain("Conferência de folgas");
  expect(abas[0].textContent).toContain("Portarias e convocações");
  expect(abas[1].textContent).toContain("Espelho e envio");
  expect(abas[2].textContent).toContain("A chefia homologa. A SECAD autoriza.");
  expect(abas[3].getAttribute("aria-current")).toBe("page");
  expect(abas[3].textContent).toContain("SEPAG");
  expect(screen.getByText("Ver convocações").getAttribute("href")).toContain(
    "#portaria",
  );
});
it("salva o vínculo de retificação no formato do cadastro de origem", () => {
  const { container } = render(
    <ConvocacaoRecessoForm
      anteriores={["123/2026"]}
      recessoId="r"
      unidades={[]}
      servidores={[]}
      action={acao}
    />,
  );
  fireEvent.change(screen.getByLabelText(/Natureza da portaria/), {
    target: { value: "retificadora" },
  });
  fireEvent.change(screen.getByLabelText(/Retifica qual portaria/), {
    target: { value: "123/2026" },
  });
  fireEvent.change(screen.getByLabelText(/Ementa/), {
    target: { value: "Ajuste" },
  });
  expect(new FormData(container.querySelector("form")!).get("descricao")).toBe(
    "[RETIFICADORA de 123/2026] Ajuste",
  );
});
it("exibe 18 datas e grava o limite por dia junto com a modalidade", () => {
  const { container } = render(
    <ConvocadoRecessoForm
      recessoId="r"
      numero="123"
      convocacaoId="p"
      anoRecesso={2026}
      dataInicio="2026-12-20"
      dataFim="2027-01-06"
      servidores={[{ id: "s", matricula: "000", usuario: { nome: "Ana" } }]}
      chefias={[]}
      limite={360}
      chefiaPadrao={null}
      action={acao}
    />,
  );
  fireEvent.focus(screen.getByRole("searchbox"));
  fireEvent.click(screen.getByText("Ana"));
  expect(screen.getAllByRole("button", { name: /Convocar em/ })).toHaveLength(
    18,
  );
  fireEvent.click(screen.getByLabelText("Convocar em 06/01/2027"));
  fireEvent.click(screen.getByLabelText("Alternar opção de 06/01/2027"));
  fireEvent.change(screen.getByLabelText("Limite de 06/01/2027"), {
    target: { value: "08:00" },
  });
  const dados = new FormData(container.querySelector("form")!);
  expect(JSON.parse(String(dados.get("diasConvocados")))).toEqual([
    { dataConvocacao: "2027-01-06", minutosPrevistos: 480, escolha: "FOLGA" },
  ]);
});
it("mantém a etapa ao trocar de ano e respeita o acesso de chefia externa", () => {
  render(
    <PainelRecesso
      id="r"
      anos={[
        { id: "r", ano: 2026, sigla: "SJAM", acesso },
        { id: "a", ano: 2025, sigla: "SJAM", acesso },
        {
          id: "b",
          ano: 2025,
          sigla: "SJAC",
          acesso: { ...acesso, convocar: false, espelho: false, folha: false },
        },
      ]}
      gestor
      convocar
      espelho
      homologar
      folha
      acompanhar
      portarias={1}
      servidores={2}
      pendentes={0}
      concluido={false}
      conferencia
      status="ABERTO"
    />,
  );
  const seletor = screen.getByLabelText("ano-recesso");
  fireEvent.change(seletor, { target: { value: "a" } });
  expect(push).toHaveBeenCalledWith("/recesso-forense/a/folha");
  fireEvent.change(seletor, { target: { value: "b" } });
  expect(push).toHaveBeenLastCalledWith("/recesso-forense/b/homologacao");
});
it("abre o espelho do convocado selecionado no mesmo recesso", () => {
  render(
    <InspecionarEspelho
      id="r"
      atual="a"
      opcoes={[
        { label: "Ana", value: "a" },
        { label: "Bia", value: "b" },
      ]}
    />,
  );
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "b" } });
  expect(push).toHaveBeenCalledWith("/recesso-forense/r/espelho?servidor=b");
});

it("abre servidores em tela cheia e preserva os campos ao restaurar e expandir", () => {
  render(
    <JanelaRecesso titulo="Servidores convocados" iniciarEmTelaCheia>
      <input aria-label="Servidor" />
    </JanelaRecesso>,
  );
  const janela = screen.getByRole("dialog", { name: "Servidores convocados" });
  expect(janela.classList.contains("h-dvh")).toBe(true);
  fireEvent.change(screen.getByLabelText("Servidor"), {
    target: { value: "Ana" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Restaurar tamanho da janela" }),
  );
  expect(janela.classList.contains("max-w-6xl")).toBe(true);
  fireEvent.click(
    screen.getByRole("button", { name: "Expandir para tela cheia" }),
  );
  expect(janela.classList.contains("h-dvh")).toBe(true);
  expect(screen.getByDisplayValue("Ana")).toBeTruthy();
});
it("mantém a janela de portarias no tamanho normal", () => {
  render(
    <JanelaRecesso titulo="Portarias do recesso">Portarias</JanelaRecesso>,
  );
  expect(screen.getByRole("dialog").classList.contains("max-w-6xl")).toBe(true);
  expect(
    screen.queryByRole("button", { name: /tela cheia|Restaurar tamanho/ }),
  ).toBeNull();
});

const painel = () => (
  <ConvocacoesRecessoPanel
    recesso={{
      id: "r",
      ano: 2026,
      emConferencia: false,
      dataInicio: new Date("2026-12-20"),
      dataFim: new Date("2027-01-06"),
      convocacoes: [
        {
          id: "p",
          limiteDiarioMinutos: 360,
          chefiaResponsavelId: null,
          unidadeId: null,
          numeroPortaria: "123",
          descricao: null,
          dataPortaria: null,
          status: "PUBLICADA",
          unidade: null,
          chefiaResponsavel: null,
          convocados: ["José da Silva", "Ana Souza"].map((nome, i) => ({
            id: "d" + i,
            atualizadoEm: new Date("2026-12-20"),
            minutosTrabalhados: 0,
            carga: { previsto: 360, real: 0, valido: 0, excesso: 0 },
            minutosPrevistos: 360,
            chefiaId: null,
            dataConvocacao: new Date("2026-12-21"),
            escolha: "PECUNIA",
            status: "CONVOCADO",
            servidor: {
              id: "s" + i,
              matricula: "AM00" + i,
              usuario: { nome },
              lotacoes: [
                { unidade: { id: "u" + i, sigla: i ? "OUTRA" : "SETOR" } },
              ],
            },
          })),
        },
      ],
    }}
    servidores={[
      { id: "s0", matricula: "AM000", usuario: { nome: "José da Silva" } },
    ]}
    caminhos={{ u0: "SETOR Seção de compras DIREÇÃO DIR" }}
    chefias={[]}
    unidades={[]}
    podeEditarPortaria
    podeGerenciarConvocados
  />
);
it("filtra convocados por nome sem acentos ou matrícula e mantém os ícones das ações", () => {
  render(painel());
  const busca = screen.getByRole("searchbox", {
    name: "Pesquisar servidor convocado",
  });
  fireEvent.change(busca, { target: { value: "jose silva" } });
  expect(screen.queryByText("Ana Souza")).toBeNull();
  expect(screen.getByText("José da Silva")).toBeTruthy();
  for (const acao of ["Alterar", "Alterar chefia", "Desconvocar", "Espelho"]) {
    expect(screen.getByText(acao).querySelector("svg")).toBeTruthy();
  }
  const acoes = within(
    screen.getByRole("group", { name: "Ações de José da Silva" }),
  );
  expect(acoes.getAllByRole("link").map((a) => a.textContent?.trim())).toEqual([
    "Alterar",
    "Alterar chefia",
    "Espelho",
  ]);
  fireEvent.click(acoes.getByText("Desconvocar"));
  expect(acoes.getByRole("checkbox").hasAttribute("required")).toBe(true);
  fireEvent.click(acoes.getByText("Desconvocar"));
  fireEvent.change(busca, { target: { value: "am001" } });
  expect(screen.getByText("Ana Souza")).toBeTruthy();
  expect(screen.queryByText("José da Silva")).toBeNull();
  fireEvent.change(busca, { target: { value: "xyz" } });
  expect(screen.getByText(/Nenhum convocado encontrado/)).toBeTruthy();
  fireEvent.change(busca, { target: { value: "" } });
  expect(screen.getAllByText("Alterar")).toHaveLength(2);
});
it("abre a edição de portaria e a convocação sem solicitar outra página", () => {
  window.history.replaceState(null, "", "/recesso-forense/r/convocacoes");
  const { rerender, container } = render(painel());
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByText("Editar portaria")).toBeNull();
  fireEvent.click(screen.getByText("Mostrar Portaria"));
  expect(
    screen.getByRole("table", { name: "Portarias do recesso" }),
  ).toBeTruthy();
  fireEvent.click(screen.getByText("Nova portaria"));
  expect(screen.getByText("Cadastrar nova portaria")).toBeTruthy();
  fireEvent.click(screen.getByText("Cancelar"));
  fireEvent.click(screen.getByText("Editar portaria"));
  expect(
    document.querySelector<HTMLInputElement>("#numeroPortaria")?.value,
  ).toBe("123");
  fireEvent.click(screen.getByText("Cancelar"));
  fireEvent.click(screen.getByRole("dialog").querySelector("a")!);
  expect(location.search).toBe("?portaria=p");
  rerender(painel());
  expect(container.querySelector("#nova-convocacao")).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();
  window.history.replaceState(null, "", "/");
});

it("abre a edição do servidor diretamente sem abrir portarias e permite cancelar", () => {
  window.history.replaceState(
    null,
    "",
    "/recesso-forense/r/convocacoes?convocacao=p&servidor=s0#convocado-form-p",
  );
  const { rerender } = render(painel());
  expect(screen.queryByRole("dialog")).toBeNull();
  const cancelar = screen.getByText("Cancelar edição");
  expect(cancelar.querySelector("svg")).toBeTruthy();
  expect(cancelar.className).not.toContain("bg-blue-900");
  fireEvent.click(cancelar);
  rerender(painel());
  expect(screen.queryByText("Modo edição ativo")).toBeNull();
  window.history.replaceState(null, "", "/");
});

function variasPortarias(gerenciar = true) {
  const props = painel().props as ConvocacoesRecessoPanelProps;
  const original = props.recesso.convocacoes[0];
  const dia = original.convocados[0];
  const segunda = {
    ...original,
    id: "q",
    numeroPortaria: "456",
    convocados: [
      {
        ...dia,
        id: "jan",
        dataConvocacao: new Date("2027-01-02"),
        escolha: "FOLGA",
      },
    ],
  };
  const cancelada = {
    ...segunda,
    id: "x",
    numeroPortaria: "789",
    status: "CANCELADA",
  };
  const cancelado = {
    ...dia,
    id: "removido",
    dataConvocacao: new Date("2027-01-03"),
    status: "CANCELADO",
  };
  return (
    <ConvocacoesRecessoPanel
      {...props}
      podeGerenciarConvocados={gerenciar}
      recesso={{
        ...props.recesso,
        convocacoes: [
          segunda,
          cancelada,
          { ...original, convocados: [...original.convocados, cancelado] },
        ],
      }}
    />
  );
}

it("abre o link antigo no consolidado e limita a edição aos dias da portaria selecionada", () => {
  window.history.replaceState(
    null,
    "",
    "/recesso-forense/r/convocacoes?convocacao=p&servidor=s0#convocado-form-p",
  );
  const { rerender, container } = render(variasPortarias());
  const escala = () =>
    within(screen.getByRole("region", { name: "Convocações por portaria" }));
  expect(
    escala()
      .getAllByRole("listitem")
      .map((el) => el.textContent),
  ).toEqual([
    expect.stringContaining("21/12/2026"),
    expect.stringContaining("02/01/2027"),
  ]);
  expect(escala().getByText(/12:00 previstas/)).toBeTruthy();
  expect(screen.queryByText("Modo edição ativo")).toBeNull();
  const abas = () => within(escala().getByRole("navigation"));
  fireEvent.click(abas().getByText("Portaria 456"));
  rerender(variasPortarias());
  expect(escala().getAllByRole("listitem")).toHaveLength(1);
  expect(escala().getByText("02/01/2027")).toBeTruthy();
  const form = container.querySelector(
    "form:has(input[name=versaoDias])",
  ) as HTMLFormElement;
  const dados = new FormData(form);
  expect(dados.get("convocacaoId")).toBe("q");
  expect(JSON.parse(String(dados.get("diasConvocados")))).toEqual([
    { dataConvocacao: "2027-01-02", escolha: "FOLGA", minutosPrevistos: 360 },
  ]);
  fireEvent.click(abas().getByText(/Todas as portarias/));
  rerender(variasPortarias());
  expect(escala().getAllByRole("listitem")).toHaveLength(2);
  window.history.replaceState(null, "", "/");
});

it("combina data e busca sem cortar a escala e respeita a consulta sem edição", () => {
  window.history.replaceState(null, "", "/recesso-forense/r/convocacoes");
  const { rerender } = render(variasPortarias(false));
  const data = screen.getByLabelText("Data da convocação");
  fireEvent.change(data, { target: { value: "2027-01-03" } });
  expect(screen.getByText(/Nenhum convocado encontrado/)).toBeTruthy();
  fireEvent.change(data, { target: { value: "2027-01-02" } });
  expect(screen.queryByText("Ana Souza")).toBeNull();
  expect(screen.getByText("José da Silva")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Pesquisar servidor convocado"), {
    target: { value: "ana" },
  });
  expect(screen.getByText(/Nenhum convocado encontrado/)).toBeTruthy();
  fireEvent.click(screen.getByText("Limpar filtros"));
  expect(screen.getByText("Ana Souza")).toBeTruthy();
  fireEvent.click(screen.getByText("456"));
  rerender(variasPortarias(false));
  expect(
    screen.getByRole("region", { name: "Convocações por portaria" })
      .textContent,
  ).toContain("02/01/2027");
  expect(screen.queryByText("Modo edição ativo")).toBeNull();
  window.history.replaceState(null, "", "/");
});

it("encontra subordinados pela unidade superior e limita o lote aos filtrados", () => {
  window.history.replaceState(null, "", "/recesso-forense/r/convocacoes");
  render(painel());
  fireEvent.change(screen.getByLabelText("Pesquisar servidor convocado"), {
    target: { value: "direcao" },
  });
  expect(screen.queryByText("Ana Souza")).toBeNull();
  fireEvent.click(
    screen.getByLabelText("Selecionar todos os servidores filtrados"),
  );
  const seletor = screen.getByLabelText(/Competência/) as HTMLSelectElement;
  expect(new FormData(seletor.form!).getAll("servidorId")).toEqual(["s0"]);
  fireEvent.change(seletor, { target: { value: "1" } });
  expect(new FormData(seletor.form!).getAll("servidorId")).toEqual([]);
  fireEvent.change(seletor, { target: { value: "ambas" } });
  expect(new FormData(seletor.form!).getAll("servidorId")).toEqual(["s0"]);
});
it("volta da edição da chefia para a linha correspondente", () => {
  window.history.replaceState(
    null,
    "",
    "/recesso-forense/r/convocacoes?chefia=s1#chefia-ponto",
  );
  render(painel());
  fireEvent.click(screen.getByText("Ir pra o servidor"));
  expect(location.hash).toBe("#servidor-s1");
  expect(document.getElementById("servidor-s1")?.textContent).toContain(
    "Ana Souza",
  );
});
