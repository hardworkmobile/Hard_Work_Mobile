"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";

type Suggestion = { placeId: string; text: string; main: string; secondary: string };
export type AddressParts = { line1: string; city: string; state: string; zip: string; full: string };

const newSession = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/**
 * A text input that suggests real addresses as you type. Typing still works on its own
 * if suggestions are unavailable. With onPickParts, a pick also returns street/city/state/zip.
 */
export function AddressAutocomplete({ value, onChange, onPickParts, className, placeholder, required, id, name }: {
  value: string;
  onChange: (v: string) => void;
  onPickParts?: (p: AddressParts) => void;
  className?: string;
  placeholder?: string;
  required?: boolean;
  id?: string;
  name?: string;
}) {
  const [list, setList] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const session = useRef(newSession());
  const typed = useRef(false);
  const req = useRef(0);
  const off = useRef(false); // service unavailable: stop asking

  useEffect(() => {
    const q = value.trim();
    const mine = ++req.current;
    if (!typed.current || off.current || q.length < 4) return;
    const t = setTimeout(() => {
      fetch(`/api/address-suggest?q=${encodeURIComponent(q)}&s=${session.current}`).then((r) => (r.ok ? r.json() : { suggestions: [] }))
        .then((d: { suggestions: Suggestion[]; unavailable?: boolean }) => {
          if (d.unavailable) off.current = true;
          if (mine === req.current) { setList(d.suggestions ?? []); setActive(-1); }
        })
        .catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [value]);

  async function pick(s: Suggestion) {
    setOpen(false); setList([]); typed.current = false;
    onChange(s.text);
    if (onPickParts) {
      const r = await fetch(`/api/address-suggest?place=${encodeURIComponent(s.placeId)}&s=${session.current}`).then((x) => x.json()).catch(() => null);
      if (r?.parts) onPickParts(r.parts);
    }
    session.current = newSession(); // a pick ends the billing session
  }

  const shown = value.trim().length >= 4 ? list : [];
  return (
    <div className="relative">
      <input
        id={id}
        name={name}
        value={value}
        required={required}
        placeholder={placeholder}
        className={className}
        autoComplete="street-address"
        onChange={(e) => { typed.current = true; onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!open || !shown.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, shown.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === "Enter" && active >= 0) { e.preventDefault(); pick(shown[active]); }
          else if (e.key === "Escape") setOpen(false);
        }}
      />
      {open && shown.length > 0 && (
        <ul className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-lg border border-gray-200 bg-white text-sm shadow-lg">
          {shown.map((s, i) => (
            <li key={s.placeId}>
              <button type="button" onMouseDown={(e) => { e.preventDefault(); pick(s); }}
                className={`flex w-full items-start gap-2 px-3 py-2 text-left hover:bg-gray-50 ${i === active ? "bg-gray-50" : ""}`}>
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                <span className="min-w-0"><span className="block truncate font-medium text-gray-900">{s.main}</span><span className="block truncate text-xs text-gray-500">{s.secondary}</span></span>
              </button>
            </li>
          ))}
          <li className="px-3 py-1 text-right text-[10px] text-gray-400">Powered by Google</li>
        </ul>
      )}
    </div>
  );
}
