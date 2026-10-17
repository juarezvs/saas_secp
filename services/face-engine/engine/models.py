import hashlib
import json
from pathlib import Path


def load_manifest(path: Path) -> dict:
    manifest = json.loads(path.read_text(encoding="utf-8"))
    if manifest.get("schemaVersion") != 1 or not manifest.get("version"):
        raise ValueError("MODEL_MANIFEST_INVALID")
    for name in ("detector", "recognizer", *(["padCandidate"] if "padCandidate" in manifest else [])):
        entry = manifest[name]
        if entry.get("license") not in {"MIT", "Apache-2.0", "BSD-3-Clause"} or not entry.get("source", "").startswith("https://"):
            raise ValueError("MODEL_LICENSE_MISSING")
        model = (path.parent / entry["file"]).resolve()
        if not model.is_relative_to(path.parent.resolve()) or model.suffix != ".onnx":
            raise ValueError("MODEL_PATH_INVALID")
        if hashlib.sha256(model.read_bytes()).hexdigest() != entry["sha256"]:
            raise ValueError("MODEL_DIGEST_MISMATCH")
        entry["path"] = str(model)
    return manifest
