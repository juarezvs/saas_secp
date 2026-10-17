import httpx
import pytest
from fastapi.testclient import TestClient
from gateway.api import create_app


class Limiter:
    count = 0
    async def eval(self, *args):
        self.count += 1
        return self.count


def test_proxy_is_narrow_and_drops_cookies():
    seen = []
    def handler(request):
        seen.append(request)
        return httpx.Response(200, json={"status": "PENDING"}, headers={"Set-Cookie": "private=value"})
    upstream = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    app = create_app(upstream, Limiter(), "http://secp-private:3000", "a" * 32)
    with TestClient(app) as client:
        assert client.get("/api/mobile/v1/admin").status_code == 404
        assert client.get("/api/mobile/v1/marks?servidorId=other").status_code == 422
        assert client.post("/api/mobile/v1/events", content="wrong").status_code == 415
        response = client.get("/api/mobile/v1/device", headers={"Authorization": "Bearer abc", "Cookie": "stolen=1", "x-secp-gateway": "spoofed"})
        assert response.status_code == 200 and "set-cookie" not in response.headers
        assert "cookie" not in seen[-1].headers and seen[-1].headers["x-secp-gateway"] == "a" * 32
        assert response.headers["cache-control"] == "no-store"


def test_rate_limits_fail_closed():
    class Broken:
        async def eval(self, *args):
            raise RuntimeError("down")
    with TestClient(create_app(httpx.AsyncClient(), Broken(), "http://private", "a" * 32)) as client:
        assert client.get("/api/mobile/v1/device").status_code == 503


def test_upstream_error_does_not_leak():
    upstream = httpx.AsyncClient(transport=httpx.MockTransport(lambda r: httpx.Response(500, text="database password")))
    with TestClient(create_app(upstream, Limiter(), "http://private", "a" * 32)) as client:
        response = client.get("/api/mobile/v1/device")
        assert response.status_code == 503 and "password" not in response.text
