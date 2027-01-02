// @vitest-environment jsdom
import { it, vi, expect, afterEach } from "vitest";
import { render, fireEvent, screen, cleanup } from "@testing-library/react";
import { Central } from "./central";
import { permissao, type Linha } from "./dominio";
import { folhaServidor } from "@/modules/recesso-forense/application/services/folha-recesso";
vi.mock("@/modules/recesso-forense/application/actions/folgas.actions", () => ({
  devolverPeriodoSepag: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("./acoes", () => ({
  executarSepag: vi.fn(),
  folhasRecesso: vi.fn(),
  exportarFolha: vi.fn(),
}));
vi.mock("./ajustar-base", () => ({ salvarBase: vi.fn() }));
afterEach(cleanup);
vi.mock("./buscar-rubricas", () => ({ buscarRubricas: vi.fn(async () => []) }));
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
        rubricas: [
          { codigo: 1, descricao: "Vencimento", centavos: 800000 },
          { codigo: 2, descricao: "Gratificação", centavos: 200000 },
        ],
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
  fireEvent.click(screen.getByText("02/01/2026"));
  expect(screen.queryByText("Salvar ajuste")).toBeNull();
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
  expect(screen.getByText("Exportação de Teste · 12/2026")).toBeTruthy();
  expect(screen.queryByText(/Exportação para Folha/)).toBeNull();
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
it("navega entre competências e recalcula o dia ao excluir uma parcela", async () => {
  const { salvarBase } = await import("./ajustar-base");
  vi.mocked(salvarBase).mockResolvedValue({ erro: "Versão alterada" });
  render(
    <Central
      linhas={[linha("2025-12"), linha("2026-01")]}
      recesso="r"
      permissoes={[permissao("ajustar-base")]}
    />,
  );
  fireEvent.click(screen.getAllByText("João")[0]);
  fireEvent.click(screen.getByText("02/12/2025"));
  const modal = screen.getByRole("dialog");
  fireEvent.click(screen.getByLabelText("Próximo dia"));
  expect(screen.getByRole("dialog")).toBe(modal);
  expect(screen.getByRole("dialog").textContent).toContain("02/01/2026");
  fireEvent.click(screen.getByLabelText("Dia anterior"));
  fireEvent.click(screen.getByLabelText("Excluir rubrica 2"));
  expect(screen.getByRole("dialog").textContent).toContain(
    "÷ 60 = R$\u00a080,00",
  );
  fireEvent.change(screen.getByLabelText(/Motivo do ajuste/), {
    target: { value: "Conferência" },
  });
  fireEvent.click(screen.getByText("Salvar ajuste"));
  await screen.findByText("Versão alterada");
  expect(salvarBase).toHaveBeenCalledWith(
    expect.objectContaining({
      competencia: "2025-12",
      mudanca: {
        tipo: "rubricas",
        data: "2025-12-02",
        valores: [800000, null],
      },
    }),
  );
});
it("mostra o mesmo limite, crédito em dobro e corte diário do acompanhamento", () => {
  const l = linha("2026-12");
  const dias = Array.from({ length: 9 }, (_, i) => ({
    ...l.memoria.dias[0],
    data: "2026-12-" + (20 + i),
    previsto: 360,
    trabalhado: 360,
  }));
  l.memoria = {
    ...l.memoria,
    ...folhaServidor({ ...l.memoria, dias }, 100, false),
  };
  l.ponto = { "2026-12-28": 385 };
  render(<Central recesso="r" linhas={[l]} permissoes={[]} />);
  expect(screen.getByText("Limite em pecúnia de 44h")).toBeTruthy();
  expect(screen.getByText("Limitada a 44h")).toBeTruthy();
  expect(screen.getByText("3 dia(s) · 02:00")).toBeTruthy();
  fireEvent.click(screen.getByText("João"));
  expect(screen.getByText("Computadas").nextElementSibling?.textContent).toBe(
    "44:00",
  );
  expect(screen.getByText("Trabalhadas").nextElementSibling?.textContent).toBe(
    "54:25",
  );
  expect(screen.getByText("08:00 convertido em folga")).toBeTruthy();
  expect(screen.getByText("12:00 convertido em folga")).toBeTruthy();
  expect(screen.getByText(/00:25 acima dos limites diários/)).toBeTruthy();
});
it("permite consultar uma competência de folga sem incluí-la na folha", () => {
  const l = linha("2026-12");
  const dias = [{ ...l.memoria.dias[0], escolha: "FOLGA" }];
  l.memoria = {
    ...l.memoria,
    ...folhaServidor({ ...l.memoria, dias, base: null }, 100, false),
  };
  render(
    <Central recesso="r" linhas={[l]} permissoes={[permissao("exportar")]} />,
  );
  expect(screen.queryByText(/Exportação para Folha/)).toBeNull();
  expect(
    (screen.getByLabelText("Selecionar João 2026-12") as HTMLInputElement)
      .disabled,
  ).toBe(true);
  fireEvent.click(screen.getByText("João"));
  expect(
    screen.getByText("Folgas previstas").nextElementSibling?.textContent,
  ).toBe("2 dia(s)");
  expect(screen.queryByText("Consultar rubricas da competência")).toBeNull();
});
it.each(["Ajustar rubricas da competência", "02/12/2025"])(
  "inclui e altera rubricas em %s",
  async (alvo) => {
    const { salvarBase } = await import("./ajustar-base");
    vi.mocked(salvarBase).mockResolvedValue({ erro: "Resposta teste" });
    render(
      <Central
        linhas={[linha("2025-12")]}
        recesso="r"
        permissoes={[permissao("ajustar-base")]}
      />,
    );
    fireEvent.click(screen.getByText("João"));
    fireEvent.click(screen.getByText(alvo));
    fireEvent.click(screen.getByText("Incluir rubrica"));
    const preencher = (campo: string, value: string) =>
      fireEvent.change(screen.getByLabelText(campo), { target: { value } });
    preencher("Código da rubrica 3", "90");
    preencher("Descrição da rubrica 3", "Complemento");
    preencher("Valor da rubrica 90", "1.234,56");
    preencher("Código da rubrica 2", "5");
    preencher("Descrição da rubrica 2", "Ajustada");
    preencher("Valor da rubrica 5", "2000,00");
    expect(screen.getByRole("dialog").textContent).toContain("11.234,56");
    fireEvent.change(screen.getByLabelText(/Motivo do ajuste/), {
      target: { value: "Revisão" },
    });
    fireEvent.click(screen.getByText("Salvar ajuste"));
    await screen.findByText("Resposta teste");
    expect(salvarBase).toHaveBeenLastCalledWith(
      expect.objectContaining({
        mudanca: {
          tipo: "rubricas",
          data: alvo.startsWith("02") ? "2025-12-02" : null,
          valores: [
            800000,
            { codigo: 5, descricao: "Ajustada", centavos: 200000 },
            { codigo: 90, descricao: "Complemento", centavos: 123456 },
          ],
        },
      }),
    );
  },
);

it("preenche código, descrição e valor no modal, com consulta nos dois sentidos", async () => {
  const { buscarRubricas } = await import("./buscar-rubricas");
  const cj = {
    codigo: 111119,
    descricao: "REMUNERAÇÃO CJ 03",
    referencia: "2026-12",
    opcoes: [{ rotulo: "Integral", centavos: 1666513 }],
  };
  vi.mocked(buscarRubricas)
    .mockResolvedValueOnce([cj])
    .mockResolvedValueOnce([
      {
        ...cj,
        codigo: 111125,
        descricao: "FC (OPÇÃO) 05",
        opcoes: [{ rotulo: "Opção", centavos: 287502 }],
      },
    ]);
  render(
    <Central
      linhas={[linha("2026-12")]}
      recesso="r"
      permissoes={[permissao("ajustar-base")]}
    />,
  );
  fireEvent.click(screen.getByText("João"));
  fireEvent.click(screen.getByText("02/12/2026"));
  fireEvent.click(screen.getByText("Incluir rubrica"));
  fireEvent.change(screen.getByLabelText("Código da rubrica 3"), {
    target: { value: "111119" },
  });
  await screen.findByDisplayValue("REMUNERAÇÃO CJ 03");
  expect(screen.getByDisplayValue("16665,13")).toBeTruthy();
  const campo = screen.getByLabelText("Descrição da rubrica 3");
  campo.focus();
  fireEvent.change(campo, { target: { value: "fc-05" } });
  fireEvent.click(await screen.findByRole("option"));
  expect(screen.getByDisplayValue("111125")).toBeTruthy();
  expect(screen.getByDisplayValue("FC (OPÇÃO) 05")).toBeTruthy();
  expect(screen.getByDisplayValue("2875,02")).toBeTruthy();
});
it("respeita os filtros para exportar por competência sem exigir seleção", async () => {
  const { exportarFolha } = await import("./acoes");
  vi.mocked(exportarFolha).mockResolvedValue({ erro: "Resposta do TXT" });
  const a = linha("2025-12"),
    b = linha("2025-12"),
    c = linha("2026-01");
  b.id = "2:2025-12";
  b.memoria.id = "2";
  b.memoria.nome = "Maria";
  b.memoria.matricula = "AM02";
  for (const l of [a, b, c]) {
    l.lote = "lote";
    l.estado = "CONFIRMADO";
    l.folha = {
      chave: "2026-01-15",
      rubrica: 161094,
      processo: "",
      empenho: "",
    };
  }
  render(
    <Central
      linhas={[a, b, c]}
      recesso="r"
      permissoes={[permissao("exportar")]}
    />,
  );
  expect(screen.queryByText(/Exportação de Teste/)).toBeNull();
  expect(screen.getAllByText(/Exportação para Folha/)).toHaveLength(2);
  fireEvent.change(screen.getByLabelText("Competência"), {
    target: { value: "2025-12" },
  });
  fireEvent.change(screen.getByLabelText("Buscar servidor ou lote"), {
    target: { value: "joao" },
  });
  fireEvent.click(screen.getByText("Exportação para Folha · 12/2025"));
  expect((screen.getByText("Baixar TXT") as HTMLButtonElement).disabled).toBe(
    true,
  );
  fireEvent.change(screen.getByLabelText("Quando será o pagamento?"), {
    target: { value: "2026-01" },
  });
  expect(screen.getByText(/IR · 511157/)).toBeTruthy();
  fireEvent.click(screen.getByLabelText(/Substituir valor/));
  fireEvent.click(screen.getByText("Baixar TXT"));
  await screen.findByText("Resposta do TXT");
  expect(exportarFolha).toHaveBeenCalledWith({
    recesso: "r",
    competencia: "2025-12",
    operacao: "S",
    pagamento: "2026-01",
    nm: 1,
    chave: "2026-01-15",
    itens: [{ servidor: "1", versao: 0, resumo: "" }],
  });
});
it("oferece somente o TXT de teste para estimativas da prévia e mantém ocultos os totais", async () => {
  const { exportarFolha } = await import("./acoes");
  vi.mocked(exportarFolha).mockResolvedValue({ erro: "Retorno do teste" });
  const l = linha("2026-12");
  l.memoria.revisao = "PREVIA";
  l.memoria.total = null;
  render(
    <Central
      previa
      recesso="r"
      linhas={[l]}
      permissoes={[permissao("exportar")]}
    />,
  );
  fireEvent.click(screen.getByText("Exportação de Teste · 12/2026"));
  expect(screen.getByText(/Não importe na folha/)).toBeTruthy();
  const pagamento = screen.getByLabelText("Quando será o pagamento?");
  fireEvent.change(pagamento, { target: { value: "2026-12" } });
  expect(screen.getByText(/IR · 511001/)).toBeTruthy();
  fireEvent.change(pagamento, { target: { value: "2027-01" } });
  expect(screen.getByText(/IR · 511157/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText(/Número de meses/), {
    target: { value: "2" },
  });
  fireEvent.click(screen.getByText("Baixar TXT de teste"));
  await screen.findByText("Retorno do teste");
  expect(exportarFolha).toHaveBeenLastCalledWith({
    recesso: "r",
    competencia: "2026-12",
    chave: "2026-12-01",
    teste: true,
    pagamento: "2027-01",
    nm: 2,
    operacao: "I",
    itens: [{ servidor: "1", versao: 0, resumo: "" }],
  });
});
it("oculta o teste sem permissão de exportar", () => {
  render(
    <Central
      previa
      recesso="r"
      linhas={[linha("2026-12")]}
      permissoes={[permissao("consultar")]}
    />,
  );
  expect(screen.queryByText(/Exportação de Teste/)).toBeNull();
});

it("seleciona a folha pelo identificador do SARH e envia a chave interna", async () => {
  const { folhasRecesso, executarSepag } = await import("./acoes");
  vi.mocked(folhasRecesso).mockResolvedValue({
    folhas: [{ chave: "2026-01-15", descricao: "DEA RECESSO" }],
  });
  vi.mocked(executarSepag).mockResolvedValue({ ok: "Salvo" });
  const l = linha("2025-12");
  l.estado = "CONFERIDO";
  render(
    <Central linhas={[l]} recesso="r" permissoes={[permissao("confirmar")]} />,
  );
  fireEvent.click(screen.getByLabelText("Selecionar João 2025-12"));
  fireEvent.click(screen.getByText("Confirmar lote"));

  fireEvent.change(screen.getByLabelText("Folha de destino no SARH"), {
    target: { value: "01202615" },
  });
  await screen.findByText("01/2026-15 · DEA RECESSO");
  fireEvent.click(screen.getByLabelText(/Confirmo a rubrica/));
  fireEvent.click(screen.getAllByText("Confirmar lote").at(-1)!);
  await screen.findByText("Salvo");
  expect(executarSepag).toHaveBeenCalledWith(
    expect.objectContaining({
      folha: expect.objectContaining({ chave: "2026-01-15", rubrica: 161094 }),
    }),
  );
});
it("mostra o lote inteiro apesar do filtro antes de desconfirmar", async () => {
  const a = linha("2025-12");
  a.lote = "lote";
  a.estado = "CONFIRMADO";
  a.folha = { chave: "2026-01-15", rubrica: 161094, processo: "", empenho: "" };
  const b = {
    ...a,
    id: "2:2025-12",
    memoria: { ...a.memoria, id: "2", matricula: "AM2", nome: "Maria" },
  };
  render(
    <Central
      linhas={[a, b]}
      recesso="r"
      permissoes={[permissao("confirmar")]}
    />,
  );
  fireEvent.change(screen.getByLabelText("Buscar servidor ou lote"), {
    target: { value: "joao" },
  });
  fireEvent.click(screen.getByLabelText("Selecionar João 2025-12"));
  fireEvent.click(screen.getByText("Desconfirmar Lote"));
  expect(screen.getByText(/AM2 · Maria/)).toBeTruthy();
  expect(
    screen.getByLabelText("Motivo da reversão").hasAttribute("required"),
  ).toBe(true);
});
it("aceita folha de teste com descrição confirmada e pagamento no exercício seguinte", async () => {
  const { folhasRecesso, executarSepag } = await import("./acoes");
  vi.mocked(folhasRecesso).mockImplementation(async (_r, _c, chave) => ({
    folhas: chave ? [{ chave, descricao: "JFAM - FOLHA TESTE" }] : [],
  }));
  vi.mocked(executarSepag).mockResolvedValue({ ok: "Registrado" });
  const l = linha("2026-12");
  l.estado = "CONFERIDO";
  render(
    <Central linhas={[l]} recesso="r" permissoes={[permissao("confirmar")]} />,
  );
  fireEvent.click(screen.getByLabelText("Selecionar João 2026-12"));
  fireEvent.click(screen.getByText("Confirmar lote"));
  const campo = screen.getByLabelText(
    "Folha de destino no SARH",
  ) as HTMLInputElement;
  fireEvent.change(campo, { target: { value: "12202630" } });
  expect(campo.value).toBe("12/2026-30");
  await screen.findByText("12/2026-30 · JFAM - FOLHA TESTE");
  fireEvent.click(screen.getByLabelText(/Confirmo a rubrica/));
  fireEvent.change(screen.getByLabelText(/Mês previsto/), {
    target: { value: "2027-01" },
  });
  const confirmar = screen.getByLabelText(
    /Confirmo a rubrica/,
  ) as HTMLInputElement;
  expect(confirmar.checked).toBe(false);
  fireEvent.click(confirmar);
  fireEvent.click(screen.getAllByText("Confirmar lote").at(-1)!);
  await screen.findByText("Registrado");
  expect(executarSepag).toHaveBeenCalledWith(
    expect.objectContaining({
      folha: expect.objectContaining({
        chave: "2026-12-30",
        descricao: "JFAM - FOLHA TESTE",
        pagamento: "2027-01",
        rubrica: 161094,
      }),
    }),
  );
});
