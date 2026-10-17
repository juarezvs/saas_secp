import { prisma } from "@/shared/infrastructure/database/prisma";
import { criarMarcacaoBrutaService } from "@/modules/marcacoes-brutas/application/services/criar-marcacao-bruta.service";
import { processarMarcacaoBrutaService } from "@/modules/marcacoes-brutas/application/services/processar-marcacao-bruta.service";
import { mobileEventSchema, geometrySchema, type MobileEvent } from "../domain/contracts";
import { evaluateLocation } from "../domain/geofence";
import { evaluateTime } from "../domain/time-integrity";
import { eventHash, verifyEvent } from "../infrastructure/signatures";
import { FaceMobileError, resolvePolicy, audit } from "./access";
import { authenticateMobile } from "./mobile-auth";

export async function ingestMobileEvent(context: Awaited<ReturnType<typeof authenticateMobile>>, event: MobileEvent) {
  mobileEventSchema.parse(event);
  if (event.deviceId !== context.device.id || !verifyEvent(event, context.device.publicKey)) throw new FaceMobileError("EVENT_SIGNATURE_INVALID");
  const hash = eventHash(event);
  const existing = await prisma.faceMobileEvent.findUnique({ where: { id: event.eventId } });
  if (existing) {
    if (existing.deviceId !== context.device.id || existing.payloadHash !== hash) throw new FaceMobileError("IDEMPOTENCY_CONFLICT", 409);
    if (existing.state === "TEMPORARY_ERROR" && !existing.marcacaoId) {
      // Before retrying, current functional scope and authorizations must still be valid.
      const current = await resolvePolicy(context.identity, event.offline ? "MOBILE_OFFLINE" : "MOBILE_ONLINE");
      if (current.id !== existing.policyId) throw new FaceMobileError("POLICY_CHANGED");
      const claimed = await prisma.faceMobileEvent.updateMany({ where: { id: existing.id, state: "TEMPORARY_ERROR" }, data: { state: "VALIDATING" } });
      if (claimed.count) return processOfficialEvent(existing.id, context.identity);
    }
    return eventResult(existing);
  }
  const now = new Date(), captureAt = new Date(event.capturedAt);
  const policy = await resolvePolicy(context.identity, event.offline ? "MOBILE_OFFLINE" : "MOBILE_ONLINE", captureAt);
  if (policy.id !== event.policyId || policy.revokedAt || policy.validUntil <= now) throw new FaceMobileError("POLICY_INVALID_OR_EXPIRED");
  const fence = await prisma.faceMobileGeofence.findUnique({ where: { id: event.geofenceId } });
  if (!fence || fence.orgaoId !== context.identity.orgaoId || fence.unidadeId !== context.identity.unidadeId || !fence.enabled ||
    fence.revokedAt || fence.version !== event.geofenceVersion || fence.validFrom > captureAt || fence.validUntil <= captureAt || fence.validUntil <= now) throw new FaceMobileError("GEOFENCE_INVALID");
  const verification = await prisma.faceVerificationSession.findUnique({ where: { id: event.verificationId } });
  if (!verification || verification.servidorId !== context.identity.id || verification.deviceId !== context.device.id || verification.policyId !== policy.id ||
    verification.state !== "VERIFIED" || verification.consumedAt || verification.expiresAt <= now || verification.padVersion !== policy.padVersion || verification.modelVersion !== policy.modelVersion) {
    const concurrent = await prisma.faceMobileEvent.findUnique({ where: { id: event.eventId } });
    if (concurrent && concurrent.deviceId === context.device.id && concurrent.payloadHash === hash) return eventResult(concurrent);
    throw new FaceMobileError("SERVER_BIOMETRIC_PROOF_REQUIRED");
  }
  if (captureAt.getTime() < verification.createdAt.getTime() - 5000) throw new FaceMobileError("CAPTURE_PRECEDES_VERIFICATION");
  const activeTemplate = await prisma.faceTemplateVersion.count({ where: { servidorId: context.identity.id, modelVersion: policy.modelVersion, padVersion: policy.padVersion, status: "ACTIVE", revokedAt: null } });
  if (activeTemplate !== 1) throw new FaceMobileError("BIOMETRIC_ENROLLMENT_REVOKED");
  const latestFence = await prisma.faceMobileGeofence.findFirst({ where: { areaId: fence.areaId, enabled: true, revokedAt: null, validFrom: { lte: captureAt }, validUntil: { gt: captureAt } }, orderBy: { version: "desc" } });
  if (latestFence?.id !== fence.id) throw new FaceMobileError("GEOFENCE_VERSION_CHANGED");
  const anchor = await prisma.faceMobileSession.findUnique({ where: { id: event.clock.anchorId } });
  if (!anchor || anchor.deviceId !== context.device.id || anchor.revokedAt) throw new FaceMobileError("CLOCK_ANCHOR_INVALID");
  const time = evaluateTime({ receivedAt: now, capturedAt: captureAt, anchorAt: anchor.anchorAt, anchorExpiresAt: anchor.refreshExpiresAt,
    anchorBootId: anchor.anchorBootId, bootId: event.clock.bootId, anchorElapsedMs: Number(anchor.anchorElapsedMs), elapsedMs: event.clock.elapsedMs, maxSyncHours: policy.maxSyncHours });
  const geo = evaluateLocation({ geometry: geometrySchema.parse(fence.geometry), location: event.location, now: captureAt, maxAccuracyM: policy.maxAccuracyM });
  let reason: string | null = !time.trusted ? time.reason : geo !== "INSIDE" ? `LOCATION_${geo}` : null;
  // Offline proofs require a separately homologated local PAD/clock/device attestation verifier.
  // A device signature alone never satisfies that requirement.
  if (event.offline && !reason) reason = "OFFLINE_ATTESTATION_REQUIRES_REVIEW";
  if (!event.offline && Math.abs(now.getTime() - captureAt.getTime()) > 30000) reason = "ONLINE_EVENT_TOO_OLD";
  let created: Awaited<ReturnType<typeof prisma.faceMobileEvent.create>>;
  try { created = await prisma.$transaction(async tx => {
    const claimed = await tx.faceVerificationSession.updateMany({ where: { id: verification.id, consumedAt: null, state: "VERIFIED", expiresAt: { gt: now } }, data: { consumedAt: now } });
    if (claimed.count !== 1) throw new FaceMobileError("BIOMETRIC_PROOF_ALREADY_USED", 409);
    return tx.faceMobileEvent.create({ data: { id: event.eventId, deviceId: context.device.id, policyId: policy.id, geofenceId: fence.id, verificationId: verification.id,
      payloadHash: hash, envelope: event as never, capturedAt: captureAt, receivedAt: now, state: reason ? (geo === "TAMPERED" || geo === "OUTSIDE" ? "REJECTED" : "REVIEW") : "VALIDATING", reason } });
  }); } catch (error) {
    const concurrent = await prisma.faceMobileEvent.findUnique({ where: { id: event.eventId } });
    if (concurrent && concurrent.deviceId === context.device.id && concurrent.payloadHash === hash) return eventResult(concurrent);
    throw error;
  }
  if (reason) {
    await audit(context.identity.usuarioId, created.id, "MOBILE_EVENT_CLASSIFIED", { state: created.state, reason });
    return eventResult(created);
  }
  return processOfficialEvent(created.id, context.identity);
}
async function processOfficialEvent(eventId: string, identity: { id: string; matricula: string; usuarioId: string }) {
  const e = await prisma.faceMobileEvent.findUniqueOrThrow({ where: { id: eventId } });
  try {
    const raw = await criarMarcacaoBrutaService({ servidorId: identity.id, matricula: identity.matricula, dataHora: e.capturedAt,
      origem: "FACIAL_AUTORIZADO", equipamentoCodigo: `SECP_MOBILE:${e.deviceId}`, codigoExterno: e.id,
      payloadOriginal: { origem: "SECP_MOBILE", eventoId: e.id, dispositivoId: e.deviceId, politicaId: e.policyId, verificacaoId: e.verificationId,
        equipamentoOrigem: { tipo: "SECP_MOBILE", codigo: e.deviceId, nome: "SECP Mobile" } } });
    const official = await processarMarcacaoBrutaService({ marcacaoBrutaId: raw.marcacaoBruta.id, usuarioIdAuditoria: identity.usuarioId });
    const updated = await prisma.faceMobileEvent.update({ where: { id: e.id }, data: {
      state: official.sucesso && official.marcacaoId ? "CONFIRMED" : "REVIEW", marcacaoId: official.marcacaoId ?? null,
      reason: official.sucesso && official.marcacaoId ? null : "OFFICIAL_SERVICE_REQUIRES_REVIEW", attempts: { increment: 1 } } });
    await audit(identity.usuarioId, e.id, "MOBILE_OFFICIAL_INGESTION", { state: updated.state, marcacaoId: updated.marcacaoId });
    return eventResult(updated);
  } catch {
    const updated = await prisma.faceMobileEvent.update({ where: { id: e.id }, data: { state: "TEMPORARY_ERROR", reason: "OFFICIAL_SERVICE_UNAVAILABLE", attempts: { increment: 1 } } });
    return eventResult(updated);
  }
}
export function eventResult(e: { id: string; state: string; reason: string | null; marcacaoId: string | null }) {
  return { eventId: e.id, state: e.state, reason: e.reason, marcacaoId: e.marcacaoId,
    message: e.state === "CONFIRMED" ? "Marcação confirmada pelo SECP." : e.state === "REJECTED" ? "Tentativa rejeitada pelo SECP." : "Tentativa recebida. Aguardando validação pelo SECP." };
}
