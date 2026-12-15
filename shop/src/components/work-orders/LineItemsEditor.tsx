"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Trash2, Plus, X, Pencil } from "lucide-react";
import { LineItemType } from "@/generated/prisma";

interface LineItem {
  id: string;
  type: LineItemType;
  description: string;
  partNumber: string | null;
  quantity: number;
  unitPrice: number;
  total: number;
}

interface Props {
  workOrderId: string;
  initialItems: LineItem[];
  editable: boolean;
}

type Draft = { type: LineItemType; description: string; partNumber: string; quantity: string; unitPrice: string };
type Suggestion = { type: LineItemType; description: string; partNumber: string | null; quantity: number; unitPrice: number; uses: number };

const TYPE_LABELS: Record<LineItemType, string> = {
  LABOR: "Labor",
  PART: "Part",
  FLUID: "Fluid",
  SUBLET: "Sublet",
  FEE: "Fee",
};

const DEFAULT_LABOR_RATE = 100;
const BLANK: Draft = { type: "LABOR", description: "", partNumber: "", quantity: "1", unitPrice: String(DEFAULT_LABOR_RATE) };

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
}

/** Description box that suggests line items used on past jobs. Picking one fills the whole row. */
function DescriptionInput({ value, type, onChange, onPick }: {
  value: string; type: LineItemType; onChange: (v: string) => void; onPick: (s: Suggestion) => void;
}) {
  const [list, setList] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const req = useRef(0);

  useEffect(() => {
    const q = value.trim();
    const mine = ++req.current;
    if (q.length < 2) return;
    const t = setTimeout(() => {
      fetch(`/api/line-items/suggest?q=${encodeURIComponent(q)}`).then((r) => (r.ok ? r.json() : { suggestions: [] }))
        .then((d: { suggestions: Suggestion[] }) => {
          if (mine !== req.current) return;
          // Don't offer back exactly what's already typed.
          setList((d.suggestions ?? []).filter((s) => s.description.toLowerCase() !== q.toLowerCase()));
          setActive(-1);
        })
        .catch(() => {});
    }, 200);
    return () => clearTimeout(t);
  }, [value]);

  const shown = value.trim().length >= 2 ? list : [];
  function pick(s: Suggestion) { onPick(s); setOpen(false); setList([]); }

  return (
    <div className="relative">
      <Input
        value={value}
        onChange={(e) => { onChange(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (!open || !shown.length) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, shown.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === "Enter" && active >= 0) { e.preventDefault(); pick(shown[active]); }
          else if (e.key === "Escape") setOpen(false);
        }}
        placeholder={type === "LABOR" ? "Brake pads, diagnostics…" : "Part description"}
        className="h-8 text-sm"
        autoFocus
        autoComplete="off"
      />
      {open && shown.length > 0 && (
        <ul className="absolute left-0 top-full z-20 mt-1 w-[min(28rem,80vw)] overflow-hidden rounded-md border border-gray-200 bg-white text-sm shadow-lg">
          <li className="bg-gray-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400">From past jobs</li>
          {shown.map((s, i) => (
            <li key={s.description}>
              <button type="button" onMouseDown={(e) => { e.preventDefault(); pick(s); }}
                className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-blue-50 ${i === active ? "bg-blue-50" : ""}`}>
                <span className="min-w-0">
                  <span className="block truncate text-gray-900">{s.description}</span>
                  <span className="text-xs text-gray-400">{TYPE_LABELS[s.type]}{s.partNumber ? ` · #${s.partNumber}` : ""} · used {s.uses}×</span>
                </span>
                <span className="shrink-0 text-xs text-gray-600">{s.quantity} × {fmt(s.unitPrice)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function LineItemsEditor({ workOrderId, initialItems, editable }: Props) {
  const router = useRouter();
  const [items, setItems] = useState<LineItem[]>(initialItems);
  // null = not editing; "new" = adding a row; otherwise the id of the row being edited
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(BLANK);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const subtotal = items.reduce((s, i) => s + i.total, 0);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  function startAdd() { setDraft(BLANK); setError(""); setEditing("new"); }
  function startEdit(item: LineItem) {
    if (!editable) return;
    setDraft({ type: item.type, description: item.description, partNumber: item.partNumber ?? "", quantity: String(item.quantity), unitPrice: String(item.unitPrice) });
    setError("");
    setEditing(item.id);
  }
  function cancel() { setEditing(null); setError(""); }

  async function save() {
    const qty = parseFloat(draft.quantity);
    const price = parseFloat(draft.unitPrice);
    if (!draft.description.trim()) return setError("Add a description.");
    if (!(qty > 0) || !(price >= 0)) return setError("Check the quantity and price.");
    setSaving(true); setError("");
    const isNew = editing === "new";
    const res = await fetch(`/api/work-orders/${workOrderId}/line-items${isNew ? "" : `/${editing}`}`, {
      method: isNew ? "POST" : "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: draft.type, description: draft.description.trim(), partNumber: draft.partNumber.trim() || null, quantity: qty, unitPrice: price }),
    });
    const r = await res.json().catch(() => ({}));
    setSaving(false);
    if (!res.ok) return setError(r.error && r.error !== "Validation failed" ? r.error : "Couldn't save that line.");
    setItems((prev) => (isNew ? [...prev, r] : prev.map((i) => (i.id === r.id ? r : i))));
    if (isNew) setDraft(BLANK); // stay in add mode for the next line
    else setEditing(null);
    router.refresh();
  }

  async function deleteItem(id: string) {
    if (!confirm("Remove this line item?")) return;
    const res = await fetch(`/api/work-orders/${workOrderId}/line-items/${id}`, { method: "DELETE" });
    if (res.ok) { setItems((prev) => prev.filter((i) => i.id !== id)); if (editing === id) setEditing(null); router.refresh(); }
    else { const r = await res.json().catch(() => ({})); setError(r.error ?? "Couldn't remove that line."); }
  }

  function handleTypeChange(type: LineItemType) {
    setDraft((d) => ({
      ...d,
      type,
      unitPrice: type === "LABOR" ? String(DEFAULT_LABOR_RATE) : d.type === "LABOR" ? "" : d.unitPrice,
      quantity: type === "LABOR" ? d.quantity : "1",
    }));
  }

  const editRow = (key: string) => (
    <tr key={key} className="bg-blue-50">
      <td className="py-2 pr-2">
        <Select value={draft.type} onChange={(e) => handleTypeChange(e.target.value as LineItemType)} className="h-8 text-xs">
          {Object.entries(TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
      </td>
      <td className="py-2 pr-2">
        <DescriptionInput
          value={draft.description}
          type={draft.type}
          onChange={(v) => set({ description: v })}
          onPick={(s) => set({ type: s.type, description: s.description, partNumber: s.partNumber ?? "", quantity: String(s.quantity), unitPrice: String(s.unitPrice) })}
        />
      </td>
      <td className="py-2 pr-2">
        <Input value={draft.partNumber} onChange={(e) => set({ partNumber: e.target.value })} placeholder="Part #" className="h-8 text-xs font-mono" />
      </td>
      <td className="py-2 pr-2">
        <Input value={draft.quantity} onChange={(e) => set({ quantity: e.target.value })} type="number" inputMode="decimal" min="0.1" step="0.25" className="h-8 text-sm text-right" />
      </td>
      <td className="py-2 pr-2">
        <Input value={draft.unitPrice} onChange={(e) => set({ unitPrice: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") save(); }} type="number" inputMode="decimal" min="0" step="0.01" className="h-8 text-sm text-right" />
      </td>
      <td className="py-2 text-right font-medium text-gray-900">{fmt((parseFloat(draft.quantity) || 0) * (parseFloat(draft.unitPrice) || 0))}</td>
      <td className="py-2 pl-2">
        <button onClick={cancel} aria-label="Cancel" className="text-gray-400 hover:text-gray-600"><X className="h-3.5 w-3.5" /></button>
      </td>
    </tr>
  );

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] text-sm">
          <thead className="border-b border-gray-200 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
            <tr>
              <th className="pb-2 pr-4 w-20">Type</th>
              <th className="pb-2 pr-4">Description</th>
              <th className="pb-2 pr-4 w-24">Part #</th>
              <th className="pb-2 pr-4 w-20 text-right">Qty</th>
              <th className="pb-2 pr-4 w-24 text-right">Unit</th>
              <th className="pb-2 w-24 text-right">Total</th>
              {editable && <th className="pb-2 w-8" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {items.length === 0 && editing !== "new" && (
              <tr>
                <td colSpan={editable ? 7 : 6} className="py-6 text-center text-gray-400 text-sm">No line items yet</td>
              </tr>
            )}
            {items.map((item) => editing === item.id ? editRow(item.id) : (
              <tr key={item.id} onClick={() => startEdit(item)} className={`group ${editable ? "cursor-pointer hover:bg-gray-50" : ""}`} title={editable ? "Tap to edit" : undefined}>
                <td className="py-2 pr-4">
                  <span className="rounded bg-gray-100 px-1.5 py-0.5 text-xs font-medium text-gray-600">{TYPE_LABELS[item.type]}</span>
                </td>
                <td className="py-2 pr-4 text-gray-800">
                  {item.description}
                  {editable && <Pencil className="ml-1.5 inline h-3 w-3 text-gray-300 group-hover:text-gray-500" />}
                </td>
                <td className="py-2 pr-4 font-mono text-xs text-gray-500">{item.partNumber ?? "—"}</td>
                <td className="py-2 pr-4 text-right text-gray-700">{item.quantity}</td>
                <td className="py-2 pr-4 text-right text-gray-700">{fmt(item.unitPrice)}</td>
                <td className="py-2 text-right font-medium text-gray-900">{fmt(item.total)}</td>
                {editable && (
                  <td className="py-2 pl-2">
                    <button onClick={(e) => { e.stopPropagation(); deleteItem(item.id); }} aria-label="Delete line item" className="text-gray-400 hover:text-red-500">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {editing === "new" && editRow("new")}
          </tbody>
        </table>
      </div>

      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

      <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-3">
        {editable ? (
          editing ? (
            <div className="flex gap-2">
              <Button size="sm" onClick={save} disabled={saving}>{saving ? "Saving…" : editing === "new" ? "Save Line Item" : "Save Changes"}</Button>
              <Button size="sm" variant="ghost" onClick={cancel}>{editing === "new" ? "Done" : "Cancel"}</Button>
            </div>
          ) : (
            <Button size="sm" variant="secondary" onClick={startAdd}><Plus className="h-3.5 w-3.5" /> Add Line Item</Button>
          )
        ) : (
          <span />
        )}
        <div className="text-right">
          <p className="text-sm text-gray-500">Subtotal</p>
          <p className="text-lg font-bold text-gray-900">{fmt(subtotal)}</p>
        </div>
      </div>
    </div>
  );
}
