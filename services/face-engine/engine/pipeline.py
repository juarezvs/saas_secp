from dataclasses import dataclass
from typing import Protocol
import base64
import binascii
import threading
import os

import cv2
import numpy as np


class PresentationAttackDetector(Protocol):
    version: str
    def evaluate(self, image: np.ndarray, face: np.ndarray) -> str: ...


class UnavailablePAD:
    version = "unavailable"
    def evaluate(self, image, face):
        return "INCONCLUSIVE"


@dataclass
class Quality:
    accepted: bool
    reasons: list[str]
    sharpness: float
    brightness: float


def assess_quality(image: np.ndarray, face: np.ndarray) -> Quality:
    x, y, w, h = [int(v) for v in face[:4]]
    reasons = []
    if w < 100 or h < 100:
        reasons.append("FACE_TOO_SMALL")
    ih, iw = image.shape[:2]
    if x < 0 or y < 0 or x + w > iw or y + h > ih:
        reasons.append("FACE_CROPPED")
    crop = image[max(0, y):min(ih, y + h), max(0, x):min(iw, x + w)]
    if not crop.size:
        return Quality(False, ["FACE_OUTSIDE_FRAME"], 0, 0)
    gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
    brightness = float(np.mean(gray))
    sharpness = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    if brightness < 45 or brightness > 215:
        reasons.append("LIGHTING")
    if sharpness < 65:
        reasons.append("BLUR")
    if float(face[-1]) < 0.9:
        reasons.append("DETECTION_CONFIDENCE")
    eyes = np.array(face[4:8]).reshape(2, 2)
    if abs(float(eyes[0, 1] - eyes[1, 1])) > w * 0.18:
        reasons.append("HEAD_ROLL")
    return Quality(not reasons, reasons, sharpness, brightness)


def decode_image(encoded: str) -> np.ndarray:
    try:
        raw = base64.b64decode(encoded, validate=True)
    except (binascii.Error, ValueError):
        raise ValueError("IMAGE_INVALID") from None
    if not raw or len(raw) > 2_000_000:
        raise ValueError("IMAGE_SIZE_INVALID")
    # Read dimensions before decoding to prevent compressed-image allocation attacks.
    # Only baseline JPEG is accepted, not arbitrary OpenCV image formats.
    if raw[:2] != b"\xff\xd8":
        raise ValueError("JPEG_REQUIRED")
    i, dimensions = 2, None
    while i + 4 <= len(raw):
        if raw[i] != 255:
            break
        marker = raw[i + 1]
        i += 2
        if marker in {0xD8, 0xD9}:
            continue
        length = int.from_bytes(raw[i:i + 2], "big")
        if length < 2 or i + length > len(raw):
            break
        if marker in {0xC0, 0xC1, 0xC2} and length >= 8:
            dimensions = (int.from_bytes(raw[i + 3:i + 5], "big"), int.from_bytes(raw[i + 5:i + 7], "big"))
            break
        i += length
    if not dimensions or min(dimensions) < 100 or max(dimensions) > 1920 or dimensions[0] * dimensions[1] > 2_100_000:
        raise ValueError("IMAGE_DIMENSIONS_INVALID")
    image = cv2.imdecode(np.frombuffer(raw, dtype=np.uint8), cv2.IMREAD_COLOR)
    if image is None:
        raise ValueError("IMAGE_INVALID")
    return image


def normalized(values: list[float] | np.ndarray, dimensions=128) -> np.ndarray:
    a = np.asarray(values, dtype=np.float32).flatten()
    if a.size != dimensions or not np.isfinite(a).all() or float(np.linalg.norm(a)) < 1e-8:
        raise ValueError("TEMPLATE_INVALID")
    return a / np.linalg.norm(a)


def match(feature, candidates, threshold: float, margin: float):
    # Candidate universe is provided only by the authenticated central service.
    ranked = sorted(((str(c["subject"]), float(normalized(feature) @ normalized(c["template"]))) for c in candidates), key=lambda x: x[1], reverse=True)
    if not ranked or ranked[0][1] < threshold:
        return None, "NO_MATCH"
    if len(ranked) > 1 and ranked[0][1] - ranked[1][1] < margin:
        return None, "AMBIGUOUS"
    return ranked[0][0], "MATCH"


class Pipeline:
    def __init__(self, manifest: dict, pad: PresentationAttackDetector | None = None):
        cv2.setNumThreads(1)
        self.version = manifest["version"]
        self.detector = cv2.FaceDetectorYN.create(manifest["detector"]["path"], "", (640, 480), 0.9, 0.3, 5000)
        self.recognizer = cv2.FaceRecognizerSF.create(manifest["recognizer"]["path"], "")
        if pad is not None:
            self.pad = pad
        elif manifest.get("padCandidate") and os.environ.get("FACE_PAD_EXPERIMENTAL") == "true":
            from .pad import CandidatePAD
            self.pad = CandidatePAD(manifest["padCandidate"]["path"])
        else:
            self.pad = UnavailablePAD()
        self.lock = threading.Lock()
        # Models load once. Warm up CPU detection without retaining frames.
        self.detector.detect(np.zeros((480, 640, 3), dtype=np.uint8))

    def inspect_lab(self, image):
        # Private experiment only; embeddings never leave the process.
        from .pad import CandidatePAD
        if not isinstance(self.pad, CandidatePAD):
            raise ValueError("LAB_PASSIVE_MODEL_REQUIRED")
        with self.lock:
            self.detector.setInputSize((image.shape[1], image.shape[0]))
            _, faces = self.detector.detect(image)
            if faces is None or len(faces) != 1 or not assess_quality(image, faces[0]).accepted:
                return {"quality": False}
            face = faces[0]
            eye_distance = abs(float(face[6] - face[4]))
            if eye_distance < 20:
                return {"quality": False}
            # Raw, unmirrored image coordinates: negative is the person's right.
            # Relative nose displacement: deliberately not claimed as 3D pose.
            cue = (float(face[8]) - float(face[4] + face[6]) / 2) / eye_distance
            aligned = self.recognizer.alignCrop(image, face)
            return {"quality": True, "cue": cue, "scores": self.pad.scores(image, face),
                    "feature": normalized(self.recognizer.feature(aligned))}

    def extract(self, image: np.ndarray, max_faces=4):
        with self.lock:
            self.detector.setInputSize((image.shape[1], image.shape[0]))
            _, faces = self.detector.detect(image)
            if faces is None:
                return []
            if len(faces) > max_faces:
                raise ValueError("FACE_LIMIT_EXCEEDED")
            results = []
            for face in faces:
                quality = assess_quality(image, face)
                pad = self.pad.evaluate(image, face) if quality.accepted else "INCONCLUSIVE"
                feature = None
                if quality.accepted:
                    aligned = self.recognizer.alignCrop(image, face)
                    feature = normalized(self.recognizer.feature(aligned)).tolist()
                results.append({"box": [float(x) for x in face[:4]], "quality": quality.__dict__, "pad": pad,
                                "padVersion": self.pad.version, "template": feature})
            return results
