import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prismaListagem } from "@/shared/infrastructure/database/prisma-listagem";
import { autenticarUsuarioPorCredenciais } from "@/modules/auth/application/services/autenticar-usuario.service";
import { functionalIdentity, requireAdmin, FaceMobileError } from "@/modules/face-mobile/application/access";
import { readLimitedJson } from "@/modules/face-mobile/infrastructure/http-input";
import { startVerification, completeVerification, captureInputSchema } from "@/modules/face-mobile/application/verification";

export async function GET(request: Request) {
  try {
    const access = await requireAdmin("face-mobile:cadastro-assistido:executar");
    const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 100);
    if (q.length < 2) return NextResponse.json({ options: [] });
    const servers = await prismaListagem.servidor.findMany({ where: { ativo: true, ...(access.perfilAtivoEscopoGlobal ? {} : { orgaoId: { in: access.orgaoIds ?? [] } }),
      OR: [{ matricula: { contains: q, mode: "insensitive" } }, { usuario: { nome: { contains: q, mode: "insensitive" } } }] }, take: 30,
      select: { id: true, matricula: true, usuario: { select: { nome: true } } }, orderBy: { matricula: "asc" } });
    return NextResponse.json({ options: servers.map(s => ({ value: s.id, label: `${s.usuario.nome} — ${s.matricula}` })) }, { headers: { "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ options: [] }, { status: 403 }); }
}
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "ORIGIN_REJECTED" }, { status: 403 });
  try {
    const operator = (await auth())?.user;
    if (!operator) throw new FaceMobileError("UNAUTHORIZED", 401);
    const input = z.discriminatedUnion("operation", [
      z.object({ operation: z.literal("start"), servidorId: z.uuid(), senha: z.string().min(1).max(256), presencial: z.literal(true) }).strict(),
      z.object({ operation: z.literal("complete"), servidorId: z.uuid(), capture: captureInputSchema }).strict(),
    ]).parse(await readLimitedJson(request));
    const target = await prismaListagem.servidor.findFirst({ where: { id: input.servidorId, ativo: true }, select: { orgaoId: true, usuarioId: true } });
    if (!target) throw new FaceMobileError("ACTIVE_FUNCTIONAL_SCOPE_REQUIRED");
    await requireAdmin("face-mobile:cadastro-assistido:executar", target.orgaoId);
    const identity = await functionalIdentity(target.usuarioId);
    if (input.operation === "start") {
      const reauthenticated = await autenticarUsuarioPorCredenciais({ matricula: operator.matricula, senha: input.senha });
      if (reauthenticated?.id !== operator.id) throw new FaceMobileError("REAUTHENTICATION_REQUIRED", 401);
      return NextResponse.json(await startVerification(identity, "ASSISTED_ENROLLMENT", null, operator.id));
    }
    return NextResponse.json(await completeVerification(identity, null, input.capture, operator.id));
  } catch (e) { return NextResponse.json({ error: e instanceof FaceMobileError ? e.code : "ASSISTED_ENROLLMENT_REJECTED" }, { status: e instanceof FaceMobileError ? e.status : 422 }); }
}
