import { normalizarDataReferencia } from "@/modules/apuracao/application/services/calcular-tempo.service";
import type { Prisma } from "@/generated/prisma/client";
import {
  buscarEventoCalendarioInstitucionalPorData,
  listarEventosCalendarioInstitucionalNoPeriodo,
} from "../../infrastructure/repositories/calendario-institucional.repository";
import { listarRecessosForensesNoPeriodo } from "@/modules/recesso-forense/infrastructure/repositories/recesso-forense.repository";
import { prisma } from "@/shared/infrastructure/database/prisma";

type EventoCalendarioInstitucionalLite = Awaited<
  ReturnType<typeof buscarEventoCalendarioInstitucionalPorData>
>;
type EventoCalendarioInstitucionalPeriodo = {
  id: string;
  dataReferencia: Date;
  dataFim?: Date | null;
  descricao: string;
  tipo:
    | "FERIADO"
    | "PONTO_FACULTATIVO"
    | "SUSPENSAO_EXPEDIENTE"
    | "TELETRABALHO_INTEGRAL_EXTRAORDINARIO";
  contaComoDiaUtil: boolean;
  geraApuracaoRegular: boolean;
  contabilizaJornadaComoTrabalhada?: boolean;
  exigeRegistroPonto?: boolean;
  geraDebito?: boolean;
  geraCredito?: boolean;
  janelaInicio?: string | null;
  janelaFim?: string | null;
  dataOriginal?: Date | null;
  dataSubstituida?: boolean;
  ativo: boolean;
  abrangencia?: string;
  uf?: string | null;
  municipio?: string | null;
  municipioIbge?: string | null;
  orgaoId?: string | null;
  unidadeId?: string | null;
};

type RecessoForenseLite = Awaited<
  ReturnType<typeof listarRecessosForensesNoPeriodo>
>[number];

export type TipoDiaInstitucional =
  | "UTIL"
  | "SABADO"
  | "DOMINGO"
  | "FERIADO"
  | "PONTO_FACULTATIVO"
  | "SUSPENSAO_EXPEDIENTE"
  | "TELETRABALHO_INTEGRAL_EXTRAORDINARIO"
  | "RECESSO_FORENSE";

export type ClassificacaoDiaInstitucional = {
  dataReferencia: Date;
  tipo: TipoDiaInstitucional;
  descricao: string | null;
  fonte: "PADRAO" | "CALENDARIO_INSTITUCIONAL" | "RECESSO_FORENSE";
  abrangencia?: string | null;
  contaComoDiaUtil: boolean;
  geraApuracaoRegular: boolean;
  contabilizaJornadaComoTrabalhada?: boolean;
  exigeRegistroPonto?: boolean;
  geraDebito?: boolean;
  geraCredito?: boolean;
  janelaInicio?: string | null;
  janelaFim?: string | null;
  dataOriginal?: Date | null;
  dataSubstituida?: boolean;
  eventoCalendarioId?: string;
  recessoForenseId?: string;
};

export type CalendarioInstitucionalPrecarregado = {
  eventosPorData: Map<
    string,
    | EventoCalendarioInstitucionalPeriodo
    | EventoCalendarioInstitucionalPeriodo[]
  >;
  recessos: RecessoForenseLite[];
};

type UnidadeComLocalidade = {
  id: string;
  orgaoId: string;
  uf?: string | null;
  municipio?: string | null;
  municipioIbge?: string | null;
  unidadePai?: UnidadeComLocalidade | null;
};

export type LocalidadeServidor = {
  orgaoId: string | null;
  unidadeIds: string[];
  uf: string | null;
  municipio: string | null;
  municipioIbge: string | null;
};

type LotacaoComLocalidade = {
  dataInicio: Date;
  dataFim: Date | null;
  unidade: UnidadeComLocalidade;
};

function chaveData(data: Date) {
  return normalizarDataReferencia(data).toISOString().slice(0, 10);
}

function fimExclusivo(data: Date) {
  const resultado = normalizarDataReferencia(data);
  resultado.setUTCDate(resultado.getUTCDate() + 1);
  return resultado;
}

function classificarPorDiaSemana(
  dataReferencia: Date,
): ClassificacaoDiaInstitucional {
  const dataNormalizada = normalizarDataReferencia(dataReferencia);
  const diaSemana = dataNormalizada.getUTCDay();

  if (diaSemana === 0) {
    return {
      dataReferencia: dataNormalizada,
      tipo: "DOMINGO",
      descricao: "Domingo",
      fonte: "PADRAO",
      contaComoDiaUtil: false,
      geraApuracaoRegular: false,
    };
  }

  if (diaSemana === 6) {
    return {
      dataReferencia: dataNormalizada,
      tipo: "SABADO",
      descricao: "Sábado",
      fonte: "PADRAO",
      contaComoDiaUtil: false,
      geraApuracaoRegular: false,
    };
  }

  return {
    dataReferencia: dataNormalizada,
    tipo: "UTIL",
    descricao: "Dia útil regular",
    fonte: "PADRAO",
    contaComoDiaUtil: true,
    geraApuracaoRegular: true,
  };
}

function classificarPorEvento(
  dataReferencia: Date,
  evento:
    | NonNullable<EventoCalendarioInstitucionalLite>
    | EventoCalendarioInstitucionalPeriodo,
): ClassificacaoDiaInstitucional {
  return {
    dataReferencia: normalizarDataReferencia(dataReferencia),
    tipo: evento.tipo,
    descricao: evento.descricao,
    fonte: "CALENDARIO_INSTITUCIONAL",
    abrangencia: evento.abrangencia ?? null,
    contaComoDiaUtil: evento.contaComoDiaUtil,
    geraApuracaoRegular: evento.geraApuracaoRegular,
    contabilizaJornadaComoTrabalhada:
      evento.contabilizaJornadaComoTrabalhada ?? false,
    exigeRegistroPonto: evento.exigeRegistroPonto ?? true,
    geraDebito: evento.geraDebito ?? true,
    geraCredito: evento.geraCredito ?? true,
    janelaInicio: evento.janelaInicio,
    janelaFim: evento.janelaFim,
    dataOriginal: evento.dataOriginal,
    dataSubstituida: evento.dataSubstituida,
    eventoCalendarioId: evento.id,
  };
}

function normalizarTextoLocalidade(valor?: string | null) {
  return (
    valor
      ?.normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .trim()
      .toUpperCase() || null
  );
}

function resolverLocalidadeUnidade(unidade?: UnidadeComLocalidade | null) {
  let atual = unidade ?? null;
  const unidadeIds: string[] = [];
  const visitadas = new Set<string>();
  let uf: string | null = null;
  let municipio: string | null = null;
  let municipioIbge: string | null = null;

  while (atual && !visitadas.has(atual.id)) {
    visitadas.add(atual.id);
    unidadeIds.push(atual.id);
    uf ??= atual.uf?.trim().toUpperCase() || null;
    municipio ??= normalizarTextoLocalidade(atual.municipio);
    municipioIbge ??= atual.municipioIbge?.trim() || null;
    atual = atual.unidadePai ?? null;
  }

  return {
    unidadeIds,
    uf,
    municipio,
    municipioIbge,
  };
}

async function resolverLocalidadeServidor(
  params: { servidorId?: string | null; dataReferencia: Date },
  db: Pick<Prisma.TransactionClient, "servidor" | "lotacao"> = prisma,
): Promise<LocalidadeServidor | null> {
  if (!params.servidorId) {
    return null;
  }

  const dataReferencia = normalizarDataReferencia(params.dataReferencia);
  const servidor = await db.servidor.findUnique({
    where: {
      id: params.servidorId,
    },
    select: {
      orgaoId: true,
    },
  });
  const lotacao = await db.lotacao.findFirst({
    where: {
      servidorId: params.servidorId,
      status: "ATIVO",
      dataInicio: {
        lte: dataReferencia,
      },
      OR: [
        { dataFim: null },
        {
          dataFim: {
            gte: dataReferencia,
          },
        },
      ],
    },
    select: {
      unidade: {
        select: {
          id: true,
          orgaoId: true,
          uf: true,
          municipio: true,
          municipioIbge: true,
          unidadePai: {
            select: {
              id: true,
              orgaoId: true,
              uf: true,
              municipio: true,
              municipioIbge: true,
              unidadePai: {
                select: {
                  id: true,
                  orgaoId: true,
                  uf: true,
                  municipio: true,
                  municipioIbge: true,
                  unidadePai: {
                    select: {
                      id: true,
                      orgaoId: true,
                      uf: true,
                      municipio: true,
                      municipioIbge: true,
                      unidadePai: {
                        select: {
                          id: true,
                          orgaoId: true,
                          uf: true,
                          municipio: true,
                          municipioIbge: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    orderBy: {
      dataInicio: "desc",
    },
  });
  const localidade = resolverLocalidadeUnidade(lotacao?.unidade ?? null);

  return {
    orgaoId: servidor?.orgaoId ?? lotacao?.unidade.orgaoId ?? null,
    ...localidade,
  };
}

function localidadeServidorNoDia(params: {
  orgaoId: string | null;
  lotacoes: LotacaoComLocalidade[];
  dataReferencia: Date;
}): LocalidadeServidor {
  const dataReferencia = normalizarDataReferencia(params.dataReferencia);
  const lotacao = params.lotacoes.find((item) => {
    const inicio = normalizarDataReferencia(item.dataInicio);
    const fim = item.dataFim ? normalizarDataReferencia(item.dataFim) : null;

    return inicio <= dataReferencia && (!fim || fim >= dataReferencia);
  });
  const localidade = resolverLocalidadeUnidade(lotacao?.unidade ?? null);

  return {
    orgaoId: params.orgaoId ?? lotacao?.unidade.orgaoId ?? null,
    ...localidade,
  };
}

export async function carregarLocalidadesServidorPeriodo(params: {
  servidorId?: string | null;
  inicio: Date;
  fimExclusivo: Date;
}) {
  const localidadesPorData = new Map<string, LocalidadeServidor | null>();

  if (!params.servidorId) {
    return localidadesPorData;
  }

  const [servidor, lotacoes] = await Promise.all([
    prisma.servidor.findUnique({
      where: {
        id: params.servidorId,
      },
      select: {
        orgaoId: true,
      },
    }),
    prisma.lotacao.findMany({
      where: {
        servidorId: params.servidorId,
        status: "ATIVO",
        dataInicio: {
          lt: params.fimExclusivo,
        },
        OR: [
          { dataFim: null },
          {
            dataFim: {
              gte: params.inicio,
            },
          },
        ],
      },
      select: {
        dataInicio: true,
        dataFim: true,
        unidade: {
          select: {
            id: true,
            orgaoId: true,
            uf: true,
            municipio: true,
            municipioIbge: true,
            unidadePai: {
              select: {
                id: true,
                orgaoId: true,
                uf: true,
                municipio: true,
                municipioIbge: true,
                unidadePai: {
                  select: {
                    id: true,
                    orgaoId: true,
                    uf: true,
                    municipio: true,
                    municipioIbge: true,
                    unidadePai: {
                      select: {
                        id: true,
                        orgaoId: true,
                        uf: true,
                        municipio: true,
                        municipioIbge: true,
                        unidadePai: {
                          select: {
                            id: true,
                            orgaoId: true,
                            uf: true,
                            municipio: true,
                            municipioIbge: true,
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: {
        dataInicio: "desc",
      },
    }),
  ]);
  const cursor = normalizarDataReferencia(params.inicio);
  const fim = normalizarDataReferencia(params.fimExclusivo);

  while (cursor < fim) {
    localidadesPorData.set(
      chaveData(cursor),
      localidadeServidorNoDia({
        orgaoId: servidor?.orgaoId ?? null,
        lotacoes,
        dataReferencia: cursor,
      }),
    );
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return localidadesPorData;
}

function eventoAplicavelAoServidor(
  evento: EventoCalendarioInstitucionalPeriodo,
  localidade: LocalidadeServidor | null,
) {
  const abrangencia = evento.abrangencia ?? "NACIONAL";

  if (abrangencia === "NACIONAL") {
    return true;
  }

  if (!localidade) {
    return false;
  }

  if (abrangencia === "ESTADUAL") {
    return Boolean(
      evento.uf && localidade.uf === evento.uf.trim().toUpperCase(),
    );
  }

  if (abrangencia === "MUNICIPAL") {
    const mesmoEstado = Boolean(
      evento.uf && localidade.uf === evento.uf.trim().toUpperCase(),
    );
    const mesmoIbge =
      evento.municipioIbge &&
      localidade.municipioIbge &&
      evento.municipioIbge.trim() === localidade.municipioIbge;
    const mesmoMunicipio =
      evento.municipio &&
      localidade.municipio &&
      normalizarTextoLocalidade(evento.municipio) === localidade.municipio;

    return mesmoEstado && Boolean(mesmoIbge || mesmoMunicipio);
  }

  if (abrangencia === "ORGAO") {
    return Boolean(evento.orgaoId && evento.orgaoId === localidade.orgaoId);
  }

  if (abrangencia === "UNIDADE") {
    return Boolean(
      evento.unidadeId && localidade.unidadeIds.includes(evento.unidadeId),
    );
  }

  return false;
}

function eventoVigenteNaData(
  evento: EventoCalendarioInstitucionalPeriodo,
  dataReferencia: Date,
) {
  const data = normalizarDataReferencia(dataReferencia);
  const inicio = normalizarDataReferencia(evento.dataReferencia);
  const fim = normalizarDataReferencia(evento.dataFim ?? evento.dataReferencia);

  return inicio <= data && fim >= data;
}

const prioridadeAbrangencia: Record<string, number> = {
  NACIONAL: 1,
  ESTADUAL: 2,
  ORGAO: 3,
  MUNICIPAL: 4,
  UNIDADE: 5,
};

function classificarPorRecesso(
  dataReferencia: Date,
  recesso: RecessoForenseLite,
): ClassificacaoDiaInstitucional {
  return {
    dataReferencia: normalizarDataReferencia(dataReferencia),
    tipo: "RECESSO_FORENSE",
    descricao: `Recesso forense ${recesso.ano}`,
    fonte: "RECESSO_FORENSE",
    contaComoDiaUtil: false,
    geraApuracaoRegular: false,
    recessoForenseId: recesso.id,
  };
}

function encontrarRecesso(
  dataReferencia: Date,
  recessos: RecessoForenseLite[],
  localidade?: LocalidadeServidor | null,
) {
  const dataNormalizada = normalizarDataReferencia(dataReferencia);

  return recessos.find(
    (recesso) =>
      (localidade?.orgaoId
        ? recesso.orgaoId === localidade.orgaoId
        : recesso.orgaoId === null) &&
      normalizarDataReferencia(recesso.dataInicio) <= dataNormalizada &&
      normalizarDataReferencia(recesso.dataFim) >= dataNormalizada,
  );
}

async function carregarEventoDoDia(
  dataReferencia: Date,
  precarregado?: CalendarioInstitucionalPrecarregado,
  servidorId?: string | null,
  localidadePrecarregada?: LocalidadeServidor | null,
  db?: Prisma.TransactionClient,
) {
  const eventosPrecarregados = precarregado?.eventosPorData.get(
    chaveData(dataReferencia),
  );
  let eventos: EventoCalendarioInstitucionalPeriodo[] = [];

  if (precarregado) {
    eventos = Array.isArray(eventosPrecarregados)
      ? eventosPrecarregados
      : eventosPrecarregados
        ? [eventosPrecarregados]
        : [];
  } else {
    const eventosDoDia = await listarEventosCalendarioInstitucionalNoPeriodo(
      dataReferencia,
      fimExclusivo(dataReferencia),
      db,
    );

    if (Array.isArray(eventosDoDia)) {
      eventos = eventosDoDia;
    } else {
      const eventoNacional =
        await buscarEventoCalendarioInstitucionalPorData(dataReferencia, db);
      eventos = eventoNacional ? [eventoNacional] : [];
    }
  }
  const ativos = eventos.filter(
    (evento) => evento.ativo && eventoVigenteNaData(evento, dataReferencia),
  );

  if (ativos.length === 0) {
    return null;
  }

  const localidade =
    localidadePrecarregada === undefined
      ? await resolverLocalidadeServidor({
          servidorId,
          dataReferencia,
        })
      : localidadePrecarregada;

  return (
    ativos
      .filter((evento) => eventoAplicavelAoServidor(evento, localidade))
      .sort((a, b) => {
        const prioridadeA =
          prioridadeAbrangencia[a.abrangencia ?? "NACIONAL"] ?? 0;
        const prioridadeB =
          prioridadeAbrangencia[b.abrangencia ?? "NACIONAL"] ?? 0;

        return prioridadeB - prioridadeA;
      })[0] ?? null
  );
}

async function carregarRecessoDoDia(
  dataReferencia: Date,
  precarregado?: CalendarioInstitucionalPrecarregado,
  localidade?: LocalidadeServidor | null,
  db?: Prisma.TransactionClient,
) {
  if (precarregado) {
    return (
      encontrarRecesso(dataReferencia, precarregado.recessos, localidade) ??
      null
    );
  }

  const recessos = await listarRecessosForensesNoPeriodo(
    dataReferencia,
    fimExclusivo(dataReferencia),
    localidade?.orgaoId ? { orgaoIdsPermitidos: [localidade.orgaoId] } : {},
    db,
  );

  return encontrarRecesso(dataReferencia, recessos, localidade) ?? null;
}

export async function carregarCalendarioInstitucionalPeriodo(
  params: { inicio: Date; fimExclusivo: Date },
  db?: Prisma.TransactionClient,
): Promise<CalendarioInstitucionalPrecarregado> {
  const [eventos, recessos] = await Promise.all([
    listarEventosCalendarioInstitucionalNoPeriodo(
      params.inicio,
      params.fimExclusivo,
      db,
    ),
    listarRecessosForensesNoPeriodo(params.inicio, params.fimExclusivo, {}, db),
  ]);

  return {
    eventosPorData: eventos.reduce((mapa, evento) => {
      const cursor = normalizarDataReferencia(
        evento.dataReferencia < params.inicio
          ? params.inicio
          : evento.dataReferencia,
      );
      const limite = normalizarDataReferencia(
        evento.dataFim ?? evento.dataReferencia,
      );
      while (cursor <= limite && cursor < params.fimExclusivo) {
        const chave = chaveData(cursor);
        const eventosData = mapa.get(chave) ?? [];
        eventosData.push(evento);
        mapa.set(chave, eventosData);
        cursor.setUTCDate(cursor.getUTCDate() + 1);
      }
      return mapa;
    }, new Map<string, EventoCalendarioInstitucionalPeriodo[]>()),
    recessos,
  };
}

export async function classificarDiaInstitucional(
  dataReferencia: Date,
  precarregado?: CalendarioInstitucionalPrecarregado,
  servidorId?: string | null,
  localidadePrecarregada?: LocalidadeServidor | null,
  db?: Prisma.TransactionClient,
): Promise<ClassificacaoDiaInstitucional> {
  const localidade =
    localidadePrecarregada === undefined
      ? await resolverLocalidadeServidor({ servidorId, dataReferencia }, db)
      : localidadePrecarregada;
  const recesso = await carregarRecessoDoDia(
    dataReferencia,
    precarregado,
    localidade,
    db,
  );

  if (recesso) {
    return classificarPorRecesso(dataReferencia, recesso);
  }

  const evento = await carregarEventoDoDia(
    dataReferencia,
    precarregado,
    servidorId,
    localidade,
    db,
  );

  if (evento) {
    return classificarPorEvento(dataReferencia, evento);
  }

  return classificarPorDiaSemana(dataReferencia);
}
