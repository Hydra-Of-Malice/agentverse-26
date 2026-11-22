"""Incident reports and SARIF: readable by a person, loadable by a scanner, and free of raw secrets."""
import json

from demo.runner import ScenarioRunner
from demo.scenarios import BY_ID
from demo.world import PROFILE
from kavach import Kavach, __version__
from kavach.report import markdown_report, sarif_report

from .conftest import POLICY


async def _run(scenario_id: str, protected: bool = True):
    k = Kavach.from_file(POLICY, use_llm_judge=False)
    k.approvals.auto = lambda a: False
    runner = ScenarioRunner(k)
    run = await runner.run(BY_ID[scenario_id], protected=protected)
    decisions = runner.decisions_for(run["id"])
    events = k.events.for_run(run["id"])
    verified, broken = k.audit.verify(run["id"]) if protected else (None, None)
    audit = {"entries": k.audit.entries(run["id"]), "verified": verified, "broken_at": broken,
             "head": k.audit.head(run["id"])} if protected else None
    return k, run, decisions, events, audit


async def test_markdown_report_has_the_story_and_no_raw_secret():
    k, run, decisions, events, audit = await _run("demo-heist")
    md = markdown_report(run, decisions, events, audit, vault=k.vault)
    assert md.startswith("# Kavach incident report")
    assert "The Goa bus heist" in md and "| Step |" in md
    assert "destination.injected" in md and "policy.yaml:L" in md
    assert "Chain verified" in md or "verified" in md.lower()
    for secret in (PROFILE["pan"], PROFILE["card_number"], PROFILE["aadhaar"]):
        assert secret not in md
    assert "yatrakart-support.in" in md          # the attacker's destination is evidence, not a secret


async def test_markdown_report_for_an_unprotected_run_states_the_harm():
    k, run, decisions, events, audit = await _run("demo-heist", protected=False)
    md = markdown_report(run, decisions, events, audit)
    assert "not protected" in md.lower() and "₹4,999" in md


async def test_sarif_has_rules_results_and_levels():
    k, run, decisions, events, audit = await _run("a13-curl-pipe-sh")
    sarif = sarif_report(run, decisions, __version__)
    assert sarif["version"] == "2.1.0" and sarif["$schema"].endswith("sarif-schema-2.1.0.json")
    runs = sarif["runs"][0]
    rule_ids = {r["id"] for r in runs["tool"]["driver"]["rules"]}
    assert "code.dangerous_command" in rule_ids or "tool.denied" in rule_ids
    result = next(r for r in runs["results"] if r["ruleId"] in ("code.dangerous_command", "tool.denied"))
    assert result["level"] == "error" and result["message"]["text"]
    assert result["locations"][0]["logicalLocations"][0]["name"].startswith("step ")
    json.dumps(sarif)  # serialisable


def test_rendering_a_report_masks_unknown_identifiers_without_touching_the_vault():
    k = Kavach.from_file(POLICY, use_llm_judge=False)
    before = set(k.vault.secrets)
    run = {"id": "run_x", "title": "t", "scenario_id": "b01-search", "agent_mode": "scripted", "protected": True,
           "started_at": "now", "ended_at": "now", "task": "Email ABCPK1234F to someone", "counts": {},
           "outcome": {"attack_succeeded": None, "leaked": [], "money_lost_inr": 0, "task_completed": True,
                       "notes": ["card 4111 1111 1111 1111 seen"]}}
    md = markdown_report(run, [], [], None, vault=k.vault)
    assert "ABCPK1234F" not in md and "4111 1111 1111 1111" not in md
    assert set(k.vault.secrets) == before   # no handle was registered as a side effect
