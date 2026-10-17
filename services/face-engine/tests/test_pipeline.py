import base64
from pathlib import Path
from types import SimpleNamespace
import json
import hashlib

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

from engine.api import create_app
from engine.models import load_manifest
from engine.pipeline import decode_image, normalized, match, assess_quality, UnavailablePAD


def jpeg():
    _, data = cv2.imencode(".jpg", np.zeros((480, 640, 3), dtype=np.uint8))
    return base64.b64encode(data).decode()


def test_decoding_and_format_boundaries():
    assert decode_image(jpeg()).shape == (480, 640, 3)
    for data in ("!invalid", base64.b64encode(b"not an image").decode()):
        with pytest.raises(ValueError):
            decode_image(data)
    _, png = cv2.imencode(".png", np.zeros((480, 640, 3), dtype=np.uint8))
    with pytest.raises(ValueError, match="JPEG_REQUIRED"):
        decode_image(base64.b64encode(png).decode())


def test_quality_is_not_pad():
    image = np.zeros((480, 640, 3), dtype=np.uint8)
    face = np.array([0, 0, 80, 80, 20, 20, 60, 20, 40, 40, 20, 60, 60, 60, .99])
    quality = assess_quality(image, face)
    assert not quality.accepted
    assert "FACE_TOO_SMALL" in quality.reasons
    assert "LIGHTING" in quality.reasons
    assert UnavailablePAD().evaluate(image, face) == "INCONCLUSIVE"


def test_template_validation_and_ambiguity():
    feature = np.zeros(128, dtype=float)
    feature[0] = 1
    assert match(feature, [{"subject": "a", "template": feature}], .6, .08) == ("a", "MATCH")
    assert match(feature, [{"subject": s, "template": feature} for s in ("a", "b")], .6, .08) == (None, "AMBIGUOUS")
    for bad in ([0] * 128, [1] * 32, [float("nan")] * 128):
        with pytest.raises(ValueError):
            normalized(bad)


def test_manifest_digest_license_and_path(tmp_path):
    (tmp_path / "model.onnx").write_bytes(b"test only")
    entry = {"file": "model.onnx", "sha256": hashlib.sha256(b"test only").hexdigest(), "source": "https://example.test/model", "license": "MIT"}
    data = {"schemaVersion": 1, "version": "test-only-v1", "detector": dict(entry), "recognizer": dict(entry)}
    path = tmp_path / "manifest.json"
    path.write_text(json.dumps(data))
    assert load_manifest(path)["version"] == "test-only-v1"
    data["detector"]["sha256"] = "0" * 64
    path.write_text(json.dumps(data))
    with pytest.raises(ValueError, match="DIGEST"):
        load_manifest(path)
    data["detector"] = dict(entry, file="../escape.onnx")
    path.write_text(json.dumps(data))
    with pytest.raises(ValueError, match="PATH"):
        load_manifest(path)


class TestOnlyPipeline:
    __test__ = False
    version = "test-v1"
    pad = SimpleNamespace(version="unavailable")
    def extract(self, image, max_faces):
        return [{"box": [0, 0, 100, 100], "quality": {"accepted": True, "reasons": []}, "pad": "INCONCLUSIVE", "padVersion": "unavailable", "template": [1.] * 128}]


def test_api_never_returns_identity_or_embedding_without_pad():
    token = "a" * 32
    with TestClient(create_app(TestOnlyPipeline(), token)) as client:
        assert client.get("/v1/diagnostics").status_code == 401
        headers = {"Authorization": "Bearer " + token}
        data = {"version": 1, "image": jpeg(), "modelVersion": "test-v1", "mode": "VERIFY", "candidates": [{"subject": "expected", "template": [1.] * 128}], "threshold": .6, "margin": .08}
        response = client.post("/v1/capture", json=data, headers=headers)
        assert response.status_code == 200
        face = response.json()["faces"][0]
        assert face["subject"] is None and "template" not in face
        assert face["decision"] == "VERIFICATION_REQUIRED"
        data["modelVersion"] = "old-human"
        assert client.post("/v1/capture", json=data, headers=headers).status_code == 409
        data["secret_embedding"] = [123]
        response = client.post("/v1/capture", json=data, headers=headers)
        assert response.status_code == 422 and "secret_embedding" not in response.text


def test_unconfigured_engine_fails_closed():
    with pytest.raises(RuntimeError):
        create_app(token="short")
    with TestClient(create_app(token="b" * 32)) as client:
        assert client.get("/health/live").json()["status"] == "up"
        assert client.get("/v1/diagnostics", headers={"Authorization": "Bearer " + "b" * 32}).json()["automaticMarkingReady"] is False


def test_experimental_pad_never_authorizes_even_when_classifier_says_live():
    from engine.pad import CandidatePAD
    candidate = CandidatePAD.__new__(CandidatePAD)
    candidate.scores = lambda image, face: (.99999, .00001)
    assert candidate.evaluate(None, None) == "INCONCLUSIVE"
    candidate.scores = lambda image, face: (.001, .999)
    assert candidate.evaluate(None, None) == "FAIL"


def test_pad_preprocessing_is_rgb_nchw_with_per_channel_normalization():
    from engine.pad import CandidatePAD
    image = np.zeros((128, 128, 3), dtype=np.uint8)
    image[:, :, 2] = 200
    blob = CandidatePAD.prepare(image, [0, 0, 128, 128])
    assert blob.shape == (1, 3, 128, 128)
    assert blob[0, 0, 0, 0] == pytest.approx((200 - 151.2405) / 63.0105, rel=1e-5)
