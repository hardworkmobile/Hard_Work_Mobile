"use client";

import { useState } from "react";
import { cardCls } from "./ui";

type Part = { id: string; name: string; partNumber: string | null; quantity: number; notes: string | null; link: string | null; haveIt: boolean };

export function PartsChecklist({ jobId, initialParts, readOnly }: { jobId: string; initialParts: Part[]; readOnly: boolean }) {
  const [parts, setParts] = useState(initialParts);
  const [error, setError] = useState("");
  const ready = parts.filter((p) => p.haveIt).length;

  async function toggle(p: Part) {
    setError("");
    const next = !p.haveIt;
    setParts((all) => all.map((x) => (x.id === p.id ? { ...x, haveIt: next } : x)));
    const res = await fetch(`/api/portal/jobs/${jobId}/parts/${p.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ haveIt: next }) });
    if (!res.ok) {
      setParts((all) => all.map((x) => (x.id === p.id ? { ...x, haveIt: !next } : x)));
      setError("Couldn't save that. Try again.");
    }
  }

  return (
    <section className={`${cardCls} mt-4`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-gray-900">Parts to have ready</h2>
        <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${ready === parts.length ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"}`}>{ready} of {parts.length}</span>
      </div>
      <p className="mt-1 text-xs text-gray-500">Please buy these before your appointment and tick each one off. We&apos;re notified when you have them all.</p>
      <ul className="mt-2 divide-y divide-gray-50">
        {parts.map((p) => (
          <li key={p.id} className="flex items-start gap-3 py-2.5">
            <input type="checkbox" checked={p.haveIt} disabled={readOnly} onChange={() => toggle(p)} aria-label={`I have ${p.name}`} className="mt-0.5 h-5 w-5 shrink-0 accent-[#d4af37]" />
            <div className="min-w-0 text-sm">
              <p className={`font-medium ${p.haveIt ? "text-gray-400 line-through" : "text-gray-900"}`}>{p.quantity > 1 && <span>{p.quantity}× </span>}{p.name}</p>
              {(p.partNumber || p.link) && (
                <p className="mt-0.5 text-xs text-gray-500">
                  {p.partNumber && <span className="font-mono">Part # {p.partNumber}</span>}
                  {p.link && <a href={p.link} target="_blank" rel="noopener noreferrer nofollow" className="ml-2 font-medium text-[#1e2833] underline">Where to buy</a>}
                </p>
              )}
              {p.notes && <p className="mt-0.5 text-xs text-gray-500">{p.notes}</p>}
            </div>
          </li>
        ))}
      </ul>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </section>
  );
}
