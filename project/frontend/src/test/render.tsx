import { StrictMode, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";

// Tell React this is a test environment so act() is honoured.
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

/** Render into a fresh container (StrictMode by default, like main.tsx). */
export function render(ui: ReactNode, { strict = true } = {}) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  let root: Root;
  act(() => {
    root = createRoot(el);
    root.render(strict ? <StrictMode>{ui}</StrictMode> : ui);
  });
  return {
    el,
    rerender(next: ReactNode) {
      act(() => root.render(strict ? <StrictMode>{next}</StrictMode> : next));
    },
    unmount() {
      act(() => root.unmount());
      el.remove();
    },
  };
}

/** A promise you resolve or reject from the test. */
export function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

export const flush = () => act(async () => {});
