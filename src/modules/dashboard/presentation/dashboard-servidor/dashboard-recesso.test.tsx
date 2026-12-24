import { afterEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DashboardServidor } from "./dashboard-servidor";

vi.mock("../components/acesso-rapido-favoritos", () => ({
  AcessoRapidoFavoritos: () => null,
}));
const convocacao = vi.hoisted(() => vi.fn());
vi.mock("@/shared/infrastructure/database/prisma", () => ({
  prisma: {
    servidor: { findFirst: async () => ({ id: "s" }) },
    convocadoRecesso: { findFirst: convocacao },
    apuracaoDiaria: { findUnique: async () => ({ cargaPrevistaMinutos: 420 }) },
    solicitacao: { count: async () => 0 },
    ocorrenciaFrequencia: { count: async () => 0 },
    homologacaoServidorMes: { findFirst: async () => null },
    bancoHorasSaldo: { findUnique: async () => null },
    marcacao: { findMany: async () => [] },
  },
}));
vi.mock(
  "@/modules/apuracao/infrastructure/repositories/apuracao.repository",
  () => ({ listarApuracoesDoServidorNoMes: async () => [] }),
);
vi.mock("../../application/dashboard-servidor-contexto.service", () => ({
  buscarContextoDashboardServidor: async () => ({}),
}));
vi.mock("../../application/frequencia-mes-servidor.service", () => ({
  buscarFrequenciaMesServidorPorUsuarioId: async () => null,
}));
vi.mock(
  "@/modules/rotinas/application/services/liberacao-rotinas.service",
  () => ({ filtrarPermissoesLiberadas: async () => [] }),
);
vi.mock(
  "@/modules/servidores/application/services/fuso-horario-servidor.service",
  () => ({
    resolverFusoHorarioServidor: () => "America/Manaus",
    resolverFusoHorarioServidorNoBanco: async () => "America/Manaus",
  }),
);
vi.mock(
  "@/modules/servidores/infrastructure/repositories/servidor.repository",
  () => ({ buscarNomeServidorPorUsuarioId: async () => null }),
);
vi.mock("@/modules/notificacoes/application/notificacoes.service", () => ({
  contarNotificacoesUsuario: async () => 0,
}));
vi.mock(
  "@/modules/marcacoes/infrastructure/repositories/marcacao.repository",
  () => ({
    listarMarcacoesDoUsuarioNoDia: async () => ({
      servidor: {
        jornadas: [{ jornada: { nome: "Normal", cargaDiariaMinutos: 420 } }],
      },
      exigeIntervalo: false,
      marcacoes: [
        {
          tipo: "ENTRADA",
          status: "VALIDA",
          dataHora: new Date("2026-12-24T12:00:00Z"),
        },
      ],
    }),
  }),
);
afterEach(() => vi.useRealTimers());
it("prioriza a convocação da data local e volta à escala quando ausente", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-25T01:00:00Z"));
  const renderizar = async () =>
    renderToStaticMarkup(
      await DashboardServidor({ usuarioId: "u", nomeFallback: "João" }),
    );
  convocacao.mockResolvedValueOnce({
    minutosPrevistos: 270,
    convocacao: { limiteDiarioMinutos: 360 },
  });
  const html = await renderizar();
  expect(convocacao).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        servidorId: "s",
        dataConvocacao: new Date("2026-12-24"),
        convocacao: { status: "PUBLICADA" },
        status: { not: "CANCELADO" },
      }),
    }),
  );
  expect(html).toMatch(
    /Jornada prevista hoje[\s\S]*4h30[\s\S]*Horário do recesso/,
  );
  expect(html).toContain("12:30");
  expect(html).not.toContain("05:37:45");
  convocacao.mockResolvedValueOnce({
    minutosPrevistos: 0,
    convocacao: { limiteDiarioMinutos: 360 },
  });
  expect(await renderizar()).toContain("6h");
  convocacao.mockResolvedValueOnce(null);
  const normal = await renderizar();
  expect(normal).toContain("7h");
  expect(normal).not.toContain("Horário do recesso");
});
