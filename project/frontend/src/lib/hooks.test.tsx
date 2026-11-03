import { useRef, useState } from "react";
import { act } from "react";
import { afterEach, describe, expect, it, onTestFinished } from "vitest";
import { useAsync, useDialogFocus, type AsyncState } from "./hooks";
import { deferred, flush, render } from "../test/render";

afterEach(() => {
  document.body.innerHTML = "";
});

/** Exposes the hook state of the latest render to the test. */
function Probe<T>({ fn, deps, out }: { fn: () => Promise<T>; deps: unknown[]; out: { current?: AsyncState<T> } }) {
  out.current = useAsync(fn, deps);
  return null;
}

describe("useAsync", () => {
  it("never lets an older response overwrite a newer one (reload race)", async () => {
    const calls: ReturnType<typeof deferred<string>>[] = [];
    const fn = () => {
      const d = deferred<string>();
      calls.push(d);
      return d.promise;
    };
    const out: { current?: AsyncState<string> } = {};
    const r = render(<Probe fn={fn} deps={[]} out={out} />);
    calls.forEach((c) => c.resolve("initial"));
    await flush();
    const before = calls.length;

    let a!: Promise<void>, b!: Promise<void>;
    act(() => {
      a = out.current!.reload(); // older request "A"
      b = out.current!.reload(); // newer request "B"
    });
    const [reqA, reqB] = calls.slice(before);
    await act(async () => {
      reqB.resolve("B");
      await b;
    });
    expect(out.current!.data).toBe("B");
    await act(async () => {
      reqA.resolve("A"); // late, stale
      await a;
    });
    expect(out.current!.data).toBe("B");
    expect(out.current!.loading).toBe(false);
    r.unmount();
  });

  it("drops a stale error and keeps loading true until the newest request settles", async () => {
    const calls: ReturnType<typeof deferred<string>>[] = [];
    const fn = () => {
      const d = deferred<string>();
      calls.push(d);
      return d.promise;
    };
    const out: { current?: AsyncState<string> } = {};
    render(<Probe fn={fn} deps={[]} out={out} />);
    calls.forEach((c) => c.resolve("x"));
    await flush();
    const before = calls.length;
    act(() => {
      void out.current!.reload();
      void out.current!.reload();
    });
    const [older, newer] = calls.slice(before);
    await act(async () => older.reject(new Error("old failure")));
    expect(out.current!.error).toBeNull();
    expect(out.current!.loading).toBe(true); // newer still in flight
    await act(async () => newer.resolve("fresh"));
    expect(out.current!.data).toBe("fresh");
    expect(out.current!.error).toBeNull();
    expect(out.current!.loading).toBe(false);
  });

  it("ignores the previous dependency's response after deps change", async () => {
    const pending = new Map<string, ReturnType<typeof deferred<string>>>();
    const make = (id: string) => () => {
      const d = deferred<string>();
      pending.set(id, d);
      return d.promise;
    };
    const out: { current?: AsyncState<string> } = {};
    const r = render(<Probe fn={make("a")} deps={["a"]} out={out} />);
    const a = pending.get("a")!;
    r.rerender(<Probe fn={make("b")} deps={["b"]} out={out} />);
    const b = pending.get("b")!;
    await act(async () => b.resolve("run-b"));
    await act(async () => a.resolve("run-a"));
    expect(out.current!.data).toBe("run-b");
  });

  it("loads under StrictMode's mount/unmount/remount and ignores responses after unmount", async () => {
    let n = 0;
    const calls: ReturnType<typeof deferred<number>>[] = [];
    const fn = () => {
      const d = deferred<number>();
      calls.push(d);
      n++;
      return d.promise;
    };
    const out: { current?: AsyncState<number> } = {};
    const r = render(<Probe fn={fn} deps={[]} out={out} />);
    expect(n).toBe(2); // StrictMode runs the effect twice
    await act(async () => calls.forEach((c, i) => c.resolve(i + 1)));
    expect(out.current!.data).toBe(2); // the remount's request wins, not the discarded first one
    expect(out.current!.loading).toBe(false);

    let late!: Promise<void>;
    act(() => {
      late = out.current!.reload();
    });
    const last = out.current!;
    r.unmount();
    await act(async () => {
      calls[calls.length - 1].resolve(99);
      await late;
    });
    expect(last.data).toBe(2);
  });

  it("setData supersedes a request still in flight", async () => {
    const calls: ReturnType<typeof deferred<string>>[] = [];
    const fn = () => {
      const d = deferred<string>();
      calls.push(d);
      return d.promise;
    };
    const out: { current?: AsyncState<string> } = {};
    render(<Probe fn={fn} deps={[]} out={out} />);
    act(() => out.current!.setData("explicit"));
    await act(async () => calls.forEach((c) => c.resolve("from-network")));
    expect(out.current!.data).toBe("explicit");
    expect(out.current!.loading).toBe(false);
  });
});

function Dialog({ onClose }: { onClose: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDialogFocus(ref, open, () => {
    setOpen(false);
    onClose();
  });
  return (
    <>
      <button id="launch" onClick={() => setOpen(true)}>
        open
      </button>
      {open && (
        <div ref={ref} role="dialog">
          <button id="dlg-first">first</button>
          <button id="dlg-last">last</button>
        </div>
      )}
    </>
  );
}

const key = (k: string, shiftKey = false) => act(() => void document.dispatchEvent(new KeyboardEvent("keydown", { key: k, shiftKey, bubbles: true, cancelable: true })));

describe("useDialogFocus", () => {
  it("moves focus in, wraps Tab both ways, closes on Escape and restores focus", () => {
    // happy-dom has no layout: treat every element as rendered
    const orig = Element.prototype.getClientRects;
    Element.prototype.getClientRects = function () {
      return [{}] as unknown as DOMRectList;
    };
    onTestFinished(() => void (Element.prototype.getClientRects = orig));
    let closed = 0;
    render(<Dialog onClose={() => closed++} />, { strict: false });
    const opener = document.getElementById("launch") as HTMLButtonElement;
    opener.focus();
    act(() => opener.click());
    expect(document.activeElement?.id).toBe("dlg-first");

    (document.getElementById("dlg-last") as HTMLElement).focus();
    key("Tab");
    expect(document.activeElement?.id).toBe("dlg-first");
    key("Tab", true);
    expect(document.activeElement?.id).toBe("dlg-last");

    // from the container itself (where the approval dock puts focus), Shift+Tab must not leave either
    const dlg = document.querySelector<HTMLElement>("[role=dialog]")!;
    dlg.tabIndex = -1;
    dlg.focus();
    key("Tab", true);
    expect(document.activeElement?.id).toBe("dlg-last");

    key("Escape");
    expect(closed).toBe(1);
    expect(document.querySelector("[role=dialog]")).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
});
