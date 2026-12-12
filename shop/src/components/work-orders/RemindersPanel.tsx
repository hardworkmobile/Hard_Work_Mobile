"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Trash2, Plus } from "lucide-react";

type R = { id: string; service: string; dueDate: string; dueMileage: number | null; notes: string | null; sentAt: string | null; dismissedAt: string | null };
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const plusMonths = (n: number) => {
  const d = new Date(); d.setMonth(d.getMonth() + n);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(d);
};

export function RemindersPanel({ workOrderId, initial, mileage }: { workOrderId: string; initial: R[]; mileage: number | null }) {
  const [items, setItems] = useState(initial);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const blank = { service: "", dueDate: "", dueMileage: "", notes: "" };
  const [d, setD] = useState(blank);
  const base = `/api/work-orders/${workOrderId}/reminders`;

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const miles = d.dueMileage.trim() ? parseInt(d.dueMileage.replace(/,/g, ""), 10) : null;
    const res = await fetch(base, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ service: d.service, dueDate: d.dueDate, dueMileage: Number.isFinite(miles) ? miles : null, notes: d.notes || null }) });
    const r = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setError(r.error ?? "Couldn't save."); return; }
    setItems((x) => [...x, r].sort((a, b) => a.dueDate.localeCompare(b.dueDate)));
    setD(blank); setAdding(false);
  }
  async function remove(id: string) {
    if (!confirm("Delete this reminder?")) return;
    const res = await fetch(`${base}/${id}`, { method: "DELETE" });
    if (res.ok) setItems((x) => x.filter((i) => i.id !== id));
  }

  return (
    <section className="rounded-lg border border-gray-200 p-5">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Next Service Due</h2>
      <p className="mb-3 text-xs text-gray-400">The customer sees these in their portal and gets an email (text if opted in) 2 weeks before, with a booking link.</p>
      {items.length === 0 && !adding && <p className="text-sm text-gray-500">No reminders for this vehicle.</p>}
      <ul className="divide-y divide-gray-100">
        {items.map((r) => (
          <li key={r.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
            <div>
              <p className="font-medium text-gray-900">{r.service}</p>
              <p className="text-xs text-gray-500">
                Due {day(r.dueDate)}{r.dueMileage ? ` or ${r.dueMileage.toLocaleString()} mi` : ""}
                {r.sentAt && <span className="ml-2 text-green-700">· reminder sent</span>}
                {r.dismissedAt && <span className="ml-2 text-gray-400">· dismissed by customer</span>}
              </p>
              {r.notes && <p className="text-xs text-gray-500">{r.notes}</p>}
            </div>
            <button type="button" onClick={() => remove(r.id)} className="text-gray-400 hover:text-red-600" title="Delete"><Trash2 className="h-4 w-4" /></button>
          </li>
        ))}
      </ul>
      {adding ? (
        <form onSubmit={add} className="mt-3 space-y-2 rounded-md bg-gray-50 p-3">
          <Input placeholder="What's due (e.g. Rear brake pads, Coolant flush)" value={d.service} onChange={(e) => setD({ ...d, service: e.target.value })} required maxLength={120} />
          <div className="flex flex-wrap items-center gap-2">
            {[3, 6, 12].map((m) => (
              <button key={m} type="button" onClick={() => setD({ ...d, dueDate: plusMonths(m) })} className="rounded-md border border-gray-300 bg-white px-2.5 py-1 text-xs hover:bg-gray-100">{m} mo</button>
            ))}
            <input type="date" value={d.dueDate} onChange={(e) => setD({ ...d, dueDate: e.target.value })} required className="rounded-md border border-gray-300 px-2 py-1 text-sm" />
          </div>
          <Input placeholder={mileage ? `Or at mileage (now ${mileage.toLocaleString()})` : "Or at mileage (optional)"} value={d.dueMileage} onChange={(e) => setD({ ...d, dueMileage: e.target.value })} inputMode="numeric" />
          <Input placeholder="Note for the customer (optional)" value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} maxLength={500} />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <Button size="sm" type="submit" disabled={busy}>Save Reminder</Button>
            <Button size="sm" type="button" variant="ghost" onClick={() => { setAdding(false); setError(""); }}>Cancel</Button>
          </div>
        </form>
      ) : (
        <Button size="sm" variant="secondary" className="mt-3" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add Reminder</Button>
      )}
    </section>
  );
}
