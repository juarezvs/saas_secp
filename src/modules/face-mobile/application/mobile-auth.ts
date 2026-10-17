import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { autenticarUsuarioPorCredenciais } from "@/modules/auth/application/services/autenticar-usuario.service";
import { validatePublicKey } from "../infrastructure/signatures";
import { FaceMobileError, assertInfrastructureEnabled, functionalIdentity, requireOwnPermission, audit } from "./access";

export const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const secret = () => randomBytes(32).toString("base64url");
const clockSchema = z.object({ bootId: z.string().min(16).max(100), elapsedMs: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER) }).strict();
export const loginSchema = z.object({ matricula: z.string().min(2).max(50), senha: z.string().min(1).max(256),
  name: z.string().min(2).max(100), platform: z.enum(["ANDROID", "IOS"]), publicKey: z.string().max(1000), clock: clockSchema }).strict();
export async function loginMobile(input: z.infer<typeof loginSchema>) {
  assertInfrastructureEnabled();
  const user = await autenticarUsuarioPorCredenciais(input);
  if (!user) throw new FaceMobileError("INVALID_CREDENTIALS", 401);
  await requireOwnPermission(user.matricula, "mobile:dispositivo:cadastrar:proprio");
  const s = await functionalIdentity(user.id);
  const key = validatePublicKey(input.publicKey).export({ type: "spki", format: "pem" }).toString();
  const keyHash = digest(key);
  let device = await prisma.faceMobileDevice.findUnique({ where: { keyHash } });
  if (device && (device.servidorId !== s.id || device.orgaoId !== s.orgaoId || device.unidadeId !== s.unidadeId || device.revokedAt || device.status === "REVOKED")) throw new FaceMobileError("DEVICE_REBIND_OR_REVOKED");
  if (!device) device = await prisma.faceMobileDevice.create({ data: {
    servidorId: s.id, orgaoId: s.orgaoId, unidadeId: s.unidadeId, name: input.name, platform: input.platform, publicKey: key, keyHash,
  } });
  const accessToken = secret(), refreshToken = secret();
  const now = new Date();
  const session = await prisma.faceMobileSession.create({ data: { deviceId: device.id, accessHash: digest(accessToken), refreshHash: digest(refreshToken),
    expiresAt: new Date(now.getTime() + 15 * 60000), refreshExpiresAt: new Date(now.getTime() + 12 * 3600000),
    anchorAt: now, anchorBootId: input.clock.bootId, anchorElapsedMs: BigInt(input.clock.elapsedMs) } });
  await audit(user.id, device.id, "MOBILE_LOGIN", { status: device.status });
  return { accessToken, refreshToken, expiresAt: session.expiresAt.toISOString(), deviceId: device.id, deviceStatus: device.status,
    anchor: { id: session.id, at: now.toISOString(), expiresAt: session.refreshExpiresAt.toISOString(), bootId: input.clock.bootId, elapsedMs: input.clock.elapsedMs } };
}
export async function authenticateMobile(authorization: string | null, allowPending = false) {
  assertInfrastructureEnabled();
  if (!authorization?.startsWith("Bearer ") || authorization.length > 200) throw new FaceMobileError("UNAUTHORIZED", 401);
  const session = await prisma.faceMobileSession.findUnique({ where: { accessHash: digest(authorization.slice(7)) }, include: { device: true } });
  const now = new Date();
  if (!session || session.revokedAt || session.expiresAt <= now || session.device.revokedAt) throw new FaceMobileError("SESSION_EXPIRED", 401);
  const s = await prisma.servidor.findUnique({ where: { id: session.device.servidorId }, select: { usuarioId: true, matricula: true } });
  if (!s) throw new FaceMobileError("FUNCTIONAL_IDENTITY_REVOKED");
  const identity = await functionalIdentity(s.usuarioId);
  const d = session.device;
  if (d.orgaoId !== identity.orgaoId || d.unidadeId !== identity.unidadeId) throw new FaceMobileError("DEVICE_SCOPE_CHANGED");
  await requireOwnPermission(s.matricula, "mobile:utilizar:proprio");
  if (!allowPending && (d.status !== "APPROVED" || !d.approvedUntil || d.approvedUntil <= now)) throw new FaceMobileError("DEVICE_NOT_AUTHORIZED");
  return { session, device: d, identity };
}
export const refreshSchema = z.object({ refreshToken: z.string().min(40).max(100) }).strict();
export async function refreshMobile(refreshToken: string) {
  assertInfrastructureEnabled();
  const h = digest(refreshToken), now = new Date();
  const session = await prisma.faceMobileSession.findFirst({ where: { OR: [{ refreshHash: h }, { previousRefreshHash: h }] }, include: { device: true } });
  if (!session || session.revokedAt || session.refreshExpiresAt <= now || session.device.revokedAt) throw new FaceMobileError("REFRESH_REJECTED", 401);
  if (session.previousRefreshHash === h) {
    await prisma.faceMobileSession.update({ where: { id: session.id }, data: { revokedAt: now } });
    throw new FaceMobileError("REFRESH_REPLAY_SESSION_REVOKED", 401);
  }
  const accessToken = secret(), nextRefresh = secret();
  const updated = await prisma.faceMobileSession.updateMany({ where: { id: session.id, refreshHash: h, revokedAt: null },
    data: { accessHash: digest(accessToken), previousRefreshHash: h, refreshHash: digest(nextRefresh), expiresAt: new Date(now.getTime() + 15 * 60000) } });
  if (updated.count !== 1) throw new FaceMobileError("REFRESH_CONCURRENT_REJECTED", 409);
  return { accessToken, refreshToken: nextRefresh, expiresAt: new Date(now.getTime() + 15 * 60000).toISOString() };
}
