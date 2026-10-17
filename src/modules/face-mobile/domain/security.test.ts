import { describe, expect, it } from "vitest";
import { generateKeyPairSync, sign } from "node:crypto";
import { evaluateLocation, validateGeometry } from "./geofence";
import { evaluateTime } from "./time-integrity";
import { mobileEventSchema, policyInputSchema } from "./contracts";
import { canonicalJson, eventBody, verifyEvent } from "../infrastructure/signatures";

const now = new Date("2026-10-17T18:00:00Z");
const location = { latitude: 0, longitude: 0, accuracyM: 5, measuredAt: now.toISOString(), mocked: false };
describe("geofence respects measurement uncertainty", () => {
  const circle = { type: "circle" as const, center: { latitude: 0, longitude: 0 }, radiusM: 100 };
  it("accepts only an uncertainty disk strictly inside", () => {
    expect(evaluateLocation({ geometry: circle, location, now, maxAccuracyM: 20 })).toBe("INSIDE");
    expect(evaluateLocation({ geometry: circle, location: { ...location, longitude: 0.00089 }, now, maxAccuracyM: 20 })).toBe("INCONCLUSIVE");
    expect(evaluateLocation({ geometry: circle, location: { ...location, longitude: 0.002 }, now, maxAccuracyM: 20 })).toBe("OUTSIDE");
  });
  it.each([{ mocked: true }, { accuracyM: 500 }, { accuracyM: NaN }, { measuredAt: "2026-10-17T17:00:00Z" }, { measuredAt: "2026-10-17T18:01:00Z" }])("rejects weak or simulated fix %o", extra => {
    expect(evaluateLocation({ geometry: circle, location: { ...location, ...extra }, now, maxAccuracyM: 20 })).not.toBe("INSIDE");
  });
  it("evaluates polygon borders including uncertainty", () => {
    const geometry = { type: "polygon" as const, vertices: [{ latitude: -0.001, longitude: -0.001 }, { latitude: -0.001, longitude: 0.001 }, { latitude: 0.001, longitude: 0.001 }, { latitude: 0.001, longitude: -0.001 }] };
    validateGeometry(geometry);
    expect(evaluateLocation({ geometry, location, now, maxAccuracyM: 20 })).toBe("INSIDE");
    expect(evaluateLocation({ geometry, location: { ...location, longitude: 0.001 }, now, maxAccuracyM: 20 })).toBe("INCONCLUSIVE");
    expect(evaluateLocation({ geometry, location: { ...location, longitude: 0.01 }, now, maxAccuracyM: 20 })).toBe("OUTSIDE");
  });
  it("rejects degenerate and intersecting areas", () => {
    expect(() => validateGeometry({ type: "polygon", vertices: [{ latitude: 0, longitude: 0 }, { latitude: 0, longitude: 1 }, { latitude: 0, longitude: 2 }] })).toThrow();
    expect(() => validateGeometry({ type: "polygon", vertices: [{ latitude: 0, longitude: 0 }, { latitude: 0.002, longitude: 0.002 }, { latitude: 0, longitude: 0.002 }, { latitude: 0.001, longitude: 0 }] })).toThrow();
  });
});
describe("server time anchors", () => {
  const clock = { receivedAt: now, capturedAt: now, anchorAt: new Date(now.getTime() - 10000), anchorExpiresAt: new Date(now.getTime() + 10000), anchorBootId: "boot-1", bootId: "boot-1", anchorElapsedMs: 100, elapsedMs: 10100, maxSyncHours: 1 };
  it("keeps declared time and independently estimates", () => expect(evaluateTime(clock)).toEqual({ trusted: true, estimatedAt: now }));
  it.each([{ bootId: "new-boot" }, { elapsedMs: 1 }, { capturedAt: new Date(now.getTime() - 3600000) }, { receivedAt: new Date(now.getTime() + 3600000) }])("detects replay/clock changes %o", change => expect(evaluateTime({ ...clock, ...change }).trusted).toBe(false));
});
describe("signed device envelopes", () => {
  it("verifies P-256 and detects tampering", () => {
    const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    const envelope = { deviceId: "A", capturedAt: now.toISOString(), location: { accuracyM: 5, latitude: -3.1 } };
    const signature = sign("sha256", Buffer.from(eventBody(envelope)), { key: privateKey, dsaEncoding: "ieee-p1363" }).toString("base64url");
    const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
    expect(verifyEvent({ ...envelope, signature }, pem)).toBe(true);
    expect(verifyEvent({ ...envelope, deviceId: "B", signature }, pem)).toBe(false);
    expect(verifyEvent({ ...envelope, signature: "garbage" }, pem)).toBe(false);
  });
  it("canonicalizes nested keys consistently", () => expect(canonicalJson({ b: 2, a: { z: true, a: 1 } })).toBe('{"a":{"a":1,"z":true},"b":2}'));
  it("forbids NaN and untrusted identity/type attributes", () => {
    expect(() => canonicalJson(NaN)).toThrow();
    expect(mobileEventSchema.safeParse({ version: 1, servidorId: "spoofed", tipo: "ENTRADA" }).success).toBe(false);
    expect(policyInputSchema.safeParse({ enabled: true }).success).toBe(false);
  });
});
