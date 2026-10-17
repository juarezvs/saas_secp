import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { loginMobile, loginSchema, refreshMobile, refreshSchema, authenticateMobile } from "@/modules/face-mobile/application/mobile-auth";
import { assertInfrastructureEnabled, FaceMobileError, resolvePolicy } from "@/modules/face-mobile/application/access";
import { startVerification, completeVerification, captureInputSchema } from "@/modules/face-mobile/application/verification";
import { ingestMobileEvent } from "@/modules/face-mobile/application/ingest-event";
import { mobileEventSchema } from "@/modules/face-mobile/domain/contracts";
import { listarNotificacoesUsuario } from "@/modules/notificacoes/application/notificacoes.service";
import { requireOwnPermission } from "@/modules/face-mobile/application/access";
import { readLimitedJson } from "@/modules/face-mobile/infrastructure/http-input";

export const runtime = "nodejs";
type Params = { params: Promise<{ path: string[] }> };
async function handle(request: Request, { params }: Params) {
  const responseHeaders = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  try {
    assertInfrastructureEnabled();
    const expected = process.env.MOBILE_GATEWAY_INTERNAL_TOKEN ?? "", actual = request.headers.get("x-secp-gateway") ?? "";
    if (expected.length < 32 || actual.length !== expected.length || !timingSafeEqual(Buffer.from(actual), Buffer.from(expected))) throw new FaceMobileError("GATEWAY_REQUIRED", 401);
    const path = (await params).path.join("/");
    const post = request.method === "POST";
    const json = async () => {
      if (Number(request.headers.get("content-length") ?? 0) > 3000000) throw new FaceMobileError("BODY_TOO_LARGE", 413);
      return readLimitedJson(request);
    };
    let result: unknown;
    if (post && path === "auth/login") result = await loginMobile(loginSchema.parse(await json()));
    else if (post && path === "auth/refresh") result = await refreshMobile(refreshSchema.parse(await json()).refreshToken);
    else {
      const context = await authenticateMobile(request.headers.get("authorization"), path === "device" || path === "auth/logout");
      if (post && path === "auth/logout") {
        await prisma.faceMobileSession.update({ where: { id: context.session.id }, data: { revokedAt: new Date() } });
        result = { state: "SIGNED_OUT" };
      } else if (!post && path === "device") result = { id: context.device.id, status: context.device.status, expiresAt: context.device.approvedUntil };
      else if (!post && path === "bootstrap") {
        const policy = await resolvePolicy(context.identity, "MOBILE_ONLINE");
        const fences = await prisma.faceMobileGeofence.findMany({ where: { orgaoId: context.identity.orgaoId, unidadeId: context.identity.unidadeId,
          enabled: true, revokedAt: null, validFrom: { lte: new Date() }, validUntil: { gt: new Date() } }, select: { id: true, areaId: true, version: true, name: true, geometry: true, validUntil: true } });
        const template = await prisma.faceTemplateVersion.findFirst({ where: { servidorId: context.identity.id, modelVersion: policy.modelVersion, status: "ACTIVE", revokedAt: null }, select: { status: true, modelVersion: true } });
        result = { version: 1, identity: { name: context.identity.nomeSocialSarh ?? context.identity.usuario.nome, unidade: context.identity.unidadeNome },
          policy: { id: policy.id, modality: policy.modality, modelVersion: policy.modelVersion, padVersion: policy.padVersion, validUntil: policy.validUntil, maxAccuracyM: policy.maxAccuracyM },
          geofences: fences, biometrics: template ?? { status: "NOT_ENROLLED" }, offlineReady: false, serverTime: new Date().toISOString() };
      } else if (post && path === "verification/start") {
        const input = z.object({ purpose: z.enum(["MARK", "ENROLL"]) }).strict().parse(await json());
        result = await startVerification(context.identity, input.purpose === "ENROLL" ? "MOBILE_ENROLLMENT" : "MOBILE_ONLINE", context.device.id);
      } else if (post && path === "verification/complete") result = await completeVerification(context.identity, context.device.id, captureInputSchema.parse(await json()));
      else if (post && path === "events") result = await ingestMobileEvent(context, mobileEventSchema.parse(await json()));
      else if (post && path === "sync") {
        const batch = z.object({ events: z.array(mobileEventSchema).max(25) }).strict().parse(await json());
        const results: unknown[] = [];
        for (const event of batch.events) {
          try { results.push(await ingestMobileEvent(context, event)); }
          catch (e) { results.push({ eventId: event.eventId, state: e instanceof FaceMobileError && e.status < 500 && e.status !== 429 ? "REJECTED" : "TEMPORARY_ERROR", reason: e instanceof FaceMobileError ? e.code : "SERVICE_UNAVAILABLE" }); }
        }
        result = { results };
      } else if (!post && path === "events") {
        const cursor = new URL(request.url).searchParams.get("cursor");
        if (cursor) z.uuid().parse(cursor);
        result = { events: await prisma.faceMobileEvent.findMany({ where: { deviceId: context.device.id }, orderBy: [{ receivedAt: "desc" }, { id: "desc" }],
          take: 50, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), select: { id: true, state: true, reason: true, capturedAt: true, receivedAt: true, marcacaoId: true } }) };
      } else if (!post && path === "marks") result = { marks: await prisma.marcacao.findMany({ where: { servidorId: context.identity.id },
        orderBy: { dataHora: "desc" }, take: 100, select: { id: true, dataHora: true, tipo: true, fusoHorario: true } }) };
      else if (!post && path === "espelho") {
        await requireOwnPermission(context.identity.matricula, "espelho-ponto:visualizar:proprio");
        result = { days: await prisma.apuracaoDiaria.findMany({ where: { servidorId: context.identity.id }, orderBy: { dataReferencia: "desc" }, take: 62,
          select: { dataReferencia: true, cargaPrevistaMinutos: true, minutosTrabalhados: true, minutosCredito: true, minutosDebito: true, resultado: true, status: true } }) };
      } else if (!post && path === "notifications") {
        const u = await requireOwnPermission(context.identity.matricula, "mobile:utilizar:proprio");
        result = { notifications: await listarNotificacoesUsuario(context.identity.usuarioId, { perfilAtivo: {
          codigo: "SERVIDOR", permissoes: Array.from(new Set(u.perfis.flatMap(p => p.permissoes).filter(p => p.endsWith(":proprio")))), escopoGlobal: false, orgaos: [],
        } }) };
      }
      else throw new FaceMobileError("NOT_FOUND", 404);
    }
    return NextResponse.json(result, { headers: responseHeaders });
  } catch (e) {
    return NextResponse.json({ error: e instanceof FaceMobileError ? e.code : e instanceof z.ZodError ? "INVALID_INPUT" : "SERVICE_UNAVAILABLE" },
      { status: e instanceof FaceMobileError ? e.status : e instanceof z.ZodError ? 422 : 503, headers: responseHeaders });
  }
}
export const GET = handle;
export const POST = handle;
