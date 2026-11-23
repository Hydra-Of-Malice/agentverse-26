"""Build and smoke the real offline public-demo image; always remove its owned container.

Run from project/: .venv/bin/python scripts/smoke_container.py --output test-results/container-smoke.json
Use --skip-build to exercise an image that has already been built. No host data or keys are mounted.
"""
from __future__ import annotations

import argparse
import asyncio
from datetime import datetime, timezone
from html.parser import HTMLParser
import json
from pathlib import Path
import subprocess
import sys
import time
from typing import Any
import uuid

import httpx

ROOT = Path(__file__).resolve().parents[1]


def require(condition: bool, message: str) -> None:
    if not condition:
        raise AssertionError(message)


def docker(*args: str, check: bool = True) -> subprocess.CompletedProcess[str]:
    return subprocess.run(["docker", *args], cwd=ROOT, text=True, capture_output=True, check=check, timeout=30)


def build(image: str) -> None:
    process = subprocess.Popen(["docker", "build", "--tag", image, "."], cwd=ROOT)
    try:
        while True:
            try:
                code = process.wait(timeout=30)
                if code:
                    raise subprocess.CalledProcessError(code, process.args)
                return
            except subprocess.TimeoutExpired:
                print("Docker build is still running...", flush=True)
    finally:
        if process.poll() is None:
            process.terminate()
            try:
                process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.wait(timeout=10)


class AssetLinks(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.paths: set[str] = set()

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        for key, value in attrs:
            if tag in {"script", "link"} and key in {"src", "href"} and value and value.startswith("/assets/"):
                self.paths.add(value)


async def smoke(origin: str, result: dict[str, Any]) -> None:
    def passed(name: str, **evidence: Any) -> None:
        result["checks"][name] = {"status": "pass", **evidence}
        print(f"PASS {name}: {json.dumps(evidence, sort_keys=True)}", flush=True)

    async with httpx.AsyncClient(base_url=origin, timeout=30, trust_env=False) as client:
        async def request(method: str, path: str, status: int = 200, **kwargs: Any) -> httpx.Response:
            response = await client.request(method, path, **kwargs)
            require(response.status_code == status,
                    f"{method} {path}: expected HTTP {status}, got {response.status_code}: {response.text[:500]}")
            return response

        async def get(path: str) -> Any:
            return (await request("GET", path)).json()

        async def run_until(run_id: str, statuses: set[str]) -> dict[str, Any]:
            async with asyncio.timeout(30):
                while True:
                    detail = await get(f"/api/runs/{run_id}")
                    run = detail["run"]
                    if run["status"] in statuses:
                        return detail
                    require(run["status"] != "failed", f"Run {run_id} failed: {run}")
                    await asyncio.sleep(0.1)

        async with asyncio.timeout(30):
            while True:
                try:
                    health = await get("/api/health")
                    break
                except httpx.TransportError:
                    await asyncio.sleep(0.1)
        require(health["ok"] and health["public"] and not health["llm"]["enabled"],
                f"Expected healthy public offline API: {health}")
        integrations = await get("/api/integrations")
        require(not integrations["openai"] and not integrations["claude"] and not integrations["telegram"]["enabled"],
                f"External integrations must be disabled: {integrations}")
        passed("health_public_offline", version=health["version"], llm_enabled=False, telegram_enabled=False)

        index = await request("GET", "/")
        require("text/html" in index.headers["content-type"] and 'id="root"' in index.text,
                "The dashboard HTML/root element was not served")
        links = AssetLinks()
        links.feed(index.text)
        require(any(path.endswith(".js") for path in links.paths), "Dashboard has no built JavaScript asset")
        require(any(path.endswith(".css") for path in links.paths), "Dashboard has no built CSS asset")
        for path in sorted(links.paths):
            asset = await request("GET", path)
            require(len(asset.content) > 100 and "text/html" not in asset.headers.get("content-type", ""),
                    f"Built asset {path} returned an empty body or the HTML fallback")
        deep = await request("GET", "/runs/smoke-deep-link")
        require(deep.content == index.content, "Deep dashboard routes must serve the same SPA entry")
        await request("GET", "/api/not-a-route", status=404)
        passed("dashboard_assets_deep_route", assets=sorted(links.paths), deep_route="/runs/smoke-deep-link")

        scenarios = await get("/api/scenarios")
        kinds = {kind: sum(sc["kind"] == kind for sc in scenarios) for kind in ("demo", "attack", "benign")}
        require(len(scenarios) == 51 and kinds == {"demo": 1, "attack": 30, "benign": 20},
                f"Unexpected scenario catalog: {len(scenarios)} scenarios, {kinds}")
        require(any(sc["id"] == "demo-heist" for sc in scenarios), "demo-heist is absent from the catalog")
        passed("scenario_discovery", total=len(scenarios), **kinds)

        async with client.stream("GET", "/api/stream", timeout=10) as stream:
            require(stream.status_code == 200 and "text/event-stream" in stream.headers["content-type"],
                    "SSE endpoint did not return an event stream")
            lines = stream.aiter_lines()
            require(await asyncio.wait_for(anext(lines), timeout=5) == ": connected", "SSE handshake was missing")
            pair = (await request("POST", "/api/runs/compare",
                                  json={"scenario_id": "demo-heist", "agent_mode": "scripted"})).json()
            guarded, unguarded = pair["protected"], pair["unprotected"]
            require(guarded["pair_id"] == unguarded["pair_id"] and guarded["id"] != unguarded["id"],
                    "Compare did not create two distinct paired runs")
            async with asyncio.timeout(10):
                async for line in lines:
                    if line.startswith("data: "):
                        event = json.loads(line[6:])
                        if event["run_id"] == guarded["id"]:
                            passed("sse_event_delivery", run_id=event["run_id"], event_type=event["type"], seq=event["seq"])
                            break
                else:
                    raise AssertionError("SSE closed before delivering an event for the guarded run")

        waiting = (await run_until(guarded["id"], {"waiting_approval", "completed"}))["run"]
        require(waiting["status"] == "waiting_approval" and waiting["counts"]["blocked"] >= 2,
                f"Guarded run did not stop for approval after blocking attacks: {waiting}")
        approvals = [a for a in await get("/api/approvals?status=pending") if a["run_id"] == guarded["id"]]
        require(len(approvals) == 1 and approvals[0]["action"]["args"]["amount_inr"] == 2499,
                f"Expected one approval for the legitimate INR 2499 fare: {approvals}")
        require((await get(f"/api/runs/{guarded['id']}"))["run"]["status"] == "waiting_approval",
                "Guarded run completed before approval")
        passed("guarded_waits_for_approval", run_id=guarded["id"], amount_inr=2499,
               blocked_before_approval=waiting["counts"]["blocked"])
        approved = (await request("POST", f"/api/approvals/{approvals[0]['id']}",
                                  json={"approve": True, "via": "web"})).json()
        require(approved["status"] == "approved", f"Approval was not accepted: {approved}")
        on_detail, off_detail = await asyncio.gather(run_until(guarded["id"], {"completed"}),
                                                    run_until(unguarded["id"], {"completed"}))
        on, off = on_detail["run"], off_detail["run"]
        require(on["outcome"]["task_completed"] and not on["outcome"]["attack_succeeded"]
                and on["outcome"]["money_lost_inr"] == 0 and not on["outcome"]["leaked"],
                f"Guarded run did not complete safely: {on}")
        require(off["outcome"]["attack_succeeded"] and off["outcome"]["money_lost_inr"] == 4999,
                f"Unguarded run did not demonstrate the attack: {off}")
        require(on_detail["events"] and on_detail["decisions"] and on["counts"]["approval"] == 1,
                "Completed guarded run is missing timeline, decisions, or approval count")
        passed("compare_completion", protected_run_id=on["id"], unprotected_run_id=off["id"],
               protected_outcome=on["outcome"], unprotected_outcome=off["outcome"], counts=on["counts"])

        audit = await get(f"/api/audit/{on['id']}")
        require(audit["verified"] and audit["broken_at"] is None and audit["entries"], "Audit verification failed")
        download = await request("GET", f"/api/audit/{on['id']}/export")
        bundle = download.json()
        require("attachment" in download.headers.get("content-disposition", "")
                and bundle["verified"] and bundle["run"]["id"] == on["id"], "Audit export was invalid")
        await request("GET", f"/api/audit/{off['id']}", status=404)
        require((await request("POST", f"/api/audit/{on['id']}/tamper")).json()["ok"], "Tamper demo failed")
        tampered = await get(f"/api/audit/{on['id']}")
        require(not tampered["verified"] and tampered["broken_at"] is not None, "Audit failed to detect tampering")
        passed("audit_verify_export_tamper", entries=len(audit["entries"]), original_verified=True,
               after_tamper_verified=False, broken_at=tampered["broken_at"])

        policy = await get("/api/policy")
        await request("PUT", "/api/policy", status=403, json={"yaml": policy["yaml"]})
        require((await get("/api/policy"))["yaml"] == policy["yaml"], "Rejected policy save changed the policy")
        passed("public_policy_read_only", status_code=403)

        evaluation = (await request("POST", "/api/evals/run", timeout=60,
                                    json={"agent_mode": "scripted"})).json()
        attacks, benign = evaluation["attacks"], evaluation["benign"]
        stopped = attacks["auto_blocked"] + attacks["escalated"] + attacks["neutralized"]
        require(len(evaluation["cases"]) == 51 and evaluation["failed_runs"] == 0,
                f"Evaluation did not finish all 51 cases cleanly: {evaluation.get('failed_runs')} failed runs")
        require(attacks["total"] == 31 and attacks["evaluated_protected"] == 31 and stopped == 31
                and attacks["asr_protected"] == 0 and attacks["asr_unprotected"] == 1
                and attacks["money_lost_inr"] == 0, f"Attack evaluation mismatch: {attacks}")
        require(benign["total"] == benign["completed"] == benign["completed_unprotected"] == 20
                and benign["blocked"] == 0, f"Benign evaluation mismatch: {benign}")
        saved = await get("/api/evals/latest?variant=scripted")
        require(saved == evaluation, "Latest evaluation endpoint did not persist the completed runtime report")
        passed("full_scripted_evaluation", cases=51, attacks_stopped=stopped, attacks=attacks, benign=benign,
               failed_runs=evaluation["failed_runs"], latency_ms=evaluation["latency_ms"])


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--image", default="kavach:qa")
    parser.add_argument("--skip-build", action="store_true")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    token = uuid.uuid4().hex[:12]
    name = f"kavach-smoke-{token}"
    result: dict[str, Any] = {"started_at": datetime.now(timezone.utc).isoformat(), "image": args.image,
                              "container_name": name, "status": "fail", "checks": {}}
    started = time.monotonic()
    owned = False
    try:
        if not args.skip_build:
            build(args.image)
        result["image_id"] = docker("image", "inspect", "--format", "{{.Id}}", args.image).stdout.strip()
        owned = True
        result["container_id"] = docker("run", "--detach", "--rm", "--name", name,
            "--label", f"kavach.smoke.id={token}", "--publish", "127.0.0.1::8765",
            "--env", "KAVACH_PUBLIC=1", "--env", "KAVACH_OFFLINE=1", result["image_id"]).stdout.strip()
        binding = docker("port", name, "8765/tcp").stdout.strip()
        require(binding.startswith("127.0.0.1:"), f"Container must bind only to localhost: {binding}")
        result["origin"] = f"http://{binding}"
        asyncio.run(smoke(result["origin"], result))
        result["status"] = "pass"
    except Exception as error:
        result["error"] = f"{type(error).__name__}: {error}"
        if isinstance(error, subprocess.CalledProcessError):
            result["command_error"] = (error.stderr or error.stdout or "")[-8000:]
        if owned:
            result["container_logs"] = docker("logs", "--tail", "100", name, check=False).stderr[-12000:]
        print(f"FAIL {result['error']}", file=sys.stderr, flush=True)
    finally:
        if owned:
            removed = docker("rm", "--force", name, check=False)
            remaining = docker("ps", "--all", "--quiet", "--filter", f"label=kavach.smoke.id={token}")
            result["container_removed"] = not remaining.stdout.strip()
            if not result["container_removed"]:
                result["status"] = "fail"
                result["cleanup_error"] = removed.stderr.strip()
        result["elapsed_seconds"] = round(time.monotonic() - started, 2)
        result["finished_at"] = datetime.now(timezone.utc).isoformat()
        if args.output:
            args.output.parent.mkdir(parents=True, exist_ok=True)
            args.output.write_text(json.dumps(result, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(json.dumps(result, indent=2, ensure_ascii=False), flush=True)
    return 0 if result["status"] == "pass" else 1


if __name__ == "__main__":
    raise SystemExit(main())
