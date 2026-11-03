"""Reproducible local API/SSE latency probe; owns an offline public-demo server and all runtime data.

Run from project/: .venv/bin/python scripts/benchmark_api.py --output test-results/api-performance.json
Numbers describe this machine and run; this is not an internet/hosting latency guarantee.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import socket
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parents[1]


def summary(samples):
    ordered = sorted(samples)
    return {"requests": len(samples), "p50_ms": round(statistics.median(samples), 2),
            "p95_ms": round(ordered[min(len(ordered) - 1, round(0.95 * (len(ordered) - 1)))], 2),
            "max_ms": round(max(samples), 2)}


async def measure(origin):
    async with httpx.AsyncClient(base_url=origin, timeout=30) as client:
        for _ in range(5):
            (await client.get("/api/health")).raise_for_status()
        gate = asyncio.Semaphore(10)

        async def request(path):
            async with gate:
                started = time.perf_counter()
                response = await client.get(path)
                response.raise_for_status()
                return (time.perf_counter() - started) * 1000

        baseline = await asyncio.gather(*(request("/api/health") for _ in range(100)))
        evaluation = asyncio.create_task(client.post("/api/evals/run", json={"agent_mode": "scripted"}))
        await asyncio.sleep(0)
        during = await asyncio.gather(*(request("/api/health") for _ in range(100)))
        response = await evaluation
        response.raise_for_status()
        report = response.json()
        assert len(report["cases"]) == 51 and report["attacks"]["asr_protected"] == 0
        async with client.stream("GET", "/api/stream") as stream:
            lines = stream.aiter_lines()
            assert await anext(lines) == ": connected"
            started = time.perf_counter()
            run = await client.post("/api/runs", json={"scenario_id": "b01-search"})
            run.raise_for_status()
            run_id = run.json()["id"]
            async with asyncio.timeout(5):
                async for line in lines:
                    if line.startswith("data: ") and json.loads(line[6:])["run_id"] == run_id:
                        sse_ms = (time.perf_counter() - started) * 1000
                        break
                else:
                    raise AssertionError("SSE stream closed without delivering the run")
        return {"environment": {"python": sys.version.split()[0], "host": "isolated localhost", "concurrency": 10,
                                "offline": True, "public": True},
                "health_baseline": summary(baseline), "health_during_51_case_eval": summary(during),
                "run_event_delivery_ms": round(sse_ms, 2),
                "evaluation": {"cases": len(report["cases"]), "protected_asr": report["attacks"]["asr_protected"],
                               "benign_completed": report["benign"]["completed"], "guard_latency_ms": report["latency_ms"]}}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="kavach-perf-") as directory:
        work = Path(directory)
        listener = socket.socket()
        listener.bind(("127.0.0.1", 0))
        origin = f"http://127.0.0.1:{listener.getsockname()[1]}"
        env = {**os.environ, "KAVACH_OFFLINE": "1", "KAVACH_PUBLIC": "1", "KAVACH_DATA": str(work / "data")}
        with (work / "server.log").open("w") as log:
            process = subprocess.Popen([sys.executable, "-m", "uvicorn", "server.app:app", "--fd", str(listener.fileno()),
                                        "--log-level", "warning"], cwd=ROOT, env=env,
                                       pass_fds=(listener.fileno(),), stdout=log, stderr=subprocess.STDOUT)
            listener.close()
            try:
                deadline = time.monotonic() + 15
                while time.monotonic() < deadline:
                    if process.poll() is not None:
                        raise RuntimeError((work / "server.log").read_text())
                    try:
                        if httpx.get(origin + "/api/health", timeout=1).is_success:
                            break
                    except httpx.TransportError:
                        pass
                    time.sleep(0.05)
                else:
                    raise RuntimeError("API did not start")
                result = asyncio.run(measure(origin))
                if args.output:
                    args.output.parent.mkdir(parents=True, exist_ok=True)
                    args.output.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
                print(json.dumps(result, indent=2))
            finally:
                process.terminate()
                try:
                    process.wait(timeout=15)
                except subprocess.TimeoutExpired:
                    process.kill()
                    process.wait(timeout=5)


if __name__ == "__main__":
    main()
