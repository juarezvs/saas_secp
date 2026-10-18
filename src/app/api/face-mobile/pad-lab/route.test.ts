import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ auth: vi.fn(), permission: vi.fn(), identity: vi.fn(), engine: vi.fn() }));
vi.mock("@/auth", () => ({ auth: mocks.auth }));
vi.mock("@/modules/face-mobile/application/access", () => ({
  FaceMobileError: class extends Error { constructor(public code: string, public status = 403) { super(code); } },
  requireOwnPermission: mocks.permission, functionalIdentity: mocks.identity,
}));
vi.mock("@/modules/face-mobile/infrastructure/engine-client", () => ({ engineLab: mocks.engine }));
import { FaceMobileError } from "@/modules/face-mobile/application/access";
import { POST } from "./route";

function request(body: unknown, origin = "https://secp.test") {
  return new Request("https://secp.test/api/face-mobile/pad-lab", { method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

describe("PAD laboratory never bypasses authorization or accepts a client-selected identity", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("SECP_PAD_LAB_ENABLED", "true");
    mocks.auth.mockResolvedValue({ user: { id: "current-user", matricula: "TEST" } });
    mocks.permission.mockResolvedValue({}); mocks.identity.mockResolvedValue({ id: "server" });
    mocks.engine.mockResolvedValue({ state: "COLLECTING", officialMarking: false, challengeId: "c".repeat(43), step: 0, instruction: "FRONT" });
  });
  it("is disabled unless explicitly opted in", async () => {
    vi.stubEnv("SECP_PAD_LAB_ENABLED", "false");
    expect((await POST(request({ operation: "start" }))).status).toBe(403);
    expect(mocks.engine).not.toHaveBeenCalled();
  });
  it("requires same-origin authenticated requests", async () => {
    expect((await POST(request({ operation: "start" }, "https://foreign.test"))).status).toBe(403);
    mocks.auth.mockResolvedValue(null);
    expect((await POST(request({ operation: "start" }))).status).toBe(401);
    expect(mocks.engine).not.toHaveBeenCalled();
  });
  it("rechecks permission and active functional scope", async () => {
    mocks.permission.mockRejectedValueOnce(new FaceMobileError("PERMISSION_DENIED"));
    expect((await POST(request({ operation: "start" }))).status).toBe(403);
    mocks.identity.mockRejectedValueOnce(new FaceMobileError("ACTIVE_FUNCTIONAL_SCOPE_REQUIRED"));
    expect((await POST(request({ operation: "start" }))).status).toBe(403);
    expect(mocks.engine).not.toHaveBeenCalled();
  });
  it("binds both operations to the current actor and disables response caching", async () => {
    const response = await POST(request({ operation: "start" }));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const owner = mocks.engine.mock.calls[0][0];
    expect(owner).toMatch(/^[a-f0-9]{64}$/);
    const frame = { challengeId: "c".repeat(43), step: 0, image: "a".repeat(100) };
    expect((await POST(request({ operation: "frame", ...frame }))).status).toBe(200);
    expect(mocks.engine).toHaveBeenLastCalledWith(owner, frame);
    expect(mocks.permission).toHaveBeenCalledWith("TEST", "face-mobile:capturar:proprio");
  });
  it("rejects claimed ownership, scores and official marking fields", async () => {
    for (const field of ["owner", "servidorId", "verificationId", "scores", "officialMarking"]) {
      expect((await POST(request({ operation: "start", [field]: "forged" }))).status).toBe(422);
    }
    expect(mocks.engine).not.toHaveBeenCalled();
  });
});
