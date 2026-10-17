import { createHash, createPublicKey, verify } from "node:crypto";

/** Canonical JSON shared with Dart. Contracts only permit finite values and safe integer counters. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (typeof value === "object" && value) return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonicalJson((value as Record<string, unknown>)[k])}`).join(",")}}`;
  throw new Error("Valor não canônico");
}
export function eventBody(event: Record<string, unknown>) {
  const body = { ...event }; delete body.signature; return canonicalJson(body);
}
export function eventHash(event: Record<string, unknown>) { return createHash("sha256").update(eventBody(event)).digest("hex"); }
export function validatePublicKey(pem: string) {
  const key = createPublicKey(pem);
  if (key.asymmetricKeyType !== "ec" || key.asymmetricKeyDetails?.namedCurve !== "prime256v1") throw new Error("Chave deve ser P-256");
  return key;
}
export function verifyEvent(event: Record<string, unknown> & { signature: string }, publicKey: string) {
  try {
    const sig = Buffer.from(event.signature, "base64url");
    return sig.length === 64 && verify("sha256", Buffer.from(eventBody(event)), { key: validatePublicKey(publicKey), dsaEncoding: "ieee-p1363" }, sig);
  } catch { return false; }
}
