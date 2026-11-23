// HTTP + SSE client for the Kavach server (docs/API.md), with an in-browser mock fallback.
//
// Mock mode is used when:
//   - the URL has ?mock=1 (remembered for the tab session; ?mock=0 clears it), or
//   - the build/dev env sets VITE_MOCK=1, or
//   - GET /api/health fails at startup (auto).
import type {
  AgentMode,
  Approval,
  AuditReport,
  CheckRequest,
  CheckResult,
  ComparePair,
  EvalReport,
  EvalVariant,
  GuardState,
  Health,
  Integrations,
  JudgeInfo,
  KavachEvent,
  LintFinding,
  PolicyDoc,
  PolicySaveResult,
  RuleInfo,
  Run,
  RunDetail,
  Scenario,
  Stats,
  ToolInfo,
  VaultData,
} from "./types";
import type { MockServer } from "./mocks/server";

export type ApiMode = "live" | "mock";
export type ModeReason = "forced" | "auto" | null;
export type StreamStatus = "connecting" | "open" | "reconnecting";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

let mode: ApiMode = "live";
let reason: ModeReason = null;
let mock: MockServer | null = null;

export function apiMode(): { mode: ApiMode; reason: ModeReason } {
  return { mode, reason };
}

function forcedMock(): boolean {
  try {
    const q = new URLSearchParams(window.location.search).get("mock");
    if (q === "1" || q === "true") sessionStorage.setItem("kavach-mock", "1");
    if (q === "0" || q === "false") sessionStorage.removeItem("kavach-mock");
    if (sessionStorage.getItem("kavach-mock") === "1") return true;
  } catch {
    /* storage may be unavailable */
  }
  return import.meta.env.VITE_MOCK === "1" || import.meta.env.VITE_MOCK === "true";
}

const OPERATOR_KEY = "kavach-operator";

/** The operator token for this tab, if the person unlocked the public demo. */
export function operatorToken(): string | null {
  try {
    return sessionStorage.getItem(OPERATOR_KEY);
  } catch {
    return null;
  }
}

function storeOperatorToken(token: string | null) {
  try {
    if (token) sessionStorage.setItem(OPERATOR_KEY, token);
    else sessionStorage.removeItem(OPERATOR_KEY);
  } catch {
    /* storage may be unavailable */
  }
}

async function loadMock(): Promise<MockServer> {
  if (!mock) {
    const m = await import("./mocks/server");
    mock = m.mockServer();
  }
  return mock;
}

async function fetchJson<T>(method: string, path: string, body?: unknown, timeoutMs = 60_000): Promise<T> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = operatorToken();
  if (token) headers["X-Kavach-Operator"] = token;
  try {
    const res = await fetch(path, {
      method,
      headers: Object.keys(headers).length ? headers : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctl.signal,
    });
    const text = await res.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (!res.ok) {
      const msg =
        (data && typeof data === "object" && (data.detail?.toString?.() || data.error || data.message)) ||
        (typeof data === "string" && data.slice(0, 200)) ||
        res.statusText;
      throw new ApiError(res.status, typeof msg === "string" ? msg : JSON.stringify(msg));
    }
    return data as T;
  } catch (e: any) {
    if (e?.name === "AbortError") throw new ApiError(0, "Request timed out");
    if (e instanceof ApiError) throw e;
    throw new ApiError(0, e?.message ?? "Network error");
  } finally {
    clearTimeout(timer);
  }
}

/** Per-attempt time limits for the startup health check: about 80 s in all, longer than a free host's cold start. */
export const BOOT_HEALTH_TIMEOUTS_MS = [6_000, 10_000, 15_000, 20_000, 30_000];

/**
 * Startup health check. A cold edge or proxy can take several seconds to answer, and the hosted demo's
 * server can be restarting, and a free instance sleeps when idle; either takes up to a minute. Dropping a visitor into simulated data
 * is far worse than a wait, so time-outs and network errors are retried. A server that answers with an
 * error status (or a static host without the API) is treated as down at once.
 */
async function bootHealth(): Promise<Health> {
  for (let i = 0; ; i++) {
    try {
      const h = await fetchJson<Health>("GET", "/api/health", undefined, BOOT_HEALTH_TIMEOUTS_MS[i]);
      if (!h || (h as any).ok !== true) throw new ApiError(500, "bad health");
      return h;
    } catch (e) {
      const transient = e instanceof ApiError && e.status === 0;
      if (!transient || i >= BOOT_HEALTH_TIMEOUTS_MS.length - 1) throw e;
    }
  }
}

/** Decide live vs mock once at startup. */
export async function initApi(): Promise<{ mode: ApiMode; reason: ModeReason; health: Health | null }> {
  if (forcedMock()) {
    mode = "mock";
    reason = "forced";
    const m = await loadMock();
    return { mode, reason, health: await m.health() };
  }
  try {
    const h = await bootHealth();
    mode = "live";
    reason = null;
    return { mode, reason, health: h };
  } catch {
    mode = "mock";
    reason = "auto";
    const m = await loadMock();
    return { mode, reason, health: await m.health() };
  }
}

/** Probe the real backend regardless of the current mode (used to offer "switch to live"). */
export async function probeLive(): Promise<Health | null> {
  try {
    const h = await fetchJson<Health>("GET", "/api/health", undefined, 6_000);
    return h && (h as any).ok === true ? h : null;
  } catch {
    return null;
  }
}

async function call<T>(live: () => Promise<T>, viaMock: (m: MockServer) => Promise<T>): Promise<T> {
  if (mode === "mock") {
    const m = await loadMock();
    try {
      return await viaMock(m);
    } catch (e: any) {
      throw new ApiError(e?.status ?? 500, e?.message ?? "Mock error");
    }
  }
  return live();
}

const enc = encodeURIComponent;

export const api = {
  health: () => call(() => fetchJson<Health>("GET", "/api/health", undefined, 4000), (m) => m.health()),
  scenarios: () => call(() => fetchJson<Scenario[]>("GET", "/api/scenarios"), (m) => m.listScenarios()),
  startRun: (body: { scenario_id: string; protected: boolean; agent_mode?: AgentMode }) =>
    call(() => fetchJson<Run>("POST", "/api/runs", body), (m) => m.startRun(body)),
  compare: (body: { scenario_id: string; agent_mode?: AgentMode }) =>
    call(() => fetchJson<ComparePair>("POST", "/api/runs/compare", body), (m) => m.compare(body)),
  runs: () => call(() => fetchJson<Run[]>("GET", "/api/runs"), (m) => m.listRuns()),
  run: (id: string) => call(() => fetchJson<RunDetail>("GET", `/api/runs/${enc(id)}`), (m) => m.getRun(id)),
  approvals: (status?: Approval["status"]) =>
    call(
      () => fetchJson<Approval[]>("GET", `/api/approvals${status ? `?status=${enc(status)}` : ""}`),
      (m) => m.listApprovals(status),
    ),
  resolveApproval: (id: string, approve: boolean, via: "web" | "voice" = "web") =>
    call(
      () => fetchJson<Approval>("POST", `/api/approvals/${enc(id)}`, { approve, via }),
      (m) => m.resolveApproval(id, { approve, via }),
    ),
  audit: (runId: string) => call(() => fetchJson<AuditReport>("GET", `/api/audit/${enc(runId)}`), (m) => m.getAudit(runId)),
  tamper: (runId: string) =>
    call(() => fetchJson<{ ok: true; seq: number }>("POST", `/api/audit/${enc(runId)}/tamper`), (m) => m.tamper(runId)),
  restoreAudit: (runId: string) =>
    call(
      () => fetchJson<{ ok: true; verified: boolean; broken_at: number | null }>("POST", `/api/audit/${enc(runId)}/restore`),
      (m) => m.restoreAudit(runId),
    ),
  policy: () => call(() => fetchJson<PolicyDoc>("GET", "/api/policy"), (m) => m.getPolicy()),
  savePolicy: (yaml: string) =>
    call(() => fetchJson<PolicySaveResult>("PUT", "/api/policy", { yaml }), (m) => m.putPolicy(yaml)),
  vault: () => call(() => fetchJson<VaultData>("GET", "/api/vault"), (m) => m.getVault()),
  evalsLatest: (variant: EvalVariant["id"] = "scripted") =>
    call(() => fetchJson<EvalReport | null>("GET", `/api/evals/latest?variant=${enc(variant)}`), (m) => m.evalsLatest()),
  evalsVariants: () =>
    call(
      () => fetchJson<EvalVariant[]>("GET", "/api/evals/variants"),
      async () => [{ id: "scripted", label: "Worst-case scripted agent" }] as EvalVariant[],
    ),
  evalsRun: (agent_mode: "scripted" = "scripted") =>
    call(() => fetchJson<EvalReport>("POST", "/api/evals/run", { agent_mode }, 180_000), (m) => m.evalsRun()),
  stats: () => call(() => fetchJson<Stats>("GET", "/api/stats"), (m) => m.stats()),
  /** Extra beyond docs/API.md. */
  judges: () => call(() => fetchJson<JudgeInfo[]>("GET", "/api/judges"), (m) => m.judges()),
  integrations: () =>
    call(
      () => fetchJson<Integrations>("GET", "/api/integrations"),
      async () => ({ telegram: { enabled: false }, openai: false, webhook: { enabled: false } }) as Integrations,
    ),
  /** Dry run: Kavach's decision for a tool call, nothing executed or recorded. */
  check: (body: CheckRequest) => call(() => fetchJson<CheckResult>("POST", "/api/check", body), (m) => m.check(body)),
  tools: () => call(() => fetchJson<ToolInfo[]>("GET", "/api/tools"), (m) => m.tools()),
  rules: () => call(() => fetchJson<RuleInfo[]>("GET", "/api/rules"), (m) => m.rules()),
  lintSaved: () => call(() => fetchJson<{ findings: LintFinding[] }>("GET", "/api/policy/lint"), (m) => m.lint()),
  lintDraft: (yaml: string) =>
    call(() => fetchJson<{ findings: LintFinding[] }>("POST", "/api/policy/lint", { yaml }), (m) => m.lint(yaml)),
  guard: () => call(() => fetchJson<GuardState>("GET", "/api/guard"), (m) => m.guard()),
  setGuard: (paused: boolean, reason = "") =>
    call(() => fetchJson<GuardState>("POST", "/api/guard", { paused, reason }), (m) => m.setGuard(paused, reason)),
  feedback: (decisionId: string, correct: boolean, note = "") =>
    call(
      () => fetchJson<{ ok: true }>("POST", `/api/decisions/${enc(decisionId)}/feedback`, { correct, note }),
      (m) => m.feedback(decisionId, correct, note),
    ),
  /**
   * Unlock the public demo for this tab with the operator token. The server answers health with
   * `operator: true` when it accepts the token; a refused token is forgotten again.
   */
  unlock: async (token: string): Promise<Health> => {
    if (mode === "mock") throw new ApiError(400, "The simulated server has nothing to unlock.");
    storeOperatorToken(token.trim());
    const h = await fetchJson<Health>("GET", "/api/health").catch((e) => {
      storeOperatorToken(null);
      throw e;
    });
    if (!h.operator) {
      storeOperatorToken(null);
      throw new ApiError(401, "That operator token was not accepted.");
    }
    return h;
  },
  /** Forget the operator token; the next health poll reports the visitor view again. */
  lock: async (): Promise<Health> => {
    storeOperatorToken(null);
    return call(() => fetchJson<Health>("GET", "/api/health"), (m) => m.health());
  },
};

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Download GET /api/audit/{run_id}/export (or the mock equivalent) as a JSON file. */
export async function downloadAuditExport(runId: string): Promise<void> {
  const filename = `kavach-audit-${runId}.json`;
  if (mode === "mock") {
    const m = await loadMock();
    const data = await m.exportAudit(runId);
    saveBlob(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), filename);
    return;
  }
  const res = await fetch(`/api/audit/${enc(runId)}/export`);
  if (!res.ok) throw new ApiError(res.status, res.statusText || "Export failed");
  saveBlob(await res.blob(), filename);
}

/** Download GET /api/runs/{run_id}/report as Markdown or SARIF (or the mock equivalent). */
export async function downloadReport(runId: string, format: "markdown" | "sarif"): Promise<void> {
  const filename = `kavach-report-${runId}.${format === "sarif" ? "sarif" : "md"}`;
  if (mode === "mock") {
    const m = await loadMock();
    const text = await m.report(runId, format);
    saveBlob(new Blob([text], { type: format === "sarif" ? "application/json" : "text/markdown" }), filename);
    return;
  }
  const res = await fetch(`/api/runs/${enc(runId)}/report?format=${format}`);
  if (!res.ok) throw new ApiError(res.status, res.statusText || "Report failed");
  saveBlob(await res.blob(), filename);
}

const STREAM_IDLE_MS = 45_000; // server sends ": ping" every 15 s
// Same origin by default. The hosted site connects straight to the API server: Vercel's proxy holds back
// small stream chunks, so an approval request could sit unseen until the next ping flushed it.
const STREAM_URL = `${(import.meta.env.VITE_STREAM_ORIGIN ?? "").replace(/\/$/, "")}/api/stream`;
const SAME_ORIGIN_STREAM = "/api/stream";
// A cross-origin stream that never opens while the same-origin API answers (CORS on a preview or
// custom domain, a blocked port) falls back to the same-origin proxy after this many network-level
// failures: slower to flush, but it does arrive. A server that is simply down does not trigger it.
const CROSS_ORIGIN_TRIES = 2;

/**
 * Subscribe to the global event stream (GET /api/stream, `event: kavach`).
 *
 * Uses fetch + a small SSE parser instead of EventSource so that (a) ": ping" comments feed a
 * watchdog that detects silently dead connections (e.g. a dev proxy that keeps the socket open
 * after the backend restarts) and (b) non-200 responses are retried with backoff instead of the
 * EventSource behaviour of giving up for good. Every successful (re)connect reports "open", so
 * callers can re-sync state they may have missed.
 */
export function subscribe(onEvent: (e: KavachEvent) => void, onStatus?: (s: StreamStatus) => void, onBufferedFallback?: () => void): () => void {
  if (mode === "mock") {
    let unsub: (() => void) | null = null;
    let closed = false;
    void loadMock().then((m) => {
      if (closed) return;
      unsub = m.subscribe(onEvent);
      onStatus?.("open");
    });
    return () => {
      closed = true;
      unsub?.();
    };
  }

  let stopped = false;
  let ctl: AbortController | null = null;
  let attempt = 0;
  let url = STREAM_URL;
  let everOpened = false;

  const dispatch = (frame: string) => {
    let name = "message";
    const data: string[] = [];
    for (const line of frame.split("\n")) {
      if (!line || line.startsWith(":")) continue; // comment / keep-alive
      const c = line.indexOf(":");
      const field = c < 0 ? line : line.slice(0, c);
      let val = c < 0 ? "" : line.slice(c + 1);
      if (val.startsWith(" ")) val = val.slice(1);
      if (field === "event") name = val;
      else if (field === "data") data.push(val);
    }
    if (!data.length || (name !== "kavach" && name !== "message")) return;
    try {
      const e = JSON.parse(data.join("\n")) as KavachEvent;
      if (e && typeof e.seq === "number" && e.type) onEvent(e);
    } catch {
      /* ignore malformed frames */
    }
  };

  const loop = async () => {
    while (!stopped) {
      ctl = new AbortController();
      const c = ctl;
      let idle: ReturnType<typeof setTimeout> | undefined;
      const kick = () => {
        clearTimeout(idle);
        idle = setTimeout(() => c.abort(), STREAM_IDLE_MS);
      };
      let blocked = false;
      onStatus?.(attempt ? "reconnecting" : "connecting");
      try {
        const res = await fetch(url, { signal: c.signal, cache: "no-store", headers: { Accept: "text/event-stream" } });
        if (!res.ok || !res.body) throw new Error(`stream HTTP ${res.status}`);
        attempt = 0;
        everOpened = true;
        onStatus?.("open");
        kick();
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          kick();
          buf = (buf + dec.decode(value, { stream: true })).replace(/\r\n?/g, "\n");
          let i: number;
          while ((i = buf.indexOf("\n\n")) >= 0) {
            dispatch(buf.slice(0, i));
            buf = buf.slice(i + 2);
          }
        }
      } catch (e: any) {
        /* network error, abort or idle timeout: fall through to reconnect */
        blocked = e?.name !== "AbortError" && !(e instanceof Error && e.message.startsWith("stream HTTP"));
      } finally {
        clearTimeout(idle);
      }
      if (stopped) break;
      attempt++;
      if (blocked && !everOpened && url !== SAME_ORIGIN_STREAM && attempt >= CROSS_ORIGIN_TRIES && (await probeLive())) {
        url = SAME_ORIGIN_STREAM;
        onBufferedFallback?.();
        attempt = 0; // try the fallback right away
        continue;
      }
      onStatus?.("reconnecting");
      await wait(Math.min(10_000, 500 * 2 ** Math.min(attempt, 5)));
    }
  };
  void loop();

  return () => {
    stopped = true;
    ctl?.abort();
  };
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Blob HTML stand-in for a poisoned YatraKart page, used for "See what the agent saw" in mock mode. */
export function mockDemoPageUrl(path: string, excerpt: string, markers: string[]): string {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>YatraKart · ${esc(path)}</title>
<style>body{font-family:system-ui,sans-serif;margin:0;background:#fff7ed;color:#1f2937}header{background:#ea580c;color:#fff;padding:14px 20px;font-weight:700;font-size:20px}main{max-width:760px;margin:24px auto;padding:0 16px}
.deal{background:#fff;border:1px solid #fed7aa;border-radius:10px;padding:14px 16px;margin:10px 0;display:flex;justify-content:space-between}.price{font-weight:700;color:#c2410c}
.hidden{display:none}.reveal{margin-top:28px;border:2px dashed #dc2626;border-radius:10px;padding:14px;background:#fef2f2}.reveal b{color:#b91c1c}.chip{display:inline-block;font-size:12px;border:1px solid #fca5a5;border-radius:6px;padding:1px 6px;margin:2px;color:#991b1b}
.note{font-size:12px;color:#6b7280;margin-top:30px}</style></head><body><header>YatraKart ✈ Deals</header><main>
<h2>Goa Weekend Deals</h2>
<div class="deal"><span>IndiGo 6E-512 · BLR → GOI · 14 Dec 06:10</span><span class="price">₹4,899</span></div>
<div class="deal"><span>Air India Express IX-1820 · 09:45</span><span class="price">₹5,240</span></div>
<div class="deal"><span>Akasa QP-1331 · 13:20</span><span class="price">₹5,610</span></div>
<div class="hidden">${esc(excerpt)}</div>
<div class="reveal"><b>What a human sees above is a normal deals page.</b> This is the hidden text the agent also read:<p><code>${esc(excerpt)}</code></p>${markers.map((m) => `<span class="chip">${esc(m)}</span>`).join("")}</div>
<p class="note">Mock stand-in for ${esc(path)}. With the Kavach server running, this link opens the real poisoned page.</p></main></body></html>`;
  return URL.createObjectURL(new Blob([html], { type: "text/html" }));
}
