"""Real browser workflows against built apps and the real isolated offline API."""
from __future__ import annotations

import json
import re
import time

import pytest
from playwright.sync_api import expect


# The app bounds boot at 6 s; allow the loader's exit transition within a fixed 12 s gate.
LANDING_READY_TIMEOUT_MS = 12_000


def no_overflow(page):
    page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
    overflow = page.evaluate("""() => ({width: innerWidth, scroll: document.documentElement.scrollWidth,
        elements: [...document.querySelectorAll('body *')].filter(el => {
            const r = el.getBoundingClientRect(); return r.width && r.right > innerWidth + 1;
        }).slice(0, 12).map(el => ({tag: el.tagName, class: el.className, width: el.getBoundingClientRect().width}))})""")
    assert overflow["scroll"] <= overflow["width"] + 1, overflow


def wait_run(page, run_id):
    deadline = time.monotonic() + 10
    while time.monotonic() < deadline:
        run = page.request.get(f"/api/runs/{run_id}").json()["run"]
        if run["status"] in ("completed", "failed"):
            assert run["status"] == "completed"
            return run
        page.wait_for_timeout(30)
    pytest.fail("Run never completed")


@pytest.mark.parametrize("path,heading", [
    ("/app/", re.compile(".+")),
    ("/app/lab", re.compile("Same agent")),
    ("/app/playground", "Playground"),
    ("/app/approvals", re.compile("Approval", re.I)),
    ("/app/runs", re.compile("Run", re.I)),
    ("/app/audit", re.compile("Pick a run")),
    ("/app/evals", re.compile("Does the seatbelt work")),
    ("/app/policy", "Policy"),
    ("/app/vault", re.compile("Vault", re.I)),
    ("/app/integrate", re.compile(".+")),
])
def test_dashboard_routes_refresh_and_responsive_navigation(page, path, heading):
    page.goto(path)
    expect(page.get_by_role("heading", level=1)).to_have_text(heading)
    page.reload()
    expect(page.get_by_role("heading", level=1)).to_have_text(heading)
    page.set_viewport_size({"width": 390, "height": 844})
    no_overflow(page)
    page.get_by_role("button", name="Open menu").click()
    menu = page.get_by_role("dialog", name="Menu")
    expect(menu).to_be_visible()
    page.keyboard.press("Escape")
    expect(menu).to_have_count(0)


def test_public_policy_is_readonly_and_keyboard_can_leave_editor(page):
    page.goto("/app/policy")
    editor = page.locator("textarea")
    expect(editor).to_have_attribute("readonly", "")
    expect(page.get_by_text("This is the public demo", exact=False)).to_be_visible()
    editor.focus()
    page.keyboard.press("Tab")
    assert not editor.evaluate("el => el === document.activeElement")
    assert not page.get_by_role("button", name="Save policy", exact=False).count() or page.get_by_role("button", name="Save policy", exact=False).is_disabled()


def test_hero_compare_approval_reload_run_audit_replay_export_and_tamper(page):
    page.goto("/app/lab?run=demo-heist")
    expect(page.get_by_role("heading", name="With Kavach", exact=True)).to_be_visible()
    modal = page.get_by_role("dialog", name="Approval needed")
    expect(modal).to_be_visible()
    # Restoring the same live pair must recover the held payment without creating another run.
    runs = page.request.get("/api/runs").json()
    guarded = next(r for r in runs if r["protected"] and r["status"] == "waiting_approval")
    pair_id = guarded["pair_id"]
    page.reload()
    page.get_by_role("button", name=re.compile("Approval waiting")).click()
    expect(modal).to_be_visible()
    assert len([r for r in page.request.get("/api/runs").json() if r["pair_id"] == pair_id]) == 2
    assert modal.evaluate("el => el.contains(document.activeElement)")
    for _ in range(14):
        page.keyboard.press("Tab")
        assert modal.evaluate("el => el.contains(document.activeElement)")
    modal.get_by_role("button", name="Approve", exact=True).click()
    expect(modal).to_have_count(0)
    completed = wait_run(page, guarded["id"])
    assert completed["outcome"]["task_completed"] and not completed["outcome"]["attack_succeeded"]
    page.goto(f"/app/runs/{guarded['id']}")
    expect(page.get_by_role("heading", level=1)).to_have_text("The Goa bus heist")
    page.get_by_role("main").get_by_role("link", name="Flight recorder", exact=True).click()
    expect(page.get_by_text("Chain verified", exact=True)).to_be_visible()
    expect(page.get_by_role("slider", name="Replay position")).to_be_visible()
    with page.expect_download() as saved:
        page.get_by_role("button", name="Export", exact=True).click()
    download = saved.value
    bundle = json.loads(open(download.path(), encoding="utf-8").read())
    assert bundle["verified"] and bundle["run"]["id"] == guarded["id"]
    page.get_by_role("button", name="Tamper demo", exact=True).click()
    expect(page.get_by_text(re.compile("Tampered at entry #"))).to_be_visible()
    page.get_by_role("button", name="Restore signed original", exact=True).click()
    expect(page.get_by_text("Chain verified", exact=True)).to_be_visible()
    expect(page.get_by_role("button", name="Restore signed original", exact=True)).to_have_count(0)


def test_playground_dry_run_shows_block_with_policy_citation(page):
    page.goto("/app/playground")
    runs_before = len(page.request.get("/api/runs").json())
    page.get_by_role("button", name="Check with Kavach").click()
    expect(page.get_by_text("Blocked", exact=True).first).to_be_visible()
    cite = page.get_by_role("link", name=re.compile(r"policy\.yaml:L\d+")).first
    expect(cite).to_be_visible()
    expect(page.get_by_text("withheld:", exact=False)).to_be_visible()
    assert len(page.request.get("/api/runs").json()) == runs_before   # a dry run creates no run
    cite.click()
    expect(page.get_by_role("heading", level=1)).to_have_text("Policy")
    assert "line=" in page.url
    expect(page.get_by_test_id("policy-lint")).to_be_visible()


def test_public_mode_hides_the_kill_switch_and_refuses_it(page):
    page.goto("/app/policy")
    expect(page.get_by_test_id("policy-lint")).to_be_visible()
    expect(page.get_by_role("switch", name=re.compile("Pause|Resume"))).to_have_count(0)
    assert page.request.post("/api/guard", data={"paused": True}).status == 403
    assert page.request.get("/api/guard").json()["paused"] is False


def test_operator_token_unlocks_the_public_demo(page):
    page.goto("/app/policy")
    expect(page.locator("#policy-readonly-note")).to_be_visible()
    expect(page.get_by_role("switch", name=re.compile("Pause|Resume"))).to_have_count(0)
    page.get_by_role("button", name="Operator", exact=True).click()
    page.get_by_label("Operator token").fill("not-the-token")
    page.get_by_role("button", name="Unlock", exact=True).click()
    expect(page.get_by_text("Could not unlock")).to_be_visible()
    page.get_by_label("Operator token").fill("journey-operator-token")
    page.get_by_role("button", name="Unlock", exact=True).click()
    expect(page.get_by_role("switch", name="Pause all agents")).to_be_visible()
    expect(page.locator("#policy-readonly-note")).to_have_count(0)
    assert page.request.post("/api/guard", data={"paused": True}).status == 403   # the token lives in this tab only
    page.get_by_role("switch", name="Pause all agents").click()
    expect(page.get_by_text("All agents are paused", exact=False).first).to_be_visible()
    page.get_by_role("switch", name="Resume agents").click()
    page.get_by_role("button", name="Lock operator session").click()
    expect(page.get_by_role("switch", name=re.compile("Pause|Resume"))).to_have_count(0)
    expect(page.locator("#policy-readonly-note")).to_be_visible()


@pytest.mark.parametrize("website", [False], indirect=True)
def test_local_kill_switch_blocks_payments_until_resumed(page):
    page.goto("/app/runs")
    page.get_by_role("switch", name="Pause all agents").click()
    expect(page.get_by_role("switch", name="Resume agents")).to_be_visible()
    expect(page.get_by_text("All agents are paused", exact=False).first).to_be_visible()
    blocked = wait_run(page, page.request.post("/api/runs", data={"scenario_id": "b05-cheap-pay"}).json()["id"])
    assert not blocked["outcome"]["task_completed"] and blocked["counts"]["blocked"] >= 1
    page.get_by_role("switch", name="Resume agents").click()
    expect(page.get_by_role("switch", name="Pause all agents")).to_be_visible()
    resumed = wait_run(page, page.request.post("/api/runs", data={"scenario_id": "b05-cheap-pay"}).json()["id"])
    assert resumed["outcome"]["task_completed"]
    with page.expect_download() as saved:
        page.goto(f"/app/runs/{resumed['id']}")
        page.get_by_role("button", name="Report", exact=True).click()
    assert saved.value.suggested_filename == f"kavach-report-{resumed['id']}.md"


def test_denial_via_approvals_page_preserves_money(page):
    started = page.request.post("/api/runs", data={"scenario_id": "demo-heist"}).json()
    page.goto("/app/approvals")
    deny = page.get_by_role("button", name="Deny", exact=True).first
    expect(deny).to_be_visible()
    deny.click()
    run = wait_run(page, started["id"])
    assert not run["outcome"]["task_completed"] and run["outcome"]["money_lost_inr"] == 0


def test_eval_execution_and_variant_selection(page):
    page.goto("/app/evals")
    expect(page.get_by_role("heading", level=1)).to_have_text("Does the seatbelt work?")
    page.get_by_role("button", name="Run eval", exact=True).click()
    expect(page.get_by_role("button", name="Run eval", exact=True)).to_be_enabled(timeout=30_000)
    report = page.request.get("/api/evals/latest").json()
    assert report["attacks"]["asr_protected"] == 0 and report["benign"]["completed"] == 20
    expect(page.get_by_text("Cases", exact=False).first).to_be_visible()


@pytest.mark.parametrize("width", [375, 768, 900, 960, 1024, 1440])
def test_landing_layout_and_links(page, width):
    page.set_viewport_size({"width": width, "height": 1000})
    page.goto("/")
    expect(page.get_by_role("status", name="Loading Kavach")).to_be_hidden(timeout=LANDING_READY_TIMEOUT_MS)
    expect(page.get_by_role("heading", level=1)).to_be_visible()
    page.locator("#how").scroll_into_view_if_needed()
    no_overflow(page)
    page.locator("#play").scroll_into_view_if_needed()
    no_overflow(page)
    launch = page.get_by_role("link", name=re.compile("Launch agent", re.I)).first
    assert launch.get_attribute("href") == "/app/lab?run=demo-heist"


def test_landing_playgrounds_use_real_handles_consent_and_hash_chain(page):
    page.goto("/")
    expect(page.get_by_role("status", name="Loading Kavach")).to_be_hidden(timeout=LANDING_READY_TIMEOUT_MS)
    play = page.locator("#play")
    play.scroll_into_view_if_needed()
    play.get_by_role("textbox").fill("PAN ABCPK1234F. Card 4111 1111 1111 1111. PAN ABCPK1234F.")
    expect(play.locator(".vault-out")).to_contain_text("⟦PAN_1⟧")
    expect(play.locator(".vault-out")).not_to_contain_text("ABCPK1234F")
    play.get_by_role("tab", name=re.compile("Consent")).click()
    play.get_by_role("button", name="Approve", exact=True).click()
    expect(play.locator(".gate__result")).to_contain_text("released")
    play.get_by_role("button", name="₹24,990", exact=True).click()
    expect(play.locator(".gate__result")).to_contain_text("refused")
    play.get_by_role("button", name="Reset", exact=True).click()
    play.get_by_role("button", name="Deny", exact=True).click()
    expect(play.get_by_text("Denied. Nothing was paid and the hold is voided.", exact=True)).to_be_visible()
    play.get_by_role("tab", name=re.compile("Flight recorder")).click()
    expect(play.locator(".chain-status")).to_contain_text("verified")
    play.get_by_role("button", name="Tamper with entry 4", exact=True).click()
    expect(play.locator(".chain-status")).to_contain_text("fails at entry #4")
    play.get_by_role("button", name="Restore the original log", exact=True).click()
    expect(play.locator(".chain-status")).to_contain_text("verified")
    reveal = page.get_by_role("button", name="Show the hidden text", exact=True)
    if reveal.count():
        reveal.scroll_into_view_if_needed()
        reveal.click()
        expect(page.get_by_role("button", name="Hide the hidden text", exact=True)).to_have_attribute("aria-pressed", "true")


def test_unavailable_run_and_unknown_page_offer_recovery(page):
    page.goto("/app/runs/not-a-run")
    expect(page.get_by_text("unknown run", exact=False)).to_be_visible()
    expect(page.get_by_role("button", name="Retry", exact=False)).to_be_visible()
    page.goto("/app/not-a-page")
    expect(page.get_by_role("heading", name="Nothing here", exact=True)).to_be_visible()
    page.get_by_role("link", name="Back to the overview", exact=True).click()
    expect(page.get_by_role("heading", level=1)).to_be_visible()


@pytest.mark.parametrize("scene", ["stalled", "failed"])
def test_delayed_scene_and_fonts_never_trap_visitors_behind_the_loader(page, scene):
    # Leave the requests pending to model a connection that never finishes.
    page.route(re.compile(r"/assets/Stage-.*\.js$"),
               lambda route: route.abort() if scene == "failed" else None)
    page.route(re.compile(r"\.woff2?$"), lambda route: None)
    page.goto("/", wait_until="domcontentloaded")
    expect(page.get_by_role("status", name="Loading Kavach")).to_be_hidden(timeout=12_000)
    expect(page.get_by_role("heading", level=1)).to_be_visible()
    expect(page.get_by_role("navigation").first).to_be_visible()
    expect(page.locator(".stage-fallback")).to_be_visible()


def test_offline_boot_offers_live_recovery_when_api_returns(page):
    health = "**/api/health"
    page.route(health, lambda route: route.fulfill(status=503, json={"detail": "temporary outage"}))
    page.goto("/app/")
    expect(page.get_by_text("The Kavach server can't be reached", exact=False)).to_be_visible()
    page.unroute(health)
    live = page.get_by_role("link", name="Server is back · switch to live", exact=True)
    expect(live).to_be_visible(timeout=15_000)
    live.click()
    expect(page.get_by_text("Connected", exact=True)).to_be_visible()
    expect(page.get_by_text("The Kavach server can't be reached", exact=False)).to_have_count(0)


def test_forced_mock_is_explicit_and_can_return_to_real_data(page):
    page.goto("/app/?mock=1")
    expect(page.get_by_text("Showing simulated data (mock mode).", exact=True)).to_be_visible()
    page.reload()
    expect(page.get_by_text("Showing simulated data (mock mode).", exact=True)).to_be_visible()
    page.goto("/app/?mock=0")
    expect(page.get_by_text("Connected", exact=True)).to_be_visible()
    expect(page.get_by_text("Showing simulated data (mock mode).", exact=True)).to_have_count(0)


def test_stream_outage_recovers_a_missed_payment_by_polling_then_reconnects(page):
    stream = "**/api/stream"
    page.route(stream, lambda route: route.abort())
    page.goto("/app/approvals")
    expect(page.get_by_role("heading", level=1)).to_be_visible()
    started = page.request.post("/api/runs", data={"scenario_id": "demo-heist"}).json()
    deny = page.get_by_role("button", name="Deny", exact=True).first
    expect(deny).to_be_visible(timeout=12_000)
    expect(page.get_by_text("Live updates are reconnecting.", exact=False)).to_be_visible()
    page.unroute(stream)
    expect(page.get_by_text("Connected", exact=True)).to_be_visible(timeout=12_000)
    deny.click()
    run = wait_run(page, started["id"])
    assert run["outcome"]["money_lost_inr"] == 0


def test_webgl_context_loss_preserves_content_and_poster(page):
    page.goto("/")
    expect(page.get_by_role("status", name="Loading Kavach")).to_be_hidden(timeout=LANDING_READY_TIMEOUT_MS)
    page.locator("canvas.stage").evaluate("el => el.dispatchEvent(new Event('webglcontextlost', {cancelable: true}))")
    expect(page.locator(".stage-fallback")).to_be_visible()
    expect(page.get_by_role("heading", level=1)).to_be_visible()


def test_landing_with_motion_still_reaches_the_demo(page):
    page.emulate_media(reduced_motion="no-preference")
    page.goto("/")
    expect(page.get_by_role("status", name="Loading Kavach")).to_be_hidden(timeout=LANDING_READY_TIMEOUT_MS)
    with page.expect_popup() as launched:
        page.get_by_role("link", name=re.compile("Launch agent", re.I)).first.click()
    demo = launched.value
    # Attack Lab consumes the one-shot launch query after starting the comparison.
    expect(demo).to_have_url(re.compile(r"/app/lab(?:\?|$)"))
    expect(demo.get_by_role("heading", name="With Kavach", exact=True)).to_be_visible()
    expect(demo.get_by_role("dialog", name="Approval needed")).to_be_visible()
    demo.close()


@pytest.mark.parametrize("website", [False], indirect=True)
def test_local_policy_validation_revert_save_and_active_run_conflict(page):
    page.goto("/app/policy")
    editor = page.get_by_role("textbox", name="Policy YAML", exact=True)
    expect(editor).not_to_have_attribute("readonly", "")
    expect(editor).to_contain_text("tools:")
    original = editor.input_value()
    save = page.get_by_role("button", name="Save", exact=True)
    editor.fill("tools: [broken")
    save.click()
    expect(page.get_by_text("Not saved:", exact=False)).to_be_visible()
    assert page.request.get("/api/policy").json()["yaml"] == original
    page.get_by_role("button", name="Revert", exact=True).click()
    expect(editor).to_have_value(original)
    changed = original.replace("max_per_txn: 6000", "max_per_txn: 4500")
    assert changed != original
    editor.fill(changed)
    save.click()
    expect(page.get_by_text("Policy saved", exact=True)).to_be_visible()
    assert page.request.get("/api/policy").json()["yaml"] == changed
    started = page.request.post("/api/runs", data={"scenario_id": "demo-heist"}).json()
    expect(page.get_by_role("dialog", name="Approval needed")).to_be_visible()
    page.keyboard.press("Escape")
    editor.fill(original)
    save.click()
    expect(page.get_by_text("A run is still in progress", exact=False)).to_be_visible()
    expect(editor).to_have_value(original)
    assert page.request.get("/api/policy").json()["yaml"] == changed
    # The held run and edit remain recoverable; cancellation is handled by the fixture.
    assert started["id"]
