import { describe, expect, it } from "vitest";
import { hasSameOrigin } from "./same-origin";

describe("cookie origin behind Docker and TLS ingress", () => {
  it("uses the incoming host rather than the internal bind address", () => {
    expect(hasSameOrigin(new Request("http://0.0.0.0:3000/api/test", { headers: { host: "localhost:3000", origin: "http://localhost:3000" } }))).toBe(true);
    expect(hasSameOrigin(new Request("http://0.0.0.0:3000/api/test", { headers: { host: "172.19.6.25:3443", origin: "https://172.19.6.25:3443", "x-forwarded-proto": "https" } }))).toBe(true);
  });
  it("rejects a foreign, missing or malformed origin and forged forwarded host", () => {
    for (const origin of ["https://foreign.test", "null", "", "https://localhost:3000", "http://localhost:3000.evil.test"]) {
      expect(hasSameOrigin(new Request("http://0.0.0.0:3000/api/test", { headers: { host: "localhost:3000", origin, "x-forwarded-host": "foreign.test" } }))).toBe(false);
    }
  });
  it("does not accept another port or malformed forwarded protocol", () => {
    expect(hasSameOrigin(new Request("http://0.0.0.0:3000/api/test", { headers: { host: "localhost:3000", origin: "http://localhost:3001" } }))).toBe(false);
    expect(hasSameOrigin(new Request("http://0.0.0.0:3000/api/test", { headers: { host: "localhost:3000", origin: "http://localhost:3000", "x-forwarded-proto": "https,http" } }))).toBe(false);
  });
});
