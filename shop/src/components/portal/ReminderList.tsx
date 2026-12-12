"use client";

import { useState } from "react";
import Link from "next/link";
import { api } from "./ui";

type R = { id: string; service: string; dueDate: string; dueMileage: number | null; notes: string | null; dismissed: boolean };
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export function ReminderList({ vehicleId, initial }: { vehicleId: string; initial: R[] }) {
  const [items, setItems] = useState(initial);
  async function setDismissed(id: string, dismissed: boolean) {
    const r = await api(`/api/portal/reminders/${id}`, "PATCH", { dismissed });
    if (r.ok) setItems((xs) => xs.map((x) => (x.id === id ? { ...x, dismissed } : x)));
  }
  if (items.length === 0) return <p className="text-sm text-gray-500">Nothing scheduled. After each job we&apos;ll note what&apos;s due next.</p>;
  return (
    <ul className="divide-y divide-gray-50">
      {items.map((r) => (
        <li key={r.id} className={`py-2.5 text-sm ${r.dismissed ? "opacity-50" : ""}`}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-medium text-gray-900">{r.service}</p>
              <p className="text-xs text-gray-500">Due {day(r.dueDate)}{r.dueMileage ? ` or ${r.dueMileage.toLocaleString("en-US")} mi` : ""}</p>
              {r.notes && <p className="mt-0.5 text-xs text-gray-500">{r.notes}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-3 print:hidden">
              {!r.dismissed && <Link href={`/portal/dashboard?tab=book&vehicle=${vehicleId}&reminder=${r.id}`} className="text-xs font-semibold text-[#1e2833] underline">Book</Link>}
              <button onClick={() => setDismissed(r.id, !r.dismissed)} className="text-xs text-gray-500 hover:underline">{r.dismissed ? "Restore" : "Dismiss"}</button>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}
