import type { ReactNode } from "react";
import { Bot, Cable, Repeat2, Smartphone } from "lucide-react";
import type { Owasp } from "../types";
import { api } from "../api";
import { useAsync } from "../lib/hooks";
import { OWASP_IDS, OWASP_NAMES, num } from "../lib/format";
import { CodeBlock, OwaspChip, PageHeader } from "../components/ui";

const AGENTS_SDK = `from agents import Agent, Runner
from kavach import Kavach
from kavach.integrations.agents_sdk import guard_tools

kavach = Kavach.from_file("policy.yaml")
session = kavach.start_run("run_1", task)          # one session per user request
agent = Agent(..., tools=guard_tools([book_trip, pay, send_email], session))
await Runner.run(agent, session.task_for_model)`;

const MCP = `{
  "mcpServers": {
    "travel": {
      "command": "kavach-mcp",
      "args": ["--policy", "policy.yaml", "--task", "Book my Goa bus",
               "--", "python", "my_mcp_server.py"]
    }
  }
}`;

const RESPONSES = `from kavach.integrations.responses_loop import run_guarded

# A minimal Responses API function-calling loop with Kavach in the middle.
# Every function call the model makes is checked (and, if needed, held for
# your approval) before your tool runs.`;

const COVERAGE: Record<Owasp, string> = {
  ASI01: "Provenance tracking flags destinations, payees and amounts that first appeared in untrusted content; injection markers are scanned on every fetch.",
  ASI02: "Tool allow/deny, destination allowlists, fan-out limits and the egress gate on every outbound argument.",
  ASI03: "Chained, attenuated delegation credentials; borrowed or expired credentials are refused.",
  ASI04: "Tool schemas are pinned by hash, so a rug-pull (changed description or new parameter) is caught; unknown agents are escalated.",
  ASI05: "Shell and code patterns (remote script pipes, secret-file reads, audit deletion) are denied by policy.",
  ASI06: "Memory writes that carry instructions from web content are blocked; recalled memory keeps its provenance.",
  ASI07: "Protected demo messages are authenticated by the signed-message adapter. Recipients verify the payload, run, sender, expiry and single-use nonce; install the adapter for your own agent transport.",
  ASI08: "Duplicate-payment detection, rate limits and loop guards stop runaway cascades.",
  ASI09: "Deterministic read-back from the canonical action, approval bound to the digest: the 'approve ₹499, send ₹4,999' switch is refused.",
  ASI10: "Confusable folding (pаytm.com, paypa1.in), policy-tamper protection and a tamper-evident flight recorder.",
};

/** Phone approvals: shows whether the Telegram bot is configured, working and paired, and how to pair it. */
function TelegramCard() {
  const i = useAsync(() => api.integrations(), []);
  const t = i.data?.telegram;
  let state: { tone: string; label: string; body: ReactNode };
  if (i.data?.public) {
    state = { tone: "border-line bg-surface-2 text-muted", label: "off", body: "Phone approvals are off in the public demo." };
  } else if (!t?.enabled) {
    state = {
      tone: "border-line bg-surface-2 text-muted",
      label: "not set up",
      body: (
        <>
          Create a bot with <b>@BotFather</b> on Telegram, put its token in <code className="font-mono text-ink">project/.env</code> as{" "}
          <code className="font-mono text-ink">TELEGRAM_BOT_TOKEN</code>, and restart Kavach. A pairing code then appears here.
        </>
      ),
    };
  } else if (!t.running) {
    state = { tone: "border-harm/40 bg-harm/10 text-harm", label: "error", body: t.last_error ?? "The bot is not running. Check the token." };
  } else if (!t.paired) {
    state = {
      tone: "border-approve/40 bg-approve/10 text-approve",
      label: "waiting to pair",
      body: (
        <>
          Open <b>@{t.bot}</b> in Telegram and send{" "}
          <code className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-base font-semibold text-ink">/start {t.pairing_code}</code>. Only that chat
          will be able to approve.
        </>
      ),
    };
  } else {
    state = {
      tone: "border-safe/40 bg-safe/10 text-safe",
      label: "paired",
      body: (
        <>
          Approval requests go to <b>@{t.bot}</b> with Approve and Deny buttons. Resolving them here or on the phone updates both.
        </>
      ),
    };
  }
  return (
    <section className="card card-pad grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface-2 text-ink">
            <Smartphone className="h-4 w-4" />
          </span>
          <h2 className="font-semibold">Approvals on your phone</h2>
          <span className={`chip ${state.tone}`}>{state.label}</span>
        </div>
        <p className="text-sm text-muted">A Telegram bot sends each approval with the same read-back as the dashboard card.</p>
      </div>
      <p className="text-sm leading-relaxed text-muted">{state.body}</p>
    </section>
  );
}

export default function Integrate() {
  const stats = useAsync(() => api.stats(), []);
  return (
    <div>
      <PageHeader
        title="Put Kavach in front of your agent"
        subtitle="Three ways in, no change to your model or prompts. Kavach sits between the agent and its tools."
      />

      <div className="mb-8 space-y-4">
        <section className="card card-pad grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
          <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface-2 text-ink">
              <Bot className="h-4 w-4" />
            </span>
            <h2 className="font-semibold">OpenAI Agents SDK</h2>
          </div>
          <p className="text-sm text-muted">Wrap your function tools. The agent keeps calling them as usual; each call goes through Kavach first.</p>
          </div>
          <CodeBlock code={AGENTS_SDK} lang="python" />
        </section>
        <section className="card card-pad grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
          <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface-2 text-ink">
              <Cable className="h-4 w-4" />
            </span>
            <h2 className="font-semibold">MCP proxy</h2>
          </div>
          <p className="text-sm text-muted">Point any MCP client at <code className="font-mono text-ink">kavach-mcp</code>. It forwards to your real server through Kavach and pins tool schemas to catch rug-pulls.</p>
          </div>
          <CodeBlock code={MCP} lang="json" title="mcp client config" />
        </section>
        <section className="card card-pad grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
          <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface-2 text-ink">
              <Repeat2 className="h-4 w-4" />
            </span>
            <h2 className="font-semibold">Responses API loop</h2>
          </div>
          <p className="text-sm text-muted">No SDK? Use the guarded function-calling loop directly with the Responses API.</p>
          </div>
          <CodeBlock code={RESPONSES} lang="python" />
        </section>
        <TelegramCard />
      </div>

      <section>
        <h2 className="mb-1 text-lg font-semibold tracking-tight">OWASP Agentic Top 10 coverage</h2>
        <p className="mb-4 text-sm text-muted">Every Kavach finding carries an ASI tag. Counts are blocked actions so far.</p>
        <div className="card divide-y divide-line overflow-hidden">
          {OWASP_IDS.map((id) => (
            <div key={id} className="grid gap-2 px-4 py-3 sm:grid-cols-[260px_1fr_70px] sm:items-center sm:gap-4">
              <div className="flex items-center gap-2">
                <OwaspChip id={id} />
                <span className="font-medium">{OWASP_NAMES[id]}</span>
              </div>
              <p className="text-sm text-muted">{COVERAGE[id]}</p>
              <div className="tabular text-sm font-semibold sm:text-right">
                {stats.data ? num(stats.data.by_owasp?.[id] ?? 0) : "–"}
                <span className="ml-1 text-xs font-normal text-faint sm:hidden">blocked</span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
