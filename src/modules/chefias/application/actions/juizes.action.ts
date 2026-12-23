"use server";
import { z } from "zod";
import { obterEscopoOrgaoDaSessao } from "@/modules/auth/application/services/escopo-orgao.service";
import { exigirUmaDasPermissoesOuRedirecionar } from "@/modules/auth/application/services/permissao.service";
import {
  juizesAtivos,
  registrarMagistrado,
} from "@/modules/auth/application/services/magistrado.service";
import { prisma } from "@/shared/infrastructure/database/prisma";

async function autorizar(orgaoId: string) {
  await exigirUmaDasPermissoesOuRedirecionar([
    "chefias:gerenciar:global",
    "recesso:gerenciar:global",
    "recesso:gerenciar:seccional",
    "recesso:convocacao:global",
    "recesso:convocacao:seccional",
  ]);
  const escopo = await obterEscopoOrgaoDaSessao();
  if (
    !z.string().uuid().safeParse(orgaoId).success ||
    (!escopo.global && !escopo.orgaoIds.includes(orgaoId))
  )
    return false;
  return !!(await prisma.orgao.findFirst({
    where: { id: orgaoId, ativo: true },
    select: { id: true },
  }));
}
export async function consultarJuizesAction(orgaoId: string) {
  if (!(await autorizar(orgaoId))) return null;
  try {
    return await juizesAtivos(orgaoId);
  } catch {
    return null;
  }
}
export async function incluirJuizAction(orgaoId: string, matricula: string) {
  if (!(await autorizar(orgaoId)) || !/^JU[A-Z0-9]{1,48}$/.test(matricula))
    return null;
  try {
    return await registrarMagistrado(orgaoId, matricula);
  } catch {
    return null;
  }
}
