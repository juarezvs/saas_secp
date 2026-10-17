import { randomUUID, generateKeyPairSync, sign } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/modules/auth/application/services/permissao.service", () => ({ obterPermissoesDaSessao: vi.fn() }));
vi.mock("@/modules/auth/infrastructure/repositories/usuario-auth.repository", () => ({ buscarUsuarioParaLoginPorMatricula: vi.fn() }));
vi.mock("@/modules/marcacoes-brutas/application/services/criar-marcacao-bruta.service", () => ({ criarMarcacaoBrutaService: vi.fn(async () => ({ marcacaoBruta: { id: randomUUID() } })) }));
vi.mock("@/modules/marcacoes-brutas/application/services/processar-marcacao-bruta.service", () => ({ processarMarcacaoBrutaService: vi.fn(async () => ({ sucesso: true, marcacaoId: randomUUID() })) }));

const enabled = process.env.FACE_MOBILE_INTEGRATION_TEST === "true";
describe.skipIf(!enabled)("Face/Mobile isolated PostgreSQL integration (synthetic proofs, not PAD homologation)", () => {
  let db: typeof import("@/shared/infrastructure/database/prisma").prisma;
  let access: typeof import("./access");
  let ingest: typeof import("./ingest-event").ingestMobileEvent;
  let eventBody: typeof import("../infrastructure/signatures").eventBody;
  let context: Awaited<ReturnType<typeof import("./mobile-auth").authenticateMobile>>;
  let fenceId: string, policyId: string, templateId: string;
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const unitId = randomUUID(), orgId = randomUUID(), userId = randomUUID(), serverId = randomUUID();
  beforeAll(async () => {
    const target = new URL(process.env.DATABASE_URL ?? "http://invalid");
    if (target.hostname !== "127.0.0.1" || target.port !== "15442" || target.pathname !== "/face_mobile_test") throw new Error("ISOLATED_TEST_DATABASE_REQUIRED");
    process.env.SECP_FACE_MOBILE_V2 = "true";
    db = (await import("@/shared/infrastructure/database/prisma")).prisma;
    access = await import("./access");
    ingest = (await import("./ingest-event")).ingestMobileEvent;
    eventBody = (await import("../infrastructure/signatures")).eventBody;
    await db.orgao.create({ data: { id: orgId, nome: "Synthetic Face Test", sigla: `FT${randomUUID().slice(0, 8)}` } });
    await db.unidadeOrganizacional.create({ data: { id: unitId, orgaoId: orgId, codigo: "TEST", sigla: "TEST", nome: "Synthetic Unit", tipo: "SECAO" } });
    await db.usuario.create({ data: { id: userId, matricula: `TEST-${randomUUID()}`, nome: "Synthetic User" } });
    await db.servidor.create({ data: { id: serverId, usuarioId: userId, orgaoId: orgId, matricula: `TEST-${randomUUID()}` } });
    await db.lotacao.create({ data: { servidorId: serverId, unidadeId: unitId, dataInicio: new Date("2026-01-01") } });
    const now = new Date();
    const device = await db.faceMobileDevice.create({ data: { servidorId: serverId, orgaoId: orgId, unidadeId: unitId, name: "Synthetic Device", platform: "ANDROID", publicKey: publicKey.export({ type: "spki", format: "pem" }).toString(), keyHash: randomUUID(), status: "APPROVED", approvedUntil: new Date(now.getTime() + 86400000) } });
    const session = await db.faceMobileSession.create({ data: { deviceId: device.id, accessHash: randomUUID(), refreshHash: randomUUID(), expiresAt: new Date(now.getTime() + 3600000), refreshExpiresAt: new Date(now.getTime() + 3600000), anchorBootId: "synthetic-boot-id-1", anchorElapsedMs: BigInt(0), anchorAt: now } });
    const policy = await db.faceMobilePolicy.create({ data: { orgaoId: orgId, unidadeId: unitId, modality: "MOBILE_ONLINE", enabled: true,
      validFrom: new Date(now.getTime() - 86400000), validUntil: new Date(now.getTime() + 86400000), authorizationReference: "SYNTHETIC TEST ONLY", legalBasisReference: "SYNTHETIC TEST ONLY", homologationReference: "SYNTHETIC TEST ONLY", modelVersion: "synthetic-model", padVersion: "synthetic-test-proof", maxAccuracyM: 30, createdBy: userId } });
    policyId = policy.id;
    const fence = await db.faceMobileGeofence.create({ data: { areaId: randomUUID(), version: 1, orgaoId: orgId, unidadeId: unitId, name: "Synthetic Area", enabled: true, validFrom: policy.validFrom, validUntil: policy.validUntil, createdBy: userId, geometry: { type: "circle", center: { latitude: 0, longitude: 0 }, radiusM: 100 } } });
    fenceId = fence.id;
    const template = await db.faceTemplateVersion.create({ data: { servidorId: serverId, modelVersion: policy.modelVersion, padVersion: policy.padVersion, status: "ACTIVE", ciphertext: "synthetic-not-a-template", iv: "synthetic", tag: "synthetic", templateHash: "synthetic", createdBy: userId } });
    templateId = template.id;
    context = { session: { ...session, device }, device, identity: await access.functionalIdentity(userId) };
  });
  afterAll(async () => { if (db) await db.$disconnect(); });
  async function envelope(extra = {}) {
    const now = new Date();
    const verification = await db.faceVerificationSession.create({ data: { policyId, servidorId: serverId, deviceId: context.device.id,
      state: "VERIFIED", nonceHash: "SYNTHETIC", modelVersion: "synthetic-model", padVersion: "synthetic-test-proof", expiresAt: new Date(now.getTime() + 90000) } });
    const body = { version: 1 as const, eventId: randomUUID(), deviceId: context.device.id, policyId, geofenceId: fenceId, geofenceVersion: 1,
      capturedAt: now.toISOString(), location: { latitude: 0, longitude: 0, accuracyM: 5, measuredAt: now.toISOString(), mocked: false },
      clock: { anchorId: context.session.id, bootId: context.session.anchorBootId, elapsedMs: now.getTime() - context.session.anchorAt.getTime() },
      verificationId: verification.id, offline: false, ...extra };
    return { ...body, signature: sign("sha256", Buffer.from(eventBody(body)), { key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url") };
  }
  it("confirms only through the official adapter and returns the same receipt on replay", async () => {
    const event = await envelope();
    const first = await ingest(context, event);
    expect(first.state).toBe("CONFIRMED");
    expect(await ingest(context, event)).toEqual(first);
    expect(await db.faceMobileEvent.count({ where: { id: event.eventId } })).toBe(1);
  });
  it("rejects a tampered signature without storing the event", async () => {
    const event = await envelope();
    await expect(ingest(context, { ...event, capturedAt: "2000-01-01T00:00:00Z" })).rejects.toThrow("EVENT_SIGNATURE_INVALID");
    expect(await db.faceMobileEvent.count({ where: { id: event.eventId } })).toBe(0);
  });
  it("concurrent retransmissions of the exact envelope return receipts, never a false rejection", async () => {
    const event = await envelope();
    const results = await Promise.all([ingest(context, event), ingest(context, event)]);
    expect(results.every(r => ["VALIDATING", "CONFIRMED"].includes(r.state))).toBe(true);
    expect(await db.faceMobileEvent.count({ where: { id: event.eventId } })).toBe(1);
  });
  it("stores outside-area outcome as rejected, never official point", async () => {
    const now = new Date().toISOString();
    const event = await envelope({ location: { latitude: 0, longitude: 1, accuracyM: 5, measuredAt: now, mocked: false } });
    expect((await ingest(context, event)).state).toBe("REJECTED");
  });
  it("a biometric challenge authorizes at most one concurrent event", async () => {
    const event = await envelope();
    const second = { ...event, eventId: randomUUID() };
    second.signature = sign("sha256", Buffer.from(eventBody(second)), { key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url");
    const results = await Promise.allSettled([ingest(context, event), ingest(context, second)]);
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.faceMobileEvent.count({ where: { verificationId: event.verificationId } })).toBe(1);
  });
  it("blocks a revoked enrollment", async () => {
    const event = await envelope();
    await db.faceTemplateVersion.update({ where: { id: templateId }, data: { revokedAt: new Date(), status: "REVOKED" } });
    await expect(ingest(context, event)).rejects.toThrow("BIOMETRIC_ENROLLMENT_REVOKED");
  });
  it("does not list or authorize inactive units or institutions", async () => {
    await db.unidadeOrganizacional.update({ where: { id: unitId }, data: { ativo: false } });
    await expect(access.functionalIdentity(userId)).rejects.toThrow("ACTIVE_FUNCTIONAL_SCOPE_REQUIRED");
    await db.unidadeOrganizacional.update({ where: { id: unitId }, data: { ativo: true } });
    await db.orgao.update({ where: { id: orgId }, data: { ativo: false } });
    await expect(access.functionalIdentity(userId)).rejects.toThrow("ACTIVE_FUNCTIONAL_SCOPE_REQUIRED");
  });
});
