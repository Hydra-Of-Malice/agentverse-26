"""Production browser tests own their build, browser profile, API process, policy and runtime data."""
from __future__ import annotations

import os
import socket
import subprocess
import sys
import time
from pathlib import Path

import httpx
import pytest
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item, call):
    outcome = yield
    setattr(item, "report_" + call.when, outcome.get_result())


@pytest.fixture(scope="session")
def website(tmp_path_factory, request):
    work = tmp_path_factory.mktemp("kavach-browser")
    dashboard, landing = work / "dashboard", work / "landing"
    env = {**os.environ, "VITE_STREAM_ORIGIN": "", "VITE_MOCK": "0"}
    subprocess.run(["npm", "run", "build", "--", "--base", "/app/", "--outDir", str(dashboard)],
                   cwd=ROOT / "frontend", env=env, check=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    subprocess.run(["npm", "run", "build", "--", "--outDir", str(landing)],
                   cwd=ROOT.parent / "landing", env=env, check=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    policy = work / "policy.yaml"
    policy.write_text((ROOT / "policy.yaml").read_text(encoding="utf-8"), encoding="utf-8")
    listener = socket.socket()
    listener.bind(("127.0.0.1", 0))
    origin = f"http://127.0.0.1:{listener.getsockname()[1]}"
    env.update({"KAVACH_PUBLIC": "1" if getattr(request, "param", True) else "0", "KAVACH_OFFLINE": "1", "KAVACH_DATA": str(work / "data"),
                "KAVACH_POLICY": str(policy), "KAVACH_TEST_LANDING": str(landing),
                "KAVACH_TEST_DASHBOARD": str(dashboard), "PYTHONPATH": str(ROOT)})
    log = (work / "server.log").open("w")
    process = subprocess.Popen([sys.executable, "-m", "uvicorn", "tests.browser_host:app", "--fd", str(listener.fileno()),
                                "--log-level", "warning"], cwd=ROOT, env=env, pass_fds=(listener.fileno(),),
                               stdout=log, stderr=subprocess.STDOUT)
    listener.close()
    try:
        deadline = time.monotonic() + 15
        while time.monotonic() < deadline:
            if process.poll() is not None:
                pytest.fail((work / "server.log").read_text())
            try:
                if httpx.get(origin + "/api/health", timeout=1).status_code == 200:
                    break
            except httpx.TransportError:
                pass
            time.sleep(0.05)
        else:
            pytest.fail("Production test host did not become healthy")
        yield origin
    finally:
        process.terminate()
        try:
            process.wait(timeout=15)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(timeout=5)
        log.close()


@pytest.fixture(scope="session")
def chromium():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        yield browser
        browser.close()


@pytest.fixture
def page(chromium, website, request):
    context = chromium.new_context(base_url=website, reduced_motion="reduce", viewport={"width": 1440, "height": 1000})
    context.tracing.start(screenshots=True, snapshots=True)
    errors = []
    context.on("page", lambda opened: opened.on("pageerror", lambda error: errors.append(str(error))))
    page = context.new_page()
    page.set_default_timeout(15_000)
    yield page
    failed = getattr(request.node, "report_call", None)
    if errors or (failed and failed.failed):
        artifacts = ROOT / "test-results" / request.node.name.replace("/", "_")
        artifacts.mkdir(parents=True, exist_ok=True)
        # Playwright waits for fonts before screenshots; intentional stalled-font tests
        # must still save their trace and clean up rather than hanging in teardown.
        if page.evaluate("document.fonts.status") != "loading":
            page.screenshot(path=str(artifacts / "failure.png"), full_page=True, timeout=5_000)
        context.tracing.stop(path=str(artifacts / "trace.zip"))
    else:
        context.tracing.stop()
    # Each test owns any pending synthetic payments it creates; no leftover modal or
    # active-run admission slot may affect the following journey.
    for approval in page.request.get("/api/approvals?status=pending").json():
        page.request.post(f"/api/approvals/{approval['id']}", data={"approve": False})
    page.unroute_all(behavior="ignoreErrors")
    context.close()
    assert not errors, "Browser runtime errors: " + " | ".join(errors)
