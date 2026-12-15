"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, cardCls, inputCls, primaryBtn } from "./ui";
import { SlotPicker } from "./SlotPicker";
import { CHANGE_CUTOFF_HOURS } from "@/lib/portal-config";

/** Reschedule / cancel for a job, or a "call us" note when inside the cutoff. */
export function AppointmentActions({ jobId, canReschedule, canCancel, reason }: { jobId: string; canReschedule: boolean; canCancel: boolean; reason?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"none" | "move" | "cancel">("none");
  const [pick, setPick] = useState({ date: "", slot: "" });
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!canReschedule && !canCancel) {
    if (reason !== "cutoff") return null;
    return (
      <p className="mt-4 rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-600">
        Need to change this appointment? It&apos;s less than {CHANGE_CUTOFF_HOURS} hours away, so please call <a href="tel:4845933875" className="font-semibold underline">(484) 593-3875</a>.
      </p>
    );
  }

  async function move() {
    setBusy(true); setError("");
    const r = await api(`/api/portal/jobs/${jobId}/reschedule`, "POST", pick);
    setBusy(false);
    if (!r.ok) { setError(r.error ?? "Couldn't reschedule."); return; }
    setMode("none"); router.refresh();
  }
  async function cancel() {
    setBusy(true); setError("");
    const r = await api(`/api/portal/jobs/${jobId}/cancel`, "POST", why ? { reason: why } : {});
    setBusy(false);
    if (!r.ok) { setError(r.error ?? "Couldn't cancel."); return; }
    router.push("/portal/dashboard?tab=jobs"); router.refresh();
  }

  return (
    <section className={`${cardCls} mt-4`}>
      {mode === "none" && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-auto text-sm text-gray-600">Plans changed?</span>
          {canReschedule && <button onClick={() => setMode("move")} className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Reschedule</button>}
          {canCancel && <button onClick={() => setMode("cancel")} className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50">Cancel</button>}
        </div>
      )}
      {mode === "move" && (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-gray-900">Pick a new time</h2>
          <p className="text-xs text-gray-500">Only open times are shown, at least {CHANGE_CUTOFF_HOURS} hours from now. Your calendar invite is updated automatically.</p>
          <SlotPicker minDaysAhead={1} minHours={24} value={pick} onChange={setPick} />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button disabled={busy || !pick.date || !pick.slot} onClick={move} className={`${primaryBtn} flex-1`}>{busy ? "Saving…" : "Confirm New Time"}</button>
            <button onClick={() => { setMode("none"); setError(""); }} className="px-3 text-sm text-gray-500">Back</button>
          </div>
        </div>
      )}
      {mode === "cancel" && (
        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-gray-900">Cancel this appointment?</h2>
          <textarea value={why} onChange={(e) => setWhy(e.target.value)} rows={2} maxLength={500} placeholder="Reason (optional)" className={inputCls} />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button disabled={busy} onClick={cancel} className="flex-1 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">{busy ? "Cancelling…" : "Yes, Cancel"}</button>
            <button onClick={() => { setMode("none"); setError(""); }} className="px-3 text-sm text-gray-500">Keep It</button>
          </div>
        </div>
      )}
    </section>
  );
}
