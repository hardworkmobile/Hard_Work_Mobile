"use client";

import { useState, useEffect, useRef } from "react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Search, X, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { decodeVin, VIN_PATTERN } from "@/lib/vin-decode";
import { formatPhone } from "@/lib/utils";

interface Customer {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  vehicles: Vehicle[];
}

interface Vehicle {
  id: string;
  year: number;
  make: string;
  model: string;
  trim: string | null;
  licensePlate: string | null;
  mileage?: number | null;
}

interface Props {
  defaultCustomerId?: string;
  defaultVehicleId?: string;
  onCustomerChange: (customerId: string) => void;
  onVehicleChange: (vehicleId: string) => void;
  /** The picked vehicle (for its mileage on file), or null. */
  onVehicleInfo?: (vehicle: Vehicle | null) => void;
}

const currentYear = new Date().getFullYear();
const blankCustomer = { firstName: "", lastName: "", phone: "", email: "" };
const blankVehicle = { vin: "", year: String(currentYear), make: "", model: "", trim: "" };

export function CustomerVehiclePicker({
  defaultCustomerId,
  defaultVehicleId,
  onCustomerChange,
  onVehicleChange,
  onVehicleInfo,
}: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Customer[]>([]);
  const [selected, setSelected] = useState<Customer | null>(null);
  const [vehicleId, setVehicleId] = useState(defaultVehicleId ?? "");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const [newCust, setNewCust] = useState<typeof blankCustomer | null>(null);
  const [newVeh, setNewVeh] = useState<typeof blankVehicle | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ text: string; existingId?: string } | null>(null);
  const [vinNote, setVinNote] = useState("");

  function chooseVehicle(c: Customer | null, id: string) {
    setVehicleId(id);
    onVehicleChange(id);
    onVehicleInfo?.(c?.vehicles?.find((v) => v.id === id) ?? null);
  }

  async function loadCustomer(id: string) {
    const c: Customer = await fetch(`/api/customers/${id}`).then((r) => r.json());
    pickCustomer(c);
  }

  // Quick-add a customer without leaving the work order.
  async function createCustomer() {
    if (!newCust) return;
    setBusy(true); setErr(null);
    const res = await fetch("/api/customers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(newCust) });
    const r = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      const msg = r.issues ? "Fill in first name, last name and a phone number." : r.error ?? "Couldn't add the customer.";
      return setErr({ text: msg, existingId: r.existingCustomerId });
    }
    setNewCust(null);
    pickCustomer({ ...r, vehicles: [] });
    setNewVeh(blankVehicle); // a new customer always needs a vehicle next
  }

  async function onVin(raw: string) {
    setNewVeh((v) => (v ? { ...v, vin: raw.toUpperCase() } : v));
    if (!VIN_PATTERN.test(raw.trim())) { setVinNote(""); return; }
    setVinNote("Looking up VIN…");
    const d = await decodeVin(raw);
    if (!d) return setVinNote("Couldn't decode that VIN. Fill in the details.");
    setNewVeh((v) => (v ? { ...v, vin: d.vin, year: String(d.year), make: d.make, model: d.model, trim: d.trim ?? "" } : v));
    setVinNote(`${d.year} ${d.make} ${d.model} — check it looks right.`);
  }

  async function createVehicle() {
    if (!newVeh || !selected) return;
    setBusy(true); setErr(null);
    const payload: Record<string, unknown> = { year: Number(newVeh.year), make: newVeh.make.trim(), model: newVeh.model.trim() };
    if (newVeh.vin.trim()) payload.vin = newVeh.vin.trim();
    if (newVeh.trim.trim()) payload.trim = newVeh.trim.trim();
    const res = await fetch(`/api/customers/${selected.id}/vehicles`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const r = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setErr({ text: "Add a year, make and model." });
    const updated = { ...selected, vehicles: [...(selected.vehicles ?? []), r] };
    setSelected(updated);
    setNewVeh(null); setVinNote("");
    chooseVehicle(updated, r.id);
  }

  // Load default customer on mount
  useEffect(() => {
    if (defaultCustomerId) {
      fetch(`/api/customers/${defaultCustomerId}`)
        .then((r) => r.json())
        .then((c: Customer) => {
          setSelected(c);
          onCustomerChange(c.id);
          if (defaultVehicleId) chooseVehicle(c, defaultVehicleId);
        });
    }
  }, []);

  // Search customers
  useEffect(() => {
    if (query.length < 2) { setResults([]); return; }
    const t = setTimeout(() => {
      fetch(`/api/customers?q=${encodeURIComponent(query)}&limit=8`)
        .then((r) => r.json())
        .then((data) => setResults(data.customers ?? []));
    }, 200);
    return () => clearTimeout(t);
  }, [query]);

  // Close dropdown on outside click
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  function pickCustomer(c: Customer) {
    setSelected(c);
    setQuery("");
    setResults([]);
    setOpen(false);
    const firstVehicle = c.vehicles?.[0]?.id ?? "";
    onCustomerChange(c.id);
    chooseVehicle(c, firstVehicle);
    setErr(null);
  }

  function clear() {
    setSelected(null);
    setQuery("");
    setNewVeh(null);
    onCustomerChange("");
    chooseVehicle(null, "");
  }

  return (
    <div className="space-y-4">
      {/* Customer search */}
      <div className="space-y-1">
        <label className="text-sm font-medium text-gray-700">Customer *</label>
        {selected ? (
          <div className="flex items-center justify-between rounded-md border border-gray-300 bg-gray-50 px-3 py-2">
            <div>
              <span className="font-medium text-gray-900">
                {selected.firstName} {selected.lastName}
              </span>
              <span className="ml-2 text-sm text-gray-500">{formatPhone(selected.phone)}</span>
            </div>
            <button type="button" onClick={clear} className="text-gray-400 hover:text-gray-600">
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div ref={ref} className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input
              value={query}
              onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
              onFocus={() => setOpen(true)}
              placeholder="Search by name or phone…"
              className="pl-9"
            />
            {!newCust && (
              <button type="button" onClick={() => { setNewCust({ ...blankCustomer, ...(/^[\d\s()+-]{7,}$/.test(query) ? { phone: query } : (() => { const [f, ...l] = query.trim().split(/\s+/); return { firstName: f ?? "", lastName: l.join(" ") }; })()) }); setOpen(false); }}
                className="mt-1.5 inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline">
                <Plus className="h-3.5 w-3.5" /> New customer
              </button>
            )}
            {newCust && (
              <div className="mt-2 space-y-2 rounded-md bg-gray-50 p-3">
                <div className="grid grid-cols-2 gap-2">
                  <Input value={newCust.firstName} onChange={(e) => setNewCust({ ...newCust, firstName: e.target.value })} placeholder="First name" autoFocus />
                  <Input value={newCust.lastName} onChange={(e) => setNewCust({ ...newCust, lastName: e.target.value })} placeholder="Last name" />
                  <Input value={newCust.phone} onChange={(e) => setNewCust({ ...newCust, phone: e.target.value })} placeholder="Phone" type="tel" inputMode="tel" />
                  <Input value={newCust.email} onChange={(e) => setNewCust({ ...newCust, email: e.target.value })} placeholder="Email (optional)" type="email" inputMode="email" />
                </div>
                {err && (
                  <p className="text-sm text-red-600">{err.text}{" "}
                    {err.existingId && <button type="button" onClick={() => { setNewCust(null); loadCustomer(err.existingId!); }} className="font-semibold underline">Use that customer</button>}
                  </p>
                )}
                <div className="flex gap-2">
                  <Button type="button" size="sm" onClick={createCustomer} disabled={busy}>{busy ? "Adding…" : "Add Customer"}</Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => { setNewCust(null); setErr(null); }}>Cancel</Button>
                </div>
              </div>
            )}
            {open && results.length > 0 && (
              <ul className="absolute z-10 mt-1 w-full rounded-md border border-gray-200 bg-white shadow-lg">
                {results.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => pickCustomer(c)}
                      className="flex w-full items-center justify-between px-3 py-2 text-sm hover:bg-gray-50"
                    >
                      <span className="font-medium">
                        {c.lastName}, {c.firstName}
                      </span>
                      <span className="text-gray-400">{formatPhone(c.phone)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Vehicle picker */}
      {selected && (
        <div className="space-y-1">
          <label className="text-sm font-medium text-gray-700">Vehicle *</label>
          {newVeh ? (
            <div className="space-y-2 rounded-md bg-gray-50 p-3">
              <Input value={newVeh.vin} onChange={(e) => onVin(e.target.value)} placeholder="VIN (optional, fills the rest)" maxLength={17} className="font-mono uppercase" autoComplete="off" />
              {vinNote && <p className="text-xs text-gray-500">{vinNote}</p>}
              <div className="grid grid-cols-[5rem_1fr_1fr] gap-2">
                <Input value={newVeh.year} onChange={(e) => setNewVeh({ ...newVeh, year: e.target.value })} placeholder="Year" inputMode="numeric" />
                <Input value={newVeh.make} onChange={(e) => setNewVeh({ ...newVeh, make: e.target.value })} placeholder="Make" />
                <Input value={newVeh.model} onChange={(e) => setNewVeh({ ...newVeh, model: e.target.value })} placeholder="Model" />
              </div>
              {err && <p className="text-sm text-red-600">{err.text}</p>}
              <div className="flex gap-2">
                <Button type="button" size="sm" onClick={createVehicle} disabled={busy}>{busy ? "Adding…" : "Add Vehicle"}</Button>
                {(selected.vehicles?.length ?? 0) > 0 && <Button type="button" size="sm" variant="ghost" onClick={() => { setNewVeh(null); setErr(null); setVinNote(""); }}>Cancel</Button>}
              </div>
            </div>
          ) : selected.vehicles?.length === 0 ? (
            <button type="button" onClick={() => setNewVeh(blankVehicle)} className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline">
              <Plus className="h-3.5 w-3.5" /> Add their vehicle
            </button>
          ) : (
            <>
            <Select
              value={vehicleId}
              onChange={(e) => chooseVehicle(selected, e.target.value)}
            >
              <option value="">Select a vehicle…</option>
              {selected.vehicles?.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.year} {v.make} {v.model}
                  {v.trim ? ` ${v.trim}` : ""}
                  {v.licensePlate ? ` · ${v.licensePlate.toUpperCase()}` : ""}
                </option>
              ))}
            </Select>
            <button type="button" onClick={() => setNewVeh(blankVehicle)} className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline">
              <Plus className="h-3.5 w-3.5" /> New vehicle
            </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
