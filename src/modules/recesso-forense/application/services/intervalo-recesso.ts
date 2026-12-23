import type { Prisma } from "@/generated/prisma/client";
import { periodo } from "./apuracao-recesso";
export const ativos = {
  status: { not: "CANCELADO" },
  convocacao: { status: "PUBLICADA" },
  recesso: { status: { not: "CANCELADO" } },
} as const;
export async function situacaoBancoRecesso(
  p: { servidorId: string; anoReferencia: number; mesReferencia: number },
  tx?: Pick<Prisma.TransactionClient, "convocadoRecesso">,
) {
  if (![1, 12].includes(p.mesReferencia)) return null;
  const db =
    tx ?? (await import("@/shared/infrastructure/database/prisma")).prisma;
  const intervalo = periodo(p.anoReferencia, p.mesReferencia);
  const registros = await db.convocadoRecesso.findMany({
    where: { ...ativos, servidorId: p.servidorId, dataConvocacao: intervalo },
    select: { recesso: { select: { emConferencia: true } } },
  });
  if (!registros.length) return null;
  return {
    intervalo,
    emConferencia: registros.some((d) => d.recesso.emConferencia),
  };
}

export async function intervaloRecessoConvocado(
  ...args: Parameters<typeof situacaoBancoRecesso>
) {
  const r = await situacaoBancoRecesso(...args);
  return r && !r.emConferencia ? r.intervalo : null;
}

export async function temConferenciaAtiva(
  db: Pick<Prisma.TransactionClient, "convocadoRecesso">,
  servidorId: string,
) {
  return Boolean(
    await db.convocadoRecesso.findFirst({
      where: {
        ...ativos,
        servidorId,
        recesso: { ...ativos.recesso, emConferencia: true },
      },
      select: { id: true },
    }),
  );
}
