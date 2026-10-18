import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { FaceMobileError, functionalIdentity, requireOwnPermission } from "@/modules/face-mobile/application/access";
import { engineLab } from "@/modules/face-mobile/infrastructure/engine-client";
import { readLimitedJson } from "@/modules/face-mobile/infrastructure/http-input";
import { hasSameOrigin } from "@/modules/face-mobile/infrastructure/same-origin";

const inputSchema = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("start") }).strict(),
  z.object({ operation: z.literal("frame"), challengeId: z.string().min(40).max(60),
    step: z.number().int().min(0).max(5), image: z.string().min(100).max(2_700_000) }).strict(),
]);

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  if (!hasSameOrigin(request))
    return NextResponse.json({ error: "ORIGIN_REJECTED" }, { status: 403, headers });
  try {
    if (process.env.SECP_PAD_LAB_ENABLED !== "true") throw new FaceMobileError("LAB_DISABLED");
    const session = await auth();
    if (!session?.user) throw new FaceMobileError("UNAUTHORIZED", 401);
    await requireOwnPermission(session.user.matricula, "face-mobile:capturar:proprio");
    await functionalIdentity(session.user.id);
    const input = inputSchema.parse(await readLimitedJson(request));
    const owner = createHash("sha256").update(`secp-pad-lab:${session.user.id}`).digest("hex");
    const result = await engineLab(owner, input.operation === "frame" ? {
      challengeId: input.challengeId, step: input.step, image: input.image,
    } : undefined);
    // No verification ID, template, enrollment or official marking is created here.
    return NextResponse.json(result, { headers });
  } catch (e) {
    return NextResponse.json({ error: e instanceof FaceMobileError ? e.code : "LAB_CAPTURE_REJECTED" },
      { status: e instanceof FaceMobileError ? e.status : 422, headers });
  }
}
