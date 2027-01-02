"use server";

import { filtroChefiaAtiva } from "@/modules/chefias/application/services/filtro-magistrado";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  exigirUmaDasPermissoesOuRedirecionar,
  usuarioPossuiAlgumaPermissaoNoPerfil,
} from "@/modules/auth/application/services/permissao.service";
import { obterEscopoOrgaoDaSessao } from "@/modules/auth/application/services/escopo-orgao.service";
import { prisma } from "@/shared/infrastructure/database/prisma";

import {
  aceitarRecessoSecadSchema,
  atualizarConvocacaoRecessoSchema,
  convocacaoRecessoSchema,
  convocadoRecessoLoteSchema,
  devolverHomologacaoRecessoSchema,
  escolhaRecessoSchema,
  fecharRecessoSchema,
  homologarRecessoSchema,
  recessoForenseSchema,
  type RecessoFormState,
} from "../schemas/recesso-forense.schema";
import {
  resolverEscopoServidoresRecesso,
  servidorEstaNoEscopoRecesso,
} from "../services/escopo-recesso-forense.service";
import { papelNaCompetencia } from "../services/decisao-recesso";
import { minutos, periodo } from "../services/apuracao-recesso";
import {
  ativos,
  carregarMes,
  gravarResumo,
} from "../services/fechamento-recesso";
import { criarDataUtc } from "../services/recesso-forense.service";

const estadoErro = (
  mensagem: string,
  erros?: Record<string, string[]>,
  campos?: Record<string, string | number | null | undefined>,
): RecessoFormState => ({
  sucesso: false,
  mensagem,
  erros,
  campos,
});

function texto(formData: FormData, campo: string) {
  return String(formData.get(campo) ?? "").trim();
}

function numero(formData: FormData, campo: string) {
  return Number(formData.get(campo) ?? 0);
}

function jsonArray(formData: FormData, campo: string) {
  const valor = texto(formData, campo);

  if (!valor) {
    return [];
  }

  try {
    const parsed = JSON.parse(valor);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function registrarAuditoria(
  tx: Pick<typeof prisma, "auditoriaEvento">,
  usuarioId: string | undefined,
  entidade: string,
  entidadeId: string,
  acao: string,
  dadosDepois?: unknown,
) {
  await tx.auditoriaEvento.create({
    data: {
      usuarioId,
      entidade,
      entidadeId,
      acao,
      dadosDepois: dadosDepois as object,
    },
  });
}

async function exigirServidorNoEscopoRecesso(
  permissao: {
    usuarioId?: string;
    perfilAtivoCodigo?: string | null;
    permissoes: string[];
  },
  servidorId: string,
) {
  const escopo = await resolverEscopoServidoresRecesso(permissao);

  if (!servidorEstaNoEscopoRecesso(servidorId, escopo.servidorIdsPermitidos)) {
    redirect("/acesso-negado?permissao=recesso%3Aescopo");
  }
}

async function validarPortariaNoOrgaoDoRecesso(params: {
  recessoId: string;
  unidadeId?: string | null;
  chefiaResponsavelId?: string | null;
}) {
  const recesso = await prisma.recessoForense.findUnique({
    where: { id: params.recessoId },
    select: { orgaoId: true, status: true },
  });
  if (recesso && ["FECHADO", "CANCELADO"].includes(recesso.status))
    return "Recesso encerrado ou cancelado.";

  if (!recesso?.orgaoId) {
    return "Recesso sem seccional vinculada. Regularize o cadastro antes de criar portarias.";
  }

  const escopoOrgao = await obterEscopoOrgaoDaSessao();

  if (!escopoOrgao.global && !escopoOrgao.orgaoIds.includes(recesso.orgaoId)) {
    return "Recesso fora do escopo do perfil ativo.";
  }

  if (params.unidadeId) {
    const unidade = await prisma.unidadeOrganizacional.findUnique({
      where: { id: params.unidadeId },
      select: { orgaoId: true },
    });

    if (unidade?.orgaoId !== recesso.orgaoId) {
      return "A unidade da portaria deve pertencer a mesma seccional do recesso.";
    }
  }

  if (params.chefiaResponsavelId) {
    const chefia = await prisma.servidor.findUnique({
      where: {
        id: params.chefiaResponsavelId,
        ...filtroChefiaAtiva(recesso.orgaoId),
      },
      select: { ativo: true },
    });

    if (!chefia?.ativo) {
      return "Selecione uma chefia ativa.";
    }
  }

  return null;
}

export async function criarRecessoForenseAction(
  _estadoAnterior: RecessoFormState,
  formData: FormData,
): Promise<RecessoFormState> {
  const permissao = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:gerenciar:global",
    "recesso:gerenciar:seccional",
  ]);

  const dados = {
    orgaoId: texto(formData, "orgaoId"),
    ano: numero(formData, "ano"),
    observacao: texto(formData, "observacao"),
  };

  const parsed = recessoForenseSchema.safeParse(dados);

  if (!parsed.success) {
    return estadoErro(
      "Verifique os campos do recesso.",
      parsed.error.flatten().fieldErrors,
      dados,
    );
  }

  const escopoOrgao = await obterEscopoOrgaoDaSessao();

  if (
    !escopoOrgao.global &&
    !escopoOrgao.orgaoIds.includes(parsed.data.orgaoId)
  ) {
    return estadoErro(
      "Seccional fora do escopo do perfil ativo.",
      { orgaoId: ["Seccional fora do escopo do perfil ativo."] },
      dados,
    );
  }

  const existente = await prisma.recessoForense.findFirst({
    where: { ano: parsed.data.ano, orgaoId: parsed.data.orgaoId },
  });

  if (existente) {
    return estadoErro(
      "Já existe recesso cadastrado para este ano.",
      { ano: ["Já existe recesso cadastrado para este ano."] },
      dados,
    );
  }

  const recesso = await prisma.$transaction(async (tx) => {
    const criado = await tx.recessoForense.create({
      data: {
        ano: parsed.data.ano,
        orgaoId: parsed.data.orgaoId,
        dataInicio: parsed.data.dataInicio,
        dataFim: parsed.data.dataFim,
        status: "ABERTO",
        observacao: parsed.data.observacao || null,
        criadoPorUsuarioId: permissao.usuarioId,
      },
    });

    await registrarAuditoria(
      tx,
      permissao.usuarioId,
      "RecessoForense",
      criado.id,
      "RECESSO_FORENSE_CRIADO",
      criado,
    );

    return criado;
  });

  revalidatePath("/recesso-forense");
  redirect(`/recesso-forense/${recesso.id}/convocacoes?nova=1#portaria`);
}

export async function criarConvocacaoRecessoAction(
  _estadoAnterior: RecessoFormState,
  formData: FormData,
): Promise<RecessoFormState> {
  const permissao = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:convocacao:global",
    "recesso:convocacao:seccional",
    "recesso:gerenciar:global",
    "recesso:gerenciar:seccional",
  ]);

  const dados = {
    recessoId: texto(formData, "recessoId"),
    limiteDiario: texto(formData, "limiteDiario"),
    numeroPortaria: texto(formData, "numeroPortaria"),
    dataPortaria: texto(formData, "dataPortaria"),
    unidadeId: texto(formData, "unidadeId"),
    chefiaResponsavelId: texto(formData, "chefiaResponsavelId"),
    descricao: texto(formData, "descricao"),
  };

  const parsed = convocacaoRecessoSchema.safeParse(dados);

  if (!parsed.success) {
    return estadoErro(
      "Verifique os campos da convocação.",
      parsed.error.flatten().fieldErrors,
      dados,
    );
  }

  const erroEscopoPortaria = await validarPortariaNoOrgaoDoRecesso({
    recessoId: parsed.data.recessoId,
    unidadeId: parsed.data.unidadeId || null,
    chefiaResponsavelId: parsed.data.chefiaResponsavelId || null,
  });

  if (erroEscopoPortaria) {
    return estadoErro(erroEscopoPortaria, undefined, dados);
  }

  const convocacao = await prisma.$transaction(async (tx) => {
    const criada = await tx.convocacaoRecesso.create({
      data: {
        recessoId: parsed.data.recessoId,
        limiteDiarioMinutos: minutos(parsed.data.limiteDiario),
        numeroPortaria: parsed.data.numeroPortaria,
        dataPortaria: parsed.data.dataPortaria
          ? criarDataUtc(parsed.data.dataPortaria)
          : null,
        unidadeId: parsed.data.unidadeId || null,
        chefiaResponsavelId: parsed.data.chefiaResponsavelId || null,
        descricao: parsed.data.descricao || null,
        status: "PUBLICADA",
        publicadoEm: new Date(),
        criadoPorUsuarioId: permissao.usuarioId,
      },
    });

    await tx.recessoForense.update({
      where: { id: parsed.data.recessoId },
      data: { status: "EM_CONVOCACAO" },
    });

    await registrarAuditoria(
      tx,
      permissao.usuarioId,
      "ConvocacaoRecesso",
      criada.id,
      "CONVOCACAO_RECESSO_CRIADA",
      criada,
    );

    return criada;
  });

  revalidatePath(`/recesso-forense/${parsed.data.recessoId}`);
  redirect(
    `/recesso-forense/${parsed.data.recessoId}/convocacoes?portaria=${convocacao.id}#nova-convocacao`,
  );
}

export async function atualizarConvocacaoRecessoAction(
  _estadoAnterior: RecessoFormState,
  formData: FormData,
): Promise<RecessoFormState> {
  const permissao = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:convocacao:global",
    "recesso:convocacao:seccional",
    "recesso:gerenciar:global",
    "recesso:gerenciar:seccional",
  ]);

  const dados = {
    convocacaoId: texto(formData, "convocacaoId"),
    recessoId: texto(formData, "recessoId"),
    limiteDiario: texto(formData, "limiteDiario"),
    numeroPortaria: texto(formData, "numeroPortaria"),
    dataPortaria: texto(formData, "dataPortaria"),
    unidadeId: texto(formData, "unidadeId"),
    chefiaResponsavelId: texto(formData, "chefiaResponsavelId"),
    descricao: texto(formData, "descricao"),
  };

  const parsed = atualizarConvocacaoRecessoSchema.safeParse(dados);

  if (!parsed.success) {
    return estadoErro(
      "Verifique os campos da convocação.",
      parsed.error.flatten().fieldErrors,
      dados,
    );
  }

  const existente = await prisma.convocacaoRecesso.findFirst({
    where: {
      id: parsed.data.convocacaoId,
      recessoId: parsed.data.recessoId,
    },
  });

  if (!existente) {
    return estadoErro("A portaria informada não pertence a este recesso.");
  }

  if (existente.status === "CANCELADA") {
    return estadoErro("Uma portaria cancelada não pode ser atualizada.");
  }

  const erroEscopoPortaria = await validarPortariaNoOrgaoDoRecesso({
    recessoId: parsed.data.recessoId,
    unidadeId: parsed.data.unidadeId || null,
    chefiaResponsavelId: parsed.data.chefiaResponsavelId || null,
  });

  if (erroEscopoPortaria) {
    return estadoErro(erroEscopoPortaria, undefined, dados);
  }

  const atualizada = await prisma.$transaction(async (tx) => {
    const registro = await tx.convocacaoRecesso.update({
      where: { id: existente.id },
      data: {
        limiteDiarioMinutos: minutos(parsed.data.limiteDiario),
        numeroPortaria: parsed.data.numeroPortaria,
        dataPortaria: parsed.data.dataPortaria
          ? criarDataUtc(parsed.data.dataPortaria)
          : null,
        unidadeId: parsed.data.unidadeId || null,
        chefiaResponsavelId: parsed.data.chefiaResponsavelId || null,
        descricao: parsed.data.descricao || null,
      },
    });

    await tx.auditoriaEvento.create({
      data: {
        usuarioId: permissao.usuarioId,
        entidade: "ConvocacaoRecesso",
        entidadeId: registro.id,
        acao: "CONVOCACAO_RECESSO_ATUALIZADA",
        dadosAntes: existente,
        dadosDepois: registro,
      },
    });

    return registro;
  });

  revalidatePath(`/recesso-forense/${parsed.data.recessoId}`);
  revalidatePath(`/recesso-forense/${parsed.data.recessoId}/convocacoes`);
  redirect(
    `/recesso-forense/${parsed.data.recessoId}/convocacoes?convocacao=${atualizada.id}`,
  );
}

export async function convocarServidorRecessoEmLoteAction(
  _estadoAnterior: RecessoFormState,
  formData: FormData,
): Promise<RecessoFormState> {
  const permissao = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:convocacao:global",
    "recesso:gerenciar:global",
    "recesso:convocacao:seccional",
    "recesso:gerenciar:seccional",
    "recesso:homologar:chefia",
  ]);

  const dados = {
    recessoId: texto(formData, "recessoId"),
    convocacaoId: texto(formData, "convocacaoId"),
    servidorId: texto(formData, "servidorId"),
    minutosPrevistos: numero(formData, "minutosPrevistos"),
    observacao: texto(formData, "observacao"),
    anoRecesso: numero(formData, "anoRecesso"),
    chefia12: texto(formData, "chefia12"),
    chefia1: texto(formData, "chefia1"),
    diasConvocados: jsonArray(formData, "diasConvocados"),
  };

  const parsed = convocadoRecessoLoteSchema.safeParse(dados);

  if (!parsed.success) {
    return estadoErro(
      "Verifique os dados da convocação em lote.",
      parsed.error.flatten().fieldErrors,
      {
        recessoId: dados.recessoId,
        convocacaoId: dados.convocacaoId,
        servidorId: dados.servidorId,
        minutosPrevistos: dados.minutosPrevistos,
        observacao: dados.observacao,
        anoRecesso: dados.anoRecesso,
      },
    );
  }

  await exigirServidorNoEscopoRecesso(permissao, parsed.data.servidorId);

  const d = parsed.data;
  const portaria = await prisma.convocacaoRecesso.findFirst({
    where: {
      id: d.convocacaoId,
      recessoId: d.recessoId,
      status: "PUBLICADA",
      recesso: {
        ano: d.anoRecesso,
        status: { notIn: ["FECHADO", "CANCELADO"] },
      },
    },
    include: { recesso: true },
  });
  if (!portaria || !portaria.recesso.orgaoId)
    return estadoErro("Portaria indisponível para esta convocação.");
  const orgaoId = portaria.recesso.orgaoId;
  const escopo = await obterEscopoOrgaoDaSessao();
  if (!escopo.global && !escopo.orgaoIds.includes(orgaoId))
    return estadoErro("Recesso fora da seccional.");
  const chefe = (data: string) =>
    (data.slice(5, 7) === "12" ? d.chefia12 : d.chefia1) ||
    portaria.chefiaResponsavelId;
  const ids = new Set(d.diasConvocados.map((dia) => chefe(dia.dataConvocacao)));
  if (
    ids.has(null) ||
    ids.has(d.servidorId) ||
    (await prisma.servidor.count({
      where: {
        ativo: true,
        OR: [
          { id: d.servidorId, orgaoId },
          {
            id: { in: Array.from(ids) as string[] },
            ...filtroChefiaAtiva(orgaoId),
          },
        ],
      },
    })) !==
      ids.size + 1
  )
    return estadoErro(
      "O convocado deve estar ativo na seccional. Selecione outro servidor ativo como chefia de cada competência.",
    );
  const datas = d.diasConvocados.map((dia) => dia.dataConvocacao);
  if (new Set(datas).size !== datas.length)
    return estadoErro("Data duplicada.");
  const editar = texto(formData, "editarServidor") === d.servidorId;
  const confirmados = new Set(formData.getAll("transferir"));
  const resultado = await prisma
    .$transaction(
      async (tx) => {
        const fechados = await tx.homologacaoRecesso.findMany({
          where: {
            servidorId: d.servidorId,
            recessoId: d.recessoId,
            status: { in: ["PENDENTE", "HOMOLOGADO", "ACEITO_SECAD"] },
          },
          select: { mesReferencia: true },
        });
        const outros = await tx.convocadoRecesso.findMany({
          where: {
            ...ativos,
            recessoId: d.recessoId,
            servidorId: d.servidorId,
          },
          include: { convocacao: true },
        });
        if (
          datas.some(
            (data) =>
              fechados.some(
                (h) => h.mesReferencia === Number(data.slice(5, 7)),
              ) &&
              !outros.some(
                (o) => o.dataConvocacao.toISOString().slice(0, 10) === data,
              ),
          )
        )
          return estadoErro(
            "Não é possível incluir datas em competência já enviada.",
          );
        if (editar) {
          const versao = outros
            .filter((o) => o.convocacaoId === d.convocacaoId)
            .map((o) => o.id + ":" + o.atualizadoEm.toISOString())
            .sort();
          if (
            !versao.length ||
            JSON.stringify(versao) !== texto(formData, "versaoDias")
          )
            return estadoErro(
              "A convocação mudou. Reabra a edição antes de salvar.",
            );
        }
        const transferencias = [];
        for (const item of outros) {
          const data = item.dataConvocacao.toISOString().slice(0, 10);
          if (item.convocacaoId === d.convocacaoId) {
            if (!editar) {
              if (datas.includes(data))
                return estadoErro(
                  "Data já vinculada a esta portaria. Use Editar para alterá-la.",
                );
              if (
                datas.some((x) => x.slice(0, 7) === data.slice(0, 7)) &&
                chefe(data) !==
                  (item.chefiaId ?? item.convocacao.chefiaResponsavelId)
              )
                return estadoErro("Mantenha a mesma chefia na competência.");
              continue;
            }
            if (
              fechados.some(
                (h) => h.mesReferencia === Number(data.slice(5, 7)),
              ) ||
              !["CONVOCADO", "DEVOLVIDO"].includes(item.status)
            ) {
              const dia = d.diasConvocados.find(
                (x) => x.dataConvocacao === data,
              );
              if (
                !dia ||
                dia.escolha !== item.escolha ||
                dia.minutosPrevistos !== item.minutosPrevistos ||
                chefe(data) !==
                  (item.chefiaId ?? item.convocacao.chefiaResponsavelId)
              )
                return estadoErro(
                  "Não altere datas já enviadas para homologação.",
                );
            }
          } else if (datas.includes(data)) {
            if (
              editar ||
              !confirmados.has(item.id + ":" + item.convocacaoId + ":" + data)
            )
              return estadoErro(
                "Confirme a transferência em uma nova convocação para a portaria de destino.",
              );
            if (
              !["CONVOCADO", "DEVOLVIDO"].includes(item.status) ||
              fechados.some((h) => h.mesReferencia === Number(data.slice(5, 7)))
            )
              return estadoErro(
                "Não é possível transferir uma data já enviada para homologação.",
              );
            transferencias.push({
              id: item.id,
              data,
              portariaAnterior: item.convocacaoId,
              numeroAnterior: item.convocacao.numeroPortaria,
              minutosPrevistos: item.minutosPrevistos,
              escolha: item.escolha,
              chefiaId: item.chefiaId,
              observacao: item.observacao,
            });
          } else if (
            datas.some(
              (x) =>
                x.slice(0, 7) === data.slice(0, 7) &&
                chefe(data) !==
                  (item.chefiaId ?? item.convocacao.chefiaResponsavelId),
            )
          )
            return estadoErro(
              "Já existe convocação nessa data ou outra chefia na competência.",
            );
        }
        const registros = [];
        const datasSelecionadas = parsed.data.diasConvocados.map((dia) =>
          criarDataUtc(dia.dataConvocacao),
        );

        const convocadosRemovidos = !editar
          ? []
          : await tx.convocadoRecesso.findMany({
              where: {
                recessoId: parsed.data.recessoId,
                convocacaoId: parsed.data.convocacaoId,
                servidorId: parsed.data.servidorId,
                status: { in: ["CONVOCADO", "DEVOLVIDO"] },
                dataConvocacao: {
                  notIn: datasSelecionadas,
                },
              },
              select: {
                id: true,
              },
            });

        if (convocadosRemovidos.length > 0) {
          const convocadosRemovidosIds = convocadosRemovidos.map(
            (item) => item.id,
          );

          await tx.espelhoRecesso.deleteMany({
            where: {
              convocadoId: {
                in: convocadosRemovidosIds,
              },
            },
          });

          await tx.convocadoRecesso.deleteMany({
            where: {
              id: {
                in: convocadosRemovidosIds,
              },
            },
          });
        }

        for (const dia of parsed.data.diasConvocados) {
          const dataConvocacao = criarDataUtc(dia.dataConvocacao);
          const anterior = outros.find(
            (x) => +x.dataConvocacao === +dataConvocacao,
          );
          if (
            anterior &&
            (fechados.some(
              (h) => h.mesReferencia === dataConvocacao.getUTCMonth() + 1,
            ) ||
              !["CONVOCADO", "DEVOLVIDO"].includes(anterior.status))
          ) {
            registros.push(anterior);
            continue;
          }

          if (anterior && anterior.convocacaoId !== d.convocacaoId) {
            await tx.convocadoRecesso.update({
              where: { id: anterior.id },
              data: { convocacaoId: d.convocacaoId },
            });
          }
          const convocado = await tx.convocadoRecesso.upsert({
            where: {
              convocacaoId_servidorId_dataConvocacao: {
                convocacaoId: parsed.data.convocacaoId,
                servidorId: parsed.data.servidorId,
                dataConvocacao,
              },
            },
            update: {
              escolha: dia.escolha,
              chefiaId: chefe(dia.dataConvocacao),
              minutosPrevistos: dia.minutosPrevistos,
              observacao: parsed.data.observacao || undefined,
            },
            create: {
              recessoId: parsed.data.recessoId,
              convocacaoId: parsed.data.convocacaoId,
              servidorId: parsed.data.servidorId,
              dataConvocacao,
              escolha: dia.escolha,
              chefiaId: chefe(dia.dataConvocacao),
              minutosPrevistos: dia.minutosPrevistos,
              observacao: parsed.data.observacao || null,
            },
          });

          await tx.espelhoRecesso.upsert({
            where: {
              recessoId_servidorId_dataReferencia: {
                recessoId: parsed.data.recessoId,
                servidorId: parsed.data.servidorId,
                dataReferencia: dataConvocacao,
              },
            },
            update: {
              convocadoId: convocado.id,
              status: "CONVOCADO",
              escolha: convocado.escolha,
            },
            create: {
              recessoId: parsed.data.recessoId,
              servidorId: parsed.data.servidorId,
              convocadoId: convocado.id,
              dataReferencia: dataConvocacao,
              status: "CONVOCADO",
              escolha: convocado.escolha,
            },
          });

          registros.push(convocado);
        }

        await registrarAuditoria(
          tx,
          permissao.usuarioId,
          "ConvocacaoRecesso",
          parsed.data.convocacaoId,
          "SERVIDOR_CONVOCADO_RECESSO_LOTE",
          {
            recessoId: parsed.data.recessoId,
            servidorId: parsed.data.servidorId,
            transferencias,
            totalDias: registros.length,
            totalDiasRemovidos: convocadosRemovidos.length,
            datas: registros.map((item) => ({
              id: item.id,
              dataConvocacao: item.dataConvocacao,
              escolha: item.escolha,
              chefiaId: item.chefiaId,
              minutosPrevistos: item.minutosPrevistos,
            })),
          },
        );

        return registros;
      },
      { isolationLevel: "Serializable" },
    )
    .catch((erro: unknown) => {
      if (
        erro &&
        typeof erro === "object" &&
        "code" in erro &&
        ["P2034", "P2002"].includes(String(erro.code))
      )
        return estadoErro(
          "Conflito de convocações. Atualize a página e confira as datas.",
        );
      throw erro;
    });
  if (!Array.isArray(resultado)) return resultado;
  const convocados = resultado;

  revalidatePath(`/recesso-forense/${parsed.data.recessoId}`);
  revalidatePath(`/recesso-forense/${parsed.data.recessoId}/convocacoes`);
  revalidatePath(`/recesso-forense/${parsed.data.recessoId}/espelho`);

  return {
    sucesso: true,
    mensagem: `${convocados.length} data(s) de convocação salvas com sucesso.`,
  };
}

export async function escolherCompensacaoRecessoAction(formData: FormData) {
  const permissao = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:fechar:proprio",
    "recesso:gerenciar:global",
    "recesso:gerenciar:seccional",
  ]);

  const parsed = escolhaRecessoSchema.parse({
    convocadoId: texto(formData, "convocadoId"),
    escolha: texto(formData, "escolha"),
  });

  const podeGerenciar = usuarioPossuiAlgumaPermissaoNoPerfil(
    permissao.perfilAtivoCodigo,
    permissao.permissoes,
    ["recesso:gerenciar:global", "recesso:gerenciar:seccional"],
  );

  const servidorSessao = permissao.usuarioId
    ? await prisma.servidor.findUnique({
        where: { usuarioId: permissao.usuarioId },
      })
    : null;

  const convocadoAtual = await prisma.convocadoRecesso.findUnique({
    where: { id: parsed.convocadoId },
    include: { recesso: { select: { orgaoId: true } } },
  });

  if (
    !convocadoAtual ||
    (!podeGerenciar && convocadoAtual.servidorId !== servidorSessao?.id)
  ) {
    redirect("/acesso-negado?permissao=recesso%3Afechar%3Aproprio");
  }

  if (podeGerenciar) {
    const escopo = await obterEscopoOrgaoDaSessao();
    const orgao = convocadoAtual.recesso.orgaoId;
    if (!orgao || (!escopo.global && !escopo.orgaoIds.includes(orgao)) ||
        (permissao.seccionalId && permissao.seccionalId !== orgao))
      redirect("/acesso-negado");
  }

  const convocado = await prisma.$transaction(async (tx) => {
    const atualizado = await tx.convocadoRecesso.update({
      where: {
        id: parsed.convocadoId,
        status: { in: ["CONVOCADO", "DEVOLVIDO"] },
      },
      data: { escolha: parsed.escolha },
    });

    await tx.espelhoRecesso.updateMany({
      where: { convocadoId: atualizado.id },
      data: { escolha: parsed.escolha },
    });

    await registrarAuditoria(
      tx,
      permissao.usuarioId,
      "ConvocadoRecesso",
      atualizado.id,
      "ESCOLHA_RECESSO_ALTERADA",
      atualizado,
    );

    return atualizado;
  });

  revalidatePath(`/recesso-forense/${convocado.recessoId}`);
}

export async function fecharRecessoServidorAction(formData: FormData) {
  const permissao = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:fechar:proprio",
  ]);

  const parsed = fecharRecessoSchema.parse({
    recessoId: texto(formData, "recessoId"),
    servidorId: texto(formData, "servidorId"),
    mesReferencia: numero(formData, "mesReferencia"),
    observacaoServidor: texto(formData, "observacaoServidor"),
  });

  const servidorSessao = permissao.usuarioId
    ? await prisma.servidor.findUnique({
        where: { usuarioId: permissao.usuarioId },
      })
    : null;

  if (!servidorSessao?.ativo || parsed.servidorId !== servidorSessao.id) {
    redirect("/acesso-negado?permissao=recesso%3Afechar%3Aproprio");
  }

  await prisma.$transaction(
    async (tx) => {
      const recesso = await tx.recessoForense.findUniqueOrThrow({
        where: { id: parsed.recessoId },
      });
      const mes = await carregarMes(
        tx,
        parsed.servidorId,
        recesso.ano + Number(parsed.mesReferencia === 1),
        parsed.mesReferencia,
        parsed.recessoId,
      );
      if (!mes || !permissao.usuarioId)
        throw new Error("Não há convocação nesta competência.");
      await gravarResumo(
        tx,
        mes,
        permissao.usuarioId,
        parsed.observacaoServidor,
      );
    },
    { isolationLevel: "Serializable" },
  );
  revalidatePath("/recesso-forense", "layout");
  redirect(
    "/recesso-forense/" +
      parsed.recessoId +
      "/espelho?servidor=" +
      parsed.servidorId +
      "#mes-" +
      parsed.mesReferencia,
  );
}

export async function alterarChefiaRecessoAction(
  _estado: RecessoFormState,
  formData: FormData,
): Promise<RecessoFormState> {
  const permissao = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:convocacao:global",
    "recesso:convocacao:seccional",
    "recesso:gerenciar:global",
    "recesso:gerenciar:seccional",
  ]);
  const dados = z
    .object({
      recessoId: z.string().uuid(),
      servidorIds: z.array(z.string().uuid()).nonempty(),
      chefiaId: z.string().uuid(),
      mes: z.enum(["1", "12", "ambas"]),
    })
    .safeParse({
      ...Object.fromEntries(formData),
      servidorIds: formData.getAll("servidorId"),
    });
  if (!dados.success)
    return estadoErro(
      "Selecione os convocados, a competência e uma chefia ativa.",
    );
  const { recessoId, chefiaId, mes } = dados.data;
  const ids = [...new Set(dados.data.servidorIds)];
  if (ids.includes(chefiaId))
    return estadoErro("O servidor não pode homologar a própria frequência.");
  const { servidorIdsPermitidos } =
    await resolverEscopoServidoresRecesso(permissao);
  if (ids.some((id) => !servidorEstaNoEscopoRecesso(id, servidorIdsPermitidos)))
    redirect("/acesso-negado?permissao=recesso%3Aescopo");
  const escopo = await obterEscopoOrgaoDaSessao();
  const resultado = await prisma
    .$transaction(
      async (tx) => {
        const recesso = await tx.recessoForense.findUnique({
          where: { id: recessoId },
          select: { ano: true, orgaoId: true },
        });
        if (
          !recesso?.orgaoId ||
          (!escopo.global && !escopo.orgaoIds.includes(recesso.orgaoId))
        )
          return estadoErro("Recesso fora da seccional autorizada.");
        const chefe = await tx.servidor.findFirst({
          where: { id: chefiaId, ...filtroChefiaAtiva(recesso.orgaoId) },
          select: { id: true },
        });
        if (!chefe) return estadoErro("Selecione uma chefia ativa.");
        const where = {
          ...ativos,
          servidorId: ids.length === 1 ? ids[0] : { in: ids },
          recessoId,
          dataConvocacao:
            mes === "ambas"
              ? {
                  gte: periodo(recesso.ano, 12).gte,
                  lte: periodo(recesso.ano + 1, 1).lte,
                }
              : periodo(recesso.ano + Number(mes === "1"), Number(mes)),
        };
        const dias = await tx.convocadoRecesso.findMany({
          where,
          select: {
            id: true,
            atualizadoEm: true,
            servidorId: true,
            dataConvocacao: true,
            chefiaId: true,
            convocacao: { select: { chefiaResponsavelId: true } },
          },
        });
        const versao = dias
          .map(
            (d) =>
              d.id +
              ":" +
              d.atualizadoEm.toISOString() +
              ":" +
              (d.chefiaId ?? d.convocacao.chefiaResponsavelId ?? ""),
          )
          .sort();
        if (
          !dias.length ||
          new Set(dias.map((d) => d.servidorId)).size !== ids.length ||
          JSON.stringify(versao) !== texto(formData, "versao")
        )
          return estadoErro(
            "A convocação mudou. Atualize a página antes de alterar a chefia.",
          );
        await tx.convocadoRecesso.updateMany({ where, data: { chefiaId } });
        await registrarAuditoria(
          tx,
          permissao.usuarioId,
          "RecessoForense",
          recessoId,
          "CHEFIA_PONTO_RECESSO_ALTERADA",
          {
            ...(ids.length === 1
              ? { servidorId: ids[0] }
              : { servidorIds: ids }),
            mes: mes === "ambas" ? mes : Number(mes),
            chefiaId,
            anteriores: dias.map((d) => ({
              id: d.id,
              servidorId: d.servidorId,
              mes: d.dataConvocacao.getUTCMonth() + 1,
              chefiaId: d.chefiaId ?? d.convocacao.chefiaResponsavelId,
            })),
          },
        );
        return {
          sucesso: true,
          mensagem:
            ids.length === 1
              ? "Chefia atualizada nas portarias selecionadas."
              : "Chefia atualizada para " + ids.length + " servidores.",
        };
      },
      { isolationLevel: "Serializable" },
    )
    .catch((err: unknown) => {
      if (
        err &&
        typeof err === "object" &&
        "code" in err &&
        err.code === "P2034"
      )
        return estadoErro(
          "A convocação mudou. Atualize a página e tente novamente.",
        );
      throw err;
    });
  if (resultado.sucesso) {
    revalidatePath("/recesso-forense", "layout");
    revalidatePath("/homologacao");
  }
  return resultado;
}

async function contextoDecisao() {
  const permissao = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:homologar:chefia",
    "recesso:consultar:proprio",
    "recesso:gerenciar:global",
    "recesso:gerenciar:seccional",
  ]);
  if (!permissao.usuarioId) redirect("/acesso-negado");
  const escopo = await obterEscopoOrgaoDaSessao();
  return { permissao, escopo, usuarioId: permissao.usuarioId };
}

export async function enviarPeloServidorAction(formData: FormData) {
  const { permissao, escopo, usuarioId } = await contextoDecisao();
  const { servidorId, recessoId, mesReferencia } = fecharRecessoSchema.parse(
    Object.fromEntries(formData),
  );
  await prisma.$transaction(
    async (tx) => {
      const recesso = await tx.recessoForense.findUniqueOrThrow({
        where: { id: recessoId },
      });
      const eu = await tx.servidor.findUnique({
        where: { usuarioId },
        select: { id: true, orgaoId: true, ativo: true },
      });
      if (
        !recesso.orgaoId ||
        ["FECHADO", "CANCELADO"].includes(recesso.status) ||
        recesso.emConferencia ||
        (permissao.seccionalId && permissao.seccionalId !== recesso.orgaoId)
      )
        redirect("/acesso-negado");
      const mes = await carregarMes(
        tx,
        servidorId,
        recesso.ano + Number(mesReferencia === 1),
        mesReferencia,
        recessoId,
      );
      if (!mes) redirect("/acesso-negado");
      const papel = papelNaCompetencia(
        permissao,
        escopo,
        eu,
        recesso.orgaoId,
        servidorId,
        mes.chefiaId,
      );
      if (!papel || mes.chefiaId !== texto(formData, "chefiaId"))
        redirect("/acesso-negado");
      if (
        mes.escala.some(
          (d) =>
            !["CONVOCADO", "DEVOLVIDO"].includes(d.status) ||
            d.escolha === "PENDENTE",
        )
      )
        throw new Error(
          "Confira as escolhas e a situação da competência antes do envio.",
        );
      const h = await gravarResumo(tx, mes, usuarioId);
      await registrarAuditoria(
        tx,
        usuarioId,
        "HomologacaoRecesso",
        h.id,
        "RECESSO_ENVIADO_PELO_SERVIDOR",
        { ...mes.chave, chefiaId: mes.chefiaId, papel },
      );
    },
    { isolationLevel: "Serializable" },
  );
  revalidatePath("/recesso-forense", "layout");
  revalidatePath("/homologacao");
}

export async function homologarRecessoAction(formData: FormData) {
  const { permissao, escopo, usuarioId } = await contextoDecisao();
  const parsed = homologarRecessoSchema.parse({
    homologacaoId: texto(formData, "homologacaoId"),
    observacaoChefia: texto(formData, "observacaoChefia"),
  });

  const homologacao = await prisma.$transaction(
    async (tx) => {
      const h = await tx.homologacaoRecesso.findUniqueOrThrow({
        where: { id: parsed.homologacaoId },
        include: { recesso: true },
      });
      if (permissao.seccionalId && h.recesso.orgaoId !== permissao.seccionalId)
        redirect("/acesso-negado");
      if (h.recesso.emConferencia) throw new Error("Recesso em conferência.");
      const ano = h.recesso.ano + Number(h.mesReferencia === 1);
      const intervalo = periodo(ano, h.mesReferencia);
      const mes = await carregarMes(
        tx,
        h.servidorId,
        ano,
        h.mesReferencia,
        h.recessoId,
      );
      const eu = await tx.servidor.findUnique({
        where: { usuarioId },
        select: { id: true, orgaoId: true, ativo: true },
      });
      if (
        !mes ||
        !h.recesso.orgaoId ||
        ["FECHADO", "CANCELADO"].includes(h.recesso.status) ||
        h.status !== "PENDENTE"
      )
        redirect("/acesso-negado");
      const papel = papelNaCompetencia(
        permissao,
        escopo,
        eu,
        h.recesso.orgaoId,
        h.servidorId,
        mes.chefiaId,
      );
      if (
        !papel ||
        (papel === "ADMIN" && texto(formData, "chefiaId") !== mes.chefiaId)
      )
        redirect("/acesso-negado");
      await gravarResumo(tx, mes, usuarioId, undefined, true);
      const atualizada = await tx.homologacaoRecesso.update({
        where: { id: parsed.homologacaoId, status: "PENDENTE" },
        data: {
          status: "HOMOLOGADO",
          observacaoChefia: parsed.observacaoChefia || null,
          homologadoPorUsuarioId: usuarioId,
          homologadoEm: new Date(),
        },
      });

      await tx.convocadoRecesso.updateMany({
        where: {
          recessoId: atualizada.recessoId,
          servidorId: atualizada.servidorId,
          dataConvocacao: intervalo,
          ...ativos,
        },
        data: { status: "HOMOLOGADO" },
      });

      await tx.espelhoRecesso.updateMany({
        where: {
          recessoId: atualizada.recessoId,
          servidorId: atualizada.servidorId,
          dataReferencia: intervalo,
        },
        data: { status: "HOMOLOGADO" },
      });

      await registrarAuditoria(
        tx,
        usuarioId,
        "HomologacaoRecesso",
        atualizada.id,
        "RECESSO_HOMOLOGADO_CHEFIA",
        { ...atualizada, papel, chefiaId: mes.chefiaId },
      );

      return atualizada;
    },
    { isolationLevel: "Serializable" },
  );

  revalidatePath(`/recesso-forense/${homologacao.recessoId}`, "layout");
}

export async function devolverHomologacaoRecessoAction(formData: FormData) {
  const permissao = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:homologar:chefia",
    "recesso:consultar:proprio",
    "recesso:gerenciar:global",
  ]);

  const parsed = devolverHomologacaoRecessoSchema.parse({
    homologacaoId: texto(formData, "homologacaoId"),
    observacaoChefia: texto(formData, "observacaoChefia"),
  });

  const homologacao = await prisma.$transaction(
    async (tx) => {
      const h = await tx.homologacaoRecesso.findUniqueOrThrow({
        where: { id: parsed.homologacaoId },
        include: { recesso: true },
      });
      if (permissao.seccionalId && h.recesso.orgaoId !== permissao.seccionalId)
        redirect("/acesso-negado");
      if (h.recesso.emConferencia) throw new Error("Recesso em conferência.");
      const ano = h.recesso.ano + Number(h.mesReferencia === 1);
      const intervalo = periodo(ano, h.mesReferencia);
      const mes = await carregarMes(
        tx,
        h.servidorId,
        ano,
        h.mesReferencia,
        h.recessoId,
      );
      if (
        !mes ||
        !permissao.usuarioId ||
        !(await tx.servidor.findFirst({
          where: {
            id: mes.chefiaId,
            usuarioId: permissao.usuarioId,
            ativo: true,
          },
        }))
      )
        redirect("/acesso-negado");
      const atualizada = await tx.homologacaoRecesso.update({
        where: { id: parsed.homologacaoId, status: "PENDENTE" },
        data: {
          status: "DEVOLVIDO",
          observacaoChefia: parsed.observacaoChefia || null,
        },
      });

      await tx.convocadoRecesso.updateMany({
        where: {
          recessoId: atualizada.recessoId,
          servidorId: atualizada.servidorId,
          dataConvocacao: intervalo,
          ...ativos,
        },
        data: { status: "DEVOLVIDO" },
      });
      await tx.espelhoRecesso.updateMany({
        where: {
          recessoId: h.recessoId,
          servidorId: h.servidorId,
          dataReferencia: intervalo,
          status: "FECHADO",
        },
        data: { status: "CONVOCADO" },
      });

      await registrarAuditoria(
        tx,
        permissao.usuarioId,
        "HomologacaoRecesso",
        atualizada.id,
        "RECESSO_DEVOLVIDO_CHEFIA",
        atualizada,
      );

      return atualizada;
    },
    { isolationLevel: "Serializable" },
  );

  revalidatePath(`/recesso-forense/${homologacao.recessoId}`, "layout");
}

export async function aceitarRecessoSecadAction(formData: FormData) {
  const permissao = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:aceitar:seccional",
  ]);

  const parsed = aceitarRecessoSecadSchema.parse({
    homologacaoId: texto(formData, "homologacaoId"),
    observacaoSecad: texto(formData, "observacaoSecad"),
  });

  const escopo = await obterEscopoOrgaoDaSessao();
  const homologacao = await prisma.$transaction(async (tx) => {
    const h = await tx.homologacaoRecesso.findUniqueOrThrow({
      where: { id: parsed.homologacaoId },
      include: { recesso: true },
    });
    if (h.recesso.emConferencia) throw new Error("Recesso em conferência.");
    if (h.status !== "HOMOLOGADO" || !h.homologadoPorUsuarioId)
      throw new Error(
        "A chefia precisa homologar este período antes da autorização da SECAD.",
      );
    const ano = h.recesso.ano + Number(h.mesReferencia === 1);
    const intervalo = periodo(ano, h.mesReferencia);
    if (
      !escopo.global &&
      (!h.recesso.orgaoId || !escopo.orgaoIds.includes(h.recesso.orgaoId))
    )
      redirect("/acesso-negado");
    const atualizada = await tx.homologacaoRecesso.update({
      where: { id: parsed.homologacaoId, status: "HOMOLOGADO" },
      data: {
        status: "ACEITO_SECAD",
        observacaoSecad: parsed.observacaoSecad || null,
        aceitoSecadPorUsuarioId: permissao.usuarioId,
        aceitoSecadEm: new Date(),
      },
    });

    await tx.convocadoRecesso.updateMany({
      where: {
        recessoId: atualizada.recessoId,
        servidorId: atualizada.servidorId,
        dataConvocacao: intervalo,
        ...ativos,
      },
      data: { status: "ACEITO_SECAD" },
    });

    await tx.espelhoRecesso.updateMany({
      where: {
        recessoId: atualizada.recessoId,
        servidorId: atualizada.servidorId,
        dataReferencia: intervalo,
      },
      data: { status: "ACEITO_SECAD" },
    });

    await registrarAuditoria(
      tx,
      permissao.usuarioId,
      "HomologacaoRecesso",
      atualizada.id,
      "RECESSO_ACEITO_SECAD",
      atualizada,
    );

    return atualizada;
  });

  revalidatePath(`/recesso-forense/${homologacao.recessoId}`, "layout");
}

export async function fecharRecessoForenseAction(formData: FormData) {
  const permissao = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:gerenciar:global",
    "recesso:gerenciar:seccional",
  ]);

  const recessoId = texto(formData, "recessoId");

  const escopo = await obterEscopoOrgaoDaSessao();
  const recesso = await prisma.$transaction(async (tx) => {
    const atual = await tx.recessoForense.findUniqueOrThrow({
      where: { id: recessoId },
    });
    if (
      !atual.orgaoId ||
      (!escopo.global && !escopo.orgaoIds.includes(atual.orgaoId))
    )
      redirect("/acesso-negado");
    if (
      atual.status === "CANCELADO" ||
      (await tx.convocadoRecesso.findFirst({
        where: {
          ...ativos,
          recessoId,
          status: { notIn: ["CANCELADO", "ACEITO_SECAD"] },
        },
      }))
    )
      throw new Error("Há convocações pendentes de autorização da SECAD.");
    const atualizado = await tx.recessoForense.update({
      where: { id: recessoId, emConferencia: false },
      data: {
        status: "FECHADO",
        fechadoPorUsuarioId: permissao.usuarioId,
        fechadoEm: new Date(),
      },
    });

    await registrarAuditoria(
      tx,
      permissao.usuarioId,
      "RecessoForense",
      atualizado.id,
      "RECESSO_FORENSE_FECHADO",
      atualizado,
    );

    return atualizado;
  });

  revalidatePath("/recesso-forense");
  revalidatePath(`/recesso-forense/${recesso.id}`);
}

export async function excluirRecessoForenseAction(formData: FormData) {
  const permissao = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:excluir:global",
    "recesso:gerenciar:global",
    "recesso:gerenciar:seccional",
  ]);

  const recessoId = texto(formData, "recessoId");

  const escopo = await obterEscopoOrgaoDaSessao();
  await prisma.$transaction(
    async (tx) => {
      const recesso = await tx.recessoForense.findUnique({
        where: { id: recessoId },
        include: {
          convocacoes: { select: { id: true } },
          convocados: { select: { id: true } },
          homologacoes: { select: { id: true } },
        },
      });

      if (!recesso) return;
      if (
        !recesso.orgaoId ||
        (!escopo.global && !escopo.orgaoIds.includes(recesso.orgaoId))
      )
        redirect("/acesso-negado");
      if (
        recesso.homologacoes.length ||
        recesso.convocados.length ||
        recesso.status === "FECHADO"
      )
        throw new Error(
          "Recesso com convocações, homologações ou fechamento não pode ser excluído.",
        );
      await registrarAuditoria(
        tx,
        permissao.usuarioId,
        "RecessoForense",
        recesso.id,
        "RECESSO_FORENSE_EXCLUIDO",
        {
          id: recesso.id,
          ano: recesso.ano,
          status: recesso.status,
          convocacoes: recesso.convocacoes.length,
          convocados: recesso.convocados.length,
          homologacoes: recesso.homologacoes.length,
        },
      );

      await tx.recessoForense.delete({
        where: { id: recesso.id },
      });
    },
    { isolationLevel: "Serializable" },
  );

  revalidatePath("/recesso-forense");
  redirect("/recesso-forense");
}

export async function liberarRecessoAction(formData: FormData) {
  const p = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:gerenciar:global",
    "recesso:gerenciar:seccional",
  ]);
  const escopo = await obterEscopoOrgaoDaSessao();
  const id = texto(formData, "recessoId");
  if (!p.usuarioId || texto(formData, "confirmar") !== "liberar") return;
  await prisma.$transaction(async (tx) => {
    const atual = await tx.recessoForense.findUniqueOrThrow({ where: { id } });
    if (
      !atual.orgaoId ||
      (!escopo.global && !escopo.orgaoIds.includes(atual.orgaoId))
    )
      redirect("/acesso-negado");
    const liberado = await tx.recessoForense.updateMany({
      where: {
        id,
        orgaoId: atual.orgaoId,
        emConferencia: true,
        status: { notIn: ["CANCELADO", "FECHADO"] },
      },
      data: { emConferencia: false },
    });
    if (liberado.count)
      await registrarAuditoria(
        tx,
        p.usuarioId,
        "RecessoForense",
        id,
        "RECESSO_CONFERENCIA_ENCERRADA",
        { ano: atual.ano, orgaoId: atual.orgaoId, emConferencia: false },
      );
  });
  revalidatePath("/recesso-forense", "layout");
}

export async function editarRecessoAction(
  _estado: RecessoFormState,
  form: FormData,
): Promise<RecessoFormState> {
  const p = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:gerenciar:global",
    "recesso:gerenciar:seccional",
  ]);
  const escopo = await obterEscopoOrgaoDaSessao();
  const id = z.string().uuid().parse(texto(form, "id"));
  const status = z
    .enum([
      "PLANEJADO",
      "ABERTO",
      "EM_CONVOCACAO",
      "EM_EXECUCAO",
      "CANCELADO",
      "FECHADO",
    ])
    .parse(texto(form, "status"));
  const validado = recessoForenseSchema.safeParse(Object.fromEntries(form));
  if (!validado.success)
    return estadoErro(
      "Confira o ano e a observação.",
      validado.error.flatten().fieldErrors,
    );
  const dados = validado.data;
  if (!escopo.global && !escopo.orgaoIds.includes(dados.orgaoId))
    redirect("/acesso-negado");
  const msg = await prisma.$transaction(
    async (tx) => {
      const antes = await tx.recessoForense.findFirstOrThrow({
        where: { id, orgaoId: dados.orgaoId },
        include: {
          _count: { select: { convocados: true, homologacoes: true } },
        },
      });
      if (antes.status !== status) {
        if (antes.status === "FECHADO" || status === "FECHADO")
          return "Use Fechar recesso após as autorizações da SECAD.";
        if (
          status === "CANCELADO" &&
          (antes._count.convocados || antes._count.homologacoes)
        )
          return "Não é possível cancelar um recesso com convocados.";
      }
      if (antes.ano !== dados.ano) {
        if (
          antes._count.convocados ||
          antes._count.homologacoes ||
          ["FECHADO", "CANCELADO"].includes(antes.status)
        )
          return "Não é possível mudar o ano de um recesso encerrado ou com convocações.";
        if (
          await tx.recessoForense.findFirst({
            where: { orgaoId: dados.orgaoId, ano: dados.ano },
          })
        )
          return "Ano já cadastrado nesta seccional.";
      }
      const novo = await tx.recessoForense.update({
        where: { id },
        data: { ...dados, status },
      });
      await registrarAuditoria(
        tx,
        p.usuarioId,
        "RecessoForense",
        id,
        "RECESSO_EDITADO",
        { antes, novo },
      );
      return null;
    },
    { isolationLevel: "Serializable" },
  );
  if (msg) return estadoErro(msg);
  revalidatePath("/recesso-forense", "layout");
  redirect(`/recesso-forense/${id}/convocacoes`);
}

export async function removerVinculoRecessoAction(
  _estado: RecessoFormState,
  form: FormData,
): Promise<RecessoFormState> {
  const p = await exigirUmaDasPermissoesOuRedirecionar([
    "recesso:gerenciar:global",
    "recesso:gerenciar:seccional",
    "recesso:convocacao:global",
    "recesso:convocacao:seccional",
  ]);
  const escopo = await obterEscopoOrgaoDaSessao();
  const recessoId = z.string().uuid().parse(texto(form, "recessoId"));
  const servidorId = texto(form, "servidorId"),
    convocacaoId = texto(form, "convocacaoId");
  if (
    Boolean(servidorId) === Boolean(convocacaoId) ||
    texto(form, "confirmar") !== "sim"
  )
    return estadoErro("Confirme a operação.");
  if (servidorId)
    await exigirServidorNoEscopoRecesso(p, z.string().uuid().parse(servidorId));
  else z.string().uuid().parse(convocacaoId);
  const msg = await prisma.$transaction(
    async (tx) => {
      const rec = await tx.recessoForense.findFirstOrThrow({
        where: { id: recessoId },
      });
      if (
        !rec.orgaoId ||
        (!escopo.global && !escopo.orgaoIds.includes(rec.orgaoId))
      )
        redirect("/acesso-negado");
      if (["FECHADO", "CANCELADO"].includes(rec.status))
        return "Recesso encerrado.";
      const where = {
        recessoId,
        ...(servidorId ? { servidorId } : { convocacaoId }),
      };
      const dias = await tx.convocadoRecesso.findMany({ where });
      if (
        dias.some(
          (d) => !["CONVOCADO", "DEVOLVIDO", "CANCELADO"].includes(d.status),
        )
      )
        return "Há dias enviados para homologação. Nenhuma alteração realizada.";
      const meses = dias.map((d) => ({
        servidorId: d.servidorId,
        mesReferencia: d.dataConvocacao.getUTCMonth() + 1,
      }));
      if (
        meses.length &&
        (await tx.homologacaoRecesso.findFirst({
          where: { recessoId, status: { not: "DEVOLVIDO" }, OR: meses },
        }))
      )
        return "Há competências já enviadas. Nenhuma alteração realizada.";
      const portaria = convocacaoId
        ? await tx.convocacaoRecesso.findFirstOrThrow({
            where: { id: convocacaoId, recessoId },
          })
        : null;
      await tx.espelhoRecesso.deleteMany({
        where: { recessoId, convocadoId: { in: dias.map((d) => d.id) } },
      });
      await tx.convocadoRecesso.deleteMany({ where });
      if (portaria)
        await tx.convocacaoRecesso.delete({ where: { id: portaria.id } });
      for (const m of new Map(
        meses.map((m) => [m.servidorId + "/" + m.mesReferencia, m]),
      ).values()) {
        if (
          !(await tx.convocadoRecesso.findFirst({
            where: {
              ...ativos,
              recessoId,
              servidorId: m.servidorId,
              dataConvocacao: periodo(
                rec.ano + Number(m.mesReferencia === 1),
                m.mesReferencia,
              ),
            },
          }))
        )
          await tx.homologacaoRecesso.deleteMany({
            where: { recessoId, ...m, status: "DEVOLVIDO" },
          });
      }
      await registrarAuditoria(
        tx,
        p.usuarioId,
        "RecessoForense",
        recessoId,
        servidorId ? "SERVIDOR_DESCONVOCADO" : "PORTARIA_EXCLUIDA",
        { dias, portaria },
      );
      return null;
    },
    { isolationLevel: "Serializable" },
  );
  if (msg) return estadoErro(msg);
  revalidatePath("/recesso-forense", "layout");
  redirect("/recesso-forense/" + recessoId + "/convocacoes");
}
