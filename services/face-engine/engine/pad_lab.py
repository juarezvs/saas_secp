"""Bounded, ephemeral experiment. No result is a marking/enrollment credential.

Landmark displacement is a movement cue, not a calibrated yaw estimate or PAD.
The local passive classifier and identity continuity are additional test signals.
"""
import hashlib
import secrets
import time

import numpy as np

from .pipeline import normalized


class PADLab:
    def __init__(self, clock=time.monotonic):
        self.clock = clock
        self.sessions = {}
        self.replays = {}

    def prune(self):
        now = self.clock()
        self.sessions = {k: v for k, v in self.sessions.items() if v["expires"] > now}
        self.replays = {k: v for k, v in self.replays.items() if v > now}

    @staticmethod
    def prompt(session):
        phase = session["count"] // 2
        # Frames are not mirrored: the person's right points towards image-left.
        # direction is the sign of the nose displacement in raw image coordinates.
        return "FRONT" if phase != 1 else ("RIGHT" if session["direction"] == -1 else "LEFT")

    def start(self, owner):
        self.prune()
        # One active challenge per actor and a strict process-wide bound.
        self.sessions = {k: v for k, v in self.sessions.items() if v["owner"] != owner}
        if len(self.sessions) >= 32:
            raise ValueError("LAB_BUSY")
        key = secrets.token_urlsafe(32)
        self.sessions[key] = {"owner": owner, "expires": self.clock() + 45,
                              "last": self.clock(), "count": 0, "direction": secrets.choice([-1, 1]),
                              "baseline": [], "feature": None}
        return {"challengeId": key, "instruction": "FRONT", "step": 0, "expiresInSeconds": 45,
                "state": "COLLECTING", "officialMarking": False}

    def submit(self, owner, key, step, image_bytes, inspect):
        self.prune()
        session = self.sessions.get(key)
        if not session or session["owner"] != owner:
            raise ValueError("CHALLENGE_INVALID_OR_EXPIRED")
        # Consume the session on every invalid attempt; frames cannot be retried/reordered.
        try:
            now = self.clock()
            if step != session["count"] or not .6 <= now - session["last"] <= 12:
                raise ValueError("SEQUENCE_OR_TIMING_INVALID")
            digest = hashlib.sha256(image_bytes).hexdigest()
            if digest in self.replays:
                raise ValueError("REPEATED_FRAME")
            if len(self.replays) >= 1024:
                raise ValueError("LAB_BUSY")
            self.replays[digest] = now + 60
            signal = inspect()
            if self.clock() >= session["expires"]:
                raise ValueError("CHALLENGE_INVALID_OR_EXPIRED")
            if not signal["quality"]:
                return self.finish(key, "INCONCLUSIVE", "QUALITY_OR_FACE_COUNT")
            live, spoof = signal["scores"]
            if not np.isfinite([live, spoof]).all() or not 0 <= live <= 1 or not 0 <= spoof <= 1 or abs(live + spoof - 1) > .02:
                raise ValueError("PAD_OUTPUT_INVALID")
            if spoof >= .9:
                return self.finish(key, "TEST_REJECTED", "PASSIVE_ATTACK_SIGNAL")
            if live < .9:
                return self.finish(key, "INCONCLUSIVE", "PASSIVE_UNCERTAIN")
            feature = normalized(signal["feature"])
            if session["feature"] is None:
                session["feature"] = feature
            elif float(feature @ session["feature"]) < .65:
                return self.finish(key, "TEST_REJECTED", "FACE_CHANGED")
            cue = float(signal["cue"])
            if not np.isfinite(cue):
                raise ValueError("LANDMARK_INVALID")
            phase = step // 2
            if phase == 0:
                if abs(cue) > .22:
                    return self.finish(key, "INCONCLUSIVE", "FACE_FRONT_REQUIRED")
                session["baseline"].append(cue)
            else:
                delta = cue - float(np.mean(session["baseline"]))
                correct = delta * session["direction"] >= .20 if phase == 1 else abs(delta) <= .14
                if not correct:
                    return self.finish(key, "INCONCLUSIVE", "FOLLOW_DIRECTION")
            session["count"] += 1
            session["last"] = now
            if session["count"] == 6:
                return self.finish(key, "TEST_ACCEPTED", "EXPERIMENT_ONLY")
            return {"state": "COLLECTING", "instruction": self.prompt(session),
                    "step": session["count"], "officialMarking": False}
        except Exception:
            self.sessions.pop(key, None)
            raise

    def finish(self, key, state, reason):
        self.sessions.pop(key, None)
        return {"state": state, "reason": reason, "officialMarking": False}
