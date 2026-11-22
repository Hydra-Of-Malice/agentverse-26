import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  ArrowUpRight,
  BarChart3,
  BellRing,
  FileCode2,
  FlaskConical,
  FlaskRound,
  Github,
  KeyRound,
  LayoutGrid,
  ListTree,
  LockKeyhole,
  Menu,
  Moon,
  Pause,
  Play,
  Plug,
  ScrollText,
  Sun,
  UnlockKeyhole,
  X,
  type LucideIcon,
} from "lucide-react";
import { ShieldMark, Wordmark } from "./Logo";
import { useApp } from "../store";
import { useTheme } from "../lib/theme";
import { useDialogFocus } from "../lib/hooks";
import { cx } from "../lib/format";
import { DEMO_SCENARIO, REPO_URL, SITE_URL } from "../lib/links";
import { ApprovalDock } from "./ApprovalDock";
import { Toasts } from "./Toasts";
import { ErrorBoundary } from "./ErrorBoundary";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  badge?: boolean;
}

const NAV: { group: string | null; items: NavItem[] }[] = [
  { group: null, items: [{ to: "/", label: "Overview", icon: LayoutGrid, end: true }] },
  {
    group: "Agent",
    items: [
      { to: "/lab", label: "Attack Lab", icon: FlaskConical },
      { to: "/playground", label: "Playground", icon: FlaskRound },
      { to: "/runs", label: "Runs", icon: ListTree },
      { to: "/approvals", label: "Approvals", icon: BellRing, badge: true },
    ],
  },
  {
    group: "Protection",
    items: [
      { to: "/audit", label: "Flight recorder", icon: ScrollText },
      { to: "/vault", label: "Vault", icon: KeyRound },
      { to: "/policy", label: "Policy", icon: FileCode2 },
    ],
  },
  {
    group: "Insights",
    items: [
      { to: "/evals", label: "Evals", icon: BarChart3 },
      { to: "/integrate", label: "Integrate", icon: Plug },
    ],
  },
];

const TITLES: [string, string][] = [
  ["/lab", "Attack Lab"],
  ["/playground", "Playground"],
  ["/runs", "Runs"],
  ["/approvals", "Approvals"],
  ["/audit", "Flight recorder"],
  ["/vault", "Vault"],
  ["/policy", "Policy"],
  ["/evals", "Evals"],
  ["/integrate", "Integrate"],
];

function pageTitle(path: string): string {
  return TITLES.find(([p]) => path === p || path.startsWith(`${p}/`))?.[1] ?? (path === "/" ? "Overview" : "Not found");
}

function StatusDot({ tone }: { tone: "live" | "warn" | "down" }) {
  return (
    <span className="relative flex h-2 w-2 shrink-0">
      {tone === "live" && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-saffron opacity-50" />}
      <span className={cx("relative inline-flex h-2 w-2 rounded-full", tone === "live" ? "bg-saffron" : tone === "warn" ? "bg-faint" : "bg-harm")} />
    </span>
  );
}

function useConnection() {
  const { mode, reason, health, backendUp, stream, polling } = useApp();
  if (mode === "mock")
    return { tone: "warn" as const, label: reason === "auto" ? "Server offline" : "Simulated data", detail: "Running on in-browser mock data" };
  if (!backendUp) return { tone: "down" as const, label: "Server unreachable", detail: "GET /api/health is failing" };
  if (stream !== "open")
    return {
      tone: "warn" as const,
      label: stream === "connecting" ? "Connecting…" : "Reconnecting…",
      // The first attempt is not an outage: only say "down" once a connection was lost or refused.
      detail: stream === "connecting" ? "Opening the live event stream" : polling ? "Live stream down · refreshing every few seconds" : "Live event stream",
    };
  return { tone: "live" as const, label: "Connected", detail: `Kavach v${health?.version ?? "0.1"}${health?.public ? " · public demo" : ""}` };
}

function AgentCard() {
  const { health } = useApp();
  const model = health?.llm?.enabled ? health.llm.agent_model ?? health.llm.model : null;
  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-line bg-surface px-2.5 py-2">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-surface-2 font-mono text-[11px] font-semibold text-muted">TD</span>
      <div className="min-w-0 flex-1 leading-tight">
        <div className="truncate text-[13px] font-medium">TravelDost</div>
        <div className="truncate text-[11.5px] text-faint">{model ? `${model} · guarded` : "Booking agent · guarded"}</div>
      </div>
      <ShieldMark className="h-4 w-4 shrink-0 opacity-90" />
    </div>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { pending } = useApp();
  const conn = useConnection();
  return (
    <div className="flex h-full flex-col border-r border-line bg-bg">
      <div className="flex h-14 shrink-0 items-center px-4">
        <Link to="/" onClick={onNavigate} aria-label="Kavach overview">
          <Wordmark />
        </Link>
      </div>
      <div className="px-3 pb-2 pt-1">
        <AgentCard />
      </div>
      <nav className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-3 py-3" aria-label="Main">
        {NAV.map((g) => (
          <div key={g.group ?? "top"}>
            {g.group && <div className="px-2.5 pb-1.5 text-[11.5px] font-medium text-faint">{g.group}</div>}
            <div className="space-y-px">
              {g.items.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cx(
                      "group relative flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13.5px] transition-colors",
                      isActive ? "bg-surface-2 font-medium text-ink" : "text-muted hover:bg-surface-2/60 hover:text-ink",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && <span className="absolute -left-3 top-1.5 h-5 w-[2px] rounded-r bg-saffron" />}
                      <n.icon className={cx("h-4 w-4 shrink-0", isActive ? "text-ink" : "text-faint group-hover:text-muted")} strokeWidth={1.75} />
                      <span className="flex-1 truncate">{n.label}</span>
                      {n.badge && pending.length > 0 && (
                        <span className="tabular min-w-[20px] rounded-full bg-saffron px-1.5 py-px text-center text-[11px] font-semibold text-[#0b0b0d]">{pending.length}</span>
                      )}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="shrink-0 space-y-3 border-t border-line p-3">
        <div className="flex items-center gap-2.5 px-1.5" title={conn.detail}>
          <StatusDot tone={conn.tone} />
          <div className="min-w-0 leading-tight">
            <div className="text-[12.5px] font-medium">{conn.label}</div>
            <div className="truncate text-[11.5px] text-faint">{conn.detail}</div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <a href={SITE_URL} target="_blank" rel="noreferrer" className="btn-ghost h-8 justify-start gap-1.5 px-2 text-[12.5px] text-muted">
            <ArrowUpRight className="h-3.5 w-3.5" /> Website
          </a>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="btn-ghost h-8 justify-start gap-1.5 px-2 text-[12.5px] text-muted">
            <Github className="h-3.5 w-3.5" /> GitHub
          </a>
        </div>
      </div>
    </div>
  );
}

function ApprovalsButton() {
  const { pending, openDock } = useApp();
  const n = pending.length;
  if (!n) return null;
  return (
    <button
      type="button"
      onClick={() => openDock(pending[0].id)}
      className="animate-ring-pulse inline-flex h-8 items-center gap-1.5 rounded-lg border border-saffron/50 bg-saffron/10 px-2.5 text-[12.5px] font-medium text-saffron"
      title={`${n} approval${n > 1 ? "s" : ""} waiting`}
    >
      <BellRing className="h-3.5 w-3.5" />
      <span className="tabular">{n}</span>
      <span className="hidden md:inline">waiting for you</span>
    </button>
  );
}

/**
 * Operator unlock for the public demo: a token typed here rides on every request of this tab and turns on the
 * kill switch, policy edits and the live model. Hidden unless the server has a token configured.
 */
function OperatorControl() {
  const { health, locked, unlock, lock } = useApp();
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLFormElement>(null);
  useDialogFocus(panel, open, () => setOpen(false));
  if (!health?.public) return null;
  if (!locked) {
    return (
      <button
        type="button"
        onClick={() => void lock()}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-saffron/50 bg-saffron/10 px-2.5 text-[12.5px] font-medium text-saffron hover:bg-saffron/20"
        title="Operator session: click to lock this tab again"
        aria-label="Lock operator session"
      >
        <UnlockKeyhole className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Operator</span>
      </button>
    );
  }
  if (!health.unlockable) return null;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!token.trim() || busy) return;
    setBusy(true);
    const ok = await unlock(token);
    setBusy(false);
    if (ok) {
      setToken("");
      setOpen(false);
    }
  };
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-2.5 text-[12.5px] font-medium text-muted hover:bg-surface-2 hover:text-ink"
        title="Unlock the kill switch, policy edits and the live model with the operator token"
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <LockKeyhole className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Operator</span>
      </button>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-24" role="dialog" aria-modal="true" aria-label="Unlock the operator session">
          <div className="absolute inset-0 animate-fade-in bg-black/50 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <form ref={panel} onSubmit={(e) => void submit(e)} className="card card-pad relative w-full max-w-sm space-y-3 shadow-lift">
            <div className="flex items-center gap-2">
              <LockKeyhole className="h-4 w-4 text-saffron" />
              <h2 className="font-semibold">Operator session</h2>
            </div>
            <p className="text-sm text-muted">
              Visitors get the scripted agent and a read-only policy. The operator token (<code className="font-mono text-ink">KAVACH_OPERATOR_TOKEN</code> on
              the server) unlocks the kill switch, policy edits and the live model for this tab only.
            </p>
            <label className="block space-y-1">
              <span className="label">Operator token</span>
              <input
                type="password"
                autoComplete="off"
                autoFocus
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="input w-full font-mono"
                placeholder="paste the token"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost h-9 px-3 text-[13px]" onClick={() => setOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn-primary h-9 px-4 text-[13px]" disabled={!token.trim() || busy}>
                {busy ? "Checking…" : "Unlock"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}

/** The kill switch. Hidden from public-demo visitors (state still shown), where the server answers 403. */
function PauseSwitch() {
  const { guard, setGuard, locked } = useApp();
  const paused = !!guard?.paused;
  if (locked) {
    return paused ? (
      <span className="chip border-block/40 bg-block/10 text-block">
        <Pause className="h-3.5 w-3.5" /> Paused
      </span>
    ) : null;
  }
  if (!guard) return null;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={paused}
      aria-label={paused ? "Resume agents" : "Pause all agents"}
      title={paused ? "Resume: side effects run again" : "Kill switch: block every side effect until resumed"}
      onClick={() => void setGuard(!paused, paused ? "" : "paused from the dashboard")}
      className={cx(
        "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-medium transition-colors",
        paused ? "border-block bg-block text-bg" : "border-line text-muted hover:bg-surface-2 hover:text-ink",
      )}
    >
      {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
      <span className="hidden sm:inline">{paused ? "Resume agents" : "Pause agents"}</span>
    </button>
  );
}

function PauseBanner() {
  const { guard } = useApp();
  if (!guard?.paused) return null;
  return (
    <div role="status" className="border-b border-block/40 bg-block/10 px-4 py-2 text-center text-[12.5px] font-medium text-block">
      All agents are paused{guard.reason ? ` (${guard.reason})` : ""}. Reads still run; every payment, email, booking or message is blocked until you resume.
    </div>
  );
}

function ThemeToggle() {
  const [theme, toggle] = useTheme();
  return (
    <button type="button" onClick={toggle} className="btn-ghost h-8 w-8 p-0 text-muted" aria-label="Toggle light and dark" title="Toggle light / dark">
      {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

function MockBanner() {
  const { mode, reason, liveAvailable } = useApp();
  if (mode !== "mock") return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-line bg-surface-2/70 px-4 py-2 text-center text-[12.5px] text-muted">
      <span>
        {reason === "auto" ? "The Kavach server can't be reached, so this is simulated data running in your browser." : "Showing simulated data (mock mode)."}
      </span>
      {liveAvailable && (
        <a href="?mock=0" className="font-medium text-saffron hover:underline">
          Server is back · switch to live
        </a>
      )}
    </div>
  );
}

/** Live mode only: say so when the event stream has been down for a few seconds (pages keep refreshing). */
function StreamBanner() {
  const { mode, backendUp, polling, stream } = useApp();
  const down = mode === "live" && (polling || !backendUp);
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!down) {
      setShow(false);
      return;
    }
    const t = setTimeout(() => setShow(true), 4000); // don't flash on a quick reconnect
    return () => clearTimeout(t);
  }, [down]);
  return (
    <div role="status" aria-live="polite">
      {show && (
        <div className="border-b border-line bg-surface-2/70 px-4 py-2 text-center text-[12.5px] text-muted">
          {backendUp
            ? `${stream === "open" ? "Live updates may be delayed." : "Live updates are reconnecting."} This page and pending approvals refresh every few seconds.`
            : "The Kavach server isn't answering right now. Showing the last data loaded; retrying automatically."}
        </div>
      )}
    </div>
  );
}

/** Below the boot spinner after a few seconds: the hosted API sleeps when idle and takes up to a minute to wake. */
function BootHint() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 7000);
    return () => clearTimeout(t);
  }, []);
  if (!slow) return null;
  return <p className="mt-3 max-w-xs text-center text-[12.5px] text-faint">Waking the demo server. It sleeps when nobody is using it, so this first load can take up to a minute.</p>;
}

export function Layout() {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  useDialogFocus(menu, open, () => setOpen(false));
  const loc = useLocation();
  const { ready } = useApp();
  const title = pageTitle(loc.pathname);

  useEffect(() => setOpen(false), [loc.pathname]);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [loc.pathname]);
  useEffect(() => {
    document.title = `${title} · Kavach`;
  }, [title]);

  return (
    <div className="min-h-screen bg-bg">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[256px] lg:block">
        <Sidebar />
      </aside>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 animate-fade-in bg-black/60 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <div ref={menu} className="absolute inset-y-0 left-0 w-[280px] max-w-[85vw] animate-drawer-left shadow-lift">
            <Sidebar onNavigate={() => setOpen(false)} />
            <button className="absolute right-3 top-3.5 rounded-md p-1.5 text-muted hover:bg-surface-2 hover:text-ink" onClick={() => setOpen(false)} aria-label="Close menu">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div className="lg:pl-[256px]">
        <header className="sticky top-0 z-20 border-b border-line bg-bg/80 backdrop-blur-md">
          <div className="flex h-14 items-center gap-2 px-3 sm:px-6">
            <button className="btn-ghost -ml-1 h-8 w-8 p-0 text-muted lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open} aria-haspopup="dialog">
              <Menu className="h-[18px] w-[18px]" />
            </button>
            <Link to="/" className="lg:hidden" aria-label="Kavach overview">
              <ShieldMark className="h-6 w-6" />
            </Link>
            <nav className="flex min-w-0 items-center gap-2 text-[13.5px]" aria-label="Breadcrumb">
              <span className="hidden text-faint sm:inline">Kavach</span>
              <span className="hidden text-line sm:inline">/</span>
              <span className="truncate font-medium">{title}</span>
            </nav>
            <div className="flex-1" />
            <ApprovalsButton />
            {loc.pathname !== "/" && !loc.pathname.startsWith("/lab") && (
              <Link to={`/lab?run=${DEMO_SCENARIO}`} className="btn-primary h-8 gap-1.5 px-3 text-[12.5px]">
                <Play className="h-3.5 w-3.5 fill-current" />
                <span className="hidden sm:inline">Run the demo</span>
                <span className="sm:hidden">Demo</span>
              </Link>
            )}
            <PauseSwitch />
            <OperatorControl />
            <ThemeToggle />
          </div>
        </header>
        <PauseBanner />
        <MockBanner />
        <StreamBanner />
        <main className="mx-auto max-w-[1360px] px-4 pb-24 pt-6 sm:px-6 sm:pt-8 lg:px-8">
          {ready ? (
            <ErrorBoundary resetKey={loc.pathname}>
              <Outlet />
            </ErrorBoundary>
          ) : (
            <div className="flex h-[60vh] flex-col items-center justify-center text-sm text-muted">
              <div className="flex items-center gap-2.5">
                <span className="h-2 w-2 animate-ping rounded-full bg-saffron" />
                Connecting to Kavach…
              </div>
              <BootHint />
            </div>
          )}
        </main>
      </div>
      <ApprovalDock />
      <Toasts />
    </div>
  );
}
