import { prisma } from "@/shared/infrastructure/database/prisma";
import type { Prisma } from "@/generated/prisma/client";
import {
  prismaListagem,
  whereOrganizacaoVisivelNaTransacao,
} from "@/shared/infrastructure/database/prisma-listagem";

type EscopoServidoresRecesso = {
  servidorIdsPermitidos?: string[];
  orgaoIdsPermitidos?: string[];
  exibirTodasConvocacoes?: boolean;
};

function filtroOrgaosPermitidos(orgaoIdsPermitidos?: string[]) {
  return orgaoIdsPermitidos
    ? {
        orgaoId: {
          in: orgaoIdsPermitidos,
        },
      }
    : {};
}

export async function obterIdRecessoAtual(orgaoIdsPermitidos?: string[]) {
  const anos = await prismaListagem.recessoForense.findMany({
    where: filtroOrgaosPermitidos(orgaoIdsPermitidos),
    orderBy: { ano: "desc" },
    select: { id: true, status: true },
  });
  return (anos.find((r) => !["CANCELADO", "FECHADO"].includes(r.status)) ?? anos[0])?.id;
}

export async function listarRecessosForenses(
  params: {
    orgaoIdsPermitidos?: string[];
  } = {},
) {
  return prismaListagem.recessoForense.findMany({
    where: filtroOrgaosPermitidos(params.orgaoIdsPermitidos),
    orderBy: { ano: "desc" },
    include: {
      orgao: { select: { sigla: true } },
      convocacoes: { select: { numeroPortaria: true, status: true } },
      convocados: { select: { dataConvocacao: true, escolha: true } },
      homologacoes: { select: { status: true } },
    },
  });
}

export async function buscarRecessoForensePorId(
  id: string,
  params: EscopoServidoresRecesso = {},
) {
  const filtroServidores = params.servidorIdsPermitidos
    ? { servidorId: { in: params.servidorIdsPermitidos } }
    : {};
  const filtroConvocacoes =
    params.servidorIdsPermitidos && !params.exibirTodasConvocacoes
      ? {
          convocados: {
            some: {
              servidorId: {
                in: params.servidorIdsPermitidos,
              },
            },
          },
        }
      : {};

  return prisma.recessoForense.findFirst({
    where: {
      id,
      ...filtroOrgaosPermitidos(params.orgaoIdsPermitidos),
    },
    include: {
      orgao: true,
      criadoPor: true,
      fechadoPor: true,
      convocacoes: {
        where: filtroConvocacoes,
        orderBy: { criadoEm: "desc" },
        include: {
          unidade: true,
          chefiaResponsavel: {
            include: {
              usuario: true,
            },
          },
          convocados: {
            where: filtroServidores,
            include: {
              servidor: {
                include: {
                  usuario: true,
                  lotacoes: {
                    where: { status: "ATIVO" },
                    take: 1,
                    include: { unidade: true },
                  },
                },
              },
            },
            orderBy: [{ dataConvocacao: "asc" }],
          },
        },
      },
      convocados: {
        where: filtroServidores,
        include: {
          servidor: {
            include: {
              usuario: true,
              lotacoes: {
                where: { status: "ATIVO" },
                take: 1,
                include: { unidade: true },
              },
            },
          },
          convocacao: true,
        },
        orderBy: [{ dataConvocacao: "asc" }],
      },
      homologacoes: {
        where: filtroServidores,
        include: {
          servidor: {
            include: { usuario: true },
          },
          homologadoPor: true,
          aceitoSecadPor: true,
        },
        orderBy: [{ mesReferencia: "asc" }, { criadoEm: "desc" }],
      },
    },
  });
}

export async function buscarRecessoForensePorAno(
  ano: number,
  orgaoId?: string | null,
) {
  return prisma.recessoForense.findFirst({
    where: { ano, orgaoId: orgaoId ?? null },
  });
}

export async function listarRecessosForensesNoPeriodo(
  inicio: Date,
  fimExclusivo: Date,
  params: {
    orgaoIdsPermitidos?: string[];
  } = {},
  tx?: Prisma.TransactionClient,
) {
  const db = tx ?? prismaListagem;
  return db.recessoForense.findMany({
    where: {
      ...(tx &&
        (await whereOrganizacaoVisivelNaTransacao("RecessoForense", tx))),
      ...filtroOrgaosPermitidos(params.orgaoIdsPermitidos),
      status: {
        not: "CANCELADO",
      },
      dataInicio: {
        lt: fimExclusivo,
      },
      dataFim: {
        gte: inicio,
      },
    },
    orderBy: [{ dataInicio: "asc" }, { ano: "asc" }],
  });
}

const pessoaEscala = {
  id: true, matricula: true, nomeFuncional: true, usuario:{select:{nome:true}},
} as const;

// Projeção usada pelo editor local. Não serializar a ficha funcional nem a conta.
export async function carregarEditorRecesso(id:string, params:EscopoServidoresRecesso) {
  const filtro = params.servidorIdsPermitidos ? {servidorId:{in:params.servidorIdsPermitidos}} : {};
  return prisma.recessoForense.findFirst({
    where:{id,...filtroOrgaosPermitidos(params.orgaoIdsPermitidos)},
    select:{id:true, ano:true, orgaoId:true, emConferencia:true, dataInicio:true, dataFim:true,
      convocacoes:{
        where: params.servidorIdsPermitidos && !params.exibirTodasConvocacoes ? {convocados:{some:filtro}} : {},
        orderBy:{criadoEm:"desc"},
        select:{
          id:true, numeroPortaria:true, dataPortaria:true, descricao:true, limiteDiarioMinutos:true,
          unidadeId:true, unidade:{select:{sigla:true,nome:true}}, chefiaResponsavelId:true,
          chefiaResponsavel:{select:{usuario:{select:{nome:true}}}}, status:true,
          convocados:{where:{...filtro,status:{not:"CANCELADO"}},orderBy:{dataConvocacao:"asc"},
            select:{id:true, atualizadoEm:true, escolha:true, status:true, minutosPrevistos:true, minutosTrabalhados:true,
              chefiaId:true, dataConvocacao:true, servidor:{select:{...pessoaEscala,
                lotacoes:{where:{status:"ATIVO"},take:1,orderBy:{dataInicio:"desc"},select:{unidade:{select:{id:true,sigla:true}}}}
              }}
            }
          }
        }
      }
    }
  });
}

export async function listarUnidadesParaRecesso(
  params: {
    orgaoIdsPermitidos?: string[];
  } = {},
) {
  return prismaListagem.unidadeOrganizacional.findMany({
    where: {
      ativo: true,
      ...(params.orgaoIdsPermitidos?.length
        ? { orgaoId: { in: params.orgaoIdsPermitidos } }
        : {}),
    },
    select:{id:true,sigla:true,nome:true,unidadePaiId:true},
    orderBy: [{ sigla: "asc" }],
  });
}

export async function listarServidoresParaRecesso(
  params: EscopoServidoresRecesso = {},
) {
  return prismaListagem.servidor.findMany({
    where: {
      ativo: true,
      ...(params.servidorIdsPermitidos
        ? { id: { in: params.servidorIdsPermitidos } }
        : {}),
      ...(params.orgaoIdsPermitidos?.length
        ? { orgaoId: { in: params.orgaoIdsPermitidos } }
        : {}),
    },
    select: pessoaEscala,
    orderBy: [{ matricula: "asc" }],
  });
}

export async function buscarServidorPorUsuarioId(usuarioId: string) {
  return prisma.servidor.findUnique({
    where: { usuarioId },
    include: {
      usuario: true,
    },
  });
}

export async function listarRecessosDoServidor(usuarioId: string) {
  const servidor = await buscarServidorPorUsuarioId(usuarioId);

  if (!servidor) {
    return [];
  }

  return prismaListagem.recessoForense.findMany({
    where: {
      OR: [
        {
          convocados: {
            some: {
              servidorId: servidor.id,
            },
          },
        },
        {
          orgaoId: servidor.orgaoId,
          status: {
            in: ["ABERTO", "EM_CONVOCACAO", "EM_EXECUCAO"],
          },
        },
      ],
    },
    include: {
      convocados: {
        where: { servidorId: servidor.id },
        include: {
          convocacao: true,
        },
        orderBy: [{ dataConvocacao: "asc" }],
      },
      homologacoes: {
        where: { servidorId: servidor.id },
      },
    },
    orderBy: { ano: "desc" },
  });
}

export async function listarRecessosPorServidores(
  servidorIds: string[],
  params: { orgaoIdsPermitidos?: string[] } = {},
) {
  return prismaListagem.recessoForense.findMany({
    where: {
      ...filtroOrgaosPermitidos(params.orgaoIdsPermitidos),
      OR: [
        {
          convocados: {
            some: {
              servidorId: {
                in: servidorIds,
              },
            },
          },
        },
        {
          status: {
            in: ["ABERTO", "EM_CONVOCACAO", "EM_EXECUCAO"],
          },
        },
      ],
    },
    include: {
      orgao: { select: { sigla: true } },
      convocacoes: {
        where: {
          convocados: {
            some: {
              servidorId: {
                in: servidorIds,
              },
            },
          },
        },
      },
      convocados: {
        where: {
          servidorId: {
            in: servidorIds,
          },
        },
      },
      homologacoes: {
        where: {
          servidorId: {
            in: servidorIds,
          },
        },
      },
    },
    orderBy: { ano: "desc" },
  });
}

export async function listarEspelhoRecessoPorServidor(
  recessoId: string,
  servidorId: string,
  datas: Date[],
) {
  const pessoa = {
    select: {
      id: true,
      nomeFuncional: true,
      usuario: { select: { nome: true } },
    },
  };
  return prismaListagem.espelhoRecesso.findMany({
    where: {
      recessoId,
      servidorId,
      dataReferencia: { in: datas },
    },
    include: {
      convocado: {
        include: {
          chefia: pessoa,
          convocacao: { include: { chefiaResponsavel: pessoa } },
        },
      },
    },
    orderBy: [{ dataReferencia: "asc" }],
  });
}

export async function listarHomologacoesPendentesRecesso() {
  return prismaListagem.homologacaoRecesso.findMany({
    where: {
      status: {
        in: ["PENDENTE", "HOMOLOGADO"],
      },
    },
    include: {
      recesso: true,
      servidor: {
        include: {
          usuario: true,
          lotacoes: {
            where: { status: "ATIVO" },
            take: 1,
            include: { unidade: true },
          },
        },
      },
      homologadoPor: true,
      aceitoSecadPor: true,
    },
    orderBy: [{ criadoEm: "desc" }],
  });
}
