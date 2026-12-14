"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";

type A = { label: string; address: string };

/**
 * One-tap address choices for a customer. With `fillIfEmpty`, the first one
 * (their saved address, else their latest job location) fills an empty field.
 */
export function AddressChoices({ customerId, current, onPick, fillIfEmpty = false }: {
  customerId: string; current: string; onPick: (address: string) => void; fillIfEmpty?: boolean;
}) {
  const [list, setList] = useState<{ customerId: string; items: A[] }>({ customerId: "", items: [] });
  // Latest field value, so auto-fill never overwrites something already typed.
  const currentRef = useRef(current);
  useEffect(() => { currentRef.current = current; }, [current]);

  useEffect(() => {
    if (!customerId) return;
    let live = true;
    fetch(`/api/customers/${customerId}/addresses`).then((r) => (r.ok ? r.json() : { addresses: [] }))
      .then((d: { addresses: A[] }) => {
        if (!live) return;
        setList({ customerId, items: d.addresses ?? [] });
        if (fillIfEmpty && d.addresses?.[0] && !currentRef.current.trim()) onPick(d.addresses[0].address);
      })
      .catch(() => {});
    return () => { live = false; };
    // Only refetch when the customer changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId]);

  const items = list.customerId === customerId ? list.items : [];
  if (!items.length) return null;
  const norm = (s: string) => s.trim().toLowerCase();
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {items.map((a) => (
        <button key={a.address} type="button" onClick={() => onPick(a.address)} title={a.label}
          className={`flex max-w-full items-center gap-1 rounded-full border px-2.5 py-1 text-xs ${norm(current) === norm(a.address) ? "border-blue-500 bg-blue-50 text-blue-800" : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50"}`}>
          <MapPin className="h-3 w-3 shrink-0" />
          <span className="truncate">{a.address}</span>
        </button>
      ))}
    </div>
  );
}
