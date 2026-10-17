"""Local camera appliance. Launch explicitly on the totem, never in the web worker.

The central service owns recognition and marking; tracking IDs are temporary.
"""
import argparse
import base64
import json
import time
from pathlib import Path
from urllib.parse import urlparse
from uuid import uuid4

import cv2
import httpx
from tracking import Tracker

COLORS = {"DETECTING": (0, 150, 255), "VERIFICATION_REQUIRED": (0, 190, 240),
          "NOT_RECOGNIZED": (0, 0, 220), "MARK_CONFIRMED": (0, 180, 0), "MARK_REFUSED": (0, 0, 220)}


def run(config, fullscreen=False):
    url = config["secpUrl"].rstrip("/")
    parsed = urlparse(url)
    if parsed.scheme != "https" or parsed.username or parsed.password:
        raise ValueError("PRIVATE_HTTPS_SECP_URL_REQUIRED")
    token = config["token"]
    if len(token) < 40:
        raise ValueError("PROVISIONED_TOTEM_TOKEN_REQUIRED")
    cv2.setNumThreads(1)
    camera = cv2.VideoCapture(config.get("camera", 0))
    camera.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
    camera.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
    camera.set(cv2.CAP_PROP_BUFFERSIZE, 1)
    tracker = Tracker()
    session, sequence, cycle = None, 0, str(uuid4())
    refresh_at, backoff = 0., 1.
    if fullscreen:
        cv2.namedWindow("SECP Totem", cv2.WINDOW_NORMAL)
        cv2.setWindowProperty("SECP Totem", cv2.WND_PROP_FULLSCREEN, cv2.WINDOW_FULLSCREEN)
    # No unbounded queue: process the latest frame and discard buffered frames.
    with httpx.Client(timeout=15, headers={"Authorization": "Totem " + token}) as client:
        try:
            while True:
                begin = time.monotonic()
                ok, frame = camera.read()
                if not ok:
                    camera.release()
                    time.sleep(min(backoff, 10))
                    camera = cv2.VideoCapture(config.get("camera", 0))
                    backoff = min(backoff * 2, 10)
                    continue
                try:
                    if session is None or begin >= refresh_at:
                        response = client.post(url + "/api/face-mobile/totem", json={"operation": "session", "agentVersion": "2.0.0"})
                        response.raise_for_status()
                        session, sequence = response.json(), 0
                        refresh_at = begin + 60
                    sequence += 1
                    height, width = frame.shape[:2]
                    if width > 1280:
                        frame = cv2.resize(frame, (1280, round(height * 1280 / width)))
                    _, jpeg = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 85])
                    response = client.post(url + "/api/face-mobile/totem", json={"operation": "capture", "nonce": session["nonce"], "sequence": sequence,
                        "cycleId": cycle, "image": base64.b64encode(jpeg).decode()})
                    if response.status_code in {401, 403}:
                        session = None
                    response.raise_for_status()
                    faces = response.json()["faces"]
                    tracks = tracker.update([f["box"] for f in faces])
                    if not faces:
                        cycle = str(uuid4())
                    for face in faces:
                        x, y, w, h = [int(v) for v in face["box"]]
                        color = COLORS.get(face["state"], COLORS["DETECTING"])
                        label = face.get("label", "Detectando...")
                        if face["state"] == "MARK_CONFIRMED":
                            label += " - Ponto confirmado"
                        cv2.rectangle(frame, (x, y), (x + w, y + h), color, 2)
                        # OpenCV default font cannot render Portuguese diacritics reliably.
                        import unicodedata
                        visible = unicodedata.normalize("NFKD", label).encode("ascii", "ignore").decode()
                        cv2.putText(frame, visible[:70], (max(0, x), max(22, y - 10)), cv2.FONT_HERSHEY_SIMPLEX, .7, color, 2)
                    backoff = 1.
                except (httpx.HTTPError, KeyError, ValueError):
                    cv2.putText(frame, "Verificacao indisponivel - ponto nao confirmado", (15, 30), cv2.FONT_HERSHEY_SIMPLEX, .65, (0, 0, 220), 2)
                    time.sleep(min(backoff, 10))
                    backoff = min(backoff * 2, 10)
                if fullscreen:
                    cv2.imshow("SECP Totem", frame)
                    if cv2.waitKey(1) & 0xFF == 27:
                        break
                time.sleep(max(0, 1 / 3 - (time.monotonic() - begin)))
        finally:
            camera.release()
            if fullscreen:
                cv2.destroyAllWindows()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", type=Path, required=True)
    parser.add_argument("--fullscreen", action="store_true")
    args = parser.parse_args()
    run(json.loads(args.config.read_text(encoding="utf-8")), args.fullscreen)
