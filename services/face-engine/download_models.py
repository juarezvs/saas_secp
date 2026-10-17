"""Fetch reviewed upstream model files and preserve their licenses/provenance.

This prepares inference only; it never enables biometric policies or installs a PAD.
"""
import hashlib
import json
import argparse
from pathlib import Path
from urllib.request import urlopen

REVISION = "47534e27c9851bb1128ccc0102f1145e27f23f98"
MODELS = {
    "detector": ("face_detection_yunet", "face_detection_yunet_2023mar.onnx", "MIT", "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4"),
    "recognizer": ("face_recognition_sface", "face_recognition_sface_2021dec.onnx", "Apache-2.0", "0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79"),
}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--with-pad-candidate", action="store_true")
    args = parser.parse_args()
    folder = Path(__file__).parent / "models"
    folder.mkdir(exist_ok=True)
    manifest = {"schemaVersion": 1, "version": "opencv-sface-2021dec-yunet-2023mar-v1", "revision": REVISION}
    for role, (name, filename, license_name, expected) in MODELS.items():
        source = f"https://media.githubusercontent.com/media/opencv/opencv_zoo/{REVISION}/models/{name}/{filename}"
        with urlopen(source, timeout=60) as response:
            raw = response.read(50_000_001)
        if not 10000 < len(raw) <= 50_000_000:
            raise RuntimeError("MODEL_DOWNLOAD_SIZE_INVALID")
        if hashlib.sha256(raw).hexdigest() != expected:
            raise RuntimeError("MODEL_DOWNLOAD_DIGEST_MISMATCH")
        (folder / filename).write_bytes(raw)
        with urlopen(f"https://raw.githubusercontent.com/opencv/opencv_zoo/{REVISION}/models/{name}/LICENSE", timeout=30) as response:
            text = response.read(100000)
        (folder / f"{role}.LICENSE").write_bytes(text)
        manifest[role] = {"file": filename, "source": source, "sha256": hashlib.sha256(raw).hexdigest(), "license": license_name, "licenseFile": f"{role}.LICENSE"}
    if args.with_pad_candidate:
        source = "https://storage.openvinotoolkit.org/repositories/open_model_zoo/public/2022.1/anti-spoof-mn3/anti-spoof-mn3.onnx"
        with urlopen(source, timeout=60) as response:
            raw = response.read(12_270_180)
        expected_sha384 = "6de4534964b723397b3e8c995cadcf43bc007cc2f9930b95ae25f76adccece5d1d4d058d0b15117b9e4a9f758424f92a"
        if len(raw) != 12_270_179 or hashlib.sha384(raw).hexdigest() != expected_sha384:
            raise RuntimeError("PAD_CANDIDATE_DIGEST_MISMATCH")
        (folder / "anti-spoof-mn3.onnx").write_bytes(raw)
        with urlopen("https://raw.githubusercontent.com/kprokofi/light-weight-face-anti-spoofing/82a2c26bacff5462c6f9320c34ae0363ccbed497/LICENSE", timeout=30) as response:
            (folder / "pad-candidate.LICENSE").write_bytes(response.read(100000))
        manifest["padCandidate"] = {"file": "anti-spoof-mn3.onnx", "source": source, "sha256": hashlib.sha256(raw).hexdigest(), "license": "MIT", "licenseFile": "pad-candidate.LICENSE", "status": "EXPERIMENTAL_NOT_HOMOLOGATED"}
    (folder / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print("Models prepared with pinned revision and SHA-256. PAD remains unavailable; no policy enabled.")


if __name__ == "__main__":
    main()
