import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { BellRing, ChevronRight, Minimize2 } from "lucide-react";
import { useApp } from "../store";
import { ApprovalCard, actionTitle, useCountdown } from "./ApprovalCard";
import type { Approval } from "../types";

function Pill({ a, count, onOpen }: { a: Approval; count: number; onOpen: () => void }) {
  const cd = useCountdown(a);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="fixed inset-x-3 bottom-3 z-40 flex animate-pop-in items-center gap-3 rounded-2xl border border-saffron/50 bg-surface px-4 py-3 text-left shadow-glow sm:inset-x-auto sm:bottom-6 sm:right-6 sm:max-w-sm"
    >
      <span className="animate-ring-pulse flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-saffron text-[#0b0b0d]">
        <BellRing className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">
          {count > 1 ? `${count} approvals waiting` : "Approval waiting"}
          <span className="tabular ml-2 font-mono text-xs text-approve">{cd.label}</span>
        </span>
        <span className="block truncate text-xs text-muted">Agent wants to {actionTitle(a.action?.tool ?? "")}</span>
      </span>
      <ChevronRight className="h-4 w-4 text-muted" />
    </button>
  );
}

/** Global approval surface: auto-opens as a modal on approval_requested, minimises to a pill. */
export function ApprovalDock() {
  const { pending, dock, openDock, closeDock } = useApp();
  const loc = useLocation();
  const nav = useNavigate();
  const onApprovalsPage = loc.pathname.startsWith("/approvals");
  const current = pending.find((a) => a.id === dock.id) ?? pending[0];
  const idx = current ? pending.indexOf(current) : -1;
  const show = dock.open && !!current && !onApprovalsPage;

  useEffect(() => {
    if (!show) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeDock();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [show, closeDock]);

  if (!current || onApprovalsPage) return null;

  if (!show) return <Pill a={current} count={pending.length} onOpen={() => openDock(current.id)} />;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Approval needed">
      <div className="absolute inset-0 animate-fade-in bg-black/70 backdrop-blur-[3px]" onClick={closeDock} />
      <div className="relative flex h-[100dvh] w-full animate-sheet-up flex-col sm:h-auto sm:max-h-[92vh] sm:max-w-[680px] sm:animate-pop-in">
        <div className="flex shrink-0 items-center justify-between px-3 pb-2 pt-3 text-xs text-slate-200 sm:px-1">
          <span className="font-medium">
            {pending.length > 1 ? `Approval ${idx + 1} of ${pending.length}` : "1 approval waiting"}
            {pending.length > 1 && (
              <button className="ml-3 underline-offset-2 hover:underline" onClick={() => openDock(pending[(idx + 1) % pending.length].id)}>
                Next
              </button>
            )}
          </span>
          <span className="flex items-center gap-1">
            <button className="rounded-md px-2 py-1 hover:bg-white/10" onClick={() => nav("/approvals")}>
              All approvals
            </button>
            <button className="inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-white/10" onClick={closeDock} aria-label="Minimise">
              <Minimize2 className="h-3.5 w-3.5" /> Later
            </button>
          </span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col sm:flex-initial">
          <ApprovalCard key={current.id} approval={current} variant="modal" />
        </div>
      </div>
    </div>
  );
}
