import { useEffect, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  BarChart3,
  BellRing,
  Cpu,
  FileCode2,
  FlaskConical,
  KeyRound,
  ListTree,
  Menu,
  Moon,
  Plug,
  ScrollText,
  Sun,
  X,
} from "lucide-react";
import { ShieldMark, Wordmark } from "./Logo";
import { useApp } from "../store";
import { useTheme } from "../lib/theme";
import { cx } from "../lib/format";
import { ApprovalDock } from "./ApprovalDock";
import { Toasts } from "./Toasts";
import { ErrorBoundary } from "./ErrorBoundary";

const NAV = [
  { to: "/", label: "Attack Lab", icon: FlaskConical, end: true },
  { to: "/approvals", label: "Approvals", icon: BellRing, badge: true },
  { to: "/runs", label: "Runs", icon: ListTree },
  { to: "/audit", label: "Flight recorder", icon: ScrollText },
  { to: "/evals", label: "Evals", icon: BarChart3 },
  { to: "/policy", label: "Policy", icon: FileCode2 },
  { to: "/vault", label: "Vault", icon: KeyRound },
  { to: "/integrate", label: "Integrate", icon: Plug },
];

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { pending, mode } = useApp();
  return (
    <div className="jaali flex h-full flex-col bg-navy text-slate-300">
      <div className="px-5 pb-5 pt-5">
        <Wordmark />
      </div>
      <nav className="flex-1 space-y-0.5 px-3" aria-label="Main">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cx(
                "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                isActive ? "bg-white/10 text-white" : "text-slate-400 hover:bg-white/5 hover:text-slate-100",
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r bg-saffron" />}
                <n.icon className={cx("h-[18px] w-[18px]", isActive ? "text-saffron" : "text-slate-500 group-hover:text-slate-300")} />
                <span className="flex-1">{n.label}</span>
                {n.badge && pending.length > 0 && (
                  <span className="animate-ring-pulse rounded-full bg-saffron px-1.5 py-0.5 text-[11px] font-bold leading-none text-navy">{pending.length}</span>
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="space-y-2 px-5 pb-5 pt-4 text-[11px] leading-relaxed text-slate-500">
        <div className="h-px bg-gradient-to-r from-saffron/40 via-white/10 to-transparent" />
        <p>Every tool call your agent makes passes through Kavach first: read-back, egress gate, spend quarantine, flight recorder.</p>
        {mode === "mock" && <p className="text-saffron/80">Showing simulated data.</p>}
      </div>
    </div>
  );
}

function BackendPill() {
  const { mode, reason, health, backendUp, stream, liveAvailable } = useApp();
  let dot = "bg-allow";
  let text: ReactNode = `Live${health?.version ? ` · v${health.version}` : ""}`;
  let title = "Connected to the Kavach server";
  if (mode === "mock") {
    dot = "bg-saffron";
    text = reason === "auto" ? "Backend offline · mock data" : "Mock data";
    title = reason === "auto" ? "GET /api/health failed, so the dashboard is running on simulated data." : "Mock mode (?mock=1 or VITE_MOCK=1).";
  } else if (!backendUp) {
    dot = "bg-block";
    text = "Backend unreachable";
    title = "GET /api/health is failing";
  } else if (stream !== "open") {
    dot = "bg-saffron animate-pulse";
    text = stream === "connecting" ? "Connecting…" : "Reconnecting…";
    title = "Event stream (SSE) is reconnecting";
  }
  return (
    <div className="flex items-center gap-2">
      <span className="chip border-line bg-surface px-2 py-1 text-xs text-ink" title={title}>
        <span className={cx("h-2 w-2 rounded-full", dot)} />
        <span className="hidden sm:inline">{text}</span>
        <span className="sm:hidden">{mode === "mock" ? "Mock" : backendUp ? "Live" : "Down"}</span>
      </span>
      {mode === "mock" && liveAvailable && (
        <a href="/?mock=0" className="chip border-allow/40 bg-allow/10 px-2 py-1 text-xs text-allow hover:bg-allow/20">
          Backend is up · switch to live
        </a>
      )}
    </div>
  );
}

function LlmPill() {
  const { health } = useApp();
  const on = !!health?.llm?.enabled;
  return (
    <span
      className={cx("chip hidden px-2 py-1 text-xs sm:inline-flex", on ? "border-brand/30 bg-brand-soft text-brand" : "border-line bg-surface text-muted")}
      title={
        on
          ? `Model judge ${health?.llm?.model ?? ""} and live agent ${health?.llm?.agent_model ?? ""} via ${health?.llm?.provider === "azure" ? "Azure OpenAI" : "OpenAI"}`
          : health?.llm?.last_error ?? "No OpenAI key: deterministic offline mode"
      }
    >
      <Cpu className="h-3.5 w-3.5" />
      LLM: {on ? `on${health?.llm?.model ? ` · ${health.llm.model}` : ""}${health?.llm?.provider === "azure" ? " (Azure)" : ""}` : "off"}
    </span>
  );
}

function ApprovalsBadge() {
  const { pending, openDock } = useApp();
  const n = pending.length;
  return (
    <button
      type="button"
      onClick={() => (n ? openDock(pending[0].id) : undefined)}
      className={cx(
        "relative inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors",
        n ? "animate-ring-pulse border-approve/50 bg-approve/15 text-approve" : "border-line bg-surface text-muted",
      )}
      title={n ? `${n} approval${n > 1 ? "s" : ""} waiting` : "No approvals waiting"}
      aria-label={`${n} pending approvals`}
    >
      <BellRing className="h-3.5 w-3.5" />
      <span className="tabular">{n}</span>
      <span className="hidden md:inline">{n === 1 ? "approval waiting" : "approvals waiting"}</span>
    </button>
  );
}

function ThemeToggle() {
  const [theme, toggle] = useTheme();
  return (
    <button type="button" onClick={toggle} className="rounded-lg border border-line bg-surface p-1.5 text-muted hover:text-ink" aria-label="Toggle dark mode" title="Toggle light / dark">
      {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}

export function Layout() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const { ready } = useApp();

  useEffect(() => setOpen(false), [loc.pathname]);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [loc.pathname]);

  return (
    <div className="min-h-screen">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] lg:block">
        <Sidebar />
      </aside>

      {/* mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/50 animate-fade-in" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[264px] animate-drawer-left shadow-lift">
            <Sidebar onNavigate={() => setOpen(false)} />
            <button className="absolute right-3 top-5 rounded-md p-1 text-slate-400 hover:text-white" onClick={() => setOpen(false)} aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      <div className="lg:pl-[248px]">
        <header className="sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur supports-[backdrop-filter]:bg-bg/70">
          <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-2 px-3 sm:gap-3 sm:px-6">
            <button className="-ml-1 rounded-md p-1.5 text-muted hover:text-ink lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </button>
            <NavLink to="/" className="flex items-center gap-1.5 lg:hidden" aria-label="Kavach home">
              <ShieldMark className="h-7 w-7" />
              <span className="text-[17px] font-bold tracking-tight">Kavach</span>
            </NavLink>
            <div className="flex-1" />
            <BackendPill />
            <LlmPill />
            <ApprovalsBadge />
            <ThemeToggle />
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] px-4 pb-24 pt-5 sm:px-6 sm:pt-7">
          {ready ? (
            <ErrorBoundary resetKey={loc.pathname}>
              <Outlet />
            </ErrorBoundary>
          ) : (
            <div className="flex h-[60vh] items-center justify-center text-sm text-muted">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 animate-ping rounded-full bg-saffron" />
                Connecting to Kavach…
              </div>
            </div>
          )}
        </main>
      </div>
      <ApprovalDock />
      <Toasts />
    </div>
  );
}
