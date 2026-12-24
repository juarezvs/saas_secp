import { prisma } from "@/shared/infrastructure/database/prisma";
import { apurarRecesso } from "@/modules/recesso-forense/application/services/apuracao-recesso";
import { notFound } from "next/navigation";

import { InspecionarEspelho } from "@/modules/recesso-forense/presentation/components/inspecionar-espelho";
import { obterEscopoOrgaoDaSessao } from "@/modules/auth/application/services/escopo-orgao.service";
import { resolverEscopoServidoresRecesso } from "@/modules/recesso-forense/application/services/escopo-recesso-forense.service";
import { nomeServidor } from "@/modules/servidores/application/services/nome-servidor.service";
import { ativos } from "@/modules/recesso-forense/application/services/intervalo-recesso";

import { exigirUmaDasPermissoesOuRedirecionar } from "@/modules/auth/application/services/permissao.service";
import { listarEspelhoRecessoPorServidor } from "@/modules/recesso-forense/infrastructure/repositories/recesso-forense.repository";
import { EspelhoRecessoReal } from "@/modules/recesso-forense/presentation/components/espelho-recesso-real";

type RecessoEspelhoPageProps = {
  searchParams: Promise<{ servidor?: string }>;
  params: Promise<{ id: string }>;
};

function enumerarDias(inicio: Date, fim: Date) {
  const dias: Date[] = [];
  const cursor = new Date(inicio);

  while (cursor <= fim) {
    dias.push(new Date(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return dias;
}

export default async function RecessoEspelhoPage({
  params,
  searchParams,
}: RecessoEspelhoPageProps) {
  const acesso = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:homologar:chefia",
    "recesso:convocacao:global",
    "recesso:consultar:proprio",
    "recesso:consultar:global",
    "recesso:fechar:proprio",
    "recesso:gerenciar:global",
  ]);

  const { id } = await params;
  const alvo = (await searchParams).servidor;
  if (!acesso.usuarioId) notFound();
  const [scope, org, eu, recesso] = await Promise.all([
    resolverEscopoServidoresRecesso(acesso),
    obterEscopoOrgaoDaSessao(),
    prisma.servidor.findUnique({
      where: { usuarioId: acesso.usuarioId },
      select: { id: true, orgaoId: true },
    }),
    prisma.recessoForense.findUnique({
      where: { id },
      select: {
        id: true,
        ano: true,
        dataInicio: true,
        dataFim: true,
        emConferencia: true,
        orgaoId: true,
      },
    }),
  ]);
  if (!recesso?.orgaoId) notFound();
  const inspecionar =
    !scope.perfilServidor &&
    (org.global || org.orgaoIds.includes(recesso.orgaoId)) &&
    acesso.permissoes.some((x) =>
      [
        "recesso:gerenciar:global",
        "recesso:convocacao:global",
        "recesso:homologar:chefia",
      ].includes(x),
    );
  const visiveis = inspecionar
    ? await prisma.convocadoRecesso.findMany({
        where: {
          ...ativos,
          recessoId: id,
          ...(scope.restrito
            ? { servidorId: { in: scope.servidorIdsPermitidos ?? [] } }
            : {}),
        },
        distinct: ["servidorId"],
        select: { servidorId: true },
      })
    : [];
  const ids = visiveis.map((d) => d.servidorId);
  if (eu?.orgaoId === recesso.orgaoId && !ids.includes(eu.id)) ids.push(eu.id);
  const pessoas = await prisma.servidor.findMany({
    where: { id: { in: ids }, orgaoId: recesso.orgaoId },
    select: {
      id: true,
      matricula: true,
      nomeFuncional: true,
      usuario: { select: { nome: true } },
      cargo: { select: { descricao: true } },
      lotacoes: {
        where: { status: "ATIVO" },
        take: 1,
        orderBy: { dataInicio: "desc" },
        select: { unidade: { select: { sigla: true } } },
      },
    },
    orderBy: { usuario: { nome: "asc" } },
  });
  const servidor = pessoas.find((s) => s.id === (alvo || ids[0]));
  if (!servidor) {
    if (!alvo && inspecionar)
      return <p>Nenhum servidor convocado neste recesso.</p>;
    notFound();
  }
  const [homologacoes, espelhosPersistidos, pontos, marcacoes] =
    await Promise.all([
      prisma.homologacaoRecesso.findMany({
        where: { recessoId: id, servidorId: servidor.id },
      }),
      listarEspelhoRecessoPorServidor(recesso.id, servidor.id),
      prisma.apuracaoDiaria.findMany({
        where: {
          servidorId: servidor.id,
          dataReferencia: { gte: recesso.dataInicio, lte: recesso.dataFim },
        },
        select: {
          dataReferencia: true,
          primeiraEntrada: true,
          ultimaSaida: true,
          minutosTrabalhados: true,
        },
      }),
      prisma.marcacao.findMany({
        where: {
          servidorId: servidor.id,
          status: "VALIDA",
          dataReferencia: { gte: recesso.dataInicio, lte: recesso.dataFim },
        },
        orderBy: { dataHora: "asc" },
        select: { dataHora: true, dataReferencia: true, fusoHorario: true },
      }),
    ]);
  const escala = espelhosPersistidos.flatMap((e) =>
    e.convocado &&
    e.convocado.status !== "CANCELADO" &&
    e.convocado.convocacao.status === "PUBLICADA"
      ? [e.convocado]
      : [],
  );
  const resumo = [12, 1].flatMap(
    (m) =>
      apurarRecesso(recesso.ano + Number(m === 1), m, escala, pontos, "").dias,
  );
  const dias = enumerarDias(recesso.dataInicio, recesso.dataFim).map((data) => {
    const persistido = espelhosPersistidos.find(
      (item) =>
        item.dataReferencia.toISOString().slice(0, 10) ===
        data.toISOString().slice(0, 10),
    );

    const apurado = resumo.find(
      (d) => d.data === data.toISOString().slice(0, 10),
    );
    const detalhe = {
      previsto: apurado?.previsto ?? 0,
      real: apurado?.real ?? 0,
      marcacoes: marcacoes
        .filter((m) => +m.dataReferencia === +data)
        .map((m) =>
          m.dataHora.toLocaleTimeString("pt-BR", {
            timeZone: m.fusoHorario,
            hour: "2-digit",
            minute: "2-digit",
          }),
        )
        .join(" · "),
    };
    return persistido?.convocado &&
      persistido.convocado.status !== "CANCELADO" &&
      persistido.convocado.convocacao.status === "PUBLICADA"
      ? {
          ...persistido,
          ...detalhe,
          minutosTrabalhados:
            resumo.find((d) => d.data === data.toISOString().slice(0, 10))
              ?.valido ?? 0,
        }
      : {
          ...detalhe,
          id: `virtual-${data.toISOString()}`,
          dataReferencia: data,
          status: "RECESSO_FORENSE",
          escolha: "PENDENTE",
          minutosTrabalhados: 0,
          convocado: null,
        };
  });

  return (
    <div className="space-y-6">
      {inspecionar && (
        <InspecionarEspelho
          id={id}
          atual={servidor.id}
          opcoes={pessoas.map((s) => ({
            value: s.id,
            label:
              nomeServidor(s) +
              " · " +
              s.matricula +
              (s.id === eu?.id ? " (meu espelho)" : ""),
          }))}
        />
      )}
      <EspelhoRecessoReal
        homologacoes={homologacoes}
        somenteLeitura={
          servidor.id !== eu?.id ||
          !acesso.permissoes.includes("recesso:fechar:proprio")
        }
        recesso={recesso}
        servidor={servidor}
        dias={dias}
      />
    </div>
  );
}
