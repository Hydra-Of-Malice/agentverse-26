import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flush, render } from "./test/render";

const HEALTH = { ok: true, version: "test", llm: { enabled: false, model: null } };
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { "Content-Type": "application/json" } });

/** A stream body that sends one `: ping` and then stays open. */
function openStream() {
  return new Response(
    new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode(": ping\n\n"));
      },
    }),
    { status: 200, headers: { "Content-Type": "text/event-stream" } },
  );
}

type Route = (url: string) => Response | Promise<Response>;
function mockFetch(route: Route) {
  const calls: string[] = [];
  const f = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    calls.push(url);
    return route(url);
  });
  vi.stubGlobal("fetch", f);
  return calls;
}

beforeEach(() => {
  vi.resetModules();
  sessionStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  document.body.innerHTML = "";
});

describe("startup", () => {
  it("retries a slow health check instead of falling back to simulated data", async () => {
    let healthCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input) !== "/api/health") return json([]);
        healthCalls++;
        if (healthCalls > 1) return json(HEALTH);
        // The first answer would arrive after the first attempt's time limit, so it is aborted.
        return new Promise<Response>((_, reject) =>
          init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))),
        );
      }),
    );
    vi.useFakeTimers();
    const api = await import("./api");
    const boot = api.initApi();
    await vi.advanceTimersByTimeAsync(api.BOOT_HEALTH_TIMEOUTS_MS[0] + 10);
    const r = await boot;
    expect(healthCalls).toBe(2);
    expect(r.mode).toBe("live");
  });

  it("falls back to simulated data at once when the server answers with an error", async () => {
    let healthCalls = 0;
    mockFetch((url) => {
      if (url === "/api/health") {
        healthCalls++;
        return json({ detail: "bad gateway" }, 502);
      }
      return json([]);
    });
    const api = await import("./api");
    const r = await api.initApi();
    expect(healthCalls).toBe(1);
    expect(r).toMatchObject({ mode: "mock", reason: "auto" });
  });
});

describe("event stream", () => {
  it("falls back to the same-origin stream when the cross-origin one is blocked (CORS) but the API answers", async () => {
    vi.stubEnv("VITE_STREAM_ORIGIN", "https://stream.example");
    const calls = mockFetch((url) => {
      if (url.startsWith("https://stream.example")) throw new TypeError("Failed to fetch");
      if (url === "/api/health") return json(HEALTH);
      if (url === "/api/stream") return openStream();
      return json([]);
    });
    vi.useFakeTimers();
    const api = await import("./api");
    await api.initApi();
    const statuses: string[] = [];
    const stop = api.subscribe(() => {}, (s) => statuses.push(s));
    await vi.advanceTimersByTimeAsync(5_000);
    stop();
    expect(calls.filter((u) => u.startsWith("https://stream.example")).length).toBe(2);
    expect(calls).toContain("/api/stream");
    expect(statuses[statuses.length - 1]).toBe("open");
  });

  it("keeps retrying the configured stream (no fallback) when the server itself is down", async () => {
    vi.stubEnv("VITE_STREAM_ORIGIN", "https://stream.example");
    let up = true;
    const calls = mockFetch((url) => {
      if (url.startsWith("https://stream.example")) throw new TypeError("Failed to fetch");
      if (url === "/api/health") return up ? json(HEALTH) : json({ detail: "down" }, 502);
      return json([]);
    });
    vi.useFakeTimers();
    const api = await import("./api");
    await api.initApi();
    up = false;
    const stop = api.subscribe(() => {});
    await vi.advanceTimersByTimeAsync(10_000);
    stop();
    expect(calls).not.toContain("/api/stream");
    expect(calls.filter((u) => u.startsWith("https://stream.example")).length).toBeGreaterThanOrEqual(3);
  });
});

describe("re-sync while the stream is down", () => {
  it("keeps polling after a buffered same-origin fallback opens", async () => {
    vi.stubEnv("VITE_STREAM_ORIGIN", "https://stream.example");
    let approvalsCalls = 0;
    mockFetch((url) => {
      if (url.startsWith("https://stream.example")) throw new TypeError("Failed to fetch");
      if (url === "/api/health") return json(HEALTH);
      if (url === "/api/stream") return openStream();
      if (url.startsWith("/api/approvals")) approvalsCalls++;
      return json([]);
    });
    vi.useFakeTimers();
    const { AppProvider, useApp, useResync, RECOVERY_POLL_MS } = await import("./store");
    const seen: { stream?: string; polling?: boolean } = {};
    let resyncs = 0;
    function Page() {
      const app = useApp();
      seen.stream = app.stream;
      seen.polling = app.polling;
      useResync(() => resyncs++);
      return null;
    }
    render(<AppProvider><Page /></AppProvider>);
    await act(async () => { await vi.advanceTimersByTimeAsync(100); });
    await act(async () => { await vi.advanceTimersByTimeAsync(2_000); });
    expect(seen.stream).toBe("open");
    expect(seen.polling).toBe(true);
    const before = { calls: approvalsCalls, resyncs };
    await act(async () => { await vi.advanceTimersByTimeAsync(RECOVERY_POLL_MS); });
    expect(approvalsCalls).toBe(before.calls + 1);
    expect(resyncs).toBe(before.resyncs + 1);
  });

  it("polls pending approvals and asks visible pages to re-fetch, without hammering", async () => {
    let approvalsCalls = 0;
    mockFetch((url) => {
      if (url === "/api/health") return json(HEALTH);
      if (url.startsWith("/api/approvals")) {
        approvalsCalls++;
        return json(
          approvalsCalls >= 2
            ? [{ id: "ap1", status: "pending", expires_at: new Date(Date.now() + 600_000).toISOString(), action: { tool: "pay" } }]
            : [],
        );
      }
      if (url === "/api/stream") return json({ detail: "unavailable" }, 503);
      return json([]);
    });
    vi.useFakeTimers();
    const { AppProvider, useApp, useResync, RECOVERY_POLL_MS } = await import("./store");
    let resyncs = 0;
    const seen: { pending?: number; polling?: boolean } = {};
    function Page() {
      const app = useApp();
      seen.pending = app.pending.length;
      seen.polling = app.polling;
      useResync(() => resyncs++);
      return null;
    }
    render(
      <AppProvider>
        <Page />
      </AppProvider>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    await flush();
    expect(seen.polling).toBe(true);
    const base = approvalsCalls;
    for (let i = 0; i < 3; i++)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(RECOVERY_POLL_MS);
      });
    // one approvals fetch and one page re-sync per poll interval
    expect(approvalsCalls - base).toBe(3);
    expect(resyncs).toBe(3);
    // the approval that arrived while the stream was down is no longer stranded
    expect(seen.pending).toBe(1);
  });

  it("re-syncs pages when the stream (re)opens", async () => {
    mockFetch((url) => {
      if (url === "/api/health") return json(HEALTH);
      if (url === "/api/stream") return openStream();
      return json([]);
    });
    vi.useFakeTimers();
    const { AppProvider, useApp, useResync } = await import("./store");
    let resyncs = 0;
    const seen: { polling?: boolean; epoch?: number } = {};
    function Page() {
      const app = useApp();
      seen.polling = app.polling;
      seen.epoch = app.streamEpoch;
      useResync(() => resyncs++);
      return null;
    }
    render(
      <AppProvider>
        <Page />
      </AppProvider>,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(seen.epoch).toBeGreaterThanOrEqual(1);
    expect(seen.polling).toBe(false);
    expect(resyncs).toBeGreaterThanOrEqual(1);
  });
});
