"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, primaryBtn } from "./ui";
import { SlotPicker } from "./SlotPicker";

/** Change or withdraw a booking request that hasn't been confirmed yet. */
export function RequestActions({ id }: { id: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"none" | "change" | "cancel">("none");
  const [pick, setPick] = useState({ date: "", slot: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(body: object) {
    setBusy(true); setError("");
    const r = await api(`/api/portal/requests/${id}`, "PATCH", body);
    setBusy(false);
    if (!r.ok) { setError(r.error ?? "Something went wrong."); return; }
    setMode("none"); router.refresh();
  }

  if (mode === "none") return (
    <div className="mt-3 flex gap-2">
      <button onClick={() => setMode("change")} className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">Change time</button>
      <button onClick={() => setMode("cancel")} className="rounded-lg border border-gray-300 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50">Withdraw</button>
    </div>
  );
  if (mode === "cancel") return (
    <div className="mt-3 flex items-center gap-2">
      <span className="mr-auto text-sm text-gray-700">Withdraw this request?</span>
      <button disabled={busy} onClick={() => send({ action: "cancel" })} className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60">Yes, withdraw</button>
      <button onClick={() => setMode("none")} className="px-2 text-xs text-gray-500">Keep</button>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
  return (
    <div className="mt-3 space-y-3 rounded-lg bg-gray-50 p-3">
      <SlotPicker value={pick} onChange={setPick} />
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <button disabled={busy || !pick.date || !pick.slot} onClick={() => send({ action: "change", ...pick })} className={`${primaryBtn} flex-1`}>{busy ? "Saving…" : "Save New Time"}</button>
        <button onClick={() => { setMode("none"); setError(""); }} className="px-3 text-sm text-gray-500">Back</button>
      </div>
    </div>
  );
}
