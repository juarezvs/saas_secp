import { prisma } from "@/shared/infrastructure/database/prisma";
import { prismaListagem } from "@/shared/infrastructure/database/prisma-listagem";
import { buscarUsuarioParaLoginPorMatricula } from "@/modules/auth/infrastructure/repositories/usuario-auth.repository";
import { obterPermissoesDaSessao } from "@/modules/auth/application/services/permissao.service";
import type { Modality } from "../domain/contracts";

export class FaceMobileError extends Error {
  constructor(public code: string, public status = 403) { super(code); }
}
export function assertInfrastructureEnabled() {
  if (process.env.SECP_FACE_MOBILE_V2 !== "true") throw new FaceMobileError("MODALITY_NOT_RELEASED", 403);
}
export async function functionalIdentity(userId: string) {
  const now = new Date();
  const s = await prismaListagem.servidor.findFirst({ where: { usuarioId: userId, ativo: true, orgao: { ativo: true } },
    select: { id: true, usuarioId: true, orgaoId: true, matricula: true, nomeSocialSarh: true,
      usuario: { select: { nome: true } },
      lotacoes: { where: { status: "ATIVO", dataInicio: { lte: now }, OR: [{ dataFim: null }, { dataFim: { gte: now } }], unidade: { ativo: true, orgao: { ativo: true } } },
        orderBy: { dataInicio: "desc" }, take: 1, select: { unidadeId: true, unidade: { select: { orgaoId: true, nome: true } } } } } });
  const lotacao = s?.lotacoes[0];
  if (!s || !lotacao || lotacao.unidade.orgaoId !== s.orgaoId) throw new FaceMobileError("ACTIVE_FUNCTIONAL_SCOPE_REQUIRED");
  return { ...s, unidadeId: lotacao.unidadeId, unidadeNome: lotacao.unidade.nome };
}
export async function requireOwnPermission(matricula: string, permission: string) {
  const u = await buscarUsuarioParaLoginPorMatricula(matricula, { ignorarCache: true });
  if (!u || !u.perfis.some(p => p.permissoes.includes(permission))) throw new FaceMobileError("PERMISSION_DENIED");
  return u;
}
export async function requireAdmin(permission: string, orgaoId?: string) {
  const a = await obterPermissoesDaSessao();
  if (!a.permitido || !a.usuarioId || !a.usuarioMatricula || !a.perfilAtivoId) throw new FaceMobileError("ADMIN_SCOPE_DENIED");
  const current = await buscarUsuarioParaLoginPorMatricula(a.usuarioMatricula, { ignorarCache: true });
  const profile = current?.perfis.find(p => p.id === a.perfilAtivoId);
  const orgaoIds = profile?.orgaos?.map(o => o.id) ?? [];
  if (!profile || !profile.permissoes.includes(permission) || (orgaoId && !profile.escopoGlobal && !orgaoIds.includes(orgaoId))) throw new FaceMobileError("ADMIN_SCOPE_DENIED");
  return { ...a, permissoes: profile.permissoes, orgaoIds, perfilAtivoEscopoGlobal: profile.escopoGlobal ?? false };
}
export async function resolvePolicy(identity: { id: string; orgaoId: string; unidadeId: string }, modality: Modality, at = new Date()) {
  assertInfrastructureEnabled();
  const policies = await prisma.faceMobilePolicy.findMany({ where: {
    orgaoId: identity.orgaoId, modality, enabled: true, revokedAt: null,
    validFrom: { lte: at }, validUntil: { gt: at },
    AND: [{ OR: [{ unidadeId: null }, { unidadeId: identity.unidadeId }] }, { OR: [{ servidorId: null }, { servidorId: identity.id }] }],
  } });
  if (policies.length !== 1) throw new FaceMobileError(policies.length ? "AMBIGUOUS_POLICY" : "NO_AUTHORIZED_POLICY");
  const p = policies[0];
  if (!p.authorizationReference || !p.legalBasisReference || !p.homologationReference || p.padVersion === "unavailable") throw new FaceMobileError("HOMOLOGATION_REQUIRED");
  return p;
}
export async function audit(actorId: string, entityId: string, action: string, details: Record<string, unknown> = {}) {
  await prisma.auditoriaEvento.create({ data: { usuarioId: actorId, entidade: "FaceMobile", entidadeId: entityId, acao: action, dadosDepois: details as never } });
}
