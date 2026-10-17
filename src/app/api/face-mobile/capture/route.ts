import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { functionalIdentity, requireOwnPermission, FaceMobileError } from "@/modules/face-mobile/application/access";
import { startVerification, completeVerification, captureInputSchema } from "@/modules/face-mobile/application/verification";
import { readLimitedJson } from "@/modules/face-mobile/infrastructure/http-input";

export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin) return NextResponse.json({ error: "ORIGIN_REJECTED" }, { status: 403 });
  try {
    const session = await auth();
    if (!session?.user) throw new FaceMobileError("UNAUTHORIZED", 401);
    await requireOwnPermission(session.user.matricula, "face-mobile:capturar:proprio");
    const identity = await functionalIdentity(session.user.id);
    if (Number(request.headers.get("content-length") ?? 0) > 3000000) throw new FaceMobileError("BODY_TOO_LARGE", 413);
    const input = z.discriminatedUnion("operation", [
      z.object({ operation: z.literal("start"), purpose: z.enum(["ENROLL", "VERIFY"]) }).strict(),
      z.object({ operation: z.literal("complete"), capture: captureInputSchema }).strict(),
    ]).parse(await readLimitedJson(request));
    return NextResponse.json(input.operation === "start" ? await startVerification(identity, input.purpose === "ENROLL" ? "WEB_ENROLLMENT" : "WEB_FACE", null) : await completeVerification(identity, null, input.capture), { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return NextResponse.json({ error: e instanceof FaceMobileError ? e.code : "CAPTURE_REJECTED" }, { status: e instanceof FaceMobileError ? e.status : 422 }); }
}
