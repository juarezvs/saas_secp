"use server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { consultarSepag } from "@/modules/contracheque/infrastructure/oracle/contracheque-oracle.repository";
import { carregar, contexto } from "./consulta";
import {
  comparar,
  origem,
  permissao,
  permitido,
  rubrica,
  type Linha,
  type Registro,
} from "./dominio";

const entrada = z.object({
  recesso: z.uuid(),
  acao: z.enum(["conferir", "pendencia", "confirmar", "conciliar", "exportar"]),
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
          l.lote !== selecionadas[0].lote,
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
        destino.rubrica !== rubrica(competencia, destino.chave)
      )
        throw new Aviso("Verifique a chave da folha e a rubrica.");
      const res = await consultarSepag(
        orgaoId,
        destino.chave,
        competencia,
        destino.rubrica,
        linhas.map((l) => l.memoria.matricula),
      ).catch(() => {
        throw new Aviso("SARH indisponível. Nenhuma alteração foi feita.");
      });
      if (!res)
        throw new Aviso(
          "Chave não encontrada em folha suplementar de recesso do SARH.",
        );
      registros = res;
      if (acao === "confirmar" && res.length)
        throw new Aviso(
          "Já existem lançamentos no SARH. Verifique " +
            [...new Set(res.map((r) => r.matricula + " em " + r.chave))]
              .slice(0, 5)
              .join(", ") +
            ". Lote não confirmado.",
        );
    }
    const lote = acao === "confirmar" ? randomUUID() : linhas[0].lote;
    const divergencias = await prisma.$transaction(
      async (tx) => {
        const atuais = selecionar(
          (await carregar(tx, recesso, orgaoId, consulta.bases, ids)).linhas,
        );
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
          const estado = resultado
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
            folha: destino ?? undefined,
            resultado,
            motivo:
              acao === "conferir" && origem(l.memoria)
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
        (acao === "conciliar"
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
