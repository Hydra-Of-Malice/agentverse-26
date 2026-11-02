import { useRef, useState, type ReactNode } from "react";
import { useGSAP } from "@gsap/react";
import { LINKS } from "../config";
import { gsap, reducedMotion } from "../lib/motion";
import { revealAll } from "../lib/reveal";
import { Arrow, Eyebrow, GitHub, Swap } from "../components/ui";

const TABS = [
  {
    id: "sdk",
    label: "Agents SDK",
    lang: "python",
    code: `from agents import Agent, Runner
from kavach import Kavach
from kavach.integrations.agents_sdk import guard_tools

kavach = Kavach.from_file("policy.yaml")
kavach.add_secret("PAN", "ABCPK1234F")  # the model only ever sees ⟦PAN_1⟧
session = kavach.start_run("run_1", "Book YK-101 on yatrakart.in and pay")

agent = Agent(name="TravelDost", tools=guard_tools([search_trips, book_trip, pay, send_email], session))
await Runner.run(agent, session.task_for_model)`,
  },
  {
    id: "mcp",
    label: "MCP",
    lang: "json",
    code: `{
  "command": "kavach-mcp",
  "args": ["--policy", "policy.yaml", "--task", "Book my Goa bus",
           "--", "python", "my_mcp_server.py"]
}`,
  },
  {
    id: "responses",
    label: "Responses API",
    lang: "python",
    code: `from kavach.integrations.responses_loop import Tool, run_guarded
from kavach.llm import agent_model, make_client  # OpenAI, or Azure OpenAI

tools = {"pay": Tool(pay_fn, "Pay a merchant by UPI.", {"type": "object", "properties": {...}})}
answer = await run_guarded(make_client(), agent_model(), session, tools)`,
  },
];

const PY = /(#.*$)|("(?:[^"\\]|\\.)*")|\b(from|import|await|async|def|return|as)\b|\b([A-Za-z_]\w*)(?=\()|(⟦\w+⟧)/gm;
const JS = /("(?:[^"\\]|\\.)*")(\s*:)?/g;

/** Small enough to read: comments, strings, keywords and calls. */
function highlight(code: string, lang: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = lang === "json" ? JS : PY;
  let last = 0;
  for (const m of code.matchAll(re)) {
    const i = m.index ?? 0;
    if (i > last) out.push(code.slice(last, i));
    let cls = "tk-fn";
    if (lang === "json") cls = m[2] ? "tk-key" : "tk-str";
    else if (m[1]) cls = "tk-com";
    else if (m[2]) cls = "tk-str";
    else if (m[3]) cls = "tk-kw";
    else if (m[5]) cls = "tk-handle";
    out.push(
      <span key={i} className={cls}>
        {m[0]}
      </span>,
    );
    last = i + m[0].length;
  }
  out.push(code.slice(last));
  return out;
}

export function Integrate() {
  const root = useRef<HTMLElement>(null);
  const [tab, setTab] = useState(TABS[0].id);
  const [copied, setCopied] = useState(false);
  const active = TABS.find((t) => t.id === tab) ?? TABS[0];

  useGSAP(() => revealAll(root.current), { scope: root });
  useGSAP(
    () => {
      if (!reducedMotion) gsap.from(".code__body .line", { opacity: 0, x: -6, duration: 0.5, stagger: 0.025, ease: "power2.out" });
    },
    { dependencies: [tab], scope: root },
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(active.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard can be blocked; the code is selectable anyway */
    }
  };

  return (
    <section ref={root} id="build" className="section build" data-scene="build">
      <div className="wrap build__grid">
        <div className="build__copy">
          <Eyebrow n="08">Developers</Eyebrow>
          <h2 className="h2" data-reveal="lines">
            One line to arm any agent.
          </h2>
          <ul className="build__list" data-reveal="stagger">
            <li>
              <b>Agents SDK</b>
              <span>guard_tools() wraps any FunctionTool</span>
            </li>
            <li>
              <b>Responses API</b>
              <span>a guarded function-calling loop, plus the structured-output judge</span>
            </li>
            <li>
              <b>MCP</b>
              <span>kavach-mcp puts a stdio proxy in front of any server, for any client</span>
            </li>
            <li>
              <b>No key?</b>
              <span>Everything still runs. No safety decision depends on a model.</span>
            </li>
          </ul>
          <div className="build__ctas" data-reveal="up">
            <a className="btn btn--ghost" href={LINKS.integrate} target="_blank" rel="noreferrer">
              <Swap>Integration guide</Swap>
              <Arrow className="btn__arrow" />
            </a>
            <a className="link" href={LINKS.repo} target="_blank" rel="noreferrer">
              <GitHub className="btn__icon" /> Source on GitHub
            </a>
          </div>
        </div>

        <div className="window code" data-reveal="up">
          <div className="code__bar">
            <div className="code__tabs" role="tablist">
              {TABS.map((t) => (
                <button key={t.id} role="tab" aria-selected={t.id === tab} className={t.id === tab ? "is-on" : ""} onClick={() => setTab(t.id)}>
                  {t.label}
                </button>
              ))}
            </div>
            <button className="code__copy" onClick={copy}>
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="code__body" key={tab}>
            <code>
              {active.code.split("\n").map((line, i) => (
                <span className="line" key={i}>
                  <span className="ln">{i + 1}</span>
                  {highlight(line, active.lang)}
                  {"\n"}
                </span>
              ))}
            </code>
          </pre>
          <div className="code__foot">
            <span>{active.lang === "json" ? "mcp.json" : "agent.py"}</span>
            <span>kavach 0.1 · MIT licence</span>
          </div>
        </div>
      </div>
    </section>
  );
}
