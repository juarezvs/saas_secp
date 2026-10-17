import { NextResponse } from "next/server";
import { z } from "zod";
import { authenticateTotem, startTotemSession, captureTotem, totemCaptureSchema } from "@/modules/face-mobile/application/totem";
import { readLimitedJson } from "@/modules/face-mobile/infrastructure/http-input";
import { FaceMobileError } from "@/modules/face-mobile/application/access";

export async function POST(request: Request) {
  try {
    const totem = await authenticateTotem(request.headers.get("authorization"));
    const input = z.union([z.object({ operation: z.literal("session"), agentVersion: z.string().min(1).max(80) }).strict(), totemCaptureSchema]).parse(await readLimitedJson(request));
    const result = input.operation === "session" ? await startTotemSession(totem, input.agentVersion) : await captureTotem(totem, input);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return NextResponse.json({ error: e instanceof FaceMobileError ? e.code : "TOTEM_CAPTURE_FAILED" }, { status: e instanceof FaceMobileError ? e.status : 503 }); }
}
