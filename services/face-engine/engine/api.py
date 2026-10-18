import asyncio
import hmac
import os
import base64
import binascii
from pathlib import Path
from contextlib import asynccontextmanager
from time import perf_counter

from fastapi import FastAPI, Depends, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from .models import load_manifest
from .pipeline import Pipeline, decode_image, match
from .pad_lab import PADLab


class LabStart(BaseModel):
    model_config = ConfigDict(extra="forbid")
    owner: str = Field(pattern=r"^[a-f0-9]{64}$")


class LabFrame(LabStart):
    challengeId: str = Field(min_length=40, max_length=60)
    step: int = Field(ge=0, le=5)
    image: str = Field(min_length=100, max_length=2_700_000)


class Candidate(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    subject: str = Field(min_length=1, max_length=100)
    template: list[float] = Field(min_length=128, max_length=128)


class Capture(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    version: int = Field(default=1, ge=1, le=1)
    modelVersion: str = Field(max_length=150)
    image: str = Field(min_length=100, max_length=2_700_000)
    mode: str = Field(pattern="^(ENROLL|VERIFY|IDENTIFY)$")
    candidates: list[Candidate] = Field(default_factory=list, max_length=10000)
    # Thresholds supplied by the private trusted backend, never by a public capture client.
    threshold: float = Field(ge=0.1, le=1)
    margin: float = Field(ge=0.01, le=1)


def create_app(pipeline=None, token=None):
    key = token if token is not None else os.environ.get("FACE_ENGINE_TOKEN", "")
    if len(key) < 32:
        raise RuntimeError("FACE_ENGINE_TOKEN must have at least 32 characters")

    @asynccontextmanager
    async def lifespan(app):
        if pipeline is not None:
            app.state.pipeline = pipeline
        else:
            manifest = os.environ.get("FACE_MODEL_MANIFEST")
            app.state.pipeline = Pipeline(load_manifest(Path(manifest))) if manifest else None
        async def expire_lab():
            while True:
                await asyncio.sleep(5)
                if not app.state.busy:
                    app.state.lab.prune()
        cleanup = asyncio.create_task(expire_lab())
        try:
            yield
        finally:
            cleanup.cancel()
            try:
                await cleanup
            except asyncio.CancelledError:
                pass
            app.state.lab.sessions.clear()
            app.state.lab.replays.clear()

    app = FastAPI(title="SECP Face Engine", version="2.0.0", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.state.busy = False
    app.state.lab = PADLab()

    @app.exception_handler(RequestValidationError)
    async def invalid_input(request, exc):
        # Pydantic default error payload includes submitted templates/images. Never echo it.
        return JSONResponse({"detail": "INVALID_CAPTURE"}, status_code=422)

    @app.middleware("http")
    async def limit_body(request: Request, call_next):
        # Bounded streaming before FastAPI parses JSON; also protects chunked bodies.
        if request.method == "POST":
            data = bytearray()
            async for chunk in request.stream():
                data.extend(chunk)
                if len(data) > 8_000_000:
                    return JSONResponse({"detail": "BODY_TOO_LARGE"}, status_code=413)
            request._body = bytes(data)
        return await call_next(request)

    def authorized(authorization: str = Header(default="")):
        if not hmac.compare_digest(authorization, "Bearer " + key):
            raise HTTPException(401, "UNAUTHORIZED")

    @app.get("/health/live")
    def live():
        return {"status": "up", "version": "2.0.0"}

    @app.get("/v1/diagnostics", dependencies=[Depends(authorized)])
    def diagnostics():
        p = app.state.pipeline
        return {"modelReady": p is not None, "modelVersion": p.version if p else None,
                "padVersion": p.pad.version if p else "unavailable", "automaticMarkingReady": False}

    @app.post("/v1/capture", dependencies=[Depends(authorized)])
    async def capture(body: Capture):
        p = app.state.pipeline
        if p is None:
            raise HTTPException(503, "MODEL_UNAVAILABLE")
        if body.modelVersion != p.version:
            raise HTTPException(409, "MODEL_INCOMPATIBLE_REENROLLMENT_REQUIRED")
        if body.mode == "VERIFY" and len(body.candidates) != 1:
            raise HTTPException(422, "VERIFY_REQUIRES_EXPECTED_IDENTITY")
        if body.mode == "ENROLL" and body.candidates:
            raise HTTPException(422, "ENROLL_DOES_NOT_ACCEPT_TEMPLATES")
        if len({c.subject for c in body.candidates}) != len(body.candidates):
            raise HTTPException(422, "DUPLICATE_SUBJECT")
        if app.state.busy:
            raise HTTPException(429, "ENGINE_BUSY_DISCARD_STALE_FRAME", headers={"Retry-After": "1"})
        app.state.busy = True
        start = perf_counter()
        try:
            image = decode_image(body.image)
            faces = await asyncio.to_thread(p.extract, image, 4 if body.mode == "IDENTIFY" else 1)
            for face in faces:
                face["subject"] = None
                face["decision"] = "VERIFICATION_REQUIRED"
                # A match with PAD inconclusive MUST NOT identify a person publicly or authorize point.
                if face["template"] and face["pad"] == "PASS":
                    if body.mode == "ENROLL":
                        face["decision"] = "ENROLLMENT_SAMPLE"
                    else:
                        subject, decision = match(face["template"], [c.model_dump() for c in body.candidates], body.threshold, body.margin)
                        face.update(subject=subject, decision=decision)
                if body.mode != "ENROLL" or face["pad"] != "PASS":
                    face.pop("template", None)
            return {"version": 1, "modelVersion": p.version, "faces": faces, "latencyMs": round((perf_counter() - start) * 1000, 2)}
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from None
        finally:
            app.state.busy = False

    def lab_ready():
        if os.environ.get("FACE_PAD_LAB_ENABLED") != "true":
            raise HTTPException(403, "LAB_DISABLED")
        p = app.state.pipeline
        if p is None or not hasattr(p.pad, "scores"):
            raise HTTPException(503, "LAB_PASSIVE_MODEL_REQUIRED")
        return p

    @app.post("/v1/pad-lab/start", dependencies=[Depends(authorized)])
    async def lab_start(body: LabStart):
        lab_ready()
        if app.state.busy:
            raise HTTPException(429, "ENGINE_BUSY")
        try:
            return app.state.lab.start(body.owner)
        except ValueError:
            raise HTTPException(429, "LAB_BUSY") from None

    @app.post("/v1/pad-lab/frame", dependencies=[Depends(authorized)])
    async def lab_frame(body: LabFrame):
        p = lab_ready()
        if app.state.busy:
            raise HTTPException(429, "ENGINE_BUSY", headers={"Retry-After": "1"})
        app.state.busy = True
        try:
            # Validate/decode inside the consumed challenge, not before it.
            def inspect():
                return p.inspect_lab(decode_image(body.image))
            return await asyncio.to_thread(app.state.lab.submit, body.owner, body.challengeId,
                                           body.step, base64.b64decode(body.image, validate=True), inspect)
        except (ValueError, binascii.Error):
            existing = app.state.lab.sessions.get(body.challengeId)
            if existing and existing["owner"] == body.owner:
                app.state.lab.sessions.pop(body.challengeId, None)
            raise HTTPException(422, "LAB_CHALLENGE_REJECTED") from None
        finally:
            app.state.busy = False

    return app


def factory():
    return create_app()
