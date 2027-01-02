"use server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { gerarTxtFolha, ErroFolha } from "./txt-folha";
import {
  consultarSepag,
  listarFolhasRecessoSarh,
  vinculosFolhaSepag,
} from "@/modules/contracheque/infrastructure/oracle/contracheque-oracle.repository";
import { carregar, carregarCentral, contexto } from "./consulta";
import {
  comparar,
  avisoReversao,
  folhaSarh,
  rubricaIR,
  origem,
  permissao,
  permitido,
  rubrica,
  type Linha,
  type Registro,
} from "./dominio";

export async function folhasRecesso(
  recesso: string,
  competencia: string,
  chave?: string,
) {
  const { acesso, recessos } = await contexto();
  if (chave !== undefined && !z.iso.date().safeParse(chave).success)
    return { erro: "Identificador de folha inválido." };
  const alvo = recessos.find((r) => r.id === recesso && !r.emConferencia);
  if (
    !acesso.usuarioId ||
    !acesso.permissoes.includes(permissao("confirmar")) ||
    !alvo?.orgaoId ||
    ![alvo.ano + "-12", alvo.ano + 1 + "-01"].includes(competencia)
  )
    return { erro: "Sem acesso à competência." };
  try {
    return {
      folhas: await listarFolhasRecessoSarh(alvo.orgaoId, competencia, chave),
    };
  } catch {
    return { erro: "Não foi possível consultar as folhas no SARH." };
  }
}

const entrada = z.object({
  recesso: z.uuid(),
  acao: z.enum([
    "cancelarConferencia",
    "desconfirmar",
    "conferir",
    "pendencia",
    "confirmar",
    "conciliar",
    "exportar",
  ]),
  itens: z
    .array(
      z.object({
        id: z.string().max(50),
        versao: z.int().nonnegative(),
        resumo: z.string().length(64),
      }),
    )
    .min(1)
    .max(200),
  motivo: z.string().trim().max(500).default(""),
  validou: z.boolean().default(false),
  folha: z
    .object({
      chave: z.iso.date(),
      descricao: z.string().trim().min(1).max(1000),
      pagamento: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
      rubrica: z.number(),
      processo: z.string().trim().max(80),
      empenho: z.string().trim().max(80),
    })
    .optional(),
});
class Aviso extends Error {}
export async function executarSepag(
  input: unknown,
): Promise<{ erro: string } | { ok: string; linhas?: Linha[] }> {
  const { acesso, recessos } = await contexto();
  const dados = entrada.safeParse(input);
  if (!dados.success)
    return { erro: "Verifique os campos e selecione de 1 a 200 itens." };
  const { recesso, acao, itens, folha, motivo, validou } = dados.data;
  const orgaoId = recessos.find(
    (r) => r.id === recesso && !r.emConferencia,
  )?.orgaoId;
  const usuarioId = acesso.usuarioId;
  if (!orgaoId || !usuarioId || !acesso.permissoes.includes(permissao(acao)))
    return { erro: "Operação sem autorização." };
  if (acao === "pendencia" && !motivo) return { erro: "Informe a pendência." };
  const desfazer = acao === "desconfirmar";
  const cancelar = acao === "cancelarConferencia";
  if ((desfazer || cancelar) && !motivo)
    return { erro: "Informe o motivo da reversão." };
  const ids = itens.map((i) => i.id.split(":")[0]);
  if (
    !ids.every((id) => z.uuid().safeParse(id).success) ||
    new Set(ids).size !== ids.length
  )
    return { erro: "Selecione uma competência por matrícula." };
  function selecionar(lista: Linha[]) {
    const porId = new Map(lista.map((l) => [l.id, l]));
    const selecionadas = itens.map((i) => {
      const l = porId.get(i.id);
      if (
        !l ||
        l.versao !== i.versao ||
        l.resumo !== i.resumo ||
        !permitido(acao, l)
      )
        throw new Aviso(
          "A seleção mudou ou está bloqueada. Atualize e confira novamente.",
        );
      return l;
    });
    if (
      selecionadas.some(
        (l) =>
          l.memoria.competencia !== selecionadas[0].memoria.competencia ||
          l.lote !== selecionadas[0].lote ||
          (desfazer &&
            (l.folha?.chave !== selecionadas[0].folha?.chave ||
              l.folha?.rubrica !== selecionadas[0].folha?.rubrica)),
      )
    )
      throw new Aviso("Selecione a mesma competência e lote.");
    if (
      acao === "conferir" &&
      selecionadas.some((l) => origem(l.memoria)) &&
      !validou
    )
      throw new Aviso("Valide a remuneração de origem dos requisitados.");
    return selecionadas;
  }
  try {
    const consulta = await carregar(prisma, recesso, orgaoId, undefined, ids);
    const linhas = selecionar(consulta.linhas);
    if (acao === "exportar") return { ok: "Exportação preparada.", linhas };
    const competencia = linhas[0].memoria.competencia;
    const destino = acao === "confirmar" ? folha : linhas[0].folha;
    let registros: Registro[] = [];
    if (acao === "confirmar" || acao === "conciliar") {
      if (
        !destino ||
        !destino.rubrica ||
        destino.rubrica !==
          rubrica(competencia, destino.pagamento ?? destino.chave)
      )
        throw new Aviso("Verifique a chave da folha e a rubrica.");
      const res = await consultarSepag(
        orgaoId,
        destino.chave,
        competencia,
        destino.rubrica,
        linhas.map((l) => l.memoria.matricula),
        acao === "confirmar" ? destino.descricao : undefined,
        destino.pagamento,
      ).catch(() => {
        throw new Aviso("SARH indisponível. Nenhuma alteração foi feita.");
      });
      if (!res)
        throw new Aviso(
          "Folha não encontrada ou descrição alterada no SARH. Consulte a chave novamente.",
        );
      registros = res;
      if (acao === "confirmar" && res.length)
        throw new Aviso(
          "Já existem lançamentos no SARH. Verifique " +
            [
              ...new Set(
                res.map((r) => r.matricula + " em " + folhaSarh(r.chave)),
              ),
            ]
              .slice(0, 5)
              .join(", ") +
            ". Lote não confirmado.",
        );
    }
    const lote =
      acao === "confirmar" ? randomUUID() : desfazer ? null : linhas[0].lote;
    const divergencias = await prisma.$transaction(
      async (tx) => {
        const atuais = selecionar(
          (await carregar(tx, recesso, orgaoId, consulta.bases, ids)).linhas,
        );
        if (desfazer) {
          const membros = await tx.eventoSepag.findMany({
            where: {
              orgaoId,
              recessoId: recesso,
              lote: linhas[0].lote!,
              estado: "CONFIRMADO",
            },
            select: { servidorId: true, competencia: true },
          });
          const selecao = new Set(itens.map((i) => i.id));
          if (
            membros.length !== selecao.size ||
            membros.some(
              (m) => !selecao.has(m.servidorId + ":" + m.competencia),
            )
          )
            throw new Aviso(
              "A desconfirmação exige o lote completo. Atualize a seleção.",
            );
        }
        const data = atuais.map((l) => {
          const resultado =
            acao === "conciliar"
              ? comparar(
                  l.memoria,
                  l.folha!,
                  registros.filter(
                    (r) =>
                      r.matricula === l.memoria.matricula.trim().toUpperCase(),
                  ),
                )
              : undefined;
          const estado = cancelar
            ? "AGUARDANDO"
            : desfazer
              ? "CONFERIDO"
              : resultado
                ? resultado.ok
                  ? "CONCILIADO"
                  : "DIVERGENTE"
                : acao === "pendencia"
                  ? "PENDENTE"
                  : acao === "conferir"
                    ? "CONFERIDO"
                    : "CONFIRMADO";
          return {
            orgaoId,
            recessoId: recesso,
            usuarioId,
            servidorId: l.memoria.id,
            competencia,
            versao: l.versao + 1,
            resumo: l.resumo,
            estado,
            lote,
            memoria: l.memoria,
            folha: desfazer || cancelar ? undefined : (destino ?? undefined),
            resultado,
            motivo: cancelar
              ? "Conferência cancelada. " + motivo
              : desfazer
                ? "Lote " +
                  l.lote +
                  " desconfirmado. Folha " +
                  folhaSarh(l.folha!.chave) +
                  ". " +
                  motivo
                : acao === "conferir" && origem(l.memoria)
                  ? "Remuneração de origem validada. " + motivo
                  : motivo || null,
          };
        });
        await tx.eventoSepag.createMany({ data });
        return data.filter((d) => d.estado === "DIVERGENTE").length;
      },
      { isolationLevel: "Serializable", timeout: 15000 },
    );
    return {
      ok:
        linhas.length +
        " item(ns) processado(s). " +
        (cancelar
          ? "Conferência cancelada. " + avisoReversao
          : desfazer
            ? "Lote desconfirmado. " + avisoReversao
            : acao === "conciliar"
              ? divergencias + " divergência(s)."
              : acao === "confirmar"
                ? "Lote " + lote?.slice(0, 8) + " confirmado no SECP."
                : ""),
    };
  } catch (e) {
    if (e instanceof Aviso) return { erro: e.message };
    console.error(
      "Falha na central SEPAG",
      e instanceof Error ? e.name : "erro",
    );
    return {
      erro: "Não foi possível registrar a operação. Atualize para verificar se houve alteração simultânea.",
    };
  }
}

const pedidoTxt = z.object({
  recesso: z.uuid(),
  competencia: z.string().regex(/^\d{4}-(01|12)$/),
  chave: z.iso.date(),
  operacao: z.enum(["I", "S"]),
  nm: z.int().positive().default(1),
  teste: z.boolean().default(false),
  pagamento: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  itens: z
    .array(
      z.object({
        servidor: z.uuid(),
        versao: z.int().nonnegative(),
        resumo: z.string().length(64),
      }),
    )
    .min(1),
});

export async function exportarFolha(input: unknown) {
  const { acesso, recessos } = await contexto();
  const dados = pedidoTxt.safeParse(input);
  if (!dados.success)
    return { erro: "Confira a competência, a folha e os lançamentos." };
  const { recesso, competencia, operacao, itens, teste, pagamento } =
    dados.data;
  if (!rubricaIR(competencia, pagamento))
    return {
      erro: "Informe o mês de pagamento a partir da competência trabalhada.",
    };
  // Na prévia ainda não existe uma chave de folha suplementar confirmada.
  const chave = teste ? competencia + "-01" : dados.data.chave;
  const orgaoId = recessos.find(
    (r) => r.id === recesso && r.emConferencia === !!teste,
  )?.orgaoId;
  if (
    !orgaoId ||
    !acesso.usuarioId ||
    !acesso.permissoes.includes(permissao("exportar"))
  )
    return {
      erro: "Sem permissão ou etapa do recesso alterada. Atualize a Central.",
    };
  if (new Set(itens.map((i) => i.servidor)).size !== itens.length)
    return { erro: "Seleção duplicada." };
  const linhas: Linha[] = [];
  const vinculos: Awaited<ReturnType<typeof vinculosFolhaSepag>> = [];
  try {
    // Vários lotes podem compor uma mesma folha. Revalidar todos antes do download.
    for (let i = 0; i < itens.length; i += 200) {
      const grupo = itens.slice(i, i + 200);
      const consulta = await (teste ? carregarCentral : carregar)(
        prisma,
        recesso,
        orgaoId,
        undefined,
        grupo.map((x) => x.servidor),
      );
      if (consulta.previa !== !!teste)
        throw new ErroFolha("Etapa do recesso alterada. Atualize a Central.");
      const porId = new Map(consulta.linhas.map((l) => [l.id, l]));
      const atuais = grupo.map((x) => {
        const l = porId.get(x.servidor + ":" + competencia);
        if (
          !l ||
          l.versao !== x.versao ||
          l.resumo !== x.resumo ||
          (!teste && (l.folha?.chave !== chave || !permitido("exportar", l)))
        )
          throw new ErroFolha(
            "A seleção mudou ou está bloqueada. Atualize a Central e confira novamente.",
          );
        return l;
      });
      vinculos.push(
        ...(await vinculosFolhaSepag(
          orgaoId,
          chave,
          atuais.map((l) => l.memoria.matricula),
        )),
      );
      linhas.push(...atuais);
    }
    const arquivo = gerarTxtFolha(
      linhas,
      vinculos,
      competencia,
      chave,
      operacao,
      pagamento,
      teste,
      dados.data.nm,
    );
    return {
      arquivo: arquivo.toString("base64"),
      nome:
        (teste ? "TESTE-PREVIA-" : "Folha-") +
        competencia +
        "-" +
        chave +
        "-pagamento-" +
        pagamento +
        (rubricaIR(competencia, pagamento) === 511157
          ? "-RRA-NM" + dados.data.nm
          : "") +
        "-" +
        operacao +
        ".txt",
    };
  } catch (e) {
    return {
      erro:
        e instanceof ErroFolha
          ? e.message
          : "Falha ao consultar a folha. Nenhum arquivo foi gerado.",
    };
  }
}
