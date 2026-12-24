import { prisma } from "@/shared/infrastructure/database/prisma";
import { apurarRecesso } from "@/modules/recesso-forense/application/services/apuracao-recesso";
import { notFound } from "next/navigation";

import { InspecionarEspelho } from "@/modules/recesso-forense/presentation/components/inspecionar-espelho";
import { obterEscopoOrgaoDaSessao } from "@/modules/auth/application/services/escopo-orgao.service";
import {
  escopoEspelho,
  mesesDoEspelho,
} from "@/modules/recesso-forense/application/services/escopo-espelho";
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
    "recesso:consultar:proprio",
    "recesso:consultar:seccional",
    "recesso:gerenciar:seccional",
    "recesso:convocacao:seccional",
    "recesso:homologar:chefia",
    "recesso:convocacao:global",
    "recesso:consultar:global",
    "recesso:fechar:proprio",
    "recesso:gerenciar:global",
  ]);

  const { id } = await params;
  const alvo = (await searchParams).servidor;
  if (!acesso.usuarioId) notFound();
  const [org, eu, recesso] = await Promise.all([
    obterEscopoOrgaoDaSessao(),
    prisma.servidor.findUnique({
      where: { usuarioId: acesso.usuarioId },
      select: { id: true, orgaoId: true, ativo: true },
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
  const escopo = escopoEspelho(acesso, org, eu, recesso.orgaoId);
  if (!escopo) notFound();
  const convocacoes = { ...ativos, recessoId: id };
  const pessoas = await prisma.servidor.findMany({
    where: {
      orgaoId: recesso.orgaoId,
      convocadosRecesso: { some: { ...convocacoes, ...escopo.filtro } },
    },
    select: {
      convocadosRecesso: {
        where: convocacoes,
        select: {
          dataConvocacao: true,
          chefiaId: true,
          convocacao: { select: { chefiaResponsavelId: true } },
        },
      },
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
  const visiveis = pessoas
    .map(({ convocadosRecesso, ...pessoa }) => ({
      ...pessoa,
      meses: mesesDoEspelho(escopo, pessoa.id, convocadosRecesso),
    }))
    .filter((s) => s.meses.length);
  const servidor = alvo
    ? visiveis.find((s) => s.id === alvo)
    : (visiveis.find((s) => s.id === eu?.id) ?? visiveis[0]);
  if (!servidor) {
    if (alvo) notFound();
    return <p>Nenhuma convocação disponível para este perfil neste recesso.</p>;
  }
  const datas = enumerarDias(recesso.dataInicio, recesso.dataFim).filter(
    (data) => servidor.meses.includes(data.getUTCMonth() + 1),
  );
  const dataReferencia = { in: datas };
  const [homologacoes, espelhosPersistidos, pontos, marcacoes] =
    await Promise.all([
      prisma.homologacaoRecesso.findMany({
        where: {
          recessoId: id,
          servidorId: servidor.id,
          mesReferencia: { in: servidor.meses },
        },
      }),
      listarEspelhoRecessoPorServidor(recesso.id, servidor.id, datas),
      prisma.apuracaoDiaria.findMany({
        where: {
          servidorId: servidor.id,
          dataReferencia,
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
          dataReferencia,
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
  const resumo = servidor.meses.flatMap(
    (m) =>
      apurarRecesso(recesso.ano + Number(m === 1), m, escala, pontos, "").dias,
  );
  const dias = datas.map((data) => {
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
      {visiveis.length > 1 && (
        <InspecionarEspelho
          id={id}
          atual={servidor.id}
          opcoes={visiveis.map((s) => ({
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
