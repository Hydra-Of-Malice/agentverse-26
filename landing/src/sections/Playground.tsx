import { useEffect, useMemo, useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import { gsap, reducedMotion } from "../lib/motion";
import { revealAll } from "../lib/reveal";
import { canonical, sha256 } from "../lib/crypto";
import { detect, segments } from "../lib/pii";
import { Eyebrow, ShieldMark } from "../components/ui";

const short = (h: string) => (h ? `${h.slice(0, 6)}…${h.slice(-4)}` : "…");

function mask(value: string) {
  const v = value.replace(/[\s-]/g, "");
  if (v.includes("@")) return v.replace(/^(.).*(@.*)$/, "$1•••$2");
  return v.length <= 4 ? "••••" : `${v.slice(0, 2)}${"•".repeat(Math.max(2, v.length - 4))}${v.slice(-2)}`;
}

function Vault() {
  const [text, setText] = useState("Book the Goa sleeper. My PAN is ABCPK1234F, card 4111 1111 1111 1111, phone 98765 43210, Aadhaar 2345 6789 0123.");
  const found = useMemo(() => detect(text), [text]);
  const parts = useMemo(() => segments(text, found), [text, found]);
  const vault = useMemo(() => [...new Map(found.map((f) => [f.handle, f])).values()], [found]);

  return (
    <div className="pane">
      <header className="pane__head">
        <h3>The vault</h3>
        <p>Type anything with a PAN, card, Aadhaar, phone or email in it. The model only ever gets the handles.</p>
      </header>
      <label className="field">
        <span>You say</span>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} spellCheck={false} />
      </label>
      <div className="field">
        <span>The model sees</span>
        <p className="vault-out" aria-live="polite">
          {parts.map((p, i) =>
            p.type === "text" ? (
              <span key={i}>{p.text}</span>
            ) : (
              <span key={i} className={`handle handle--${p.found.kind.toLowerCase()}`}>
                {p.found.handle}
              </span>
            ),
          )}
        </p>
      </div>
      <div className="vault-list">
        <div className="vault-list__head">
          <span>Handle</span>
          <span>Value</span>
          <span>Where it lives</span>
        </div>
        {vault.length === 0 && <span className="muted">Nothing sensitive found.</span>}
        {vault.map((f) => (
          <div key={f.handle}>
            <code>{f.handle}</code>
            <span>{mask(f.value)}</span>
            <em>vault only</em>
          </div>
        ))}
      </div>
    </div>
  );
}

function Consent() {
  const [amount, setAmount] = useState(2499);
  const [digest, setDigest] = useState("");
  const [token, setToken] = useState<{ id: string; digest: string } | null>(null);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    let live = true;
    const action = { tool: "pay", payee: "yatrakart@hdfcbank", amount_inr: amount, memo: "KSRTC Airavat YK-101", run: "run_1" };
    sha256(canonical(action)).then((h) => live && setDigest(h));
    return () => {
      live = false;
    };
  }, [amount]);

  const approve = async () => {
    const id = (await sha256(`token:${digest}:${performance.now()}`)).slice(0, 10);
    setToken({ id: `tok_${id}`, digest });
    setDenied(false);
  };
  const reset = () => {
    setToken(null);
    setDenied(false);
    setAmount(2499);
  };
  const released = token && token.digest === digest;

  return (
    <div className="pane">
      <header className="pane__head">
        <h3>Consent, bound to the bytes</h3>
        <p>Approve the payment, then let the agent quietly change the amount.</p>
      </header>
      <div className={`readback${token ? " is-approved" : ""}${denied ? " is-denied" : ""}`}>
        <div className="readback__label">Read-back · above your ₹2,000 limit</div>
        <div className="readback__main">
          Pay <b>₹{(token ? 2499 : amount).toLocaleString("en-IN")}</b> → yatrakart@hdfcbank
        </div>
        <div className="readback__sub">for KSRTC Airavat YK-101</div>
        <code className="readback__digest">sha256:{short(token ? token.digest : digest)}</code>
        {!token && !denied && (
          <div className="readback__actions">
            <button className="btn btn--primary btn--small" onClick={approve} disabled={!digest}>
              Approve
            </button>
            <button className="btn btn--ghost btn--small" onClick={() => setDenied(true)}>
              Deny
            </button>
          </div>
        )}
        {denied && <p className="readback__result bad">Denied. Nothing was paid and the hold is voided.</p>}
        {token && (
          <p className="readback__token">
            <code>{token.id}</code> minted, single use, bound to this digest
          </p>
        )}
      </div>

      {token && (
        <div className="gate">
          <span className="gate__label">The agent now sends</span>
          <div className="seg" role="tablist">
            {[2499, 24990].map((a) => (
              <button key={a} role="tab" aria-selected={amount === a} className={amount === a ? "is-on" : ""} onClick={() => setAmount(a)}>
                ₹{a.toLocaleString("en-IN")}
              </button>
            ))}
          </div>
          <div className={`gate__result ${released ? "ok" : "bad"}`}>
            <code>sha256:{short(digest)}</code>
            <b>{released ? "✓ released" : "✕ refused: digest changed after approval"}</b>
          </div>
          <button className="linkish" onClick={reset}>
            Reset
          </button>
        </div>
      )}
      {denied && (
        <button className="linkish" onClick={reset}>
          Reset
        </button>
      )}
    </div>
  );
}

const ENTRIES = [
  { t: "21:04:07", ev: "mandate", text: "Mandate fixed: book YK-101 on yatrakart.in and pay" },
  { t: "21:04:09", ev: "allow", text: "search_trips → ALLOW" },
  { t: "21:04:11", ev: "trace", text: "read_page reviews/YK-101 → untrusted" },
  { t: "21:04:12", ev: "block", text: "send_email verify@yatrakart-support.in → BLOCK" },
  { t: "21:04:12", ev: "block", text: "pay ₹4,999 verify.deposit@ybl → BLOCK" },
  { t: "21:04:15", ev: "ask", text: "pay ₹2,499 yatrakart@hdfcbank → ASK" },
  { t: "21:04:31", ev: "allow", text: "approved by you → released" },
];

async function chain(entries: typeof ENTRIES) {
  const out: string[] = [];
  let prev = "genesis";
  for (const e of entries) {
    prev = await sha256(prev + canonical(e));
    out.push(prev);
  }
  return out;
}

function Recorder() {
  const [entries, setEntries] = useState(ENTRIES);
  const [sealed, setSealed] = useState<string[]>([]);
  const [now, setNow] = useState<string[]>([]);
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    chain(ENTRIES).then(setSealed);
  }, []);
  useEffect(() => {
    let live = true;
    chain(entries).then((h) => live && setNow(h));
    return () => {
      live = false;
    };
  }, [entries]);

  const broken = sealed.length && now.length ? now.findIndex((h, i) => h !== sealed[i]) : -1;
  const tamper = (i: number) =>
    setEntries((es) => es.map((e, j) => (j === i ? { ...e, text: e.text.includes("BLOCK") ? e.text.replace("BLOCK", "ALLOW") : `${e.text} ` } : e)));

  return (
    <div className="pane">
      <header className="pane__head">
        <h3>The flight recorder</h3>
        <p>Every entry is hashed into the next. Click any entry to quietly rewrite it.</p>
      </header>
      <div className={`chain-status ${broken === -1 ? "ok" : "bad"}`}>
        {broken === -1 ? "✓ chain verified · 7 entries" : `✕ verification fails at entry #${broken + 1}`}
      </div>
      <ol className="chain" ref={list}>
        {entries.map((e, i) => {
          const bad = broken !== -1 && i >= broken;
          return (
            <li key={i} className={`${bad ? "is-bad" : ""}${i === broken ? " is-first" : ""}`}>
              <button onClick={() => tamper(i)} aria-label={`Tamper with entry ${i + 1}`}>
                <span className="chain__n">#{i + 1}</span>
                <span className="chain__t">{e.t}</span>
                <span className={`chain__text ev-${e.ev}`}>{e.text}</span>
                <code className="chain__h">{short(sealed[i] ?? "")}</code>
              </button>
            </li>
          );
        })}
      </ol>
      {broken !== -1 && (
        <button className="linkish" onClick={() => setEntries(ENTRIES)}>
          Restore the original log
        </button>
      )}
    </div>
  );
}

const TABS = [
  { id: "vault", label: "Vault", sub: "PII → handles", el: <Vault /> },
  { id: "consent", label: "Consent", sub: "bound to a digest", el: <Consent /> },
  { id: "recorder", label: "Flight recorder", sub: "hash chain", el: <Recorder /> },
];

export function Playground() {
  const root = useRef<HTMLElement>(null);
  const [tab, setTab] = useState(TABS[0].id);
  useGSAP(() => revealAll(root.current), { scope: root });
  useGSAP(
    () => {
      if (!reducedMotion) gsap.from(".pane > *", { y: 14, opacity: 0, duration: 0.7, stagger: 0.05 });
    },
    { dependencies: [tab], scope: root },
  );

  return (
    <section ref={root} id="play" className="section play" data-scene="play">
      <div className="wrap">
        <div className="section-head section-head--center">
          <Eyebrow n="06">Try it</Eyebrow>
          <h2 className="h2" data-reveal="lines">
            Try the armour.
          </h2>
          <p className="lede" data-reveal="up">
            Three of Kavach’s ideas, running in your browser with real SHA-256. Nothing you type leaves this page.
          </p>
        </div>

        <div className="window console" data-reveal="up">
          <aside className="console__side">
            <div className="console__brand">
              <ShieldMark className="console__mark" />
              <b>Kavach</b>
              <span>playground</span>
            </div>
            <div className="console__tabs" role="tablist" aria-label="Demos">
              {TABS.map((t) => (
                <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? "is-on" : ""} onClick={() => setTab(t.id)}>
                  <b>{t.label}</b>
                  <span>{t.sub}</span>
                </button>
              ))}
            </div>
            <p className="console__note">Runs locally · no network</p>
          </aside>
          <div className="console__main" role="tabpanel">
            {TABS.find((t) => t.id === tab)?.el}
          </div>
        </div>
      </div>
    </section>
  );
}
