import Link from "next/link";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { ativos } from "../../application/services/fechamento-recesso";

export async function EntradasRecesso({
  usuarioId,
  seccionalId,
}: {
  usuarioId?: string;
  seccionalId?: string;
}) {
  if (!usuarioId) return null;
  const atribuicoes = await prisma.convocadoRecesso.findMany({
    where: {
      ...ativos,
      ...(seccionalId
        ? { recesso: { ...ativos.recesso, orgaoId: seccionalId } }
        : {}),
      OR: [
        { chefia: { usuarioId } },
        {
          chefiaId: null,
          convocacao: { chefiaResponsavel: { usuarioId }, status: "PUBLICADA" },
        },
      ],
    },
    select: { recessoId: true, recesso: { select: { ano: true } } },
    distinct: ["recessoId"],
    orderBy: { dataConvocacao: "desc" },
  });
  if (seccionalId && !atribuicoes.length)
    return (
      <p className="text-sm">Não há designações de recesso nesta seccional.</p>
    );
  return atribuicoes.map((r) => (
    <div
      key={r.recessoId}
      className="flex flex-wrap gap-4 items-center rounded-lg border bg-[var(--card)] p-4 text-sm"
    >
      <strong>
        Chefia do recesso · {r.recesso.ano}/{r.recesso.ano + 1}
      </strong>
      <Link
        className="underline"
        href={`/recesso-forense/${r.recessoId}/homologacao`}
      >
        Homologar frequência do recesso
      </Link>
      <Link
        className="underline"
        href={`/recesso-forense/${r.recessoId}/acompanhamento`}
      >
        Acompanhamento do Recesso Forense
      </Link>
    </div>
  ));
}
