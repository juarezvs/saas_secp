import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tracking import Tracker


def test_tracks_never_replace_pad_or_backend_confirmation():
    now = [1000.]
    tracker = Tracker(clock=lambda: now[0])
    t = tracker.update([[0, 0, 100, 100]])[0]
    assert not tracker.verified(t.id, "person", "INCONCLUSIVE")
    assert t.subject is None
    assert tracker.verified(t.id, "person", "PASS")
    assert t.state == "RECOGNIZED"
    tracker.confirmed(t.id, "person")
    assert t.state == "MARK_CONFIRMED"
    now[0] += 1
    t = tracker.update([[2, 0, 100, 100]])[0]
    assert not tracker.verified(t.id, "person", "PASS")
    now[0] += 5
    tracker.update([])
    new = tracker.update([[0, 0, 100, 100]])[0]
    assert new.id != t.id
    assert not tracker.verified(new.id, "person", "PASS")


def test_multi_face_occlusion_invalidates_identity():
    tracker = Tracker()
    tracks = tracker.update([[0, 0, 100, 100], [200, 0, 100, 100]])
    tracker.verified(tracks[0].id, "a", "PASS")
    tracker.verified(tracks[1].id, "b", "PASS")
    updated = tracker.update([[200, 0, 100, 100]])
    missing = next(t for t in updated if t.id == tracks[0].id)
    assert missing.subject is None and missing.state == "VERIFICATION_REQUIRED"
