import { useCallback, useEffect, useRef, useState } from "react";

/** Re-render every `ms` milliseconds and return Date.now(). */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export interface AsyncState<T> {
  data: T | undefined;
  error: string | null;
  loading: boolean;
  reload: () => Promise<void>;
  setData: (v: T | undefined) => void;
}

/**
 * Minimal data-loading hook. Keeps the previous data while reloading.
 *
 * Only the most recently started request may write data, error or loading: every call takes a new
 * generation number, so a slow older response (an earlier reload, or the previous `deps`) can never
 * overwrite a newer one. Unmounting bumps the generation too, so late responses are dropped; the
 * effect re-arms on (StrictMode) remount. `setData` also supersedes anything still in flight.
 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []): AsyncState<T> {
  const [data, setDataState] = useState<T | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const gen = useRef(0);
  const mounted = useRef(false);

  const reload = useCallback(async () => {
    const my = ++gen.current;
    const current = () => mounted.current && gen.current === my;
    setLoading(true);
    try {
      const v = await fnRef.current();
      if (current()) {
        setDataState(v);
        setError(null);
      }
    } catch (e: any) {
      if (current()) setError(e?.message ?? String(e));
    } finally {
      if (current()) setLoading(false);
    }
  }, []);

  const setData = useCallback((v: T | undefined) => {
    gen.current++; // an explicit value wins over whatever is still in flight
    setDataState(v);
    setError(null);
    setLoading(false);
  }, []);

  useEffect(() => {
    mounted.current = true;
    void reload();
    return () => {
      mounted.current = false;
      gen.current++;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, error, loading, reload, setData };
}

export function useLocalState<T>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });
  const set = useCallback(
    (nv: T) => {
      setV(nv);
      try {
        localStorage.setItem(key, JSON.stringify(nv));
      } catch {
        /* ignore */
      }
    },
    [key],
  );
  return [v, set];
}

export function useMediaQuery(q: string): boolean {
  const [m, setM] = useState(() => (typeof window !== "undefined" ? window.matchMedia(q).matches : false));
  useEffect(() => {
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener("change", on);
    on();
    return () => mq.removeEventListener("change", on);
  }, [q]);
  return m;
}

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Modal focus handling: while `active`, move focus into `ref` (the element marked `data-autofocus`,
 * else the first focusable, else the container), keep Tab / Shift+Tab inside it, close on Escape,
 * and hand focus back to whatever had it before when the dialog goes away.
 */
export function useDialogFocus(ref: { current: HTMLElement | null }, active: boolean, onEscape?: () => void) {
  const escRef = useRef(onEscape);
  escRef.current = onEscape;
  useEffect(() => {
    if (!active) return;
    const root = ref.current;
    if (!root) return;
    const prev = document.activeElement as HTMLElement | null;
    const items = () => Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.getClientRects().length > 0);
    if (!root.contains(document.activeElement)) {
      const first = root.matches("[data-autofocus]") ? root : root.querySelector<HTMLElement>("[data-autofocus]") ?? items()[0];
      if (first) first.focus({ preventScroll: true });
      else {
        if (!root.hasAttribute("tabindex")) root.setAttribute("tabindex", "-1");
        root.focus({ preventScroll: true });
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && escRef.current) {
        e.stopPropagation();
        escRef.current();
        return;
      }
      if (e.key !== "Tab") return;
      const xs = items();
      if (!xs.length) {
        e.preventDefault();
        return;
      }
      const first = xs[0];
      const last = xs[xs.length - 1];
      const cur = document.activeElement;
      if (e.shiftKey && (cur === first || cur === root || !root.contains(cur))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (cur === last || !root.contains(cur))) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (prev && prev.isConnected && typeof prev.focus === "function") prev.focus({ preventScroll: true });
    };
  }, [active, ref]);
}
