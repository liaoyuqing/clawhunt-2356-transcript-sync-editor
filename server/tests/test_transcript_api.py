from __future__ import annotations

from fastapi.testclient import TestClient


def test_read_transcript_returns_800_segments(client: TestClient) -> None:
    res = client.get("/api/v1/ip/projects/p-1001/transcript")
    assert res.status_code == 200
    doc = res.json()
    assert doc["version"] == 7
    assert doc["project"]["transcript_version"] == 7
    assert len(doc["segments"]) == 800
    assert len(doc["speakers"]) == 3
    assert doc["segments"][0]["id"] == "seg-0001"
    assert doc["segments"][0]["confidence"] == 0.74
    # 顺序按 index 升序返回，虚拟滚动依赖该顺序
    assert [s["index"] for s in doc["segments"]] == list(range(800))


def test_save_with_stale_base_version_returns_409(client: TestClient) -> None:
    doc = client.get("/api/v1/ip/projects/p-1001/transcript").json()
    segment = doc["segments"][0]
    payload = {
        "base_version": 6,
        "segments": [{**{k: segment[k] for k in ("id", "index", "start_ms", "end_ms", "speaker_id")}, "text": "过期版本写入"}],
    }
    res = client.put("/api/v1/ip/projects/p-1001/transcript", json=payload)
    assert res.status_code == 409
    detail = res.json()["detail"]
    assert detail["current_version"] == 7
    assert detail["code"] == "transcript_version_conflict"
    # 冲突时不得落库
    after = client.get("/api/v1/ip/projects/p-1001/transcript").json()
    assert after["segments"][0]["text"] == segment["text"]
    assert after["version"] == 7


def test_save_bumps_version_and_persists_text(client: TestClient) -> None:
    doc = client.get("/api/v1/ip/projects/p-1001/transcript").json()
    segment = doc["segments"][0]
    new_text = "校对后的第一段：企业之间的信任来自一次次小合作。"
    res = client.put(
        "/api/v1/ip/projects/p-1001/transcript",
        json={
            "base_version": 7,
            "segments": [
                {
                    "id": segment["id"],
                    "index": segment["index"],
                    "start_ms": segment["start_ms"],
                    "end_ms": segment["end_ms"],
                    "speaker_id": segment["speaker_id"],
                    "text": new_text,
                }
            ],
        },
    )
    assert res.status_code == 200
    saved = res.json()
    assert saved["version"] == 8
    assert saved["segments"][0]["text"] == new_text

    after = client.get("/api/v1/ip/projects/p-1001/transcript").json()
    assert after["version"] == 8
    assert after["segments"][0]["text"] == new_text

    # 旧版本再次提交仍然冲突（另一个校对员持有 v7）
    again = client.put(
        "/api/v1/ip/projects/p-1001/transcript",
        json={"base_version": 7, "segments": []},
    )
    assert again.status_code == 409
    assert again.json()["detail"]["current_version"] == 8


def test_change_speaker_updates_segment_and_bumps_version(client: TestClient) -> None:
    res = client.patch(
        "/api/v1/ip/projects/p-1001/segments/seg-0002/speaker",
        json={"speaker_id": "spk-zheng"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["segment"]["speaker_id"] == "spk-zheng"
    assert body["version"] == 8

    doc = client.get("/api/v1/ip/projects/p-1001/transcript").json()
    assert doc["segments"][1]["speaker_id"] == "spk-zheng"


def test_change_speaker_rejects_unknown_speaker(client: TestClient) -> None:
    res = client.patch(
        "/api/v1/ip/projects/p-1001/segments/seg-0002/speaker",
        json={"speaker_id": "spk-not-exist"},
    )
    assert res.status_code == 422


def test_expired_audio_project_is_flagged(client: TestClient) -> None:
    doc = client.get("/api/v1/ip/projects/p-1002/transcript").json()
    assert doc["project"]["audio"]["retention_expired"] is True
    assert doc["project"]["audio"]["deleted_at"] is not None
    # 音频过期不影响转写稿编辑
    assert len(doc["segments"]) == 800


def test_unknown_project_returns_404(client: TestClient) -> None:
    res = client.get("/api/v1/ip/projects/p-9999/transcript")
    assert res.status_code == 404
