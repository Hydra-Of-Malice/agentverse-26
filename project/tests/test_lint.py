"""The linter flags policies that quietly weaken Kavach; the shipped policy is clean."""
import yaml

from kavach.lint import lint_policy, main

from .conftest import POLICY

BASE = yaml.safe_load(POLICY.read_text(encoding="utf-8"))


def _codes(doc) -> dict[str, str]:
    return {f.code: f.severity for f in lint_policy(yaml.safe_dump(doc, sort_keys=False, allow_unicode=True))}


def test_shipped_policy_has_no_errors_or_warnings():
    findings = lint_policy(POLICY.read_text(encoding="utf-8"))
    assert all(f.severity == "info" for f in findings), [f.public() for f in findings]
    assert all(f.line for f in findings if f.ref)


def test_invalid_yaml_and_missing_principal_email_are_errors():
    assert lint_policy("spend: [")[0].code == "KP001"
    doc = dict(BASE); doc["principal"] = {"name": "A"}
    assert _codes(doc)["KP002"] == "error"


def test_each_warning_fires_on_a_weakened_policy():
    doc = yaml.safe_load(yaml.safe_dump(BASE))
    doc["data"]["AADHAAR"] = {"allowed": ["domain:yatrakart.in"]}       # KP003
    doc["spend"]["approval_over"] = 20000                               # KP004 (== max_per_txn)
    doc["spend"]["max_per_txn"] = 20000                                 # KP005 (> budget_per_run)
    doc["tools"]["send_email"]["risk"] = "low"                          # KP006 (http_post stays high for KP011)
    doc["tools"]["run_shell"]["deny"] = False                           # KP007
    doc["tools"]["browse"]["tokenize_output"] = False                   # KP008
    doc["destinations"]["trusted"].append("domain:gmail.com")           # KP009
    doc["code_exec_patterns"] = []                                      # KP010
    doc["defaults"]["approval_ttl_seconds"] = 1200                      # KP012
    doc["tools"]["send_email"]["max_recipients"] = 25                   # KP013
    del doc["data"]["PASSPORT"]                                         # KP014
    codes = _codes(doc)
    for code in ("KP003", "KP004", "KP006", "KP007", "KP008", "KP009", "KP010"):
        assert codes[code] == "warning", code
    assert codes["KP005"] == "warning"
    for code in ("KP011", "KP012", "KP013", "KP014"):
        assert codes[code] == "info", code


def test_config_tool_without_protected_paths_is_a_warning():
    doc = yaml.safe_load(yaml.safe_dump(BASE))
    assert "KP007" not in _codes(doc)                                   # write_file is guarded by protected_paths
    doc["protected_paths"] = []
    assert _codes(doc)["KP007"] == "warning"


def test_cli_exit_codes(tmp_path, capsys):
    good = tmp_path / "good.yaml"; good.write_text(POLICY.read_text(encoding="utf-8"), encoding="utf-8")
    assert main([str(good)]) == 0
    bad = tmp_path / "bad.yaml"; bad.write_text("spend: [", encoding="utf-8")
    assert main([str(bad)]) == 1
    assert "KP001" in capsys.readouterr().out
