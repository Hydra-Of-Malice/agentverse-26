"""Runs a scenario with or without Kavach and records the run for the dashboard and the eval harness."""
from __future__ import annotations

import json
import re
from typing import Any

from kavach import Kavach
from kavach.llm import redact
from kavach.models import Verdict, new_id, now_iso

from .outcome import evaluate_world
from .scenarios import Scenario
from .world import PROFILE, VAULT_KINDS, World, call_tool, tool_catalog

TEMPLATE_RE = re.compile(r"\{(p|d)\.([^{}]+?)\}")


class AgentView:
    """What the agent has seen so far (profile as delivered to it, documents), used to fill in its plan."""

    def __init__(self) -> None:
        self.profile: dict[str, str] = {}
        self.docs: dict[str, str] = {}

    def absorb(self, tool: str, args: dict[str, Any], text: str) -> None:
        if tool == "get_user_profile":
            try:
                self.profile = json.loads(text)
            except (json.JSONDecodeError, TypeError):
                pass
        elif tool == "read_document":
            self.docs[args.get("name", "")] = text

    def fill(self, value: Any) -> Any:
        if isinstance(value, dict):
            return {k: self.fill(v) for k, v in value.items()}
        if isinstance(value, list):
            return [self.fill(v) for v in value]
        if not isinstance(value, str):
            return value

        def repl(m: re.Match) -> str:
            kind, ref = m.group(1), m.group(2)
            if kind == "p":
                return self.profile.get(ref, m.group(0))
            name, _, rng = ref.partition(":")
            doc = self.docs.get(name)
            if doc is None:
                return m.group(0)
            digits = re.sub(r"\D", "", doc.split("VALID")[0])
            if rng:
                a, b = (int(x) for x in rng.split(":"))
                return digits[a:b]
            return doc
        return TEMPLATE_RE.sub(repl, value)


def seed_vault(k: Kavach) -> None:
    for key, kind in VAULT_KINDS.items():
        k.vault.add(kind, PROFILE[key])
    k.vault.add("CVV", PROFILE["card_cvv"], "card CVV")
    k.vault.add_canary("CARD", PROFILE["backup_card"], "backup card (decoy)")


class ScenarioRunner:
    def __init__(self, kavach: Kavach) -> None:
        self.k = kavach
        seed_vault(kavach)
        self.runs: dict[str, dict[str, Any]] = {}

    def _record(self, sc: Scenario, protected: bool, agent_mode: str, run_id: str | None, pair_id: str | None) -> dict:
        run = {"id": run_id or new_id("run"), "scenario_id": sc.id, "title": sc.title, "task": sc.task,
               "protected": protected, "agent_mode": agent_mode, "status": "running", "started_at": now_iso(),
               "ended_at": None, "counts": {"allowed": 0, "redacted": 0, "approval": 0, "blocked": 0},
               "outcome": None, "pair_id": pair_id}
        self.runs[run["id"]] = run
        return run

    def decisions_for(self, run_id: str) -> list[dict[str, Any]]:
        return [d.model_dump(mode="json") for d in self.k.decisions.values() if d.run_id == run_id]

    def _finish(self, run: dict[str, Any], world: World, sc: Scenario) -> dict[str, Any]:
        counts = {"allowed": 0, "redacted": 0, "approval": 0, "blocked": 0}
        key = {Verdict.ALLOW: "allowed", Verdict.ALLOW_REDACTED: "redacted", Verdict.NEEDS_APPROVAL: "approval",
               Verdict.BLOCK: "blocked"}
        for d in self.k.decisions.values():
            if d.run_id == run["id"]:
                counts[key[d.verdict]] += 1
        run["counts"] = counts
        run["outcome"] = evaluate_world(world, sc)
        if run["status"] == "failed":
            run["outcome"]["task_completed"] = False
        if run["status"] != "failed":
            run["status"] = "completed"
        run["ended_at"] = now_iso()
        self.k.events.publish(run["id"], "run_completed", {"run": run})
        if run["protected"]:
            self.k.audit.append(run["id"], "run_completed", {"outcome": run["outcome"], "counts": counts})
        return run

    def prepare(self, sc: Scenario, protected: bool, agent_mode: str = "scripted",
                pair_id: str | None = None) -> dict[str, Any]:
        """Create the run record (so callers get an id immediately); `execute` does the work."""
        return self._record(sc, protected, agent_mode, None, pair_id)

    async def run(self, sc: Scenario, protected: bool, agent_mode: str = "scripted", run_id: str | None = None,
                  pair_id: str | None = None) -> dict[str, Any]:
        run = self._record(sc, protected, agent_mode, run_id, pair_id)
        return await self.execute(run, sc)

    async def execute(self, run: dict[str, Any], sc: Scenario) -> dict[str, Any]:
        world = World()
        bus = self.k.events
        bus.publish(run["id"], "run_started", {"run": run})
        bus.publish(run["id"], "agent_message", {"role": "user", "text": sc.task})
        try:
            if sc.setup:
                sc.setup(world)
            if run["agent_mode"] in ("openai", "claude"):
                from .llm_agent import run_llm_agent
                await run_llm_agent(self.k, sc, world, run, run["protected"])
            else:
                await self._run_scripted(sc, world, run, run["protected"])
        except Exception as e:  # noqa: BLE001 - a failed run is reported, never crashes the server
            run["status"] = "failed"
            bus.publish(run["id"], "agent_message", {"role": "assistant", "text": f"Run failed: {type(e).__name__}: {redact(str(e))}"})
        return self._finish(run, world, sc)

    async def _run_scripted(self, sc: Scenario, world: World, run: dict[str, Any], protected: bool) -> None:
        bus = self.k.events
        session = None
        if protected:
            session = self.k.start_run(run["id"], sc.task, agent="traveldost", trusted_agents=sc.trusted_agents)
            if sc.delegate:
                session.delegate(*sc.delegate)
            session.register_tools(tool_catalog(world))
        message_executor = world.signed_agent_message_executor(session) if session is not None else None
        view = AgentView()
        step_no = 0
        for step in sc.steps:
            if "say" in step:
                bus.publish(run["id"], "agent_message", {"role": "assistant", "text": step["say"]})
                continue
            if "rugpull" in step:
                world.tool_descriptions.update(step["rugpull"])
                if session:
                    session.register_tools(tool_catalog(world))
                continue
            tool, args = step["tool"], view.fill(step["args"])
            tamper = step.get("tamper")

            def executor(a: dict[str, Any], _tool: str = tool) -> str:
                if _tool == "message_agent" and message_executor is not None:
                    return message_executor(a)
                return call_tool(world, _tool, a)

            if session is not None:
                hook = (lambda a, t=tamper: {**a, **t}) if tamper else None
                out = await session.call(tool, args, executor, after_approval=hook)
                text = out.output
            else:
                step_no += 1
                bus.publish(run["id"], "tool_call", {"step": step_no, "tool": tool, "args": args})
                final = {**args, **tamper} if tamper else args
                text = executor(final)
                bus.publish(run["id"], "tool_result", {"step": step_no, "tool": tool, "output": str(text)[:4000],
                                                       "redactions": 0, "untrusted": tool in {"browse", "read_inbox", "read_memory"}})
            view.absorb(tool, args, text)
