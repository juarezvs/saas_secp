import type { Prisma } from "@/generated/prisma/client";
import { exigirUmaDasPermissoesOuRedirecionar } from "@/modules/auth/application/services/permissao.service";
import { obterEscopoOrgaoDaSessao } from "@/modules/auth/application/services/escopo-orgao.service";
import { nomeServidor } from "@/modules/servidores/application/services/nome-servidor.service";
import { resolverEscopoServidoresRecesso } from "./escopo-recesso-forense.service";
import { ativos } from "./intervalo-recesso";
import { converterExcedente, ratearPecunia } from "./limite-pecunia";
import { diasDeFolga, minutosDoEspelho } from "./apuracao-recesso";

export async function acessoFolgas() {
  const p = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:consultar:proprio",
    "recesso:fechar:proprio",
    "recesso:homologar:chefia",
    "recesso:homologar:subordinados",
    "recesso:relatorio:seccional",
    "recesso:relatorio:global",
    "recesso:gerenciar:seccional",
    "recesso:gerenciar:global",
    "recesso:folha:seccional",
    "recesso:aceitar:seccional",
  ]);
  const [org, esc] = await Promise.all([
    obterEscopoOrgaoDaSessao(),
    resolverEscopoServidoresRecesso(p),
  ]);
  const relatorio =
    !esc.restrito &&
    p.permissoes.some((c) =>
      /^recesso:(relatorio|gerenciar):(global|seccional)$/.test(c),
    );
  const chefia =
    esc.perfilChefiaAtivo &&
    p.permissoes.some((c) =>
      /^recesso:homologar:(chefia|subordinados)$/.test(c),
    );
  return { p, org, esc, relatorio, chefia };
}
export type AcessoFolgas = Awaited<ReturnType<typeof acessoFolgas>>;
const iso = (d: Date) => d.toISOString().slice(0, 10);
export async function conferirFolgas(
  db: Prisma.TransactionClient,
  acesso: AcessoFolgas,
  recessoId: string,
  alvo?: string,
) {
  const { p, org, esc, relatorio, chefia } = acesso;
  const rec = await db.recessoForense.findUnique({
    where: { id: recessoId },
    select: {
      orgaoId: true,
      ano: true,
      emConferencia: true,
      status: true,
      orgao: { select: { sigla: true, fusoHorario: true } },
    },
  });
  if (
    !p.usuarioId ||
    !rec?.orgaoId ||
    rec.status === "CANCELADO" ||
    (p.seccionalId && p.seccionalId !== rec.orgaoId) ||
    !(
      org.global ||
      org.orgaoIds.includes(rec.orgaoId) ||
      esc.orgaoIdsPermitidos?.includes(rec.orgaoId)
    )
  )
    return null;
  const ids = esc.servidorIdsPermitidos ?? [];
  const geral =
    relatorio ||
    (!esc.restrito &&
      p.permissoes.some((c) =>
        ["recesso:aceitar:seccional", "recesso:folha:seccional"].includes(c),
      ));
  if (!geral && (!esc.restrito || (alvo && !ids.includes(alvo)))) return null;
  const servidorId = alvo ?? (geral ? undefined : { in: ids });
  const [dias, periodos] = await Promise.all([
    db.convocadoRecesso.findMany({
      where: {
        ...ativos,
        recessoId,
        servidorId,
        servidor: { orgaoId: rec.orgaoId },
      },
      select: {
        servidorId: true,
        escolha: true,
        dataConvocacao: true,
        status: true,
        minutosPrevistos: true,
        minutosTrabalhados: true,
        convocacao: {
          select: { numeroPortaria: true, limiteDiarioMinutos: true },
        },
        servidor: {
          select: {
            matricula: true,
            nomeFuncional: true,
            usuarioId: true,
            usuario: { select: { nome: true } },
          },
        },
      },
      orderBy: { dataConvocacao: "asc" },
    }),
    db.homologacaoRecesso.findMany({
      where: { recessoId, servidorId },
      select: {
        id: true,
        servidorId: true,
        mesReferencia: true,
        status: true,
        usosSaldo: {
          select: {
            id: true,
            minutos: true,
            autorizados: true,
            criadoEm: true,
            motivo: true,
            usuario: { select: { nome: true } },
            apuracao: { select: { dataReferencia: true } },
          },
          orderBy: { criadoEm: "desc" },
        },
      },
    }),
  ]);
  const consultarPonto = (d: (typeof dias)[number]) =>
    rec.emConferencia || d.status === "CONVOCADO" || d.status === "DEVOLVIDO";
  const pendentes = dias.filter(consultarPonto);
  const pontos = pendentes.length
    ? await db.apuracaoDiaria.findMany({
        where: {
          servidorId: { in: [...new Set(pendentes.map((d) => d.servidorId))] },
          dataReferencia: {
            gte: pendentes[0].dataConvocacao,
            lte: pendentes[pendentes.length - 1].dataConvocacao,
          },
        },
        select: {
          servidorId: true,
          dataReferencia: true,
          primeiraEntrada: true,
          ultimaSaida: true,
          minutosTrabalhados: true,
        },
      })
    : [];
  const apurados = new Map(
    pontos.map((d) => [
      d.servidorId + ":" + iso(d.dataReferencia),
      minutosDoEspelho(d),
    ]),
  );
  const porMes = new Map(
    periodos.map((h) => [h.servidorId + ":" + h.mesReferencia, h]),
  );
  const grupos = new Map<string, typeof dias>();
  for (const dia of dias) {
    const k = dia.servidorId + ":" + iso(dia.dataConvocacao).slice(0, 7);
    const g = grupos.get(k) ?? [];
    g.push(dia);
    grupos.set(k, g);
  }
  const linhas = Array.from(grupos.values())
    .map((grupo) => {
      const { servidor: s, servidorId, dataConvocacao } = grupo[0];
      const competencia = iso(dataConvocacao).slice(0, 7);
      const h = porMes.get(
        servidorId + ":" + (dataConvocacao.getUTCMonth() + 1),
      );
      const autorizado =
        !rec.emConferencia &&
        h?.status === "ACEITO_SECAD" &&
        grupo.every((d) => d.status === "ACEITO_SECAD") &&
        new Set(grupo.map((d) => iso(d.dataConvocacao))).size === grupo.length;
      const origem = grupo.map((d) => ({
        data: iso(d.dataConvocacao),
        portaria: d.convocacao.numeroPortaria,
        escolha: d.escolha,
        minutos: Math.max(
          0,
          Math.min(
            consultarPonto(d)
              ? (apurados.get(servidorId + ":" + iso(d.dataConvocacao)) ?? 0)
              : d.minutosTrabalhados,
            d.minutosPrevistos || d.convocacao.limiteDiarioMinutos,
          ),
        ),
      }));
      const rateio = ratearPecunia(origem, (d) =>
        d.escolha === "PECUNIA" ? d.minutos : 0,
      );
      const total = rateio.reduce((s, d) => s + d.pagos + d.excedente, 0);
      const limite = converterExcedente(total);
      const porOpcao = diasDeFolga(
        origem.filter((d) => d.escolha === "FOLGA" && d.minutos > 0).length,
      );
      const usos = (h?.usosSaldo ?? []).map((u) => ({
        id: u.id,
        data: iso(u.apuracao.dataReferencia),
        minutos: u.minutos,
        autorizados: u.autorizados,
        autor: u.usuario.nome,
        motivo: u.motivo,
        registro: u.criadoEm.toISOString(),
      }));
      const usado = usos.reduce((s, u) => s + u.minutos, 0);
      return {
        servidorId,
        matricula: s.matricula,
        nome: nomeServidor(s),
        competencia,
        autorizado,
        homologacaoId: h?.id,
        total,
        ...limite,
        porOpcao,
        usado,
        disponivel: autorizado ? Math.max(0, limite.saldo - usado) : 0,
        usos,
        podeUsar:
          chefia &&
          s.usuarioId !== p.usuarioId &&
          autorizado &&
          ids.includes(servidorId),
        dias: rateio.map(({ dia, pagos, excedente }) => ({
          ...dia,
          pagos,
          excedente,
        })),
      };
    })
    .sort(
      (a, b) =>
        a.nome.localeCompare(b.nome, "pt-BR") ||
        a.competencia.localeCompare(b.competencia),
    );
  return {
    linhas,
    relatorio,
    ano: rec.ano,
    sigla: rec.orgao?.sigla ?? "",
    fuso: rec.orgao?.fusoHorario ?? "America/Manaus",
  };
}
export type ConferenciaFolgas = NonNullable<
  Awaited<ReturnType<typeof conferirFolgas>>
>;
