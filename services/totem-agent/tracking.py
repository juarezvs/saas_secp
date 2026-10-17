"""Ephemeral camera tracks, never a source of biometric identity."""
from dataclasses import dataclass
from time import monotonic
from uuid import uuid4


def iou(a, b):
    ax, ay, aw, ah = a
    bx, by, bw, bh = b
    intersection = max(0, min(ax + aw, bx + bw) - max(ax, bx)) * max(0, min(ay + ah, by + bh) - max(ay, by))
    return intersection / (aw * ah + bw * bh - intersection or 1)


@dataclass
class Track:
    id: str
    box: list[float]
    seen_at: float
    state: str = "DETECTING"
    subject: str | None = None
    confirmed_at: float | None = None
    presence: str = ""


class Tracker:
    def __init__(self, ttl=1.5, cooldown=600, clock=monotonic):
        self.ttl, self.cooldown, self.clock = ttl, cooldown, clock
        self.tracks: dict[str, Track] = {}
        self.last_confirmed: dict[str, float] = {}

    def update(self, boxes):
        now = self.clock()
        old = {k: t for k, t in self.tracks.items() if now - t.seen_at <= self.ttl}
        updated = {}
        for box in boxes:
            candidates = sorted([(iou(t.box, box), t) for t in old.values()], key=lambda p: p[0], reverse=True)
            # Crossing/overlap is ambiguous: invalidate recognition, use a new presence cycle.
            if candidates and candidates[0][0] > .35 and (len(candidates) == 1 or candidates[0][0] - candidates[1][0] > .2):
                track = candidates[0][1]
                del old[track.id]
                track.box, track.seen_at = list(box), now
            else:
                track = Track(str(uuid4()), list(box), now, presence=str(uuid4()))
            updated[track.id] = track
        # Keep missing tracks for short occlusions but discard identity immediately.
        for track in old.values():
            track.subject = None
            track.state = "VERIFICATION_REQUIRED"
            updated[track.id] = track
        self.tracks = updated
        self.last_confirmed = {s: t for s, t in self.last_confirmed.items() if now - t < self.cooldown}
        return list(updated.values())

    def verified(self, track_id, subject, pad):
        t = self.tracks[track_id]
        if pad != "PASS":
            t.state, t.subject = "VERIFICATION_REQUIRED", None
            return False
        if t.subject and t.subject != subject:
            t.presence, t.confirmed_at = str(uuid4()), None
        t.subject = subject
        t.state = "RECOGNIZED"
        return t.confirmed_at is None and self.clock() - self.last_confirmed.get(subject, float("-inf")) >= self.cooldown

    def confirmed(self, track_id, subject):
        t = self.tracks[track_id]
        if t.subject != subject or t.state != "RECOGNIZED":
            raise ValueError("TRACK_NOT_VERIFIED")
        t.confirmed_at = self.clock()
        self.last_confirmed[subject] = t.confirmed_at
        t.state = "MARK_CONFIRMED"
