"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Trash2, Plus, ExternalLink, Check } from "lucide-react";

type Part = { id: string; name: string; partNumber: string | null; quantity: number; notes: string | null; link: string | null; haveIt: boolean };

export function PartsPanel({ workOrderId, initialParts, editable }: { workOrderId: string; initialParts: Part[]; editable: boolean }) {
  const [parts, setParts] = useState<Part[]>(initialParts);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const blank = { name: "", partNumber: "", quantity: "1", notes: "", link: "" };
  const [d, setD] = useState(blank);
  const base = `/api/work-orders/${workOrderId}/parts`;

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError("");
    const res = await fetch(base, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: d.name, partNumber: d.partNumber || null, quantity: parseInt(d.quantity, 10) || 1, notes: d.notes || null, link: d.link || null }),
    });
    const r = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setError(r.error ?? "Couldn't add that part."); return; }
    setParts((p) => [...p, r]); setD(blank); setAdding(false);
  }

  async function remove(id: string) {
    if (!confirm("Remove this part from the customer's list?")) return;
    const res = await fetch(`${base}/${id}`, { method: "DELETE" });
    if (res.ok) setParts((p) => p.filter((x) => x.id !== id));
  }

  async function toggle(part: Part) {
    const res = await fetch(`${base}/${part.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ haveIt: !part.haveIt }) });
    if (res.ok) { const u = await res.json(); setParts((p) => p.map((x) => (x.id === u.id ? u : x))); }
  }

  const ready = parts.filter((p) => p.haveIt).length;

  return (
    <section className="rounded-lg border border-gray-200 p-5">
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Parts the Customer Buys</h2>
        {parts.length > 0 && (
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ready === parts.length ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"}`}>
            {ready}/{parts.length} ready
          </span>
        )}
      </div>
      <p className="mb-3 text-xs text-gray-400">Shown in their portal with an &ldquo;I have it&rdquo; checkbox. You get a text when everything is ticked.</p>

      {parts.length === 0 && !adding && <p className="text-sm text-gray-500">No parts listed yet.</p>}
      <ul className="divide-y divide-gray-100">
        {parts.map((p) => (
          <li key={p.id} className="flex items-start gap-3 py-2.5">
            <button
              type="button" onClick={() => toggle(p)} title="Mark as in hand"
              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${p.haveIt ? "border-green-600 bg-green-600 text-white" : "border-gray-300"}`}
            >
              {p.haveIt && <Check className="h-3.5 w-3.5" />}
            </button>
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-medium text-gray-900">{p.quantity > 1 && <span className="text-gray-500">{p.quantity}× </span>}{p.name}</p>
              <p className="text-xs text-gray-500">
                {p.partNumber && <span className="font-mono">#{p.partNumber}</span>}
                {p.link && <a href={p.link} target="_blank" rel="noopener noreferrer" className="ml-2 inline-flex items-center gap-0.5 text-blue-600 hover:underline">link <ExternalLink className="h-3 w-3" /></a>}
              </p>
              {p.notes && <p className="text-xs text-gray-500">{p.notes}</p>}
            </div>
            {editable && <button type="button" onClick={() => remove(p.id)} className="text-gray-400 hover:text-red-600" title="Remove"><Trash2 className="h-4 w-4" /></button>}
          </li>
        ))}
      </ul>

      {editable && (adding ? (
        <form onSubmit={add} className="mt-3 space-y-2 rounded-md bg-gray-50 p-3">
          <div className="grid gap-2 sm:grid-cols-[1fr_8rem_4rem]">
            <Input placeholder="Part (e.g. Front brake pads, ceramic)" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} required maxLength={120} />
            <Input placeholder="Part #" value={d.partNumber} onChange={(e) => setD({ ...d, partNumber: e.target.value })} maxLength={60} />
            <Input type="number" min={1} max={99} value={d.quantity} onChange={(e) => setD({ ...d, quantity: e.target.value })} />
          </div>
          <Input placeholder="Where to buy (link, optional)" value={d.link} onChange={(e) => setD({ ...d, link: e.target.value })} maxLength={500} />
          <Input placeholder="Notes for the customer (brand, fitment, OEM only…)" value={d.notes} onChange={(e) => setD({ ...d, notes: e.target.value })} maxLength={500} />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <Button size="sm" type="submit" disabled={busy}>Add Part</Button>
            <Button size="sm" type="button" variant="ghost" onClick={() => { setAdding(false); setError(""); }}>Cancel</Button>
          </div>
        </form>
      ) : (
        <Button size="sm" variant="secondary" className="mt-3" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add Part</Button>
      ))}
    </section>
  );
}
