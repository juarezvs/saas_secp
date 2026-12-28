"use server";
import { z } from "zod";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { carregarCentral, contexto, resumoMemoria } from "./consulta";
import { ajustar, ErroAjuste } from "./bases";
import { permissao, type Linha } from "./dominio";

const entrada = z.object({
  recesso: z.uuid(),
  servidor: z.uuid(),
  competencia: z.string().regex(/^\d{4}-(01|12)$/),
  versao: z.int().nonnegative(),
  resumo: z.string().length(64),
  motivo: z.string().trim().min(1).max(500),
  mudanca: z.discriminatedUnion("tipo", [
    z.object({
      tipo: z.literal("rubricas"),
      data: z.iso.date().nullable(),
      valores: z
        .array(
          z
            .union([
              z.int(),
              z.object({
                codigo: z.int().positive().max(999999999),
                descricao: z.string().trim().min(1).max(160),
                centavos: z.int().positive(),
              }),
            ])
            .nullable(),
        )
        .min(1)
        .max(500),
    }),
    z.object({
      tipo: z.literal("fixo"),
      data: z.iso.date(),
      centavos: z.int().positive(),
    }),
    z.object({ tipo: z.literal("restaurar"), data: z.iso.date().nullable() }),
    z.object({ tipo: z.literal("descartar"), data: z.null() }),
  ]),
});

export async function salvarBase(input: unknown) {
  const { acesso, recessos } = await contexto();
  const pedido = entrada.safeParse(input);
  if (!pedido.success)
    return { erro: "Verifique os valores e informe o motivo do ajuste." };
  const { recesso, servidor, competencia, versao, resumo, motivo, mudanca } =
    pedido.data;
  const orgaoId = recessos.find((r) => r.id === recesso)?.orgaoId;
  const usuarioId = acesso.usuarioId;
  if (
    !orgaoId ||
    !usuarioId ||
    !acesso.permissoes.includes(permissao("ajustar-base"))
  )
    return { erro: "Sem permissão para ajustar a base." };
  function validar(linhas: Linha[]) {
    const l = linhas.find((l) => l.id === servidor + ":" + competencia);
    if (!l || l.lote || l.versao !== versao || l.resumo !== resumo)
      throw new ErroAjuste(
        "Dados alterados ou lote confirmado. Atualize a Central antes de ajustar.",
      );
    return l;
  }
  try {
    const consulta = await carregarCentral(
      prisma,
      recesso,
      orgaoId,
      undefined,
      [servidor],
    );
    validar(consulta.linhas);
    await prisma.$transaction(
      async (tx) => {
        const atuais = await carregarCentral(
          tx,
          recesso,
          orgaoId,
          consulta.bases,
          [servidor],
        );
        const l = validar(atuais.linhas);
        const { memoria, descricao } = ajustar(l.memoria, mudanca);
        await tx.eventoSepag.create({
          data: {
            orgaoId,
            recessoId: recesso,
            servidorId: servidor,
            usuarioId,
            competencia,
            versao: versao + 1,
            estado: "PENDENTE",
            resumo: resumoMemoria(memoria),
            memoria,
            motivo:
              (atuais.previa ? "Ajuste em prévia" : "Ajuste de base") +
              " · " +
              descricao +
              " · " +
              motivo,
          },
        });
      },
      { isolationLevel: "Serializable", timeout: 15000 },
    );
    return { ok: true };
  } catch (e) {
    return {
      erro:
        e instanceof ErroAjuste
          ? e.message
          : "Não foi possível salvar. Atualize a Central e verifique se houve outra alteração.",
    };
  }
}
