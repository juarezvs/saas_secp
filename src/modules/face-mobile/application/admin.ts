import { randomUUID, randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { prismaListagem } from "@/shared/infrastructure/database/prisma-listagem";
import { geometrySchema, policyInputSchema } from "../domain/contracts";
import { validateGeometry } from "../domain/geofence";
import { engineDiagnostics } from "../infrastructure/engine-client";
import { FaceMobileError, requireAdmin, audit } from "./access";
import { digest } from "./mobile-auth";

export const adminOperationSchema = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("totem"), orgaoId: z.uuid(), unidadeId: z.uuid(), policyId: z.uuid(), name: z.string().min(2).max(100), location: z.string().min(2).max(200), camera: z.string().min(1).max(100) }).strict(),
  z.object({ operation: z.literal("revokeTotem"), id: z.uuid(), reason: z.string().min(10).max(500) }).strict(),
  z.object({ operation: z.literal("policy"), data: policyInputSchema }).strict(),
  z.object({ operation: z.literal("geofence"), data: z.object({ orgaoId: z.uuid(), unidadeId: z.uuid(), areaId: z.uuid().optional(),
    name: z.string().min(2).max(150), geometry: geometrySchema, validFrom: z.iso.datetime(), validUntil: z.iso.datetime(), enabled: z.boolean().default(false) }).strict() }).strict(),
  z.object({ operation: z.literal("device"), id: z.uuid(), action: z.enum(["APPROVE", "REVOKE"]), until: z.iso.datetime().optional(), reason: z.string().min(10).max(500) }).strict(),
  z.object({ operation: z.literal("template"), id: z.uuid(), action: z.enum(["APPROVE", "SUSPEND", "REVOKE"]), reason: z.string().min(10).max(500) }).strict(),
  z.object({ operation: z.literal("revokePolicy"), id: z.uuid(), reason: z.string().min(10).max(500) }).strict(),
]);
async function activeScope(orgaoId: string, unidadeId: string | null, servidorId?: string | null) {
  if (!await prismaListagem.orgao.count({ where: { id: orgaoId, ativo: true } })) throw new FaceMobileError("ORGANIZATION_INACTIVE");
  if (unidadeId && !await prismaListagem.unidadeOrganizacional.count({ where: { id: unidadeId, orgaoId, ativo: true } })) throw new FaceMobileError("UNIT_SCOPE_INVALID");
  if (servidorId && !await prismaListagem.servidor.count({ where: { id: servidorId, orgaoId, ativo: true } })) throw new FaceMobileError("EMPLOYEE_SCOPE_INVALID");
}
export async function adminOperation(input: z.infer<typeof adminOperationSchema>) {
  if (input.operation === "totem") {
    const a = await requireAdmin("face-mobile:totens:gerenciar", input.orgaoId);
    await activeScope(input.orgaoId, input.unidadeId);
    const p = await prisma.faceMobilePolicy.findUnique({ where: { id: input.policyId } });
    if (!p || p.orgaoId !== input.orgaoId || p.modality !== "TOTEM" || p.revokedAt || (p.unidadeId && p.unidadeId !== input.unidadeId)) throw new FaceMobileError("TOTEM_POLICY_INVALID");
    const token = randomBytes(32).toString("base64url");
    const t = await prisma.faceTotem.create({ data: { orgaoId: input.orgaoId, unidadeId: input.unidadeId, policyId: p.id, name: input.name, location: input.location, camera: input.camera, tokenHash: digest(token) } });
    await audit(a.usuarioId!, t.id, "FACE_TOTEM_PROVISIONED_DISABLED");
    return { id: t.id, token, message: "Segredo exibido uma única vez. Guarde na configuração protegida do agente. Totem permanece desabilitado." };
  }
  if (input.operation === "revokeTotem") {
    const t = await prisma.faceTotem.findUniqueOrThrow({ where: { id: input.id } });
    const a = await requireAdmin("face-mobile:totens:gerenciar", t.orgaoId);
    await prisma.faceTotem.update({ where: { id: t.id }, data: { enabled: false, revokedAt: new Date(), nonceHash: null } });
    await audit(a.usuarioId!, t.id, "FACE_TOTEM_REVOKED", { reason: input.reason });
    return { id: t.id };
  }
  if (input.operation === "policy") {
    const a = await requireAdmin("face-mobile:politicas:gerenciar", input.data.orgaoId);
    await activeScope(input.data.orgaoId, input.data.unidadeId, input.data.servidorId);
    if (input.data.enabled) {
      const d = await engineDiagnostics();
      if (!d.automaticMarkingReady || !d.modelReady || d.modelVersion !== input.data.modelVersion || d.padVersion !== input.data.padVersion) throw new FaceMobileError("ENGINE_HOMOLOGATION_NOT_READY");
    }
    const p = await prisma.faceMobilePolicy.create({ data: { ...input.data, validFrom: new Date(input.data.validFrom), validUntil: new Date(input.data.validUntil), createdBy: a.usuarioId! } });
    await audit(a.usuarioId!, p.id, "FACE_POLICY_VERSION_CREATED", { enabled: p.enabled, modality: p.modality });
    return { id: p.id };
  }
  if (input.operation === "geofence") {
    const { data } = input;
    const a = await requireAdmin("face-mobile:areas:gerenciar", data.orgaoId);
    await activeScope(data.orgaoId, data.unidadeId); validateGeometry(data.geometry);
    if (Date.parse(data.validUntil) <= Date.parse(data.validFrom)) throw new FaceMobileError("INVALID_VALIDITY", 422);
    const previous = data.areaId ? await prisma.faceMobileGeofence.findFirst({ where: { areaId: data.areaId }, orderBy: { version: "desc" } }) : null;
    if (data.areaId && (!previous || previous.orgaoId !== data.orgaoId || previous.unidadeId !== data.unidadeId)) throw new FaceMobileError("AREA_SCOPE_INVALID");
    const fence = await prisma.faceMobileGeofence.create({ data: { ...data, areaId: data.areaId ?? randomUUID(), version: (previous?.version ?? 0) + 1,
      geometry: data.geometry, validFrom: new Date(data.validFrom), validUntil: new Date(data.validUntil), createdBy: a.usuarioId! } });
    await audit(a.usuarioId!, fence.id, "FACE_GEOFENCE_VERSION_CREATED", { areaId: fence.areaId, version: fence.version });
    return { id: fence.id };
  }
  if (input.operation === "revokePolicy") {
    const p = await prisma.faceMobilePolicy.findUniqueOrThrow({ where: { id: input.id } });
    const a = await requireAdmin("face-mobile:politicas:gerenciar", p.orgaoId);
    await prisma.faceMobilePolicy.update({ where: { id: p.id }, data: { revokedAt: new Date(), enabled: false } });
    await audit(a.usuarioId!, p.id, "FACE_POLICY_REVOKED", { reason: input.reason });
    return { id: p.id };
  }
  if (input.operation === "device") {
    const d = await prisma.faceMobileDevice.findUniqueOrThrow({ where: { id: input.id } });
    const a = await requireAdmin("face-mobile:dispositivos:gerenciar", d.orgaoId);
    await activeScope(d.orgaoId, d.unidadeId, d.servidorId);
    const now = new Date();
    if (input.action === "REVOKE") {
      await prisma.$transaction([
        prisma.faceMobileDevice.update({ where: { id: d.id }, data: { status: "REVOKED", revokedAt: now } }),
        prisma.faceMobileSession.updateMany({ where: { deviceId: d.id }, data: { revokedAt: now } }),
      ]);
    } else {
      if (d.revokedAt || !input.until || Date.parse(input.until) <= now.getTime() || Date.parse(input.until) > now.getTime() + 90 * 86400000) throw new FaceMobileError("DEVICE_APPROVAL_INVALID");
      // Serializable prevents simultaneous approvals from exceeding policy maximum.
      await prisma.$transaction(async tx => {
        const policies = await tx.faceMobilePolicy.findMany({ where: { orgaoId: d.orgaoId, modality: "MOBILE_ONLINE", enabled: true, revokedAt: null,
          validFrom: { lte: now }, validUntil: { gt: new Date(input.until!) }, AND: [{ OR: [{ unidadeId: null }, { unidadeId: d.unidadeId }] }, { OR: [{ servidorId: null }, { servidorId: d.servidorId }] }] } });
        if (policies.length !== 1) throw new FaceMobileError("AUTHORIZED_DEVICE_POLICY_REQUIRED");
        const count = await tx.faceMobileDevice.count({ where: { servidorId: d.servidorId, id: { not: d.id }, status: "APPROVED", revokedAt: null, approvedUntil: { gt: now } } });
        if (count >= policies[0].maxDevices) throw new FaceMobileError("DEVICE_LIMIT_REACHED");
        await tx.faceMobileDevice.update({ where: { id: d.id }, data: { status: "APPROVED", approvedBy: a.usuarioId!, approvedUntil: new Date(input.until!) } });
      }, { isolationLevel: "Serializable" });
    }
    await audit(a.usuarioId!, d.id, `MOBILE_DEVICE_${input.action}`, { reason: input.reason });
    return { id: d.id };
  }
  const t = await prisma.faceTemplateVersion.findUniqueOrThrow({ where: { id: input.id }, include: { servidor: { select: { orgaoId: true } } } });
  const a = await requireAdmin("face-mobile:biometrias:gerenciar", t.servidor.orgaoId);
  if (input.action === "APPROVE") {
    if (t.createdBy === a.usuarioId || t.revokedAt || t.status !== "PENDING") throw new FaceMobileError("INDEPENDENT_APPROVAL_REQUIRED");
    const d = await engineDiagnostics();
    if (!d.automaticMarkingReady || d.modelVersion !== t.modelVersion || d.padVersion !== t.padVersion) throw new FaceMobileError("ENGINE_HOMOLOGATION_NOT_READY");
  }
  await prisma.faceTemplateVersion.update({ where: { id: t.id }, data: { status: input.action === "APPROVE" ? "ACTIVE" : input.action === "SUSPEND" ? "SUSPENDED" : "REVOKED",
    approvedBy: input.action === "APPROVE" ? a.usuarioId! : t.approvedBy, revokedAt: input.action === "REVOKE" ? new Date() : t.revokedAt } });
  await audit(a.usuarioId!, t.id, `FACE_TEMPLATE_${input.action}`, { reason: input.reason });
  return { id: t.id };
}
