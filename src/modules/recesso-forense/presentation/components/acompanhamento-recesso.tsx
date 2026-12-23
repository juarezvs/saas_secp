import { situacaoPeriodo } from "./fluxo-periodo";
import { ListaAcompanhamentoRecesso } from "./lista-acompanhamento-recesso";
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
const cores: Record<string, string> = {
  Convocado: "bg-emerald-600",
  "Sem convocação": "bg-orange-500",
  Falta: "bg-red-600",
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
      meses: Map<number, ReactElement>;
    }
  >();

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
    const hoje = new Intl.DateTimeFormat("sv-SE", {
      timeZone: resolverFusoHorarioServidor(servidor),
    }).format(new Date());
    const r = apurarRecesso(
      ano,
      mes,
      escala,
      pontos.filter((p) => p.servidorId === servidor.id),
      hoje,
    );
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

    const conteudo = (
      <div className="min-w-0 space-y-4">
        <header className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold">
              {mes === 12 ? "Dezembro" : "Janeiro"} / {ano}
            </h3>
            <span className="rounded-full bg-[var(--muted)] px-3 py-1 text-xs">
              {recesso.emConferencia ? "Prévia" : situacaoPeriodo(h?.status)}
            </span>
          </div>
          <p className="text-sm">
            Chefia de ponto ·{" "}
            {chefiaId && chefe ? nomeServidor(chefe) : "Regularizar convocação"}
          </p>
        </header>
        <dl
          className={`grid gap-3 rounded-lg bg-[var(--muted)] p-4 grid-cols-2 ${homologar ? "md:grid-cols-5" : "@min-[24rem]:grid-cols-3"}`}
        >
          {[
            ["Previstas", horas(r.previsto)],
            ["Trabalhadas", horas(r.real)],
            ["Computadas", horas(r.valido)],
            ["Dias de folga", String(r.folgas)],
            [
              "Horas em pecúnia",
              horas(r.pecunia.reduce((n, d) => n + d.valido, 0)),
            ],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs">{k}</dt>
              <dd className="font-bold text-xl tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        {!homologar && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">
              Pecúnia prevista ·{" "}
              {centavos === null
                ? "Indisponível — confira a escala, a política e o contracheque"
                : (centavos / 100).toLocaleString("pt-BR", {
                    style: "currency",
                    currency: "BRL",
                  })}
            </p>
            {(financeiro || eu?.id === servidor.id) && (
              <RubricasConsideradas
                servidor={nomeServidor(servidor) + " · " + servidor.matricula}
                periodo={(mes === 12 ? "Dezembro" : "Janeiro") + " / " + ano}
                base={base}
              />
            )}
          </div>
        )}
        {r.excesso > 0 && (
          <p
            role="alert"
            className="rounded-lg border border-amber-500 bg-amber-50 text-amber-950 p-3 font-semibold"
          >
            {horas(r.excesso)} acima dos limites diários. O excedente não gera
            folga ou pecúnia.
          </p>
        )}
        <details open={homologar}>
          <summary className="cursor-pointer font-semibold">
            Demonstrativo diário
          </summary>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left tabular-nums">
              <thead>
                <tr>
                  {[
                    "Data",
                    "Situação",
                    "Opção",
                    "Limite",
                    "Trabalhado",
                    "Computado",
                    "Excesso",
                  ].map((k) => (
                    <th className="p-2" key={k}>
                      {k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.dias.map((d) => (
                  <tr key={d.data} className="border-t">
                    <td className="p-2">
                      {d.data.slice(5).split("-").reverse().join("/")}
                    </td>
                    <td className="p-2 whitespace-nowrap">
                      <span
                        className={
                          "mr-2 inline-block size-3 rounded-full " +
                          (cores[d.situacao] ?? "bg-slate-400")
                        }
                      />
                      {d.situacao}
                    </td>
                    <td>
                      {d.escolha === "PECUNIA"
                        ? "Pecúnia"
                        : d.escolha === "FOLGA"
                          ? "Folga"
                          : (d.escolha ?? "—")}
                    </td>
                    <td>{d.previsto ? horas(d.previsto) : "—"}</td>
                    <td>{horas(d.real)}</td>
                    <td>{horas(d.valido)}</td>
                    <td
                      className={d.excesso ? "font-bold text-orange-600" : ""}
                    >
                      {d.excesso ? horas(d.excesso) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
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
        meses: new Map<number, ReactElement>(),
      };
      cartao.meses.set(mes, conteudo);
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
        Apuração do ponto atualizada a cada 30 segundos. Somente dias convocados
        com trabalho registrado geram compensação, até o limite diário.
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
