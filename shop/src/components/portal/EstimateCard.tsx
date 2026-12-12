"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, cardCls, inputCls, money, primaryBtn, fmtDateTime } from "./ui";

type Item = { type: string; description: string; quantity: number; unitPrice: number; total: number };
const TYPE: Record<string, string> = { LABOR: "Labor", PART: "Part", FLUID: "Fluid", SUBLET: "Sublet", FEE: "Fee" };

export function EstimateCard({ jobId, state, sentAt, items, subtotal, tax, total, approvedName, decidedAt, declineReason }: {
  jobId: string; state: "sent" | "approved" | "declined"; sentAt: string; items: Item[];
  subtotal: number; tax: number; total: number; approvedName: string | null; decidedAt: string | null; declineReason: string | null;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"view" | "approve" | "decline">("view");
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(action: "approve" | "decline") {
    setBusy(true); setError("");
    const r = await api(`/api/portal/jobs/${jobId}/estimate`, "POST",
      action === "approve" ? { action, sentAt, name, agree } : { action, sentAt, reason: reason || undefined });
    setBusy(false);
    if (!r.ok) { setError(r.error ?? "Something went wrong."); return; }
    router.refresh();
  }

  return (
    <section className={`${cardCls} mt-4 ${state === "sent" ? "border-[#d4af37] ring-1 ring-[#d4af37]" : ""}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-gray-900">{state === "sent" ? "Estimate — your approval needed" : "Estimate"}</h2>
        <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${state === "approved" ? "bg-green-50 text-green-700" : state === "declined" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`}>
          {state === "approved" ? "Approved" : state === "declined" ? "Declined" : "Waiting on you"}
        </span>
      </div>
      <ul className="mt-2 divide-y divide-gray-50 text-sm">
        {items.map((l, i) => (
          <li key={i} className="flex justify-between gap-3 py-2">
            <span className="min-w-0 text-gray-800">{l.description}<span className="ml-1 text-xs text-gray-400">{TYPE[l.type] ?? l.type} · {l.quantity} × {money(l.unitPrice)}</span></span>
            <span className="shrink-0 font-medium">{money(l.total)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-2 space-y-1 border-t border-gray-100 pt-2 text-sm">
        <div className="flex justify-between"><dt className="text-gray-500">Subtotal</dt><dd>{money(subtotal)}</dd></div>
        <div className="flex justify-between"><dt className="text-gray-500">Tax</dt><dd>{money(tax)}</dd></div>
        <div className="flex justify-between text-base font-bold"><dt>Total</dt><dd>{money(total)}</dd></div>
      </dl>
      <p className="mt-2 text-xs text-gray-400">Sent {fmtDateTime(sentAt)}. Parts you supply yourself aren&apos;t included unless listed above.</p>

      {state === "approved" && <p className="mt-3 text-sm text-green-700">Approved by {approvedName} on {fmtDateTime(decidedAt)}. Thank you!</p>}
      {state === "declined" && <p className="mt-3 text-sm text-gray-600">You declined this estimate on {fmtDateTime(decidedAt)}.{declineReason ? ` "${declineReason}"` : ""} Message us below if you&apos;d like to talk it over.</p>}

      {state === "sent" && mode === "view" && (
        <div className="mt-4 flex gap-2">
          <button onClick={() => setMode("approve")} className="flex-1 rounded-lg bg-[#d4af37] px-4 py-2.5 text-sm font-bold text-[#1e2833] hover:bg-[#c9a42e]">Approve</button>
          <button onClick={() => setMode("decline")} className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50">Decline</button>
        </div>
      )}
      {state === "sent" && mode === "approve" && (
        <div className="mt-4 space-y-3 rounded-lg bg-gray-50 p-3">
          <label className="flex items-start gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4" />
            <span>I authorize Hard Work Mobile to do the work above for {money(total)}. If more work turns out to be needed, I&apos;ll be asked to approve it first.</span>
          </label>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Type your full name to sign" className={inputCls} autoComplete="name" />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button disabled={busy || !agree || name.trim().length < 2} onClick={() => submit("approve")} className={`${primaryBtn} flex-1`}>{busy ? "Saving…" : "Approve Estimate"}</button>
            <button onClick={() => { setMode("view"); setError(""); }} className="px-3 text-sm text-gray-500">Back</button>
          </div>
        </div>
      )}
      {state === "sent" && mode === "decline" && (
        <div className="mt-4 space-y-3 rounded-lg bg-gray-50 p-3">
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={1000} placeholder="Anything we should know? (optional)" className={inputCls} />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button disabled={busy} onClick={() => submit("decline")} className={`${primaryBtn} flex-1`}>{busy ? "Saving…" : "Decline Estimate"}</button>
            <button onClick={() => { setMode("view"); setError(""); }} className="px-3 text-sm text-gray-500">Back</button>
          </div>
        </div>
      )}
    </section>
  );
}
