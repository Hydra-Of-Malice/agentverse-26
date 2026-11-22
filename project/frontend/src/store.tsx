import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { api, initApi, probeLive, subscribe, type ApiMode, type ModeReason, type StreamStatus } from "./api";
import type { Approval, GuardState, Health, KavachEvent } from "./types";

// ---------------------------------------------------------------- event store (deduped by run_id + seq)

const EMPTY: KavachEvent[] = [];

class EventStore {
  private byRun = new Map<string, KavachEvent[]>();
  private keys = new Set<string>();
  private subs = new Set<() => void>();

  add(e: KavachEvent, notify = true): boolean {
    const k = `${e.run_id}:${e.seq}`;
    if (this.keys.has(k)) return false;
    this.keys.add(k);
    const prev = this.byRun.get(e.run_id) ?? EMPTY;
    const next = prev.length && prev[prev.length - 1].seq > e.seq ? [...prev, e].sort((a, b) => a.seq - b.seq) : [...prev, e];
    this.byRun.set(e.run_id, next);
    if (notify) this.emit();
    return true;
  }
  addMany(es: KavachEvent[]) {
    let changed = false;
    for (const e of es) changed = this.add(e, false) || changed;
    if (changed) this.emit();
  }
  get(runId: string | null | undefined): KavachEvent[] {
    return (runId && this.byRun.get(runId)) || EMPTY;
  }
  subscribe = (fn: () => void) => {
    this.subs.add(fn);
    return () => {
      this.subs.delete(fn);
    };
  };
  private emit() {
    for (const s of this.subs) s();
  }
}

export const eventStore = new EventStore();

export function useRunEvents(runId: string | null | undefined): KavachEvent[] {
  return useSyncExternalStore(
    eventStore.subscribe,
    () => eventStore.get(runId),
    () => EMPTY,
  );
}

// ---------------------------------------------------------------- app context

export interface Toast {
  id: number;
  tone: "safe" | "danger" | "warn" | "info";
  title: string;
  body?: string;
}

interface Ctx {
  ready: boolean;
  mode: ApiMode;
  reason: ModeReason;
  health: Health | null;
  backendUp: boolean;
  liveAvailable: boolean;
  stream: StreamStatus;
  /** Increments on every successful (re)connect of the event stream; use it to re-sync. */
  streamEpoch: number;
  /**
   * Increments whenever pages should re-fetch what they show because stream events may have been
   * missed: on every stream (re)open, when the tab becomes visible again, and every RECOVERY_POLL_MS
   * while the live stream is down or using a buffered proxy. Use `useResync` rather than reading it directly.
   */
  syncTick: number;
  /** True while pages need polling because the live stream is down or may be buffered. */
  polling: boolean;
  /** When pending approvals were last fetched successfully (ms epoch), or null. */
  lastSyncAt: number | null;
  pending: Approval[];
  dock: { open: boolean; id: string | null };
  openDock: (id?: string | null) => void;
  closeDock: () => void;
  resolve: (a: Approval, approve: boolean, via?: "web" | "voice") => Promise<Approval | null>;
  refreshApprovals: () => Promise<void>;
  /** The kill switch: null until known. */
  guard: GuardState | null;
  setGuard: (paused: boolean, reason?: string) => Promise<void>;
  /** Public demo and this tab has not presented the operator token: no kill switch, policy edits or live model. */
  locked: boolean;
  unlock: (token: string) => Promise<boolean>;
  lock: () => Promise<void>;
  onEvent: (fn: (e: KavachEvent) => void) => () => void;
  toasts: Toast[];
  toast: (t: Omit<Toast, "id">) => void;
  dismissToast: (id: number) => void;
}

const AppCtx = createContext<Ctx | null>(null);

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp outside provider");
  return c;
}

/**
 * Re-run `fn` (typically a `useAsync` reload) whenever the app asks pages to re-sync: after a stream
 * reconnect, on returning to the tab, and on the bounded recovery poll while the stream is down.
 * Never runs on mount, the page's own initial load covers that.
 */
export function useResync(fn: () => void) {
  const { syncTick } = useApp();
  const ref = useRef(fn);
  ref.current = fn;
  const seen = useRef(syncTick);
  useEffect(() => {
    if (seen.current === syncTick) return;
    seen.current = syncTick;
    ref.current();
  }, [syncTick]);
}

/** Run a callback for every new event from the stream (stable across renders). */
export function useKavachEvent(fn: (e: KavachEvent) => void) {
  const { onEvent } = useApp();
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => onEvent((e) => ref.current(e)), [onEvent]);
}

/** How often visible pages re-fetch while the live event stream is down (bounded, visible tab only). */
export const RECOVERY_POLL_MS = 6_000;

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<ApiMode>("live");
  const [reason, setReason] = useState<ModeReason>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [backendUp, setBackendUp] = useState(true);
  const [liveAvailable, setLiveAvailable] = useState(false);
  const [stream, setStream] = useState<StreamStatus>("connecting");
  const [bufferedStream, setBufferedStream] = useState(false);
  const [streamEpoch, setStreamEpoch] = useState(0);
  const [syncTick, setSyncTick] = useState(0);
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const [pending, setPending] = useState<Approval[]>([]);
  const [dock, setDock] = useState<{ open: boolean; id: string | null }>({ open: false, id: null });
  const [guard, setGuardState] = useState<GuardState | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const listeners = useRef(new Set<(e: KavachEvent) => void>());
  const toastSeq = useRef(0);

  const toast = useCallback((t: Omit<Toast, "id">) => {
    const id = ++toastSeq.current;
    setToasts((xs) => [...xs.slice(-3), { ...t, id }]);
    setTimeout(() => setToasts((xs) => xs.filter((x) => x.id !== id)), 5200);
  }, []);
  const dismissToast = useCallback((id: number) => setToasts((xs) => xs.filter((x) => x.id !== id)), []);

  const refreshApprovals = useCallback(async () => {
    try {
      const list = await api.approvals("pending");
      setPending(list.filter((a) => a.status === "pending"));
      setLastSyncAt(Date.now());
    } catch {
      /* keep what we have */
    }
  }, []);

  // boot
  useEffect(() => {
    let cancelled = false;
    void initApi().then((r) => {
      if (cancelled) return;
      setMode(r.mode);
      setReason(r.reason);
      setHealth(r.health);
      setBackendUp(r.mode === "live");
      setReady(true);
      void api.guard().then((g) => !cancelled && setGuardState(g)).catch(() => {});
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // stream
  useEffect(() => {
    if (!ready) return;
    setBufferedStream(false);
    void refreshApprovals();
    const unsub = subscribe(
      (e) => {
        eventStore.add(e);
        if (e.type === "approval_requested") {
          const a: Approval | undefined = e.data?.approval;
          if (a && a.status === "pending") {
            setPending((xs) => (xs.some((x) => x.id === a.id) ? xs : [...xs, a]));
            setDock({ open: true, id: a.id });
          }
        } else if (e.type === "approval_resolved") {
          const a: Approval | undefined = e.data?.approval;
          if (a) setPending((xs) => xs.filter((x) => x.id !== a.id));
        } else if (e.type === "guard_changed") {
          const paused = !!e.data?.paused;
          setGuardState({ paused, since: paused ? e.ts : null, reason: e.data?.reason ?? null });
          toast(
            paused
              ? { tone: "danger", title: "All agents paused", body: e.data?.reason ? String(e.data.reason) : "Every payment, email, booking or message is blocked until resumed." }
              : { tone: "safe", title: "Agents resumed", body: "Side effects run again, through Kavach as before." },
          );
        }
        for (const l of listeners.current) {
          try {
            l(e);
          } catch (err) {
            console.error(err);
          }
        }
      },
      (s) => {
        setStream(s);
        if (s === "open") {
          setStreamEpoch((n) => n + 1);
          setSyncTick((n) => n + 1);
          void refreshApprovals();
        }
      },
      () => setBufferedStream(true),
    );
    return unsub;
  }, [ready, refreshApprovals]);

  // Recovery: while the stream is down (server restart, proxy hiccup, a cross-origin stream blocked by
  // CORS on a preview domain) events are being missed, so pending approvals and the visible page are
  // refreshed on a slow poll. Paused while the tab is hidden; returning to the tab re-syncs at once.
  const polling = ready && mode === "live" && (stream !== "open" || bufferedStream);
  useEffect(() => {
    if (!polling) return;
    const tick = () => {
      if (document.visibilityState !== "visible") return;
      void refreshApprovals();
      setSyncTick((n) => n + 1);
    };
    const t = setInterval(tick, RECOVERY_POLL_MS);
    return () => clearInterval(t);
  }, [polling, refreshApprovals]);

  useEffect(() => {
    if (!ready) return;
    let hiddenAt = 0;
    const on = () => {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > 5_000) {
        // timers and the stream may have been throttled in the background
        void refreshApprovals();
        setSyncTick((n) => n + 1);
      }
    };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, [ready, refreshApprovals]);

  // health polling (live) / live-availability probe (auto-mock)
  useEffect(() => {
    if (!ready) return;
    const tick = async () => {
      if (mode === "live") {
        try {
          const h = await api.health();
          setHealth(h);
          setBackendUp(true);
        } catch {
          setBackendUp(false);
        }
      } else if (reason === "auto") {
        setLiveAvailable(!!(await probeLive()));
      }
    };
    const t = setInterval(tick, 10_000);
    // After an automatic fallback, look for the real server again soon instead of after a full interval.
    const first = mode === "mock" && reason === "auto" ? setTimeout(tick, 3_000) : undefined;
    return () => {
      clearInterval(t);
      clearTimeout(first);
    };
  }, [ready, mode, reason]);

  // drop expired approvals locally (server will also emit approval_resolved)
  useEffect(() => {
    const t = setInterval(() => {
      const now = Date.now();
      setPending((xs) => {
        const keep = xs.filter((a) => new Date(a.expires_at).getTime() + 5000 > now);
        return keep.length === xs.length ? xs : keep;
      });
    }, 2000);
    return () => clearInterval(t);
  }, []);

  const resolve = useCallback(
    async (a: Approval, approve: boolean, via: "web" | "voice" = "web") => {
      try {
        const r = await api.resolveApproval(a.id, approve, via);
        setPending((xs) => xs.filter((x) => x.id !== a.id));
        toast(
          approve
            ? { tone: "info", title: "Approved", body: "Released once. The token is bound to this exact action digest." }
            : { tone: "safe", title: "Denied", body: "Nothing was sent. The agent was told no." },
        );
        return r;
      } catch (e: any) {
        toast({ tone: "danger", title: "Could not record your decision", body: e?.message ?? String(e) });
        void refreshApprovals();
        return null;
      }
    },
    [toast, refreshApprovals],
  );

  const onEvent = useCallback((fn: (e: KavachEvent) => void) => {
    listeners.current.add(fn);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);

  const openDock = useCallback((id: string | null = null) => setDock({ open: true, id }), []);
  const closeDock = useCallback(() => setDock((d) => ({ ...d, open: false })), []);

  const setGuard = useCallback(
    async (paused: boolean, reason = "") => {
      try {
        setGuardState(await api.setGuard(paused, reason));
      } catch (e: any) {
        toast({ tone: "danger", title: paused ? "Could not pause" : "Could not resume", body: e?.message ?? String(e) });
      }
    },
    [toast],
  );

  const locked = !!health?.public && !health?.operator;
  const unlock = useCallback(
    async (token: string) => {
      try {
        setHealth(await api.unlock(token));
        toast({ tone: "safe", title: "Operator session unlocked", body: "Kill switch, policy edits and the live model are yours in this tab." });
        return true;
      } catch (e: any) {
        toast({ tone: "danger", title: "Could not unlock", body: e?.message ?? String(e) });
        return false;
      }
    },
    [toast],
  );
  const lock = useCallback(async () => {
    try {
      setHealth(await api.lock());
    } catch {
      /* the next health poll corrects the view */
    }
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      ready,
      mode,
      reason,
      health,
      backendUp,
      liveAvailable,
      stream,
      streamEpoch,
      syncTick,
      polling,
      lastSyncAt,
      pending,
      dock,
      openDock,
      closeDock,
      resolve,
      refreshApprovals,
      guard,
      setGuard,
      locked,
      unlock,
      lock,
      onEvent,
      toasts,
      toast,
      dismissToast,
    }),
    [ready, mode, reason, health, backendUp, liveAvailable, stream, streamEpoch, syncTick, polling, lastSyncAt, pending, dock, openDock, closeDock, resolve, refreshApprovals, guard, setGuard, locked, unlock, lock, onEvent, toasts, toast, dismissToast],
  );

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}
