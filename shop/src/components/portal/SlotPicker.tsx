"use client";

import { useRef, useState } from "react";
import { inputCls, labelCls } from "./ui";
import { MAX_BOOKING_DAYS_AHEAD, PORTAL_SLOTS } from "@/lib/portal-config";

type Slots = { available: boolean; unknown?: boolean; morning: boolean; afternoon: boolean; evening: boolean };
const isoDate = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(d);

/** Date input + the three slots, greyed out when the calendar says they're taken. */
export function SlotPicker({ minDaysAhead = 0, value, onChange }: {
  minDaysAhead?: number;
  value: { date: string; slot: string };
  onChange: (v: { date: string; slot: string }) => void;
}) {
  const [{ min, max }] = useState(() => ({
    min: isoDate(new Date(Date.now() + minDaysAhead * 86400000)),
    max: isoDate(new Date(Date.now() + MAX_BOOKING_DAYS_AHEAD * 86400000)),
  }));
  const [slots, setSlots] = useState<Slots | null>(null);
  const [checking, setChecking] = useState(false);
  const req = useRef(0);

  function pick(date: string) {
    onChange({ date, slot: "" });
    const mine = ++req.current;
    if (!date) { setSlots(null); return; }
    setChecking(true);
    fetch(`/api/portal/availability?date=${date}`).then((r) => r.json())
      .then((s: Slots) => { if (mine === req.current) setSlots(s); })
      .catch(() => { if (mine === req.current) setSlots({ available: false, unknown: true, morning: true, afternoon: true, evening: true }); })
      .finally(() => { if (mine === req.current) setChecking(false); });
  }

  return (
    <div className="space-y-2">
      <div>
        <label className={labelCls}>Date</label>
        <input type="date" value={value.date} min={min} max={max} onChange={(e) => pick(e.target.value)} className={inputCls} />
      </div>
      {value.date && (
        <div>
          <label className={labelCls}>Time</label>
          {checking ? <p className="text-sm text-gray-400">Checking the calendar…</p>
            : slots?.unknown ? <p className="text-sm text-red-600">We can&apos;t check the calendar right now. Please call (484) 593-3875.</p>
            : (
              <div className="grid grid-cols-3 gap-2">
                {PORTAL_SLOTS.map((s) => {
                  const taken = !slots || slots[s.value];
                  const on = value.slot === s.value;
                  return (
                    <button key={s.value} type="button" disabled={taken} onClick={() => onChange({ ...value, slot: s.value })}
                      className={`rounded-lg border px-2 py-2 text-left text-xs ${on ? "border-[#d4af37] bg-amber-50" : "border-gray-200"} ${taken ? "cursor-not-allowed opacity-40" : "hover:border-[#d4af37]"}`}>
                      <span className="block font-semibold text-gray-900">{s.label}</span>
                      <span className="text-gray-500">{taken ? "Taken" : s.desc}</span>
                    </button>
                  );
                })}
              </div>
            )}
        </div>
      )}
    </div>
  );
}
