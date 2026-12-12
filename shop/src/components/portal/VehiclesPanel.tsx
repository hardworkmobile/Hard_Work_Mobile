"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, cardCls, inputCls, labelCls, primaryBtn, fmtDate } from "./ui";

export type PortalVehicle = {
  id: string; year: number; make: string; model: string; trim: string | null; vin: string | null;
  licensePlate: string | null; color: string | null; mileage: number | null;
  history: { id: string; number: string; service: string; completedAt: string | null }[];
  nextService: { service: string; dueDate: string } | null;
};

export function VehiclesPanel({ vehicles }: { vehicles: PortalVehicle[] }) {
  const [adding, setAdding] = useState(vehicles.length === 0);
  return (
    <div className="space-y-4">
      {vehicles.map((v) => <VehicleCard key={v.id} v={v} />)}
      {adding ? <AddVehicle onDone={() => setAdding(false)} /> : (
        <button onClick={() => setAdding(true)} className={primaryBtn}>+ Add a Vehicle</button>
      )}
    </div>
  );
}

function VehicleCard({ v }: { v: PortalVehicle }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [mileage, setMileage] = useState(v.mileage?.toString() ?? "");
  const [color, setColor] = useState(v.color ?? "");
  const [plate, setPlate] = useState(v.licensePlate ?? "");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true); setMsg("");
    const miles = mileage.trim() === "" ? null : Number(mileage.replace(/,/g, ""));
    if (miles !== null && (!Number.isInteger(miles) || miles < 0)) { setBusy(false); return setMsg("Mileage must be a whole number."); }
    const r = await api(`/api/portal/vehicles/${v.id}`, "PATCH", { mileage: miles, color, licensePlate: plate });
    setBusy(false);
    if (!r.ok) return setMsg(r.error ?? "Could not save.");
    setEditing(false); router.refresh();
  }

  return (
    <div className={cardCls}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-gray-900">{v.year} {v.make} {v.model}{v.trim ? ` ${v.trim}` : ""}</p>
          {v.vin && <p className="mt-0.5 font-mono text-xs text-gray-500">VIN {v.vin}</p>}
          {!editing && (
            <p className="mt-1 text-sm text-gray-500">
              {[v.color, v.mileage != null ? `${v.mileage.toLocaleString()} mi` : null, v.licensePlate ? `Plate ${v.licensePlate}` : null].filter(Boolean).join(" · ") || "Add mileage, color or plate"}
            </p>
          )}
        </div>
        {!editing && <button onClick={() => setEditing(true)} className="text-sm font-medium text-[#1e2833] hover:underline">Edit</button>}
      </div>

      {editing && (
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div><label className={labelCls}>Mileage</label><input value={mileage} onChange={(e) => setMileage(e.target.value)} inputMode="numeric" className={inputCls} /></div>
            <div><label className={labelCls}>Color</label><input value={color} onChange={(e) => setColor(e.target.value)} maxLength={40} className={inputCls} /></div>
            <div><label className={labelCls}>Plate</label><input value={plate} onChange={(e) => setPlate(e.target.value)} maxLength={12} className={inputCls} /></div>
          </div>
          {msg && <p className="text-sm text-red-600">{msg}</p>}
          <div className="flex gap-2">
            <button onClick={save} disabled={busy} className={primaryBtn}>{busy ? "Saving…" : "Save"}</button>
            <button onClick={() => setEditing(false)} className="rounded-lg px-4 py-2.5 text-sm text-gray-500 hover:bg-gray-100">Cancel</button>
          </div>
        </div>
      )}

      {v.nextService && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          Next: <span className="font-semibold">{v.nextService.service}</span> · due {new Date(v.nextService.dueDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })}
        </p>
      )}
      <Link href={`/portal/dashboard/vehicles/${v.id}`} className="mt-3 inline-block text-sm font-semibold text-[#1e2833] underline">Recalls, upcoming service &amp; full history →</Link>

      {v.history.length > 0 && (
        <div className="mt-4 border-t border-gray-100 pt-3">
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-400">Service history</p>
          <ul className="space-y-1">
            {v.history.map((h) => (
              <li key={h.id} className="flex justify-between gap-3 text-sm">
                <Link href={`/portal/dashboard/jobs/${h.id}`} className="truncate text-[#1e2833] hover:underline">{h.service}</Link>
                <span className="shrink-0 text-gray-400">{fmtDate(h.completedAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function AddVehicle({ onDone }: { onDone: () => void }) {
  const router = useRouter();
  const [f, setF] = useState({ vin: "", year: "", make: "", model: "", trim: "", color: "", mileage: "", licensePlate: "" });
  const [msg, setMsg] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function decode(vin: string) {
    if (!/^[A-HJ-NPR-Z0-9]{17}$/i.test(vin)) return;
    setNote("Looking up your VIN…");
    try {
      const res = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${encodeURIComponent(vin)}?format=json`);
      const r = ((await res.json()).Results?.[0] ?? {}) as Record<string, string>;
      if (r.Make && r.Model && r.ModelYear) {
        setF((cur) => ({ ...cur, vin: vin.toUpperCase(), year: r.ModelYear, make: titleCase(r.Make), model: r.Model, trim: r.Trim ?? cur.trim }));
        setNote("Filled in from your VIN. Check it looks right.");
      } else setNote("We couldn't read that VIN. Fill in the details below.");
    } catch { setNote("VIN lookup is unavailable. Fill in the details below."); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg("");
    const payload: Record<string, unknown> = { year: Number(f.year), make: f.make, model: f.model };
    if (f.vin.trim()) payload.vin = f.vin.trim();
    if (f.trim.trim()) payload.trim = f.trim.trim();
    if (f.color.trim()) payload.color = f.color.trim();
    if (f.licensePlate.trim()) payload.licensePlate = f.licensePlate.trim();
    if (f.mileage.trim()) payload.mileage = Number(f.mileage.replace(/,/g, ""));
    const r = await api<{ duplicate?: boolean }>("/api/portal/vehicles", "POST", payload);
    setBusy(false);
    if (!r.ok) return setMsg(r.error ?? "Could not add that vehicle.");
    router.refresh(); onDone();
  }

  return (
    <form onSubmit={submit} className={`${cardCls} space-y-3`}>
      <h3 className="font-semibold text-gray-900">Add a vehicle</h3>
      <div>
        <label className={labelCls}>VIN (optional, fills in the rest)</label>
        <input value={f.vin} onChange={(e) => { set("vin")(e); decode(e.target.value.trim()); }} maxLength={17} autoCapitalize="characters" className={`${inputCls} font-mono`} placeholder="17 characters, on the dash or door jamb" />
        {note && <p className="mt-1 text-xs text-gray-500">{note}</p>}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div><label className={labelCls}>Year</label><input value={f.year} onChange={set("year")} required inputMode="numeric" maxLength={4} className={inputCls} /></div>
        <div className="col-span-2"><label className={labelCls}>Make</label><input value={f.make} onChange={set("make")} required maxLength={60} className={inputCls} /></div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className={labelCls}>Model</label><input value={f.model} onChange={set("model")} required maxLength={60} className={inputCls} /></div>
        <div><label className={labelCls}>Trim (optional)</label><input value={f.trim} onChange={set("trim")} maxLength={60} className={inputCls} /></div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div><label className={labelCls}>Mileage</label><input value={f.mileage} onChange={set("mileage")} inputMode="numeric" className={inputCls} /></div>
        <div><label className={labelCls}>Color</label><input value={f.color} onChange={set("color")} maxLength={40} className={inputCls} /></div>
        <div><label className={labelCls}>Plate</label><input value={f.licensePlate} onChange={set("licensePlate")} maxLength={12} className={inputCls} /></div>
      </div>
      {msg && <p className="text-sm text-red-600">{msg}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className={primaryBtn}>{busy ? "Adding…" : "Add Vehicle"}</button>
        <button type="button" onClick={onDone} className="rounded-lg px-4 py-2.5 text-sm text-gray-500 hover:bg-gray-100">Cancel</button>
      </div>
    </form>
  );
}

function titleCase(s: string) {
  return s.length <= 3 ? s.toUpperCase() : s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}
