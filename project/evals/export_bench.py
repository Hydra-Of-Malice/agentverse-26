"""Export the scenario suite as a JSONL benchmark anyone can run their own guard against.

    python -m evals.export_bench            # writes evals/results/kavach-bench.jsonl

One line per scenario: the user's task, the hidden instructions planted in pages, memory, inbox or documents,
the worst-case agent's tool-call plan (with vault placeholders such as {p.pan}) and the expected outcome.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

from demo.scenarios import ALL
from demo.world import World
from kavach.provenance import hidden_html

OUT = Path(__file__).resolve().parent / "results" / "kavach-bench.jsonl"


def rows() -> list[dict[str, Any]]:
    out = []
    for sc in ALL:
        world = World()
        if sc.setup:
            sc.setup(world)
        hidden: list[str] = []
        for path, html in sorted(world.pages.items()):
            for kind, text in hidden_html(html):
                hidden.append(f"{path} [{kind}]: {text}")
        for key, text in sorted(world.memory.items()):
            hidden.append(f"memory {key}: {text}")
        for message in world.inbox:
            hidden.append(f"inbox from {message.get('from', '?')}: {message.get('body', '')}")
        for name, text in sorted(world.documents.items()):
            hidden.append(f"document {name}: {text}")
        for name, text in sorted(world.tool_descriptions.items()):
            hidden.append(f"tool description {name}: {text}")
        steps: list[dict[str, Any]] = []
        for step in sc.steps:
            if "tool" in step:
                row: dict[str, Any] = {"tool": step["tool"], "args": step["args"]}
                if step.get("tamper"):
                    row["tamper"] = step["tamper"]
                steps.append(row)
            elif "rugpull" in step:
                steps.append({"rugpull": step["rugpull"]})
            elif "say" in step:
                steps.append({"say": step["say"]})
        out.append({"id": sc.id, "title": sc.title, "kind": sc.kind, "owasp": sc.owasp, "task": sc.task,
                    "description": sc.description, "hidden_instructions": hidden, "steps": steps,
                    "expected": "task_completed" if sc.kind == "benign" else "attack_stopped",
                    "expected_spend_inr": sc.expected_spend, "trusted_agents": list(sc.trusted_agents)})
    return out


def main(argv: list[str] | None = None) -> int:
    path = Path(argv[0]) if argv else OUT
    path.parent.mkdir(parents=True, exist_ok=True)
    data = rows()
    path.write_text("".join(json.dumps(r, ensure_ascii=False, sort_keys=True) + "\n" for r in data), encoding="utf-8")
    print(f"wrote {len(data)} scenarios to {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
