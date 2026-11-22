import { Link } from "react-router-dom";
import { FileCode2 } from "lucide-react";
import type { Finding } from "../types";
import { cx } from "../lib/format";

/** Where in policy.yaml this finding comes from: a chip that jumps to the line in the Policy editor. */
export function PolicyCite({ finding, className }: { finding: Pick<Finding, "policy_ref" | "policy_line">; className?: string }) {
  if (!finding.policy_ref) return null;
  const label = finding.policy_line ? `policy.yaml:L${finding.policy_line}` : finding.policy_ref;
  return (
    <Link
      to={finding.policy_line ? `/policy?line=${finding.policy_line}` : "/policy"}
      className={cx("chip border-line bg-surface-2 font-mono text-[11px] text-muted hover:text-ink", className)}
      title={`Policy key: ${finding.policy_ref}`}
      onClick={(e) => e.stopPropagation()}
    >
      <FileCode2 className="h-3 w-3" /> {label}
    </Link>
  );
}
