import { randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { prismaListagem } from "@/shared/infrastructure/database/prisma-listagem";
import { descriptografarTemplateFacial } from "@/modules/biometria/infrastructure/services/biometria-facial-crypto.service";
import { criarMarcacaoBrutaService } from "@/modules/marcacoes-brutas/application/services/criar-marcacao-bruta.service";
import { processarMarcacaoBrutaService } from "@/modules/marcacoes-brutas/application/services/processar-marcacao-bruta.service";
import { engineCapture } from "../infrastructure/engine-client";
import { assertInfrastructureEnabled, FaceMobileError, resolvePolicy, functionalIdentity, audit } from "./access";
import { digest } from "./mobile-auth";

export const totemCaptureSchema = z.object({ operation: z.literal("capture"), nonce: z.string().min(40).max(100), sequence: z.number().int().positive().max(2147483647),
  cycleId: z.uuid(), image: z.string().min(100).max(2700000) }).strict();
export async function authenticateTotem(token: string | null) {
  assertInfrastructureEnabled();
  if (!token?.startsWith("Totem ") || token.length > 150) throw new FaceMobileError("TOTEM_UNAUTHORIZED", 401);
  const t = await prismaListagem.faceTotem.findUnique({ where: { tokenHash: digest(token.slice(6)) }, include: { policy: true } });
  const now = new Date();
  if (!t || !t.enabled || t.revokedAt || !t.policy.enabled || t.policy.revokedAt || t.policy.modality !== "TOTEM" ||
    t.policy.orgaoId !== t.orgaoId || (t.policy.unidadeId && t.policy.unidadeId !== t.unidadeId) || t.policy.validFrom > now || t.policy.validUntil <= now) throw new FaceMobileError("TOTEM_NOT_AUTHORIZED");
  return t;
}
export async function startTotemSession(t: Awaited<ReturnType<typeof authenticateTotem>>, agentVersion: string) {
  const nonce = randomBytes(32).toString("base64url"), expiresAt = new Date(Date.now() + 90000);
  await prisma.faceTotem.update({ where: { id: t.id }, data: { nonceHash: digest(nonce), sessionExpiresAt: expiresAt, lastSequence: 0, lastSeenAt: new Date(), agentVersion } });
  return { nonce, expiresAt: expiresAt.toISOString(), name: t.name, camera: t.camera, fpsLimit: 3, maxFaces: 4 };
}
export async function captureTotem(t: Awaited<ReturnType<typeof authenticateTotem>>, input: z.infer<typeof totemCaptureSchema>) {
  const now = new Date();
  if (!t.sessionExpiresAt || t.sessionExpiresAt <= now || t.nonceHash !== digest(input.nonce) || t.lastCaptureHash === digest(input.image)) throw new FaceMobileError("TOTEM_CAPTURE_REPLAY_OR_EXPIRED");
  const claimed = await prisma.faceTotem.updateMany({ where: { id: t.id, nonceHash: t.nonceHash, lastSequence: { lt: input.sequence }, enabled: true, revokedAt: null }, data: { lastSequence: input.sequence, lastCaptureHash: digest(input.image), lastSeenAt: now } });
  if (!claimed.count) throw new FaceMobileError("TOTEM_SEQUENCE_REPLAY", 409);
  const templates = await prismaListagem.faceTemplateVersion.findMany({ where: { status: "ACTIVE", revokedAt: null, modelVersion: t.policy.modelVersion, padVersion: t.policy.padVersion,
    servidor: { ativo: true, orgaoId: t.orgaoId, ...(t.policy.servidorId ? { id: t.policy.servidorId } : {}), lotacoes: { some: { unidadeId: t.unidadeId, status: "ATIVO", dataInicio: { lte: now }, OR: [{ dataFim: null }, { dataFim: { gte: now } }] } } } },
    include: { servidor: { select: { id: true, usuarioId: true } } }, take: 10001 });
  if (templates.length > 10000) throw new FaceMobileError("TOTEM_UNIVERSE_CAPACITY_EXCEEDED");
  const result = await engineCapture({ image: input.image, modelVersion: t.policy.modelVersion, mode: "IDENTIFY", candidates: templates.map(v => ({ subject: v.servidorId, template: descriptografarTemplateFacial({ conteudo: v.ciphertext, iv: v.iv, tag: v.tag }) })) });
  if (result.modelVersion !== t.policy.modelVersion) throw new FaceMobileError("MODEL_INCOMPATIBLE_REENROLLMENT_REQUIRED");
  const faces: Array<{ box: number[]; state: string; label: string; marcacaoId?: string; tipo?: string; dataHora?: string }> = [];
  for (const f of result.faces) {
    if (!f.quality.accepted || f.pad !== "PASS" || f.padVersion !== t.policy.padVersion || f.decision !== "MATCH" || !f.subject) {
      faces.push({ box: f.box, state: f.decision === "NO_MATCH" ? "NOT_RECOGNIZED" : "VERIFICATION_REQUIRED", label: f.decision === "NO_MATCH" ? "Não reconhecido" : "Verificação necessária" }); continue;
    }
    const template = templates.find(v => v.servidorId === f.subject);
    if (!template) throw new FaceMobileError("TOTEM_SUBJECT_OUTSIDE_SCOPE");
    const identity = await functionalIdentity(template.servidor.usuarioId);
    const policy = await resolvePolicy(identity, "TOTEM");
    if (policy.id !== t.policyId || identity.unidadeId !== t.unidadeId) throw new FaceMobileError("TOTEM_POLICY_CHANGED");
    const label = (identity.nomeSocialSarh ?? identity.usuario.nome).trim().split(/\s+/)[0];
    const event = await prisma.$transaction(async tx => {
      // Serialize per person on this totem; camera tracking never authorizes a second point.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${t.id}:${identity.id}`}))`;
      const recent = await tx.faceTotemEvent.findFirst({ where: { totemId: t.id, servidorId: identity.id, OR: [{ cycleId: input.cycleId }, { capturedAt: { gt: new Date(now.getTime() - 600000) } }] }, orderBy: { capturedAt: "desc" } });
      return recent ?? tx.faceTotemEvent.create({ data: { totemId: t.id, servidorId: identity.id, cycleId: input.cycleId, capturedAt: now } });
    });
    if (event.state === "CONFIRMED") { faces.push({ box: f.box, state: "MARK_CONFIRMED", label, marcacaoId: event.marcacaoId ?? undefined }); continue; }
    const reservation = await prisma.faceTotemEvent.updateMany({ where: { id: event.id, state: { in: ["PROCESSING", "RETRY"] } }, data: { state: "INGESTING" } });
    if (!reservation.count) { faces.push({ box: f.box, state: "VERIFICATION_REQUIRED", label: "Solicitação em processamento" }); continue; }
    try {
      const raw = await criarMarcacaoBrutaService({ servidorId: identity.id, matricula: identity.matricula, dataHora: event.capturedAt,
        origem: "TOTEM_FACIAL_SECP", equipamentoCodigo: `TOTEM_V2:${t.id}`, codigoExterno: event.id,
        payloadOriginal: { origem: "TOTEM_V2", policyId: t.policyId, eventoId: event.id, equipamentoOrigem: { tipo: "TOTEM_FACIAL_SECP", codigo: t.id, nome: t.name, localizacao: t.location } } });
      const official = await processarMarcacaoBrutaService({ marcacaoBrutaId: raw.marcacaoBruta.id, usuarioIdAuditoria: identity.usuarioId });
      const confirmed = !!(official.sucesso && official.marcacaoId);
      await prisma.faceTotemEvent.update({ where: { id: event.id }, data: { state: confirmed ? "CONFIRMED" : "REVIEW", marcacaoId: official.marcacaoId ?? null } });
      await audit(identity.usuarioId, event.id, "TOTEM_V2_OFFICIAL_INGESTION", { confirmed });
      const mark = confirmed ? await prisma.marcacao.findUnique({ where: { id: official.marcacaoId! }, select: { tipo: true, dataHora: true } }) : null;
      faces.push({ box: f.box, state: confirmed ? "MARK_CONFIRMED" : "MARK_REFUSED", label, marcacaoId: official.marcacaoId ?? undefined, tipo: mark?.tipo, dataHora: mark?.dataHora.toISOString() });
    } catch {
      await prisma.faceTotemEvent.updateMany({ where: { id: event.id, state: "INGESTING" }, data: { state: "RETRY" } });
      faces.push({ box: f.box, state: "MARK_REFUSED", label: "Falha de comunicação. Aguarde reconciliação." });
    }
  }
  return { version: 1, faces, latencyMs: result.latencyMs };
}
