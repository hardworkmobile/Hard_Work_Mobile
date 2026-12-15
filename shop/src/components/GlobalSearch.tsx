"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X, User, Car, ClipboardList, FileText } from "lucide-react";

type Hit = { kind: "customer" | "vehicle" | "job" | "invoice"; id: string; title: string; sub: string; href: string };
const ICON = { customer: User, vehicle: Car, job: ClipboardList, invoice: FileText };

/** Search everything from anywhere in the shop app. Press "/" on a keyboard to jump here. */
export function GlobalSearch({ onNavigate, autoFocus = false }: { onNavigate?: () => void; autoFocus?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<{ q: string; results: Hit[] }>({ q: "", results: [] });
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const req = useRef(0);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) && !t.isContentEditable && input.current?.offsetParent) {
        e.preventDefault(); input.current.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const term = q.trim();
    const mine = ++req.current;
    if (term.length < 2) return;
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(term)}`).then((r) => (r.ok ? r.json() : { results: [] }))
        .then((d: { results: Hit[] }) => { if (mine === req.current) { setHits({ q: term, results: d.results ?? [] }); setActive(0); } })
        .catch(() => {});
    }, 180);
    return () => clearTimeout(t);
  }, [q]);

  const results = q.trim().length >= 2 ? hits.results : [];
  function go(h: Hit) { setQ(""); setOpen(false); onNavigate?.(); router.push(h.href); }

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
      <input
        ref={input}
        value={q}
        autoFocus={autoFocus}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === "Enter" && results[active]) { e.preventDefault(); go(results[active]); }
          else if (e.key === "Escape") { setQ(""); input.current?.blur(); }
        }}
        placeholder="Search name, phone, plate, VIN, WO#…"
        className="w-full rounded-md border border-gray-300 bg-white py-1.5 pl-8 pr-7 text-sm placeholder:text-gray-400 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        autoComplete="off"
        enterKeyHint="search"
      />
      {q && <button onMouseDown={(e) => { e.preventDefault(); setQ(""); }} aria-label="Clear" className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400"><X className="h-3.5 w-3.5" /></button>}
      {open && q.trim().length >= 2 && (
        <ul className="absolute left-0 right-0 top-full z-50 mt-1 max-h-[70vh] overflow-y-auto rounded-md border border-gray-200 bg-white text-sm shadow-lg md:w-96">
          {results.length === 0 && hits.q === q.trim() && <li className="px-3 py-2 text-gray-400">No matches</li>}
          {results.map((h, i) => {
            const Icon = ICON[h.kind];
            return (
              <li key={`${h.kind}-${h.id}`}>
                <button onMouseDown={(e) => { e.preventDefault(); go(h); }} className={`flex w-full items-start gap-2 px-3 py-2 text-left hover:bg-blue-50 ${i === active ? "bg-blue-50" : ""}`}>
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-gray-900">{h.title}</span>
                    <span className="block truncate text-xs text-gray-500">{h.sub}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
