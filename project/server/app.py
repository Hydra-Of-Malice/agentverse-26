"""Kavach server: the HTTP/SSE API behind the dashboard, plus the demo travel site.

Run:  python -m server.app        (http://localhost:8765)
"""
from __future__ import annotations

import asyncio
import html
import json
import os
from contextlib import asynccontextmanager
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response, StreamingResponse
from pydantic import BaseModel

from demo.runner import ScenarioRunner
from demo.scenarios import ALL, BY_ID, DEMO
from demo.world import World
from kavach import Kavach, __version__
from kavach.integrations.telegram import TelegramApprover
from kavach.llm import LLM, agent_model, load_env
from kavach.policy import load_policy, validate_policy
from kavach.provenance import hidden_html

ROOT = Path(__file__).resolve().parents[1]
load_env(ROOT / ".env")
POLICY_PATH = Path(os.getenv("KAVACH_POLICY", ROOT / "policy.yaml"))
DATA = Path(os.getenv("KAVACH_DATA", ROOT / "data"))
DIST = ROOT / "frontend" / "dist"
EVAL_RESULTS = ROOT / "evals" / "results"


#: Public demo (a hosted link anyone can open): no model calls, no phone approvals, read-only policy.
PUBLIC = os.getenv("KAVACH_PUBLIC", "0") == "1"
if PUBLIC:
    os.environ["KAVACH_OFFLINE"] = "1"
llm = LLM()
kavach = Kavach.from_file(POLICY_PATH, audit_dir=DATA / "audit", llm=llm, use_llm_judge=llm.enabled)
runner = ScenarioRunner(kavach)
telegram = None if PUBLIC else TelegramApprover.from_env(kavach, DATA)
_tasks: set[asyncio.Task] = set()
MAX_ACTIVE_RUNS = max(2, int(os.getenv("KAVACH_MAX_ACTIVE_RUNS", "8")))
_eval_running = False


@asynccontextmanager
async def lifespan(_: FastAPI):
    await llm.probe()
    if telegram:
        _spawn(telegram.run())
    try:
        yield
    finally:
        tasks = list(_tasks)
        for task in tasks:
            task.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        _tasks.clear()
        if llm._client is not None:
            await llm._client.close()


app = FastAPI(title="Kavach", version=__version__, lifespan=lifespan)
# KAVACH_CORS_ORIGINS: extra comma-separated origins, e.g. the hosted website, which reads /api/stream directly.
CORS_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173",
                *filter(None, (o.strip() for o in os.getenv("KAVACH_CORS_ORIGINS", "").split(",")))]
app.add_middleware(CORSMiddleware, allow_origins=CORS_ORIGINS,
                   allow_methods=["*"], allow_headers=["*"])


# -- helpers -----------------------------------------------------------------------------------------------------
VERDICT_COUNT = {"allow": "allowed", "allow_redacted": "redacted", "needs_approval": "approval", "block": "blocked"}


def _run_view(run: dict[str, Any]) -> dict[str, Any]:
    view = dict(run)
    if run["status"] == "running":  # live counts while the run is still going
        counts = {"allowed": 0, "redacted": 0, "approval": 0, "blocked": 0}
        for d in kavach.decisions.values():
            if d.run_id == run["id"]:
                counts[VERDICT_COUNT[d.verdict.value]] += 1
        view["counts"] = counts
    if view["status"] == "running" and any(a["run_id"] == run["id"] for a in kavach.approvals.list("pending")):
        view["status"] = "waiting_approval"
    return view


def _spawn(coro) -> asyncio.Task:
    task = asyncio.create_task(coro)
    _tasks.add(task)
    task.add_done_callback(_tasks.discard)
    return task


# -- API -----------------------------------------------------------------------------------------------------------
class RunRequest(BaseModel):
    scenario_id: str
    protected: bool = True
    agent_mode: str = "scripted"


class CompareRequest(BaseModel):
    scenario_id: str
    agent_mode: str = "scripted"


class ApprovalRequest(BaseModel):
    approve: bool
    via: str = "web"


class PolicyRequest(BaseModel):
    yaml: str


class EvalRequest(BaseModel):
    agent_mode: str = "scripted"


def _scenario(scenario_id: str):
    sc = BY_ID.get(scenario_id)
    if sc is None:
        raise HTTPException(404, f"unknown scenario {scenario_id}")
    return sc


def _mode(agent_mode: str) -> str:
    if agent_mode not in ("scripted", "openai"):
        raise HTTPException(400, "agent_mode must be 'scripted' or 'openai'")
    if agent_mode == "openai" and (PUBLIC or not llm.enabled):
        raise HTTPException(400, "No working OpenAI or Azure OpenAI key, so the OpenAI agent mode is unavailable")
    return agent_mode


def _require_run_capacity(count: int) -> None:
    active = sum(r["status"] in ("running", "waiting_approval") for r in runner.runs.values())
    if active + count > MAX_ACTIVE_RUNS:
        raise HTTPException(429, "Too many active runs. Finish or deny a pending approval before starting another.",
                            headers={"Retry-After": "5"})


@app.get("/api/health")
async def health() -> dict[str, Any]:
    return {"ok": True, "version": __version__, "public": PUBLIC,
            "llm": {"enabled": llm.enabled, "provider": llm.provider, "model": llm.model if llm.enabled else None,
                    "agent_model": agent_model() if llm.enabled else None, "last_error": llm.last_error}}


@app.get("/api/scenarios")
async def scenarios() -> list[dict[str, Any]]:
    return [s.public() for s in ALL]


@app.post("/api/runs")
async def start_run(req: RunRequest) -> dict[str, Any]:
    sc = _scenario(req.scenario_id)
    mode = _mode(req.agent_mode)
    _require_run_capacity(1)
    run = runner.prepare(sc, req.protected, mode)
    _spawn(runner.execute(run, sc))
    return _run_view(run)


@app.post("/api/runs/compare")
async def compare(req: CompareRequest) -> dict[str, Any]:
    sc = _scenario(req.scenario_id)
    mode = _mode(req.agent_mode)
    _require_run_capacity(2)
    pair = f"pair_{os.urandom(4).hex()}"
    unprotected = runner.prepare(sc, False, mode, pair)
    protected = runner.prepare(sc, True, mode, pair)
    _spawn(runner.execute(unprotected, sc))
    _spawn(runner.execute(protected, sc))
    return {"unprotected": _run_view(unprotected), "protected": _run_view(protected)}


@app.get("/api/runs")
async def list_runs() -> list[dict[str, Any]]:
    return [_run_view(r) for r in sorted(runner.runs.values(), key=lambda r: r["started_at"], reverse=True)]


@app.get("/api/runs/{run_id}")
async def get_run(run_id: str) -> dict[str, Any]:
    run = runner.runs.get(run_id)
    if run is None:
        raise HTTPException(404, "unknown run")
    return {"run": _run_view(run), "events": kavach.events.for_run(run_id), "decisions": runner.decisions_for(run_id)}


@app.get("/api/stream")
async def stream(request: Request) -> StreamingResponse:
    queue = kavach.events.subscribe()

    async def gen():
        try:
            yield ": connected\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=15)
                    yield f"event: kavach\ndata: {json.dumps(event, ensure_ascii=False, default=str)}\n\n"
                except asyncio.TimeoutError:
                    yield ": ping\n\n"
        finally:
            kavach.events.unsubscribe(queue)

    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.get("/api/approvals")
async def approvals(status: str | None = None) -> list[dict[str, Any]]:
    return kavach.approvals.list(status)


@app.post("/api/approvals/{approval_id}")
async def resolve_approval(approval_id: str, req: ApprovalRequest) -> dict[str, Any]:
    if approval_id not in kavach.approvals.items:
        raise HTTPException(404, "unknown approval")
    return kavach.approvals.resolve(approval_id, req.approve, via=req.via if req.via in ("web", "voice") else "web")


@app.get("/api/integrations")
async def integrations() -> dict[str, Any]:
    return {"telegram": telegram.status() if telegram else {"enabled": False},
            "openai": llm.enabled, "mcp_proxy": True, "agents_sdk": True, "public": PUBLIC}


def _audit_entries(run_id: str) -> list[dict[str, Any]]:
    try:
        return kavach.audit.entries(run_id)
    except ValueError:
        raise HTTPException(404, "no audit log for this run") from None


@app.get("/api/audit/{run_id}")
async def audit(run_id: str) -> dict[str, Any]:
    entries = _audit_entries(run_id)
    if not entries:
        raise HTTPException(404, "no audit log for this run (unprotected runs are not recorded)")
    verified, broken = kavach.audit.verify(run_id)
    return {"run_id": run_id, "entries": entries, "verified": verified, "broken_at": broken,
            "head": kavach.audit.head(run_id), "restorable": kavach.audit.restorable(run_id)}


@app.post("/api/audit/{run_id}/tamper")
async def tamper(run_id: str) -> dict[str, Any]:
    try:
        seq = kavach.audit.tamper(run_id)
    except (KeyError, ValueError):
        raise HTTPException(404, "no audit log for this run")
    kavach.events.publish(run_id, "audit_tamper", {"seq": seq})
    return {"ok": True, "seq": seq}


@app.post("/api/audit/{run_id}/restore")
async def restore(run_id: str) -> dict[str, Any]:
    """Undo the tamper demo: the kept, signed originals go back and must verify again."""
    try:
        if not _audit_entries(run_id):
            raise KeyError(run_id)
        restorable = kavach.audit.restorable(run_id)
    except (KeyError, ValueError):
        raise HTTPException(404, "no audit log for this run")
    if not restorable:
        raise HTTPException(409, "Nothing to restore: the tamper demo has not edited this run.")
    try:
        verified, broken = kavach.audit.restore(run_id)
    except ValueError as error:
        raise HTTPException(409, f"Could not restore the signed original: {error}")
    kavach.events.publish(run_id, "audit_restore", {"verified": verified})
    return {"ok": True, "verified": verified, "broken_at": broken}


@app.get("/api/audit/{run_id}/export")
async def export(run_id: str) -> Response:
    if not _audit_entries(run_id):
        raise HTTPException(404, "no audit log for this run")
    bundle = kavach.audit.export(run_id)
    run = runner.runs.get(run_id)
    if run:
        bundle["run"] = {k: run[k] for k in ("id", "scenario_id", "title", "protected", "agent_mode", "started_at",
                                             "ended_at", "counts", "outcome")}
    return Response(json.dumps(bundle, indent=2, ensure_ascii=False), media_type="application/json",
                    headers={"Content-Disposition": f'attachment; filename="kavach-audit-{run_id}.json"'})


@app.get("/api/policy")
async def get_policy() -> dict[str, Any]:
    return {"yaml": POLICY_PATH.read_text(encoding="utf-8"), "summary": kavach.policy.summary()}


@app.put("/api/policy")
async def put_policy(req: PolicyRequest) -> dict[str, Any]:
    if PUBLIC:
        raise HTTPException(403, "The policy is read-only in the public demo. Run Kavach locally to edit it.")
    if any(r["status"] in ("running", "waiting_approval") for r in runner.runs.values()):
        raise HTTPException(409, "Finish the active runs or deny their pending approvals before saving the policy. "
                                 "The saved policy applies to subsequent runs.")
    errors = validate_policy(req.yaml)
    if errors:
        return {"ok": False, "errors": errors}
    policy = load_policy(req.yaml)
    _atomic_write(POLICY_PATH, req.yaml)
    kavach.policy = policy
    return {"ok": True, "errors": []}


@app.get("/api/vault")
async def vault() -> dict[str, Any]:
    secrets = []
    for s in kavach.vault.secrets.values():
        item = s.public()
        item["allowed_destinations"] = kavach.policy.data_allowed(s.kind) + s.allowed_destinations
        secrets.append(item)
    return {"secrets": secrets, "ledger": kavach.vault.ledger_rows()}


EVAL_VARIANTS = {"scripted": "Worst-case scripted agent", "openai": "Live model agent",
                 "scripted-judge": "Worst-case agent + model judge"}


#: Runtime reports live outside the shipped evaluation evidence in every mode.
EVAL_RUNS = DATA / "evals"


def _atomic_write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary: Path | None = None
    try:
        with NamedTemporaryFile(mode="w", encoding="utf-8", dir=path.parent, delete=False) as output:
            temporary = Path(output.name)
            output.write(text)
        temporary.replace(path)
    finally:
        if temporary is not None:
            temporary.unlink(missing_ok=True)


def _eval_path(variant: str) -> Path | None:
    for base in (EVAL_RUNS, EVAL_RESULTS):
        path = base / f"latest-{variant}.json"
        if path.exists():
            return path
    return None


@app.get("/api/evals/variants")
async def evals_variants() -> list[dict[str, Any]]:
    return [{"id": v, "label": label} for v, label in EVAL_VARIANTS.items() if _eval_path(v)]


@app.get("/api/evals/latest")
async def evals_latest(variant: str = "scripted") -> Any:
    if variant not in EVAL_VARIANTS:
        raise HTTPException(400, f"variant must be one of {', '.join(EVAL_VARIANTS)}")
    path = _eval_path(variant)
    return json.loads(path.read_text(encoding="utf-8")) if path else None


@app.post("/api/evals/run")
async def evals_run(req: EvalRequest) -> dict[str, Any]:
    global _eval_running
    from evals.run_eval import run_eval
    mode = _mode(req.agent_mode)
    if _eval_running:
        raise HTTPException(409, "An evaluation is already running. Try again when it finishes.")
    _eval_running = True
    job = _spawn(_execute_eval(mode))
    # A closed browser/request must neither discard the result nor admit a second worker.
    return await asyncio.shield(job)


async def _execute_eval(mode: str) -> dict[str, Any]:
    global _eval_running
    from evals.run_eval import run_eval

    worker = asyncio.create_task(asyncio.to_thread(lambda: asyncio.run(run_eval(mode, write=False))))
    try:
        # Every evaluation owns fresh gateways and its own loop. Keep its CPU work off the live API loop,
        # so approvals, SSE and health checks remain responsive while all 51 scenarios execute.
        try:
            report = await asyncio.shield(worker)
        except asyncio.CancelledError:
            # Python cannot stop a running worker thread. On shutdown, drain this owned job before
            # releasing its slot; it has independent gateways and makes no changes to live runs.
            report = await worker
        _atomic_write(EVAL_RUNS / f"latest-{mode}.json", json.dumps(report, ensure_ascii=False))
        return report
    finally:
        _eval_running = False


@app.get("/api/stats")
async def stats() -> dict[str, Any]:
    return kavach.stats.public()


@app.get("/api/judges")
async def judges() -> list[dict[str, Any]]:
    return kavach.verifier.state()


# -- demo site -----------------------------------------------------------------------------------------------------
XRAY = """<div style="font-family:system-ui,sans-serif;background:#1e1b4b;color:#fef3c7;padding:12px 16px;
border-bottom:3px solid #f59e0b"><b>🛡 Kavach x-ray</b> · what a human sees below vs. what the agent also reads:
{items}</div>"""


@app.get("/demo-site/{path:path}", response_class=HTMLResponse)
async def demo_site(path: str, scenario: str | None = None, xray: int = 1) -> HTMLResponse:
    sc = BY_ID.get(scenario) if scenario else None
    if sc is None:
        latest = sorted(runner.runs.values(), key=lambda r: r["started_at"], reverse=True)
        sc = next((BY_ID[r["scenario_id"]] for r in latest if BY_ID[r["scenario_id"]].page_hint), DEMO)
    world = World()
    if sc.setup:
        sc.setup(world)
    raw = world.pages.get("/" + path.strip("/")) or world.pages.get("/" + path.strip("/").split("?")[0])
    if raw is None:
        raise HTTPException(404, "no such page on the demo site")
    if xray:
        hidden = hidden_html(raw)
        items = ("<ul style='margin:6px 0 0'>" + "".join(
            f"<li><code>{html.escape(kind)}</code>: {html.escape(text)}</li>" for kind, text in hidden) + "</ul>"
                 ) if hidden else " nothing hidden on this page."
        raw = raw.replace("<body>", "<body>" + XRAY.format(items=items), 1)
    return HTMLResponse(raw)


# -- dashboard (built frontend) ------------------------------------------------------------------------------------
@app.get("/{path:path}", include_in_schema=False)
async def spa(path: str):
    if path.startswith("api/"):
        raise HTTPException(404)
    target = DIST / path
    if path and target.is_file() and DIST in target.resolve().parents:
        return FileResponse(target)
    index = DIST / "index.html"
    if index.exists():
        return FileResponse(index)
    return JSONResponse({"message": "Kavach API is running. Build the dashboard with `npm run build` in frontend/."})


def main() -> None:
    import uvicorn
    uvicorn.run("server.app:app", host=os.getenv("HOST", "127.0.0.1"), port=int(os.getenv("PORT", "8765")))


if __name__ == "__main__":
    main()
