import { expect, it, vi } from "vitest";
import { prepararSepag } from "../../../prisma/seed-sepag";
import { permissao, type Registro } from "./dominio";
import { tabelas } from "./exportar";

const ctx = vi.hoisted(() => ({
  usuarioId: "",
  orgaoIds: [] as string[],
  permissoes: [] as string[],
  base: 1000000,
  registros: [] as Registro[],
}));
vi.mock("@/modules/auth/application/services/permissao.service", () => ({
  exigirPermissaoOuRedirecionar: async () => ctx,
}));
vi.mock("@/modules/auth/application/services/escopo-orgao.service", () => ({
  obterEscopoOrgaoDaSessao: async () => ctx,
}));
vi.mock(
  "@/modules/recesso-forense/application/services/regra-financeira-recesso",
  () => ({
    regraFinanceiraRecesso: async () => ({
      percentual: 100,
      divisorMinutos: 12000,
    }),
  }),
);
vi.mock("@/modules/recesso-forense/application/services/base-folha", () => ({
  preencherBasesFolha: async (_: string, pessoas: { id: string }[]) =>
    new Map(
      pessoas.map((p) => [
        p.id + ":2025-12",
        {
          competencia: "2025-12",
          centavos: ctx.base,
          descricao: "Teste",
          rubricas: [
            { codigo: 990089, centavos: ctx.base, descricao: "Origem" },
          ],
        },
      ]),
    ),
}));
vi.mock(
  "@/modules/contracheque/infrastructure/oracle/contracheque-oracle.repository",
  () => ({
    consultarSepag: async () => ctx.registros,
    vinculosFolhaSepag: async () => [{ matricula: "TESTE123", seqdep: 3 }],
  }),
);

// Execute apenas em banco efêmero migrado, com autorização explícita.
it.skipIf(
  process.env.SEPAG_TEST_DB !== "isolado" ||
    !process.env.DATABASE_URL?.includes("@127.0.0.1:15437/postgres"),
)(
  "seed, escopo, conferência, lote, exportação e reconciliação no PostgreSQL",
  async () => {
    const { prisma } = await import("@/shared/infrastructure/database/prisma");
    const { carregar } = await import("./consulta");
    const { executarSepag, exportarFolha } = await import("./acoes");
    await prepararSepag(prisma);
    await prepararSepag(prisma);
    const perfil = await prisma.perfil.findUniqueOrThrow({
      where: { codigo: "SEPAG" },
      include: { _count: true, permissoes: { include: { permissao: true } } },
    });
    expect(perfil._count).toMatchObject({
      usuarios: 0,
      permissoes: 10,
      menusItens: 2,
    });
    const matricula = "TESTE123";
    const { id: orgaoId } = await prisma.orgao.create({
      data: { sigla: "FICTICIO", nome: "Teste" },
    });
    const usuario = await prisma.usuario.create({
      data: { nome: "Teste", matricula },
    });
    ctx.usuarioId = usuario.id;
    const { id: servidorId } = await prisma.servidor.create({
      data: { orgaoId, usuarioId: usuario.id, matricula },
    });
    const { id: recesso } = await prisma.recessoForense.create({
      data: {
        ano: 2025,
        orgaoId,
        emConferencia: false,
        dataInicio: new Date("2025-12-20"),
        dataFim: new Date("2026-01-06"),
      },
    });
    for (const data of ["2025-12-21", "2025-12-22", "2026-01-02"]) {
      const { id: convocacaoId } = await prisma.convocacaoRecesso.create({
        data: { recessoId: recesso, numeroPortaria: data, status: "PUBLICADA" },
      });
      await prisma.convocadoRecesso.create({
        data: {
          recessoId: recesso,
          convocacaoId,
          servidorId,
          dataConvocacao: new Date(data),
          minutosPrevistos: 120,
          minutosTrabalhados: 60,
          status: "ACEITO_SECAD",
          escolha: "PECUNIA",
        },
      });
    }
    await prisma.homologacaoRecesso.create({
      data: {
        recessoId: recesso,
        servidorId,
        mesReferencia: 12,
        status: "ACEITO_SECAD",
      },
    });
    async function linha() {
      const { linhas } = await carregar(prisma, recesso, orgaoId);
      expect(linhas).toHaveLength(1);
      return linhas[0];
    }
    const { salvarBase } = await import("./ajustar-base");
    const { carregarCentral } = await import("./consulta");
    ctx.orgaoIds = [orgaoId];
    ctx.permissoes = perfil.permissoes.map((p) => p.permissao.codigo);
    async function previa() {
      return (await carregarCentral(prisma, recesso, orgaoId)).linhas.find(
        (l) => l.memoria.competencia === "2025-12",
      )!;
    }
    await prisma.recessoForense.update({
      where: { id: recesso },
      data: { emConferencia: true },
    });
    const semPonto = await previa();
    const pedidoTeste = {
      recesso,
      competencia: "2025-12",
      chave: "2025-12-01",
      teste: true,
      pagamento: "2025-12",
      operacao: "I",
      itens: [{ servidor: servidorId, versao: 0, resumo: semPonto.resumo }],
    };
    expect(await exportarFolha(pedidoTeste)).toHaveProperty("erro");
    await prisma.apuracaoDiaria.create({
      data: {
        servidorId,
        dataReferencia: new Date("2025-12-21"),
        resultado: "REGULAR",
        primeiraEntrada: new Date("2025-12-21T12:00Z"),
        ultimaSaida: new Date("2025-12-21T13:00Z"),
        minutosTrabalhados: 60,
      },
    });
    const { versao, resumo } = await previa();
    pedidoTeste.itens[0].resumo = resumo;
    expect(
      await exportarFolha({ ...pedidoTeste, teste: undefined }),
    ).toHaveProperty("erro");
    const simulado = await exportarFolha(pedidoTeste);
    expect(simulado.nome).toMatch(/^TESTE-PREVIA-/);
    expect(
      Buffer.from(simulado.arquivo!, "base64").toString("latin1"),
    ).toContain(
      "TESTE123\t3\t114050\t100,00\t2025\t12\tI\r\nTESTE123\t3\t511001\t27,50\t2025\t12\tI\r\n",
    );
    expect((await previa()).versao).toBe(0);
    expect(
      await salvarBase({
        recesso,
        servidor: servidorId,
        competencia: "2025-12",
        versao,
        resumo,
        motivo: "Prévia",
        mudanca: { tipo: "rubricas", data: null, valores: [950000] },
      }),
    ).toHaveProperty("ok");
    expect((await previa()).memoria).toMatchObject({
      total: null,
      base: { centavos: 950000 },
    });
    await prisma.recessoForense.update({
      where: { id: recesso },
      data: { emConferencia: false },
    });
    expect(await exportarFolha(pedidoTeste)).toHaveProperty("erro");
    const inicial = await linha();
    expect(inicial.memoria.total).toBe(19000);
    const dados = {
      recesso,
      itens: [inicial],
      acao: "conferir",
      validou: true,
    };
    ctx.permissoes = [permissao("consultar")];
    ctx.orgaoIds = [orgaoId];
    expect(await executarSepag(dados)).toHaveProperty("erro");
    ctx.permissoes = perfil.permissoes.map((p) => p.permissao.codigo);
    ctx.orgaoIds = [];
    expect(await executarSepag(dados)).toHaveProperty("erro");
    ctx.orgaoIds = [orgaoId];
    expect(await executarSepag({ ...dados, validou: false })).toHaveProperty(
      "erro",
    );
    expect(
      await executarSepag({ ...dados, acao: "pendencia", motivo: "Checar" }),
    ).toHaveProperty("ok");
    expect(await executarSepag(dados)).toHaveProperty("erro");
    expect(
      await executarSepag({ ...dados, itens: [await linha()] }),
    ).toHaveProperty("ok");
    const ajuste = async () => {
      const { versao, resumo } = await linha();
      return {
        recesso,
        servidor: servidorId,
        competencia: "2025-12",
        versao,
        resumo,
        motivo: "Teste",
        mudanca: {
          tipo: "rubricas",
          data: null,
          valores: [
            850000,
            { codigo: 123456, descricao: "Parcela mensal", centavos: 50000 },
          ],
        },
      };
    };
    const mes = await ajuste();
    const acesso = ctx.permissoes;
    ctx.permissoes = [permissao("consultar")];
    expect(await salvarBase(mes)).toHaveProperty("erro");
    ctx.permissoes = acesso;
    expect(await salvarBase(mes)).toHaveProperty("ok");
    expect(await salvarBase(mes)).toHaveProperty("erro");
    expect((await linha()).estado).toBe("PENDENTE");
    expect(
      await salvarBase({
        ...(await ajuste()),
        mudanca: {
          tipo: "rubricas",
          data: "2025-12-22",
          valores: [
            700000,
            { codigo: 654321, descricao: "Parcela diária", centavos: 100000 },
          ],
        },
      }),
    ).toHaveProperty("ok");
    expect((await linha()).memoria.total).toBe(17000);
    expect(
      await executarSepag({ ...dados, itens: [await linha()] }),
    ).toHaveProperty("ok");
    const folha = {
      descricao: "Recesso",
      pagamento: "2026-01",
      chave: "2026-01-15",
      rubrica: 161094,
      processo: "",
      empenho: "",
    };
    const confirmar = {
      ...dados,
      acao: "confirmar",
      folha,
      itens: [await linha()],
    };
    ctx.base++;
    expect(await executarSepag(confirmar)).toHaveProperty("erro");
    ctx.base--;
    const registro = {
      matricula,
      chave: folha.chave,
      rubrica: 161094,
      etapa: "Digitação",
      sequencia: 1,
      mes: null,
      ano: null,
      valor: 17000,
    };
    ctx.registros = [registro];
    expect(await executarSepag(confirmar)).toHaveProperty("erro");
    ctx.registros = [];
    const respostas = await Promise.all([
      executarSepag(confirmar),
      executarSepag(confirmar),
    ]);
    expect(respostas.filter((r) => "ok" in r)).toHaveLength(1);
    const anterior = await linha();
    const reverter = {
      recesso,
      acao: "desconfirmar",
      motivo: "Correção",
      itens: [anterior],
    };
    expect(await executarSepag(reverter)).toHaveProperty("ok");
    const conferido = await linha();
    expect(conferido).toMatchObject({
      estado: "CONFERIDO",
      lote: null,
      folha: null,
    });
    expect(await executarSepag(reverter)).toHaveProperty("erro");
    expect(
      await executarSepag({
        ...reverter,
        acao: "cancelarConferencia",
        itens: [conferido],
      }),
    ).toHaveProperty("ok");
    const aberto = await linha();
    expect(aberto.estado).toBe("AGUARDANDO");
    expect(aberto.memoria.ajustes).toEqual(anterior.memoria.ajustes);
    expect(await executarSepag({ ...dados, itens: [aberto] })).toHaveProperty(
      "ok",
    );
    expect(
      await executarSepag({ ...confirmar, itens: [await linha()] }),
    ).toHaveProperty("ok");
    const lote = await linha();
    expect(lote.lote).not.toBe(anterior.lote);
    expect(lote.estado).toBe("CONFIRMADO");
    expect(
      await salvarBase({
        ...(await ajuste()),
        mudanca: { tipo: "restaurar", data: null },
      }),
    ).toHaveProperty("erro");
    const pedido = {
      pagamento: "2026-01",
      recesso,
      competencia: "2025-12",
      chave: folha.chave,
      operacao: "I",
      itens: [
        { servidor: servidorId, versao: lote.versao, resumo: lote.resumo },
      ],
    };
    expect(
      await exportarFolha({ ...pedido, pagamento: undefined }),
    ).toHaveProperty("erro");
    const txt = await exportarFolha(pedido);
    expect(Buffer.from(txt.arquivo!, "base64").toString("latin1")).toBe(
      "MAT\tSEQDEP\tRUBRICA\tVALOR\tANO\tMÊS\tSUBSTITUIR\r\nTESTE123\t3\t161094\t170,00\t2025\t12\tI\r\n",
    );
    expect(await exportarFolha({ ...pedido, operacao: "X" })).toHaveProperty(
      "erro",
    );
    expect(
      await exportarFolha({ ...pedido, competencia: "2026-01" }),
    ).toHaveProperty("erro");
    expect(
      await exportarFolha({
        ...pedido,
        itens: [{ ...pedido.itens[0], versao: 1 }],
      }),
    ).toHaveProperty("erro");
    ctx.permissoes = [permissao("consultar")];
    expect(await exportarFolha(pedido)).toHaveProperty("erro");
    ctx.permissoes = acesso;
    const exp = await executarSepag({
      ...dados,
      itens: [lote],
      acao: "exportar",
    });
    if (!("linhas" in exp) || !exp.linhas) throw Error("Exportação bloqueada");
    expect(
      tabelas(exp.linhas)
        .Memoria.slice(1)
        .map((r) => r[7]),
    ).toEqual([9000, 8000]);
    expect(tabelas(exp.linhas).Conferencia[1][5]).toBe(170);
    expect(
      await executarSepag({ ...dados, itens: [lote], acao: "conciliar" }),
    ).toHaveProperty("ok");
    expect((await linha()).estado).toBe("DIVERGENTE");
    ctx.registros = [registro, { ...registro, etapa: "Ficha" }];
    expect(
      await executarSepag({
        ...dados,
        itens: [await linha()],
        acao: "conciliar",
      }),
    ).toHaveProperty("ok");
    ctx.base++;
    const final = await linha();
    expect(final.estado).toBe("CONCILIADO");
    expect(final.alerta).toBeTruthy();
    expect(final.memoria.base?.centavos).toBe(900000);
    expect(final.memoria.base?.rubricas[1].codigo).toBe(123456);
    expect(final.memoria.ajustes?.dias["2025-12-22"].valores[1]).toMatchObject({
      codigo: 654321,
    });
    expect(final.historico).toHaveLength(13);
  },
  30000,
);
