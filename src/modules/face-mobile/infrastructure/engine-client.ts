import { z } from "zod";
import { FaceMobileError } from "../application/access";

const faceSchema = z.object({
  box: z.array(z.number().finite()).length(4), quality: z.object({ accepted: z.boolean(), reasons: z.array(z.string()) }),
  pad: z.enum(["PASS", "FAIL", "INCONCLUSIVE"]), padVersion: z.string(),
  subject: z.string().nullable(), decision: z.string(), template: z.array(z.number().finite()).length(128).optional(),
});
const resultSchema = z.object({ version: z.literal(1), modelVersion: z.string(), faces: z.array(faceSchema).max(4), latencyMs: z.number() });
async function engineRequest(path: string, body?: unknown) {
  const url = process.env.FACE_ENGINE_URL, token = process.env.FACE_ENGINE_TOKEN;
  if (!url || !token || token.length < 32) throw new FaceMobileError("ENGINE_NOT_CONFIGURED", 503);
  let response: Response;
  try { response = await fetch(`${url}${path}`, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(12000), cache: "no-store" }); }
  catch { throw new FaceMobileError("ENGINE_UNAVAILABLE", 503); }
  if (!response.ok) throw new FaceMobileError(response.status === 409 ? "MODEL_INCOMPATIBLE_REENROLLMENT_REQUIRED" : "ENGINE_CAPTURE_REJECTED", response.status === 429 ? 429 : 503);
  return response.json();
}
export async function engineDiagnostics() {
  return z.object({ modelReady: z.boolean(), modelVersion: z.string().nullable(), padVersion: z.string(), automaticMarkingReady: z.boolean() }).parse(await engineRequest("/v1/diagnostics"));
}
const labResultSchema = z.object({
  state: z.enum(["COLLECTING", "TEST_ACCEPTED", "TEST_REJECTED", "INCONCLUSIVE"]),
  officialMarking: z.literal(false), challengeId: z.string().optional(),
  instruction: z.enum(["FRONT", "LEFT", "RIGHT"]).optional(), step: z.number().int().min(0).max(5).optional(),
  reason: z.string().optional(), expiresInSeconds: z.number().optional(),
});
export async function engineLab(owner: string, frame?: { challengeId: string; step: number; image: string }) {
  return labResultSchema.parse(await engineRequest(`/v1/pad-lab/${frame ? "frame" : "start"}`, { owner, ...frame }));
}
export async function engineCapture(params: { image: string; modelVersion: string; mode: "VERIFY" | "IDENTIFY" | "ENROLL";
  candidates: Array<{ subject: string; template: number[] }> }) {
  // Conservative initial calibration candidates. Policies cannot be enabled before measured homologation.
  return resultSchema.parse(await engineRequest("/v1/capture", { version: 1, ...params, threshold: params.mode === "IDENTIFY" ? 0.65 : 0.6, margin: 0.08 }));
}
