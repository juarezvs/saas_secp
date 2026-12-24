import { situacaoPeriodo } from "./fluxo-periodo";
import { turnoAberto } from "../../application/services/recesso-ao-vivo";
import { DemonstrativoRecesso } from "./demonstrativo-recesso";
import {
  ListaAcompanhamentoRecesso,
  type CompetenciaRecesso,
} from "./lista-acompanhamento-recesso";
import type { ReactElement } from "react";
import { AvisoConferencia } from "./aviso-conferencia";

import { notFound } from "next/navigation";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { exigirUmaDasPermissoesOuRedirecionar } from "@/modules/auth/application/services/permissao.service";
import { obterEscopoOrgaoDaSessao } from "@/modules/auth/application/services/escopo-orgao.service";
import { perfilAtivoEhChefia } from "@/modules/auth/application/services/perfil-chefia.service";
import { nomeServidor } from "@/modules/servidores/application/services/nome-servidor.service";
import { ativos } from "../../application/services/fechamento-recesso";
import {
  apurarRecesso,
  chefiaDoMes,
  horas,
  periodo,
} from "../../application/services/apuracao-recesso";
import {
  basesPrevisao,
  taxaRecessoPorSegundo,
  previsao,
} from "../../application/services/previsao-recesso";
import { RubricasConsideradas } from "./rubricas-consideradas";
import { HomologacaoRecessoPanel } from "./homologacao-recesso-panel";
import { AtualizacaoRecesso } from "./atualizacao-recesso";
import { resolverFusoHorarioServidor } from "@/modules/servidores/application/services/fuso-horario-servidor.service";

const pessoa = {
  select: {
    id: true,
    matricula: true,
    nomeFuncional: true,
    usuario: { select: { nome: true } },
  },
};
export async function AcompanhamentoRecesso({
  id,
  homologar = false,
}: {
  id: string;
  homologar?: boolean;
}) {
  const p = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:homologar:chefia",
    "recesso:consultar:proprio",
    "recesso:aceitar:seccional",
    "recesso:gerenciar:global",
    "recesso:gerenciar:seccional",
    ...(homologar
      ? []
      : ["recesso:consultar:global", "recesso:consultar:seccional"]),
  ]);
  if (!p.usuarioId) notFound();
  const escopo = await obterEscopoOrgaoDaSessao();
  const eu = await prisma.servidor.findUnique({
    where: { usuarioId: p.usuarioId },
    select: { id: true, ativo: true },
  });
  const gestor =
    !perfilAtivoEhChefia(p) &&
    p.perfilAtivoCodigo !== "SERVIDOR" &&
    p.permissoes.some((v) =>
      [
        "recesso:aceitar:seccional",
        "recesso:gerenciar:global",
        "recesso:gerenciar:seccional",
        ...(homologar
          ? []
          : ["recesso:consultar:global", "recesso:consultar:seccional"]),
      ].includes(v),
    );
  const podeChefiar = Boolean(eu?.ativo);
  const recesso = await prisma.recessoForense.findUnique({
    where: { id },
    select: {
      emConferencia: true,
      ano: true,
      orgaoId: true,
      dataInicio: true,
      dataFim: true,
    },
  });
  if (!recesso?.orgaoId || (p.seccionalId && recesso.orgaoId !== p.seccionalId))
    notFound();
  const geral =
    gestor && (escopo.global || escopo.orgaoIds.includes(recesso.orgaoId));
  if (!geral && !eu) notFound();
  const dias = await prisma.convocadoRecesso.findMany({
    where: {
      ...ativos,
      recessoId: id,
      ...(geral
        ? {}
        : {
            OR: [
              ...(!homologar ? [{ servidorId: eu!.id }] : []),
              ...(podeChefiar
                ? [
                    { chefiaId: eu!.id },
                    {
                      chefiaId: null,
                      convocacao: { chefiaResponsavelId: eu!.id },
                    },
                  ]
                : []),
            ],
          }),
    },
    include: {
      recesso: { select: { emConferencia: true } },
      chefia: pessoa,
      convocacao: { include: { chefiaResponsavel: pessoa } },
      servidor: {
        select: {
          ...pessoa.select,
          orgaoId: true,
          lotacoes: {
            where: { status: "ATIVO" },
            take: 1,
            orderBy: { dataInicio: "desc" },
            include: {
              unidade: { include: { orgao: true, unidadePai: true } },
            },
          },
        },
      },
    },
    orderBy: [
      { servidor: { usuario: { nome: "asc" } } },
      { dataConvocacao: "asc" },
    ],
  });
  const grupos = new Map<string, typeof dias>();
  for (const dia of dias) {
    const key = dia.servidorId + dia.dataConvocacao.getUTCMonth();
    const grupo = grupos.get(key) ?? [];
    grupo.push(dia);
    grupos.set(key, grupo);
  }
  const servidorId = { in: [...new Set(dias.map((d) => d.servidorId))] };
  const financeiro =
    geral &&
    (p.permissoes.some((x) =>
      [
        "recesso:gerenciar:global",
        "recesso:gerenciar:seccional",
        "recesso:folha:seccional",
      ].includes(x),
    ) ||
      (p.permissoes.includes("recesso:relatorio:global") &&
        !p.permissoes.includes("recesso:relatorio:seccional")));
  const [pontos, fechamentos, bases] = await Promise.all([
    prisma.apuracaoDiaria.findMany({
      where: {
        servidorId,
        dataReferencia: { gte: recesso.dataInicio, lte: recesso.dataFim },
      },
      select: {
        servidorId: true,
        dataReferencia: true,
        primeiraEntrada: true,
        saidaIntervalo: true,
        retornoIntervalo: true,
        ultimaSaida: true,
        minutosTrabalhados: true,
      },
    }),
    prisma.homologacaoRecesso.findMany({
      where: { recessoId: id, servidorId },
    }),
    homologar ? null : basesPrevisao(recesso.orgaoId, grupos),
  ]);
  const linhas: ReactElement[] = [];
  const deliberacoes = [];
  const cartoes = new Map<
    string,
    {
      servidor: (typeof dias)[number]["servidor"];
      meses: Map<number, CompetenciaRecesso>;
    }
  >();

  const agora = new Date().getTime();
  for (const [key, escala] of grupos) {
    const primeiro = escala[0];
    const { servidor, dataConvocacao } = primeiro;
    const mes = dataConvocacao.getUTCMonth() + 1,
      ano = dataConvocacao.getUTCFullYear();
    const h = fechamentos.find(
      (x) => x.servidorId === servidor.id && x.mesReferencia === mes,
    );
    if (homologar && !recesso.emConferencia && !h) continue;
    const chefiaId = chefiaDoMes(escala);
    const chefe = primeiro.chefia ?? primeiro.convocacao.chefiaResponsavel;
    const podeHomologar =
      podeChefiar && chefiaId === eu?.id && servidor.id !== eu?.id;
    const fuso = resolverFusoHorarioServidor(servidor);
    const hoje = new Intl.DateTimeFormat("sv-SE", { timeZone: fuso }).format(
      agora,
    );
    const pontosServidor = pontos.filter((p) => p.servidorId === servidor.id);
    const r = apurarRecesso(ano, mes, escala, pontosServidor, hoje);
    const chave = {
      servidorId: servidor.id,
      recessoId: id,
      mesReferencia: mes,
    };
    const base = bases?.get(key);
    const centavos =
      homologar || !chefiaId
        ? null
        : await previsao(
            {
              escala,
              chefiaId,
              chave,
              resumo: r,
              intervalo: periodo(ano, mes),
            },
            recesso.orgaoId,
            base,
            servidor.lotacoes[0]?.unidadeId,
          );

    const dia = r.dias.find(
      (d) => d.data === hoje && d.situacao === "Incompleto",
    );
    const turno =
      !homologar && dia
        ? turnoAberto(
            pontosServidor.find(
              (p) => p.dataReferencia.toISOString().slice(0, 10) === hoje,
            ),
            agora,
          )
        : null;
    const taxa =
      turno && dia?.escolha === "PECUNIA" && centavos !== null
        ? await taxaRecessoPorSegundo(
            recesso.orgaoId,
            escala.find(
              (e) => e.dataConvocacao.toISOString().slice(0, 10) === hoje,
            )?.convocacao.unidadeId ?? servidor.lotacoes[0]?.unidadeId,
            hoje,
            base,
          )
        : null;
    const situacao = recesso.emConferencia
      ? "Prévia"
      : situacaoPeriodo(h?.status);
    const conteudo = (
      <div className="min-w-0 space-y-4">
        <header className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold">
              {mes === 12 ? "Dezembro" : "Janeiro"} / {ano}
            </h3>
            <span className="rounded-full bg-[var(--muted)] px-3 py-1 text-xs">
              {situacao}
            </span>
          </div>
          <p className="text-sm">
            Chefia de ponto ·{" "}
            {chefiaId && chefe ? nomeServidor(chefe) : "Regularizar convocação"}
          </p>
        </header>
        <DemonstrativoRecesso
          resumo={r}
          valor={centavos}
          homologar={homologar}
          agora={agora}
          turno={turno ? { ...turno, data: hoje, fuso, taxa } : null}
        >
          {!homologar && (financeiro || eu?.id === servidor.id) && (
            <RubricasConsideradas
              servidor={nomeServidor(servidor) + " · " + servidor.matricula}
              periodo={(mes === 12 ? "Dezembro" : "Janeiro") + " / " + ano}
              base={base}
            />
          )}
        </DemonstrativoRecesso>
        {h?.observacaoServidor && (
          <p className="text-sm">Servidor · {h.observacaoServidor}</p>
        )}
        {h?.observacaoChefia && (
          <p className="text-sm">Chefia · {h.observacaoChefia}</p>
        )}
        {h?.observacaoSecad && (
          <p className="text-sm">SECAD · {h.observacaoSecad}</p>
        )}
      </div>
    );
    if (homologar) {
      if (h && !recesso.emConferencia)
        deliberacoes.push({
          id: h.id,
          servidor,
          mesReferencia: mes,
          status: h.status,
          totalDiasConvocados: h.totalDiasConvocados,
          diasPecunia: h.diasPecunia,
          diasFolga: h.diasFolga,
          minutosTrabalhados: h.minutosTrabalhados,
          referencia: key,
          podeHomologar: podeHomologar && h.status === "PENDENTE",
          podeAceitarSecad:
            geral &&
            h.status === "HOMOLOGADO" &&
            p.permissoes.includes("recesso:aceitar:seccional"),
        });
      linhas.push(
        <article
          key={key}
          id={"periodo-" + key}
          className="scroll-mt-20 space-y-4 rounded-xl border bg-[var(--card)] p-5 shadow-sm"
        >
          <h2 className="font-bold text-lg">
            {nomeServidor(servidor)} · {servidor.matricula}
          </h2>
          {conteudo}
        </article>,
      );
    } else {
      const cartao = cartoes.get(servidor.id) ?? {
        servidor,
        meses: new Map<number, CompetenciaRecesso>(),
      };
      cartao.meses.set(mes, {
        dias: escala.length,
        carga: horas(r.previsto),
        situacao,
        conteudo,
      });
      cartoes.set(servidor.id, cartao);
    }
  }
  return (
    <main className="space-y-5">
      <div className="flex justify-between items-center gap-3">
        <h2 className="text-lg font-extrabold text-[#002f6c] dark:text-blue-200">
          {homologar
            ? "Homologação da chefia e autorização da SECAD"
            : "Acompanhamento do Recesso Forense"}
        </h2>
        <AtualizacaoRecesso />
      </div>
      {recesso.emConferencia && <AvisoConferencia />}
      <p className="text-sm">
        {homologar
          ? "Apuração do ponto atualizada a cada 30 segundos."
          : "Selecione uma competência para ver o demonstrativo. O relógio atualiza a cada segundo e novas marcações são consultadas a cada 30 segundos."}{" "}
        Somente dias convocados com trabalho registrado geram compensação, até o
        limite diário.
      </p>
      {deliberacoes.length > 0 && (
        <HomologacaoRecessoPanel homologacoes={deliberacoes} />
      )}
      {!homologar ? (
        <ListaAcompanhamentoRecesso
          ano={recesso.ano}
          cartoes={Array.from(cartoes.values(), ({ servidor, meses }) => ({
            id: servidor.id,
            nome: nomeServidor(servidor),
            matricula: servidor.matricula,
            podeVerAusencia: geral || eu?.id === servidor.id,
            periodos: { 12: meses.get(12), 1: meses.get(1) },
          }))}
        />
      ) : linhas.length ? (
        linhas
      ) : (
        <p>Nenhuma competência disponível neste perfil.</p>
      )}
    </main>
  );
}
