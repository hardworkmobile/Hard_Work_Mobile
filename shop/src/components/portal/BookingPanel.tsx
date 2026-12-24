"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, cardCls, inputCls, labelCls, primaryBtn } from "./ui";
import { MAX_BOOKING_DAYS_AHEAD, PORTAL_SERVICES, PORTAL_SLOTS } from "@/lib/portal-config";
import { AddressAutocomplete } from "@/components/AddressAutocomplete";

type Veh = { id: string; label: string };
type Slots = { available: boolean; unknown?: boolean; morning: boolean; afternoon: boolean; evening: boolean };

function isoDate(d: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(d);
}

export function BookingPanel({
  vehicles, defaultAddress, hasEmail, onGoVehicles, onDone, prefill,
}: { vehicles: Veh[]; defaultAddress: string; hasEmail: boolean; onGoVehicles: () => void; onDone: () => void; prefill?: { vehicleId?: string; details?: string } }) {
  const router = useRouter();
  const [{ today, last }] = useState(() => ({
    today: isoDate(new Date(Date.now() + 86400000)), // earliest: tomorrow
    last: isoDate(new Date(Date.now() + MAX_BOOKING_DAYS_AHEAD * 86400000)),
  }));
  const reqId = useRef(0);
  const [f, setF] = useState({ vehicleId: prefill?.vehicleId ?? vehicles[0]?.id ?? "", service: "", serviceOther: "", issueDetails: prefill?.details ?? "", date: "", slot: "", address: defaultAddress });
  const [slots, setSlots] = useState<Slots | null>(null);
  const [checking, setChecking] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [openings, setOpenings] = useState<{ date: string; slot: string }[] | null>(null);

  useEffect(() => {
    fetch("/api/portal/openings").then((r) => (r.ok ? r.json() : { openings: [] }))
      .then((d) => setOpenings(d.openings ?? []))
      .catch(() => setOpenings([]));
  }, []);

  function takeOpening(o: { date: string; slot: string }) {
    pickDate(o.date);
    setF((c) => ({ ...c, date: o.date, slot: o.slot }));
  }

  function pickDate(date: string) {
    setF((c) => ({ ...c, date, slot: "" }));
    const mine = ++reqId.current;
    if (!date) { setSlots(null); setChecking(false); return; }
    setChecking(true);
    fetch(`/api/portal/availability?date=${date}`).then((r) => r.json())
      .then((s: Slots) => { if (mine === reqId.current) setSlots(s); })
      .catch(() => { if (mine === reqId.current) setSlots({ available: false, unknown: true, morning: true, afternoon: true, evening: true }); })
      .finally(() => { if (mine === reqId.current) setChecking(false); });
  }

  if (!hasEmail) return <div className={cardCls}><p className="text-sm text-gray-600">Add an email to your account (Account tab) before booking, so we can send your confirmation.</p></div>;
  if (vehicles.length === 0) return (
    <div className={cardCls}>
      <p className="text-sm text-gray-600">Add a vehicle first so we know what we&apos;re working on.</p>
      <button onClick={onGoVehicles} className={`${primaryBtn} mt-3`}>Add a Vehicle</button>
    </div>
  );
  if (sent) return (
    <div className={`${cardCls} text-center`}>
      <p className="text-lg font-semibold text-gray-900">Request sent</p>
      <p className="mt-1 text-sm text-gray-500">We&apos;ll confirm your appointment shortly. You can follow it under Requests.</p>
      <button onClick={onDone} className={`${primaryBtn} mt-4`}>View Requests</button>
    </div>
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg("");
    const r = await api("/api/portal/booking", "POST", {
      vehicleId: f.vehicleId, service: f.service,
      serviceOther: f.service === "Other" ? f.serviceOther : undefined,
      issueDetails: f.issueDetails || undefined,
      preferredDate: f.date, preferredTimeSlot: f.slot, serviceAddress: f.address,
    });
    setBusy(false);
    if (!r.ok) return setMsg(r.error ?? "Could not send your request.");
    setSent(true); router.refresh();
  }
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const noneOpen = slots?.available && PORTAL_SLOTS.every((s) => slots[s.value]);

  return (
    <form onSubmit={submit} className={`${cardCls} space-y-4`}>
      <h3 className="font-semibold text-gray-900">Request an appointment</h3>
      <div>
        <label className={labelCls}>Vehicle</label>
        <select value={f.vehicleId} onChange={set("vehicleId")} required className={inputCls}>
          {vehicles.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
        </select>
      </div>
      <div>
        <label className={labelCls}>What do you need?</label>
        <select value={f.service} onChange={set("service")} required className={inputCls}>
          <option value="">Choose a service…</option>
          {PORTAL_SERVICES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      {f.service === "Other" && (
        <div><label className={labelCls}>Describe the job</label><input value={f.serviceOther} onChange={set("serviceOther")} required maxLength={200} className={inputCls} /></div>
      )}
      <div>
        <label className={labelCls}>What&apos;s going on? (symptoms, noises, warning lights)</label>
        <textarea value={f.issueDetails} onChange={set("issueDetails")} rows={3} maxLength={2000} className={inputCls} />
      </div>
      {openings && openings.length > 0 && (
        <div>
          <label className={labelCls}>Next openings</label>
          <div className="flex flex-wrap gap-2">
            {openings.map((o) => {
              const on = f.date === o.date && f.slot === o.slot;
              const day = new Date(`${o.date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
              const label = PORTAL_SLOTS.find((x) => x.value === o.slot)?.label ?? o.slot;
              return (
                <button key={o.date + o.slot} type="button" onClick={() => takeOpening(o)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium ${on ? "border-[#1e2833] bg-[#1e2833] text-white" : "border-gray-300 text-gray-700 hover:border-[#d4af37]"}`}>
                  {day} · {label}
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-xs text-gray-400">Tap one, or pick any date below.</p>
        </div>
      )}
      <div>
        <label className={labelCls}>Date</label>
        <input type="date" value={f.date} min={today} max={last} onChange={(e) => pickDate(e.target.value)} required className={inputCls} />
      </div>
      {f.date && (
        <div>
          <label className={labelCls}>Time</label>
          {checking ? <p className="text-sm text-gray-400">Checking the calendar…</p>
            : slots?.unknown ? <p className="text-sm text-amber-700">We can&apos;t check the calendar right now. Please call us to book.</p>
            : (
              <div className="grid grid-cols-3 gap-2">
                {PORTAL_SLOTS.map((s) => {
                  const taken = !slots || !slots.available || slots[s.value];
                  const on = f.slot === s.value;
                  return (
                    <button key={s.value} type="button" disabled={taken} onClick={() => setF({ ...f, slot: s.value })}
                      className={`rounded-lg border px-2 py-2.5 text-center text-sm ${taken ? "cursor-not-allowed border-gray-100 bg-gray-50 text-gray-300 line-through" : on ? "border-[#1e2833] bg-[#1e2833] text-white" : "border-gray-300 text-gray-700 hover:border-[#d4af37]"}`}>
                      <span className="block font-semibold">{s.label}</span><span className="block text-xs opacity-80">{s.desc}</span>
                    </button>
                  );
                })}
              </div>
            )}
          {noneOpen && <p className="mt-2 text-sm text-gray-500">Nothing open that day. Try another date.</p>}
        </div>
      )}
      <div>
        <label className={labelCls}>Where should we come?</label>
        <AddressAutocomplete value={f.address} onChange={(v) => setF((c) => ({ ...c, address: v }))} required className={inputCls} placeholder="123 Main St, West Chester, PA 19380" />
      </div>
      {msg && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-600">{msg}</p>}
      <button type="submit" disabled={busy || !f.slot} className={`${primaryBtn} w-full`}>{busy ? "Sending…" : "Send Request"}</button>
      <p className="text-center text-xs text-gray-400">This is a request, not a confirmed appointment. We&apos;ll confirm it shortly.</p>
    </form>
  );
}
