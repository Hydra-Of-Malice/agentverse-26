import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { flush, render } from "../test/render";

vi.mock("../store", () => ({ useApp: () => ({ health: { ok: true, public: true, llm: { enabled: false } } }) }));
const check = vi.fn(async () => ({
  decision: {
    id: "dec_1",
    run_id: "check",
    step: 1,
    verdict: "block",
    risk: 100,
    latency_ms: 0.4,
    explanation: "Blocked. test",
    action: { tool: "send_email", args: {}, digest: "sha256:abc", destinations: ["email:x@evil.in"] },
    findings: [{ rule: "destination.injected", severity: "critical", owasp: "ASI01", message: "came from the page", evidence: {}, policy_ref: "destinations.trusted", policy_line: 14 }],
    readback: [],
    consensus: { judges: [], agreement: 1 },
  },
  would_execute: false,
  withheld: ["PAN"],
  rehydrated: [],
  task: "t",
}));
vi.mock("../api", () => ({
  api: {
    check,
    tools: vi.fn(async () => [{ name: "send_email", description: "Send an email.", params: {}, spec: { risk: "medium", kind: "egress", intent: "email", deny: false } }]),
  },
}));

afterEach(() => {
  document.body.innerHTML = "";
});

describe("Playground", () => {
  it("runs a dry-run check and shows the verdict with a policy citation", async () => {
    const Playground = (await import("./Playground")).default;
    const r = render(
      <MemoryRouter>
        <Playground />
      </MemoryRouter>,
    );
    await flush();
    const button = Array.from(r.el.querySelectorAll("button")).find((b) => b.textContent?.includes("Check with Kavach"))!;
    await act(async () => {
      button.click();
    });
    await flush();
    expect(check).toHaveBeenCalledWith(expect.objectContaining({ tool: "send_email", observed: expect.any(Array) }));
    expect(r.el.textContent).toContain("Blocked");
    expect(r.el.textContent).toContain("policy.yaml:L14");
    expect(r.el.textContent).toContain("withheld: PAN");
    expect(r.el.textContent).toContain("curl -s -X POST");
  });

  it("points the copyable curl at the server that serves this page", async () => {
    const { curlFor } = await import("./Playground");
    const curl = curlFor({ tool: "pay", args: { amount_inr: 1 } });
    expect(curl).toContain(`${window.location.origin}/api/check`);
    expect(curl).not.toContain("localhost:8765");
  });
});
