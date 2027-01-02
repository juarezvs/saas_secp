import type { Prisma } from "@/generated/prisma/client";
import type { ResultadoPermissao } from "@/modules/auth/application/services/permissao.service";
import { perfilAtivoEhChefia } from "@/modules/auth/application/services/perfil-chefia.service";
import { chefiaDoMes, type ChefiaDaEscala } from "./apuracao-recesso";

type Escopo = {
  proprio?: string;
  chefia?: string;
  administrador: boolean;
  filtro: Prisma.ConvocadoRecessoWhereInput;
};

export function escopoEspelho(
  acesso: ResultadoPermissao,
  org: { global: boolean; orgaoIds: string[] },
  eu: { id: string; orgaoId: string | null; ativo: boolean } | null,
  orgaoId: string,
): Escopo | null {
  const codigo = acesso.perfilAtivoCodigo?.toUpperCase();
  if (!codigo || !acesso.usuarioId) return null;
  const proprio = eu?.orgaoId === orgaoId ? eu.id : undefined;
  const seccional =
    acesso.seccionalId ??
    eu?.orgaoId ??
    (org.orgaoIds.length === 1 ? org.orgaoIds[0] : undefined);
  if (seccional !== orgaoId) return null;

  const autorizado = org.global || org.orgaoIds.includes(orgaoId);
  if (
    autorizado &&
    (["ADMIN", "MASTER"].includes(codigo) ||
      (codigo === "SEPAG" &&
        acesso.permissoes.includes("recesso:gerenciar:seccional"))) &&
    acesso.permissoes.some((p) =>
      /^recesso:(consultar|gerenciar|convocacao):(global|seccional)$/.test(p),
    )
  ) {
    return { proprio, administrador: true, filtro: {} };
  }
  if (
    autorizado &&
    eu?.ativo &&
    perfilAtivoEhChefia({ perfilAtivoCodigo: codigo })
  ) {
    return {
      proprio,
      chefia: eu.id,
      administrador: false,
      filtro: {
        OR: [
          { servidorId: eu.id },
          { chefiaId: eu.id },
          { chefiaId: null, convocacao: { chefiaResponsavelId: eu.id } },
        ],
      },
    };
  }
  return proprio
    ? { proprio, administrador: false, filtro: { servidorId: proprio } }
    : null;
}

type Dia = ChefiaDaEscala & { dataConvocacao: Date };

export function mesesDoEspelho(
  escopo: Escopo,
  servidorId: string,
  dias: Dia[],
) {
  if (!dias.length) return [];
  if (escopo.administrador || servidorId === escopo.proprio) return [12, 1];
  if (!escopo.chefia) return [];
  // Avaliar a escala inteira do mês evita liberar dados quando há chefias divergentes.
  return [12, 1].filter(
    (mes) =>
      chefiaDoMes(
        dias.filter((d) => d.dataConvocacao.getUTCMonth() + 1 === mes),
      ) === escopo.chefia,
  );
}
