import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/shared/infrastructure/database/prisma";
import { criarMarcacaoBrutaService } from "@/modules/marcacoes-brutas/application/services/criar-marcacao-bruta.service";
import { processarMarcacaoBrutaService } from "@/modules/marcacoes-brutas/application/services/processar-marcacao-bruta.service";
import { functionalIdentity, requireOwnPermission, resolvePolicy, FaceMobileError, audit } from "@/modules/face-mobile/application/access";
import { readLimitedJson } from "@/modules/face-mobile/infrastructure/http-input";

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "ORIGIN_REJECTED" }, { status: 403 });
  try {
    const user = (await auth())?.user;
    if (!user) throw new FaceMobileError("UNAUTHORIZED", 401);
    await requireOwnPermission(user.matricula, "marcacoes:registrar-facial:proprio");
    const identity = await functionalIdentity(user.id);
    const { verificationId } = z.object({ verificationId: z.uuid() }).strict().parse(await readLimitedJson(request, 10000));
    const v = await prisma.faceVerificationSession.findUnique({ where: { id: verificationId } });
    if (!v || v.servidorId !== identity.id || v.deviceId) throw new FaceMobileError("VERIFICATION_INVALID");
    const policy = await resolvePolicy(identity, "WEB_FACE");
    if (policy.id !== v.policyId || v.modelVersion !== policy.modelVersion || v.padVersion !== policy.padVersion) throw new FaceMobileError("POLICY_CHANGED");
    if (v.state === "CONFIRMED" && v.marcacaoId) return NextResponse.json({ state: "CONFIRMED", marcacaoId: v.marcacaoId });
    if (v.expiresAt <= new Date()) throw new FaceMobileError("VERIFICATION_EXPIRED");
    const at = v.consumedAt ?? new Date();
    const claim = await prisma.faceVerificationSession.updateMany({ where: { id: v.id, state: { in: ["VERIFIED", "RETRY"] } }, data: { state: "INGESTING", consumedAt: at } });
    if (!claim.count) throw new FaceMobileError("VERIFICATION_ALREADY_CLAIMED", 409);
    try {
      const raw = await criarMarcacaoBrutaService({ servidorId: identity.id, matricula: identity.matricula, dataHora: at,
        origem: "FACIAL_AUTORIZADO", equipamentoCodigo: "SECP_WEB_FACE_V2", codigoExterno: v.id,
        payloadOriginal: { origem: "SECP_WEB_FACE_V2", verificationId: v.id, policyId: policy.id,
          equipamentoOrigem: { tipo: "SISTEMA_WEB_FACIAL", codigo: "SECP_WEB_FACE_V2", nome: "Reconhecimento facial pelo computador" } } });
      const official = await processarMarcacaoBrutaService({ marcacaoBrutaId: raw.marcacaoBruta.id, usuarioIdAuditoria: user.id });
      if (!official.sucesso || !official.marcacaoId) {
        await prisma.faceVerificationSession.update({ where: { id: v.id }, data: { state: "REVIEW" } });
        return NextResponse.json({ state: "REVIEW", message: "Solicitação encaminhada para análise. Marcação ainda não confirmada." });
      }
      await prisma.faceVerificationSession.update({ where: { id: v.id }, data: { state: "CONFIRMED", marcacaoId: official.marcacaoId } });
      await audit(user.id, v.id, "FACE_WEB_MARK_CONFIRMED", { marcacaoId: official.marcacaoId });
      return NextResponse.json({ state: "CONFIRMED", marcacaoId: official.marcacaoId });
    } catch {
      await prisma.faceVerificationSession.updateMany({ where: { id: v.id, state: "INGESTING" }, data: { state: "RETRY" } });
      throw new FaceMobileError("OFFICIAL_SERVICE_UNAVAILABLE", 503);
    }
  } catch (e) { return NextResponse.json({ error: e instanceof FaceMobileError ? e.code : "MARK_REJECTED" }, { status: e instanceof FaceMobileError ? e.status : 422 }); }
}
