import { rubricasConferidas } from "../../application/services/rubricas-conferidas";
import { DevolverPeriodoSepag } from "./devolver-periodo-sepag";
import Link from "next/link";
import { AcompanhamentoSepag } from "./acompanhamento-sepag";
import { papelNaCompetencia } from "../../application/services/decisao-recesso";
import { filtroChefiaAtiva } from "@/modules/chefias/application/services/filtro-magistrado";
import { DecisaoRecesso } from "./decisao-recesso";
import { situacaoPeriodo } from "./fluxo-periodo";
import { turnoAberto } from "../../application/services/recesso-ao-vivo";
import {
  DemonstrativoRecesso,
  DemonstrativoFinanceiro,
} from "./demonstrativo-recesso";
import {
  ListaAcompanhamentoRecesso,
  type CompetenciaRecesso,
} from "./lista-acompanhamento-recesso";
import { Suspense, type ReactElement } from "react";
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
  periodo,
} from "../../application/services/apuracao-recesso";
import {
  basesPrevisao,
  taxaRecessoPorSegundo,
  previsao,
} from "../../application/services/previsao-recesso";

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
  filaSepag = false,
}: {
  id: string;
  homologar?: boolean;
  filaSepag?: boolean;
}) {
  const p = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:homologar:chefia",
    "recesso:consultar:proprio",
    "recesso:aceitar:seccional",
    "recesso:gerenciar:global",
    "recesso:gerenciar:seccional",
    ...(homologar
      ? []
      : [
          "recesso:consultar:global",
          "recesso:consultar:seccional",
          "recesso:folha:seccional",
        ]),
  ]);
  if (!p.usuarioId) notFound();
  const [escopo, eu, recesso] = await Promise.all([
    obterEscopoOrgaoDaSessao(),
    prisma.servidor.findUnique({
      where: { usuarioId: p.usuarioId },
      select: { id: true, ativo: true, orgaoId: true },
    }),
    prisma.recessoForense.findUnique({
      where: { id },
      select: {
        status: true,
        emConferencia: true,
        ano: true,
        orgaoId: true,
        dataInicio: true,
        dataFim: true,
      },
    }),
  ]);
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
  if (!recesso?.orgaoId || (p.seccionalId && recesso.orgaoId !== p.seccionalId))
    notFound();
  const geral =
    gestor && (escopo.global || escopo.orgaoIds.includes(recesso.orgaoId));
  const podeVerFila =
    !homologar && p.permissoes.includes("recesso:folha:seccional");
  if (podeVerFila && (!gestor || filaSepag)) {
    if (
      (!escopo.global && !escopo.orgaoIds.includes(recesso.orgaoId)) ||
      recesso.status === "CANCELADO"
    )
      notFound();
    const fila = await AcompanhamentoSepag({
      id,
      orgaoId: recesso.orgaoId,
      ano: recesso.ano,
      conferencia: recesso.emConferencia,
    });
    return gestor ? (
      <div className="space-y-3">
        <Link
          className="text-sm font-semibold underline"
          href={`/recesso-forense/${id}/acompanhamento`}
        >
          Voltar ao acompanhamento geral
        </Link>
        {fila}
      </div>
    ) : (
      fila
    );
  }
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
    const key =
      dia.servidorId + ":" + dia.dataConvocacao.toISOString().slice(0, 7);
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
  const orgaoId = recesso.orgaoId;
  const bases = homologar
    ? null
    : rubricasConferidas(
        prisma,
        orgaoId,
        id,
        dias,
        basesPrevisao(orgaoId, grupos, true),
      );
  const [pontos, fechamentos] = await Promise.all([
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
  ]);
  const aberto =
    !recesso.emConferencia &&
    !["CANCELADO", "FECHADO"].includes(recesso.status);
  const podeTrocar =
    !homologar &&
    aberto &&
    geral &&
    p.permissoes.some((v) =>
      /^recesso:(gerenciar|convocacao):(global|seccional)$/.test(v),
    );
  const opcoes =
    podeTrocar && fechamentos.some((h) => h.status === "PENDENTE")
      ? (
          await prisma.servidor.findMany({
            where: filtroChefiaAtiva(orgaoId),
            ...pessoa,
            orderBy: { usuario: { nome: "asc" } },
          })
        ).map((s) => ({
          value: s.id,
          label: nomeServidor(s) + " · " + s.matricula,
        }))
      : [];
  const pontosPorServidor = new Map<string, typeof pontos>();
  for (const ponto of pontos) {
    const lista = pontosPorServidor.get(ponto.servidorId) ?? [];
    lista.push(ponto);
    pontosPorServidor.set(ponto.servidorId, lista);
  }
  const fechamentoPorMes = new Map(
    fechamentos.map((h) => [h.servidorId + ":" + h.mesReferencia, h]),
  );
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
    const h = fechamentoPorMes.get(servidor.id + ":" + mes);
    if (homologar && !recesso.emConferencia && !h) continue;
    const chefiaId = chefiaDoMes(escala);
    const chefe = primeiro.chefia ?? primeiro.convocacao.chefiaResponsavel;
    const podeHomologar =
      podeChefiar && chefiaId === eu?.id && servidor.id !== eu?.id;
    const fuso = resolverFusoHorarioServidor(servidor);
    const hoje = new Intl.DateTimeFormat("sv-SE", { timeZone: fuso }).format(
      agora,
    );
    const pontosServidor = pontosPorServidor.get(servidor.id) ?? [];
    const r = apurarRecesso(ano, mes, escala, pontosServidor, hoje);
    const chave = {
      servidorId: servidor.id,
      recessoId: id,
      mesReferencia: mes,
    };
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
    const relogio = turno ? { ...turno, data: hoje, fuso, taxa: null } : null;
    const podeVerBase = financeiro || eu?.id === servidor.id;
    const valores = bases?.then(async (mapa) => {
      const base = mapa.get(key);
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
              orgaoId,
              base,
              servidor.lotacoes[0]?.unidadeId,
            );

      const taxa =
        turno && dia?.escolha === "PECUNIA" && centavos !== null
          ? await taxaRecessoPorSegundo(
              orgaoId,
              escala.find(
                (e) => e.dataConvocacao.toISOString().slice(0, 10) === hoje,
              )?.convocacao.unidadeId ?? servidor.lotacoes[0]?.unidadeId,
              hoje,
              base,
            )
          : null;
      return { centavos, taxa, base: podeVerBase ? base : undefined };
    });
    const situacao = recesso.emConferencia
      ? "Prévia"
      : situacaoPeriodo(h?.status);
    const faltaEnviar = !h || h.status === "DEVOLVIDO";
    const pendente = h?.status === "PENDENTE";
    const papel =
      aberto &&
      !homologar &&
      papelNaCompetencia(p, escopo, eu, orgaoId, servidor.id, chefiaId);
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
        {valores ? (
          <Suspense
            fallback={
              <DemonstrativoRecesso
                resumo={r}
                valor={null}
                homologar={false}
                agora={agora}
                turno={relogio}
                carregando
              />
            }
          >
            <DemonstrativoFinanceiro
              resumo={r}
              agora={agora}
              turno={relogio}
              valores={valores}
              servidor={
                podeVerBase
                  ? nomeServidor(servidor) + " · " + servidor.matricula
                  : null
              }
              periodo={(mes === 12 ? "Dezembro" : "Janeiro") + " / " + ano}
            />
          </Suspense>
        ) : (
          <DemonstrativoRecesso
            resumo={r}
            valor={null}
            homologar
            agora={agora}
            turno={null}
          />
        )}
        {papel &&
          chefiaId &&
          (pendente || faltaEnviar) &&
          (faltaEnviar && escala.some((d) => d.escolha === "PENDENTE") ? (
            <p className="text-sm">
              Antes do envio, é preciso escolher pecúnia ou folga em cada dia.
            </p>
          ) : (
            <DecisaoRecesso
              {...chave}
              chefiaId={chefiaId}
              homologacaoId={pendente ? h.id : undefined}
              papel={papel}
            />
          ))}
        {h?.status === "ACEITO_SECAD" &&
          geral &&
          aberto &&
          p.perfilAtivoCodigo === "SEPAG" &&
          p.permissoes.includes("recesso:gerenciar:seccional") && (
            <DevolverPeriodoSepag
              recesso={id}
              homologacao={h.id}
              versao={h.atualizadoEm.toISOString()}
              competencia={String(mes).padStart(2, "0") + "/" + ano}
            />
          )}
        {h?.observacaoServidor && (
          <p className="text-sm">Servidor · {h.observacaoServidor}</p>
        )}
        {h?.observacaoChefia && (
          <p className="text-sm">Chefia · {h.observacaoChefia}</p>
        )}
        {h?.observacaoSecad && (
          <p className="text-sm">
            {h.observacaoSecad.startsWith("Devolvido pela SEPAG")
              ? ""
              : "SECAD · "}
            {h.observacaoSecad}
          </p>
        )}
      </div>
    );
    if (homologar) {
      if (h && !recesso.emConferencia)
        deliberacoes.push({
          id: h.id,
          nome: nomeServidor(servidor),
          matricula: servidor.matricula,
          demonstrativo: conteudo,
          mesReferencia: mes,
          status: h.status,
          totalDiasConvocados: h.totalDiasConvocados,
          diasPecunia: h.diasPecunia,
          diasFolga: h.diasFolga,
          minutosTrabalhados: h.minutosTrabalhados,
          podeHomologar: podeHomologar && h.status === "PENDENTE",
          podeAceitarSecad:
            geral &&
            h.status === "HOMOLOGADO" &&
            p.permissoes.includes("recesso:aceitar:seccional"),
        });
      if (recesso.emConferencia)
        linhas.push(
          <article
            key={key}
            id={"periodo-" + servidor.id + dataConvocacao.getUTCMonth()}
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
        pendencia: faltaEnviar ? "envio" : pendente ? "homologacao" : undefined,
        chefia: pendente
          ? chefiaId && chefe
            ? nomeServidor(chefe)
            : "Regularizar convocação"
          : undefined,
        troca:
          pendente && podeTrocar
            ? {
                recessoId: id,
                atual: chefiaId ?? "",
                versao: JSON.stringify(
                  escala
                    .map(
                      (d) =>
                        d.id +
                        ":" +
                        d.atualizadoEm.toISOString() +
                        ":" +
                        (d.chefiaId ?? d.convocacao.chefiaResponsavelId ?? ""),
                    )
                    .sort(),
                ),
              }
            : undefined,
        dias: escala.length,
        minutosPrevistos: r.previsto,
        situacao,
        conteudo,
      });
      cartoes.set(servidor.id, cartao);
    }
  }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h2 className="text-lg font-extrabold text-[#002f6c] dark:text-blue-200">
          {homologar
            ? "Análise por período"
            : "Acompanhamento do Recesso Forense"}
        </h2>
        {podeVerFila && geral && recesso.status !== "CANCELADO" && (
          <Link
            className="text-sm font-semibold underline"
            href={`/recesso-forense/${id}/acompanhamento?visao=sepag`}
          >
            Fila da SEPAG
          </Link>
        )}
        <AtualizacaoRecesso />
      </div>
      {recesso.emConferencia && <AvisoConferencia />}
      <p className="text-xs text-[var(--muted-foreground)]">
        {homologar
          ? "Confira o demonstrativo antes de decidir. Atualização a cada 30 segundos."
          : "Selecione o mês para abrir o demonstrativo. Novas marcações a cada 30 segundos."}{" "}
        Somente dias convocados com trabalho registrado geram compensação, até o
        limite diário.
      </p>
      {deliberacoes.length > 0 && (
        <HomologacaoRecessoPanel homologacoes={deliberacoes} />
      )}
      {!homologar ? (
        <ListaAcompanhamentoRecesso
          ano={recesso.ano}
          opcoes={opcoes}
          cartoes={Array.from(cartoes.values(), ({ servidor, meses }) => ({
            id: servidor.id,
            nome: nomeServidor(servidor),
            matricula: servidor.matricula,
            podeVerAusencia: geral || eu?.id === servidor.id,
            periodos: { 12: meses.get(12), 1: meses.get(1) },
          }))}
        />
      ) : deliberacoes.length ? null : linhas.length ? (
        linhas
      ) : (
        <p>Nenhuma competência disponível neste perfil.</p>
      )}
    </div>
  );
}
