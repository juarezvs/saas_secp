import { afterEach, describe, expect, it, vi } from "vitest";
import { speakLabInstruction } from "./pad-lab-voice";

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
function nativeWindow() {
  const host = new EventTarget() as EventTarget & { SecpLabVoice: { postMessage: ReturnType<typeof vi.fn> } };
  host.SecpLabVoice = { postMessage: vi.fn() };
  vi.stubGlobal("window", host);
  return host;
}
describe("laboratory voice", () => {
  it("waits for the matching native utterance instead of advancing on another result", async () => {
    const host = nativeWindow();
    const result = speakLabInstruction("LEFT");
    const request = JSON.parse(host.SecpLabVoice.postMessage.mock.calls[0][0]);
    let settled = false; void result.then(() => { settled = true; });
    host.dispatchEvent(new CustomEvent("secp-lab-voice-result", { detail: { id: "other", ok: true } }));
    await Promise.resolve(); expect(settled).toBe(false);
    host.dispatchEvent(new CustomEvent("secp-lab-voice-result", { detail: { id: request.id, ok: true } }));
    expect(await result).toBe(true);
    expect(request.command).toBe("LEFT"); expect(request.text).toBeUndefined();
  });
  it("cancels pending audio when capture is aborted", async () => {
    const host = nativeWindow(); const abort = new AbortController();
    const result = speakLabInstruction("RETURN", abort.signal); abort.abort();
    expect(await result).toBe(false);
    expect(JSON.parse(host.SecpLabVoice.postMessage.mock.calls.at(-1)![0])).toEqual({ action: "stop" });
  });
  it("bounds an unresponsive voice engine and stops it", async () => {
    vi.useFakeTimers(); const host = nativeWindow();
    const result = speakLabInstruction("FRONT");
    await vi.advanceTimersByTimeAsync(5000);
    expect(await result).toBe(false);
    expect(JSON.parse(host.SecpLabVoice.postMessage.mock.calls.at(-1)![0]).action).toBe("stop");
  });
  it("falls back to visual instructions when voice is unsupported", async () => {
    vi.stubGlobal("window", new EventTarget()); expect(await speakLabInstruction("FRONT")).toBe(false);
  });
});
