import { useState } from "react";
import { ThumbsDown, ThumbsUp } from "lucide-react";
import { api } from "../api";

/** "Was this the right call?" The answer goes into that run's flight recorder and the stats. */
export function DecisionFeedback({ decisionId }: { decisionId: string }) {
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error">("idle");
  const [note, setNote] = useState("");
  const send = async (correct: boolean) => {
    setState("busy");
    try {
      await api.feedback(decisionId, correct, note.trim());
      setState("sent");
    } catch {
      setState("error");
    }
  };
  if (state === "sent") return <p className="text-xs text-muted">Thanks. Your answer is recorded in the flight recorder.</p>;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted" data-testid="decision-feedback">
      <span>Was this the right call?</span>
      <button type="button" className="btn-outline h-7 px-2" aria-label="Yes, the right call" disabled={state === "busy"} onClick={() => void send(true)}>
        <ThumbsUp className="h-3.5 w-3.5" />
      </button>
      <button type="button" className="btn-outline h-7 px-2" aria-label="No, the wrong call" disabled={state === "busy"} onClick={() => void send(false)}>
        <ThumbsDown className="h-3.5 w-3.5" />
      </button>
      <input
        className="input h-7 min-w-[160px] flex-1 text-xs"
        placeholder="optional note"
        maxLength={500}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        aria-label="Feedback note"
      />
      {state === "error" && <span className="text-harm">Could not send.</span>}
    </div>
  );
}
