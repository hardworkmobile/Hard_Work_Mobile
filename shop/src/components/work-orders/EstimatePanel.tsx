"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

type Props = {
  workOrderId: string;
  state: "none" | "sent" | "approved" | "declined";
  sentAt: string | null;
  total: number | null;
  approvedName: string | null;
  decidedAt: string | null;
  declineReason: string | null;
  changed: boolean;
  hasItems: boolean;
  reachable: boolean;
  closed: boolean;
};

const fmt = (n: number | null) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n ?? 0);
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "");

export function EstimatePanel(p: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function call(method: "POST" | "DELETE") {
    if (method === "POST" && !confirm(p.state === "none" ? "Send this estimate to the customer for approval?" : "Send the updated estimate? Any earlier approval is cleared and they'll be asked to approve again.")) return;
    if (method === "DELETE" && !confirm("Withdraw this estimate?")) return;
    setBusy(true); setError("");
    const res = await fetch(`/api/work-orders/${p.workOrderId}/estimate`, { method });
    const r = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setError(r.error ?? "Something went wrong."); return; }
    router.refresh();
  }

  const badge = {
    none: ["Not sent", "bg-gray-100 text-gray-600"],
    sent: ["Waiting on customer", "bg-amber-100 text-amber-800"],
    approved: ["Approved", "bg-green-100 text-green-800"],
    declined: ["Declined", "bg-red-100 text-red-800"],
  }[p.state];

  return (
    <section className="rounded-lg border border-gray-200 p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Customer Estimate</h2>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge[1]}`}>{badge[0]}</span>
      </div>

      {p.state === "none" && <p className="text-sm text-gray-600">Send the parts &amp; labor above to the customer to approve online before you start.</p>}
      {p.state === "sent" && <p className="text-sm text-gray-700">Sent {when(p.sentAt)} for <strong>{fmt(p.total)}</strong> (with tax).</p>}
      {p.state === "approved" && (
        <p className="text-sm text-gray-700">
          Approved {when(p.decidedAt)} for <strong>{fmt(p.total)}</strong> — signed &ldquo;{p.approvedName}&rdquo;.
        </p>
      )}
      {p.state === "declined" && (
        <p className="text-sm text-gray-700">
          Declined {when(p.decidedAt)}.{p.declineReason ? <> Reason: &ldquo;{p.declineReason}&rdquo;</> : null}
        </p>
      )}
      {p.state !== "none" && p.changed && (
        <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Parts &amp; labor changed since this was sent. The customer {p.state === "approved" ? "approved" : "is looking at"} the old version — resend to get approval on the new one.
        </p>
      )}
      {!p.reachable && <p className="mt-2 text-sm text-red-600">This customer has no email and hasn&apos;t agreed to texts, so they can&apos;t be sent an estimate.</p>}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

      {!p.closed && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" disabled={busy || !p.hasItems || !p.reachable} onClick={() => call("POST")}>
            {p.state === "none" ? "Send Estimate" : "Resend Estimate"}
          </Button>
          {p.state !== "none" && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => call("DELETE")}>Withdraw</Button>
          )}
        </div>
      )}
    </section>
  );
}
