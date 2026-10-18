/** Next standalone binds to 0.0.0.0 inside Docker; request.url can contain that
 * internal address. Compare the browser Origin with the incoming Host instead.
 * The TLS ingress overwrites X-Forwarded-Proto; never trust X-Forwarded-Host.
 */
export function hasSameOrigin(request: Request): boolean {
  try {
    const internal = new URL(request.url);
    const protocol = request.headers.get("x-forwarded-proto") ?? internal.protocol.replace(":", "");
    if (protocol !== "http" && protocol !== "https") return false;
    const host = request.headers.get("host") ?? internal.host;
    const expected = new URL(`${protocol}://${host}`);
    return expected.origin === request.headers.get("origin");
  } catch { return false; }
}
