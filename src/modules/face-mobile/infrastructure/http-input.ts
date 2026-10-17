import { FaceMobileError } from "../application/access";

export async function readLimitedJson(request: Request, limit = 3000000): Promise<unknown> {
  if (!request.body) throw new FaceMobileError("JSON_REQUIRED", 422);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); throw new FaceMobileError("BODY_TOO_LARGE", 413); }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch (e) { if (e instanceof FaceMobileError) throw e; throw new FaceMobileError("INVALID_JSON", 422); }
}
