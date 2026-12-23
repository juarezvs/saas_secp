import type { Prisma } from "@/generated/prisma/client";
export function filtroChefiaAtiva(orgaoId: string) {
  return {
    ativo: true,
    usuario: { ativo: true },
    OR: [
      { NOT: { matricula: { startsWith: "JU", mode: "insensitive" } } },
      {
        usuario: {
          perfis: {
            some: {
              orgaoId,
              ativo: true,
              perfil: { codigo: "MAGISTRADO", ativo: true },
            },
          },
        },
      },
    ],
  } satisfies Prisma.ServidorWhereInput;
}
