"""Restricted public boundary. No database or biometric keys are accessible here."""
import hashlib
import os
from contextlib import asynccontextmanager
from urllib.parse import urlparse
import httpx
import redis.asyncio as redis
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response

ROUTES = {
    ("POST", "auth/login"), ("POST", "auth/refresh"), ("POST", "auth/logout"),
    ("GET", "device"), ("GET", "bootstrap"), ("GET", "marks"), ("GET", "events"),
    ("GET", "espelho"), ("GET", "notifications"),
    ("POST", "events"), ("POST", "sync"), ("POST", "verification/start"), ("POST", "verification/complete"),
}
RATE_SCRIPT = "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],60) end; return n"


def create_app(client=None, limiter=None, internal_url=None, token=None):
    target = internal_url or os.environ.get("SECP_INTERNAL_URL", "")
    key = token or os.environ.get("MOBILE_GATEWAY_INTERNAL_TOKEN", "")
    parsed = urlparse(target)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname or parsed.path not in {"", "/"} or parsed.username or parsed.password or parsed.query:
        raise RuntimeError("SECP_INTERNAL_URL_INVALID")
    if len(key) < 32:
        raise RuntimeError("GATEWAY_INTERNAL_TOKEN_REQUIRED")

    @asynccontextmanager
    async def lifespan(app):
        app.state.http = client or httpx.AsyncClient(timeout=httpx.Timeout(20, connect=3), follow_redirects=False, limits=httpx.Limits(max_connections=20))
        app.state.redis = limiter or redis.from_url(os.environ["REDIS_URL"], decode_responses=True)
        yield
        if client is None:
            await app.state.http.aclose()
        if limiter is None:
            await app.state.redis.aclose()

    app = FastAPI(title="SECP Mobile Gateway", version="1.0.0", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)

    @app.get("/health/live")
    async def health():
        return {"status": "up"}

    @app.api_route("/api/mobile/v1/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "PATCH"])
    async def proxy(path: str, request: Request):
        if (request.method, path) not in ROUTES:
            return JSONResponse({"error": "NOT_FOUND"}, status_code=404)
        if request.url.query and (path != "events" or set(request.query_params) - {"cursor"}):
            return JSONResponse({"error": "QUERY_REJECTED"}, status_code=422)
        # Trust no incoming forwarded-IP header. Configure uvicorn trusted proxy IPs at deployment.
        ip = request.client.host if request.client else "unknown"
        authorization = request.headers.get("authorization", "")
        if len(authorization) > 200:
            return JSONResponse({"error": "AUTHORIZATION_INVALID"}, status_code=401)
        try:
            limits = [(f"mobile:ip:{hashlib.sha256(ip.encode()).hexdigest()}", 120)]
            if path.startswith("auth/"):
                limits.append((f"mobile:login:{hashlib.sha256(ip.encode()).hexdigest()}", 10))
            if authorization:
                limits.append((f"mobile:session:{hashlib.sha256(authorization.encode()).hexdigest()}", 60))
            for name, limit in limits:
                if int(await app.state.redis.eval(RATE_SCRIPT, 1, name)) > limit:
                    return JSONResponse({"error": "RATE_LIMITED"}, status_code=429, headers={"Retry-After": "60"})
        except Exception:
            return JSONResponse({"error": "RATE_LIMIT_UNAVAILABLE"}, status_code=503)
        body = bytearray()
        async for chunk in request.stream():
            body.extend(chunk)
            if len(body) > 3_000_000:
                return JSONResponse({"error": "BODY_TOO_LARGE"}, status_code=413)
        if request.method == "POST" and request.headers.get("content-type", "").split(";")[0] != "application/json":
            return JSONResponse({"error": "JSON_REQUIRED"}, status_code=415)
        headers = {"x-secp-gateway": key, "Content-Type": "application/json", "Accept": "application/json"}
        if authorization:
            headers["Authorization"] = authorization
        try:
            result = await app.state.http.request(request.method, target.rstrip("/") + "/api/mobile/v1/" + path,
                                                  params=request.query_params, content=bytes(body), headers=headers)
        except httpx.HTTPError:
            return JSONResponse({"error": "SECP_UNAVAILABLE"}, status_code=503)
        # Do not forward cookies, internal errors, redirects, or arbitrary response headers.
        if result.status_code >= 500 or result.status_code in {301, 302, 303, 307, 308}:
            return JSONResponse({"error": "SECP_UNAVAILABLE"}, status_code=503)
        if len(result.content) > 2_000_000 or "application/json" not in result.headers.get("content-type", ""):
            return JSONResponse({"error": "UPSTREAM_INVALID"}, status_code=502)
        return Response(result.content, status_code=result.status_code, media_type="application/json",
                        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"})

    return app


def factory():
    return create_app()
