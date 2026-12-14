"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Moves a scheduled job back to "date to be set" and removes it from the calendar. */
export function UnscheduleButton({ workOrderId }: { workOrderId: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [notify, setNotify] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function go() {
    setBusy(true); setError("");
    const res = await fetch(`/api/work-orders/${workOrderId}/unschedule`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ notify }) });
    const r = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(r.error ?? "Couldn't unschedule.");
    setOpen(false); router.refresh();
  }

  if (!open) return <button onClick={() => setOpen(true)} className="mt-1 text-xs text-gray-500 underline hover:text-gray-700">Unschedule (date to be set)</button>;
  return (
    <div className="mt-2 space-y-2 rounded-md bg-gray-50 p-2 text-xs">
      <p className="text-gray-700">Take this job off the calendar? Line items, estimate and parts list stay as they are.</p>
      <label className="flex items-center gap-2 text-gray-600"><input type="checkbox" checked={notify} onChange={(e) => setNotify(e.target.checked)} /> Let the customer know it&apos;s on hold</label>
      {error && <p className="text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button onClick={go} disabled={busy} className="rounded bg-[#1e2833] px-2.5 py-1 font-semibold text-white disabled:opacity-50">{busy ? "Working…" : "Unschedule"}</button>
        <button onClick={() => setOpen(false)} className="px-2 text-gray-500">Keep</button>
      </div>
    </div>
  );
}
