"""Experimental local PAD candidate, never an authorization provider.

Preprocessing/output semantics follow the upstream Open Model Zoo original ONNX
documentation. A classifier score is not institutional anti-fraud homologation.
"""
import cv2
import numpy as np


class CandidatePAD:
    version = "anti-spoof-mn3-2022.1-candidate-v1"

    def __init__(self, path):
        self.net = cv2.dnn.readNetFromONNX(str(path))
        self.net.setPreferableBackend(cv2.dnn.DNN_BACKEND_OPENCV)
        self.net.setPreferableTarget(cv2.dnn.DNN_TARGET_CPU)

    @staticmethod
    def prepare(image, face):
        x, y, w, h = [int(v) for v in face[:4]]
        if min(w, h) < 100 or x < 0 or y < 0 or x + w > image.shape[1] or y + h > image.shape[0]:
            raise ValueError("PAD_CROP_INVALID")
        rgb = cv2.cvtColor(cv2.resize(image[y:y+h, x:x+w], (128, 128)), cv2.COLOR_BGR2RGB).astype(np.float32)
        normalized = (rgb - np.array([151.2405, 119.5950, 107.8395], dtype=np.float32)) / np.array([63.0105, 56.4570, 55.0035], dtype=np.float32)
        return np.ascontiguousarray(normalized.transpose(2, 0, 1)[None])

    def scores(self, image, face):
        self.net.setInput(self.prepare(image, face))
        output = self.net.forward().flatten()
        if output.size != 2 or not np.isfinite(output).all() or np.min(output) < 0 or np.max(output) > 1 or abs(float(np.sum(output)) - 1) > .02:
            raise ValueError("PAD_OUTPUT_INVALID")
        return float(output[0]), float(output[1])

    def evaluate(self, image, face):
        try:
            _, spoof = self.scores(image, face)
            # Candidate can conservatively refuse; it NEVER emits PASS, even at high live score.
            return "FAIL" if spoof >= .9 else "INCONCLUSIVE"
        except (ValueError, cv2.error):
            return "INCONCLUSIVE"
