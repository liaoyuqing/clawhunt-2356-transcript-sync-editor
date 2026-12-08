"""Boot the API on a free port and exercise the transcript contract over real HTTP."""

import json
import os
import subprocess
import sys
import time
from pathlib import Path

import httpx

BASE = "http://127.0.0.1:8012"
ROOT = Path(__file__).resolve().parents[1]


def main() -> int:
    env = dict(os.environ)
    env.setdefault("PYTHONIOENCODING", "utf-8")
    server = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8012"],
        cwd=ROOT,
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    report = {}
    try:
        for _ in range(60):
            try:
                if httpx.get(BASE + "/healthz", timeout=1).status_code == 200:
                    break
            except httpx.HTTPError:
                time.sleep(0.2)
        else:
            print("server did not start")
            return 1

        with httpx.Client(base_url=BASE, timeout=20) as client:
            report["healthz"] = client.get("/healthz").json()
            doc = client.get("/api/v1/ip/projects/p-1001/transcript").json()
            report["get"] = {
                "version": doc["version"],
                "segments": len(doc["segments"]),
                "speakers": len(doc["speakers"]),
                "audio_expired": doc["project"]["audio"]["retention_expired"],
            }
            first = doc["segments"][0]
            payload = {
                "base_version": doc["version"] - 1,
                "segments": [
                    {
                        "id": first["id"],
                        "index": first["index"],
                        "start_ms": first["start_ms"],
                        "end_ms": first["end_ms"],
                        "text": first["text"],
                        "speaker_id": first["speaker_id"],
                    }
                ],
            }
            stale = client.put("/api/v1/ip/projects/p-1001/transcript", json=payload)
            report["stale_put"] = {"status": stale.status_code, "detail": stale.json()["detail"]}

            payload["base_version"] = doc["version"]
            payload["segments"][0]["text"] = first["text"] + "（已校对）"
            saved = client.put("/api/v1/ip/projects/p-1001/transcript", json=payload)
            report["save"] = {"status": saved.status_code, "version": saved.json()["version"]}

            again = client.get("/api/v1/ip/projects/p-1001/transcript").json()
            report["reload"] = {
                "version": again["version"],
                "persisted": again["segments"][0]["text"].endswith("（已校对）"),
            }
            expired = client.get("/api/v1/ip/projects/p-1002/transcript").json()
            report["expired_project"] = {
                "retention_expired": expired["project"]["audio"]["retention_expired"],
                "deleted_at": expired["project"]["audio"]["deleted_at"],
                "segments": len(expired["segments"]),
            }
    finally:
        server.terminate()
        server.wait(timeout=10)

    text = json.dumps(report, ensure_ascii=False, indent=2)
    print(text)
    out = ROOT / "docs" / "api-smoke.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(text + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
