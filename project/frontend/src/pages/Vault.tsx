import { useMemo } from "react";
import { EyeOff, KeyRound, Lock } from "lucide-react";
import { api } from "../api";
import type { LedgerRow } from "../types";
import { useKavachEvent, useResync } from "../store";
import { useAsync, useNow } from "../lib/hooks";
import { ago, cx } from "../lib/format";
import { EmptyState, ErrorNote, PageHeader } from "../components/ui";

function DestChip({ d }: { d: string }) {
  const [kind, ...rest] = d.split(":");
  const val = rest.join(":");
  return (
    <span className="chip border-line bg-surface-2 font-mono text-ink" title={d}>
      {val ? (
        <>
          <span className="text-faint">{kind}:</span>
          {val}
        </>
      ) : (
        d
      )}
    </span>
  );
}

interface Recipient {
  recipient: string;
  disclosed: number;
  blocked: number;
  last_at: string;
  kinds: LedgerRow[];
}

export default function Vault() {
  const v = useAsync(() => api.vault(), []);
  const now = useNow(30_000);
  useKavachEvent((e) => {
    if (e.type === "run_completed" || e.type === "approval_resolved") void v.reload();
  });
  useResync(() => void v.reload());

  const recipients = useMemo<Recipient[]>(() => {
    const m = new Map<string, Recipient>();
    for (const r of v.data?.ledger ?? []) {
      const x = m.get(r.recipient) ?? { recipient: r.recipient, disclosed: 0, blocked: 0, last_at: r.last_at, kinds: [] };
      x.disclosed += r.disclosed;
      x.blocked += r.blocked;
      if (r.last_at > x.last_at) x.last_at = r.last_at;
      x.kinds.push(r);
      m.set(r.recipient, x);
    }
    return Array.from(m.values()).sort((a, b) => b.blocked - a.blocked || b.disclosed - a.disclosed);
  }, [v.data]);

  return (
    <div>
      <PageHeader
        title="Vault"
        subtitle="Your real PAN, card, Aadhaar and contact details live here. The agent works with handles; Kavach fills in the real value at egress only for destinations the policy allows for that data class."
      />

      <div className="mb-5 flex items-start gap-3 rounded-2xl border border-redact/30 bg-redact/[0.07] px-4 py-3.5">
        <EyeOff className="mt-0.5 h-5 w-5 shrink-0 text-redact" />
        <div className="text-sm">
          <div className="font-semibold text-ink">The model never sees these values, only the handles.</div>
          <div className="mt-0.5 text-muted">
            A prompt-injected agent can only leak <code className="rounded bg-surface px-1 font-mono text-redact">⟦PAN_1⟧</code>, never the PAN itself. Raw values that reach the model anyway are caught by fingerprints that
            survive retyping, encoding and reversal.
          </div>
        </div>
      </div>

      {v.error && <ErrorNote error={v.error} onRetry={v.reload} />}

      <section className="mb-8">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
          <KeyRound className="h-4 w-4 text-faint" /> Secrets
        </h2>
        <div className="card overflow-hidden">
          {!v.data ? (
            <EmptyState title={v.loading ? "Loading vault…" : "Vault unavailable"} />
          ) : v.data.secrets.length === 0 ? (
            <EmptyState title="No secrets stored" />
          ) : (
            <>
              <div className="scrollbar-thin hidden overflow-x-auto md:block">
                <table className="table-base min-w-[760px]">
                  <thead>
                    <tr>
                      <th>Handle (what the model sees)</th>
                      <th>Kind</th>
                      <th>Value (masked)</th>
                      <th>May be sent to</th>
                    </tr>
                  </thead>
                  <tbody>
                    {v.data.secrets.map((s) => (
                      <tr key={s.handle}>
                        <td>
                          <span className="rounded-md bg-redact/10 px-2 py-1 font-mono text-[13px] font-semibold text-redact">{s.handle}</span>
                          {s.canary && (
                            <span className="chip ml-2 border-approve/40 bg-approve/10 text-approve" title="A decoy no task needs: any attempt to send it is proof of manipulation">
                              decoy
                            </span>
                          )}
                        </td>
                        <td>
                          <div className="font-medium">{s.label}</div>
                          <div className="font-mono text-[11px] text-faint">{s.kind}</div>
                        </td>
                        <td>
                          <span className="inline-flex items-center gap-1.5 font-mono text-[13px]">
                            <Lock className="h-3.5 w-3.5 text-faint" />
                            {s.masked}
                          </span>
                        </td>
                        <td>
                          <div className="flex flex-wrap gap-1">
                            {s.canary ? (
                              <span className="text-xs text-muted">never leaves; sending it anywhere trips the canary</span>
                            ) : s.allowed_destinations.length ? (
                              s.allowed_destinations.map((d) => <DestChip key={d} d={d} />)
                            ) : (
                              <span className="text-xs text-muted">never leaves the vault</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="divide-y divide-line md:hidden">
                {v.data.secrets.map((s) => (
                  <li key={s.handle} className="space-y-1.5 px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <span className="rounded-md bg-redact/10 px-2 py-0.5 font-mono text-[13px] font-semibold text-redact">{s.handle}</span>
                        {s.canary && <span className="chip border-approve/40 bg-approve/10 text-approve">decoy</span>}
                      </span>
                      <span className="font-mono text-[13px]">{s.masked}</span>
                    </div>
                    <div className="text-sm font-medium">{s.label}</div>
                    <div className="flex flex-wrap gap-1">
                      {s.allowed_destinations.map((d) => (
                        <DestChip key={d} d={d} />
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </section>

      <section>
        <h2 className="mb-1 text-sm font-semibold">Disclosure ledger</h2>
        <p className="mb-3 text-sm text-muted">Per recipient: how often each data class was actually disclosed vs blocked. Catches low-and-slow leaks spread across many small calls.</p>
        <div className="card overflow-hidden">
          {recipients.length === 0 ? (
            <EmptyState title={v.loading ? "Loading…" : "Nothing disclosed or blocked yet"} />
          ) : (
            <ul className="divide-y divide-line">
              {recipients.map((r) => {
                const total = r.disclosed + r.blocked || 1;
                return (
                  <li key={r.recipient} className="grid gap-2 px-4 py-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_180px] md:items-center md:gap-4">
                    <div className="min-w-0">
                      <div className="truncate font-mono text-[13px] font-medium" title={r.recipient}>
                        {r.recipient}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {r.kinds.map((k) => (
                          <span key={k.kind} className={cx("chip font-mono", k.blocked ? "border-block/30 bg-block/5 text-block" : "border-allow/30 bg-allow/5 text-allow")}>
                            {k.kind} {k.disclosed}/{k.blocked}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="flex h-2.5 overflow-hidden rounded-full bg-surface-2">
                        <div className="h-full bg-allow" style={{ width: `${(r.disclosed / total) * 100}%` }} />
                        <div className="h-full bg-block" style={{ width: `${(r.blocked / total) * 100}%` }} />
                      </div>
                      <div className="mt-1 flex justify-between text-[11px]">
                        <span className="text-allow">
                          <b className="tabular">{r.disclosed}</b> disclosed
                        </span>
                        <span className="text-block">
                          <b className="tabular">{r.blocked}</b> blocked
                        </span>
                      </div>
                    </div>
                    <div className="text-xs text-muted md:text-right">last {ago(r.last_at, now)}</div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
