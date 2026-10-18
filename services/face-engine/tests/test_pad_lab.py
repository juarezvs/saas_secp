from types import SimpleNamespace

import numpy as np
import pytest
from fastapi.testclient import TestClient

from engine.api import create_app
from engine.pad_lab import PADLab
from test_pipeline import jpeg


def setup():
    now = [100.]
    lab = PADLab(lambda: now[0])
    started = lab.start("actor")
    key = started["challengeId"]
    return lab, now, key


def signal(cue=0, live=.99, feature=None):
    return {"quality": True, "scores": (live, 1-live), "cue": cue,
            "feature": feature if feature is not None else [1.] + [0.] * 127}


def test_full_sequence_is_only_experimental_and_cannot_be_reused():
    lab, now, key = setup()
    direction = lab.sessions[key]["direction"]
    for step, cue in enumerate([0, .01, direction * .3, direction * .31, .02, 0]):
        now[0] += 1
        result = lab.submit("actor", key, step, str(step).encode(), lambda: signal(cue))
        assert result["officialMarking"] is False
        assert "template" not in result and "verificationId" not in result
    assert result["state"] == "TEST_ACCEPTED"
    assert key not in lab.sessions
    with pytest.raises(ValueError, match="EXPIRED"):
        lab.submit("actor", key, 0, b"new", lambda: signal())


@pytest.mark.parametrize("image_direction,instruction", [(-1, "RIGHT"), (1, "LEFT")])
def test_instructions_use_the_persons_side_not_the_raw_image_side(monkeypatch, image_direction, instruction):
    monkeypatch.setattr("engine.pad_lab.secrets.choice", lambda _: image_direction)
    lab, now, key = setup()
    # Physical right -> nose moves to raw image-left; physical left -> image-right.
    cues = [0, .01, -.30, -.31, .02, 0] if instruction == "RIGHT" else [0, .01, .30, .31, .02, 0]
    for step, cue in enumerate(cues):
        now[0] += 1
        result = lab.submit("actor", key, step, str(step).encode(), lambda: signal(cue))
        if step == 1:
            assert result["instruction"] == instruction
        if step == 3:
            assert result["instruction"] == "FRONT"
    assert result == {"state": "TEST_ACCEPTED", "reason": "EXPERIMENT_ONLY", "officialMarking": False}


@pytest.mark.parametrize("image_direction,opposite_cue", [(-1, .30), (1, -.30)])
def test_the_opposite_physical_direction_still_fails(monkeypatch, image_direction, opposite_cue):
    monkeypatch.setattr("engine.pad_lab.secrets.choice", lambda _: image_direction)
    lab, now, key = setup()
    for step, cue in enumerate([0, 0, opposite_cue]):
        now[0] += 1
        result = lab.submit("actor", key, step, str(step).encode(), lambda: signal(cue))
    assert result == {"state": "INCONCLUSIVE", "reason": "FOLLOW_DIRECTION", "officialMarking": False}


def test_return_to_front_is_still_required():
    lab, now, key = setup()
    direction = lab.sessions[key]["direction"]
    for step, cue in enumerate([0, 0, direction * .3, direction * .31, direction * .3]):
        now[0] += 1
        result = lab.submit("actor", key, step, str(step).encode(), lambda: signal(cue))
    assert result["reason"] == "FOLLOW_DIRECTION" and result["officialMarking"] is False


@pytest.mark.parametrize("change,state,reason", [
    ({"quality": False}, "INCONCLUSIVE", "QUALITY_OR_FACE_COUNT"),
    ({"scores": (.01, .99)}, "TEST_REJECTED", "PASSIVE_ATTACK_SIGNAL"),
    ({"scores": (.8, .2)}, "INCONCLUSIVE", "PASSIVE_UNCERTAIN"),
    ({"cue": .5}, "INCONCLUSIVE", "FACE_FRONT_REQUIRED"),
])
def test_uncertain_or_attack_signals_never_pass(change, state, reason):
    lab, now, key = setup()
    now[0] += 1
    result = lab.submit("actor", key, 0, b"frame", lambda: {**signal(), **change})
    assert result == {"state": state, "reason": reason, "officialMarking": False}
    assert key not in lab.sessions


def test_wrong_owner_cannot_submit_or_destroy_another_challenge():
    lab, now, key = setup()
    now[0] += 1
    with pytest.raises(ValueError):
        lab.submit("other", key, 0, b"frame", lambda: signal())
    assert key in lab.sessions


@pytest.mark.parametrize("step,elapsed", [(1, 1), (0, .1), (0, 13), (0, 46)])
def test_out_of_order_too_fast_slow_or_expired(step, elapsed):
    lab, now, key = setup()
    now[0] += elapsed
    with pytest.raises(ValueError):
        lab.submit("actor", key, step, b"frame", lambda: signal())
    assert key not in lab.sessions


def test_exact_replay_is_blocked_across_sessions():
    lab, now, key = setup()
    now[0] += 1
    lab.submit("actor", key, 0, b"same", lambda: signal())
    key = lab.start("actor")["challengeId"]
    now[0] += 1
    with pytest.raises(ValueError, match="REPEATED_FRAME"):
        lab.submit("actor", key, 0, b"same", lambda: signal())


def test_identity_change_or_motion_not_performed():
    for changed in (True, False):
        lab, now, key = setup()
        for step in range(3):
            now[0] += 1
            feature = [0., 1.] + [0.] * 126 if changed and step == 1 else None
            result = lab.submit("actor", key, step, str(step).encode(), lambda: signal(feature=feature))
            if result["state"] != "COLLECTING":
                break
        assert result["reason"] == ("FACE_CHANGED" if changed else "FOLLOW_DIRECTION")


def test_capacity_replacement_and_expiry_clear_embeddings():
    lab, now, key = setup()
    replacement = lab.start("actor")["challengeId"]
    assert key not in lab.sessions and replacement in lab.sessions
    for i in range(31):
        lab.start(str(i))
    with pytest.raises(ValueError, match="LAB_BUSY"):
        lab.start("overflow")
    now[0] += 46
    lab.prune()
    assert not lab.sessions


def test_api_requires_opt_in_service_auth_and_passive_model(monkeypatch):
    token = "l" * 32
    pipeline = SimpleNamespace(pad=SimpleNamespace(version="unavailable"), version="test")
    with TestClient(create_app(pipeline, token)) as client:
        headers = {"Authorization": "Bearer " + token}
        assert client.post("/v1/pad-lab/start", json={"owner": "a" * 64}).status_code == 401
        monkeypatch.delenv("FACE_PAD_LAB_ENABLED", raising=False)
        assert client.post("/v1/pad-lab/start", json={"owner": "a" * 64}, headers=headers).status_code == 403
        monkeypatch.setenv("FACE_PAD_LAB_ENABLED", "true")
        assert client.post("/v1/pad-lab/start", json={"owner": "a" * 64}, headers=headers).status_code == 503
        pipeline.pad.scores = lambda *args: (.99, .01)
        start = client.post("/v1/pad-lab/start", json={"owner": "a" * 64}, headers=headers).json()
        assert start["officialMarking"] is False
        assert client.get("/v1/diagnostics", headers=headers).json()["automaticMarkingReady"] is False
        # Client-provided scores/landmarks are forbidden and not echoed.
        bad = {"owner": "a" * 64, "challengeId": start["challengeId"], "step": 0, "image": jpeg(), "scores": [1, 0]}
        response = client.post("/v1/pad-lab/frame", json=bad, headers=headers)
        assert response.status_code == 422 and "scores" not in response.text
