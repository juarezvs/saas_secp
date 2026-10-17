import { randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { descriptografarTemplateFacial, criptografarTemplateFacial } from "@/modules/biometria/infrastructure/services/biometria-facial-crypto.service";
import { calcularSimilaridadeCosseno } from "@/modules/biometria/application/services/comparar-template-facial.service";
import type { Modality } from "../domain/contracts";
import { engineCapture } from "../infrastructure/engine-client";
import { FaceMobileError, resolvePolicy, audit } from "./access";
import { digest } from "./mobile-auth";

export type CaptureIdentity = { id: string; orgaoId: string; unidadeId: string; usuarioId: string };
export async function startVerification(identity: CaptureIdentity, modality: Modality, deviceId: string | null, actorId = identity.usuarioId) {
  const policy = await resolvePolicy(identity, modality);
  const nonce = randomBytes(32).toString("base64url");
  const session = await prisma.faceVerificationSession.create({ data: { policyId: policy.id, servidorId: identity.id, deviceId, actorId,
    nonceHash: digest(nonce), expiresAt: new Date(Date.now() + 90000), modelVersion: policy.modelVersion, padVersion: policy.padVersion } });
  return { verificationId: session.id, nonce, expiresAt: session.expiresAt.toISOString(), modelVersion: policy.modelVersion };
}
export const captureInputSchema = z.object({ verificationId: z.uuid(), nonce: z.string().min(40).max(100), image: z.string().min(100).max(2700000) }).strict();
export async function completeVerification(identity: CaptureIdentity, deviceId: string | null, input: z.infer<typeof captureInputSchema>, actorId = identity.usuarioId) {
  const session = await prisma.faceVerificationSession.findUnique({ where: { id: input.verificationId }, include: { policy: true } });
  if (!session || session.servidorId !== identity.id || (session.actorId ?? identity.usuarioId) !== actorId || session.deviceId !== deviceId || session.state !== "PENDING" || session.expiresAt <= new Date() || digest(input.nonce) !== session.nonceHash) throw new FaceMobileError("CAPTURE_SESSION_INVALID");
  const policy = await resolvePolicy(identity, session.policy.modality as Modality);
  if (policy.id !== session.policyId) throw new FaceMobileError("POLICY_CHANGED");
  const enrollment = ["WEB_ENROLLMENT", "ASSISTED_ENROLLMENT", "MOBILE_ENROLLMENT"].includes(policy.modality);
  const templates = await prisma.faceTemplateVersion.findMany({ where: { servidorId: identity.id, status: "ACTIVE", revokedAt: null, modelVersion: policy.modelVersion }, take: 2 });
  if (!enrollment && templates.length !== 1) throw new FaceMobileError("COMPATIBLE_ENROLLMENT_REQUIRED");
  // Atomic reservation prevents concurrent processing of one challenge. Captures are never persisted.
  const reserved = await prisma.faceVerificationSession.updateMany({ where: { id: session.id, state: "PENDING", expiresAt: { gt: new Date() } }, data: { state: "PROCESSING", captureHash: digest(input.image) } });
  if (reserved.count !== 1) throw new FaceMobileError("CAPTURE_ALREADY_USED", 409);
  try {
    const result = await engineCapture({ image: input.image, modelVersion: policy.modelVersion, mode: enrollment ? "ENROLL" : "VERIFY",
      candidates: enrollment ? [] : templates.map(t => ({ subject: identity.id, template: descriptografarTemplateFacial({ conteudo: t.ciphertext, iv: t.iv, tag: t.tag }) })) });
    const face = result.faces[0];
    const accepted = result.modelVersion === policy.modelVersion && result.faces.length === 1 && face?.quality.accepted &&
      face.pad === "PASS" && face.padVersion === policy.padVersion && (enrollment ? face.decision === "ENROLLMENT_SAMPLE" && face.template : face.decision === "MATCH" && face.subject === identity.id);
    if (!accepted) {
      await prisma.faceVerificationSession.update({ where: { id: session.id }, data: { state: "INCONCLUSIVE" } });
      await audit(actorId, session.id, "FACE_VERIFICATION_INCONCLUSIVE", { modelVersion: policy.modelVersion });
      return { state: "VERIFICATION_REQUIRED", verificationId: session.id };
    }
    if (enrollment && face.template) {
      const other = await prisma.faceTemplateVersion.findMany({ where: { servidor: { orgaoId: identity.orgaoId, ativo: true }, status: "ACTIVE", modelVersion: policy.modelVersion, revokedAt: null } });
      const duplicate = other.some(t => t.servidorId !== identity.id && calcularSimilaridadeCosseno(face.template!, descriptografarTemplateFacial({ conteudo: t.ciphertext, iv: t.iv, tag: t.tag })) >= 0.6);
      if (duplicate) throw new FaceMobileError("ENROLLMENT_REQUIRES_IDENTITY_REVIEW");
      const existing = await prisma.faceTemplateVersion.count({ where: { servidorId: identity.id, status: { in: ["ACTIVE", "PENDING"] }, revokedAt: null } });
      if (existing) throw new FaceMobileError("CONTROLLED_REENROLLMENT_REQUIRED");
      const encrypted = criptografarTemplateFacial(face.template);
      await prisma.faceTemplateVersion.create({ data: { servidorId: identity.id, modelVersion: policy.modelVersion, padVersion: policy.padVersion,
        ciphertext: encrypted.conteudo, iv: encrypted.iv, tag: encrypted.tag, templateHash: encrypted.hash, createdBy: actorId } });
    }
    await prisma.faceVerificationSession.update({ where: { id: session.id }, data: { state: enrollment ? "ENROLLED" : "VERIFIED" } });
    await audit(actorId, session.id, enrollment ? "FACE_ENROLLMENT_PENDING_APPROVAL" : "FACE_VERIFIED", { modelVersion: policy.modelVersion });
    return { state: enrollment ? "PENDING_APPROVAL" : "VERIFIED", verificationId: session.id };
  } catch (error) {
    await prisma.faceVerificationSession.updateMany({ where: { id: session.id, state: "PROCESSING" }, data: { state: "FAILED" } });
    throw error;
  }
}
