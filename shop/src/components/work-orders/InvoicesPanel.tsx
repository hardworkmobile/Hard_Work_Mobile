"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Inv = { id: string; number: string; kind: "DEPOSIT" | "FINAL"; status: string; total: number; credit: number; paid: number };
const fmt = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
const STATUS: Record<string, string> = {
  DRAFT: "bg-gray-100 text-gray-600", SENT: "bg-blue-100 text-blue-800", PARTIAL: "bg-amber-100 text-amber-800",
  PAID: "bg-green-100 text-green-800", OVERDUE: "bg-red-100 text-red-800", VOID: "bg-gray-100 text-gray-400 line-through",
};

/** Deposits and the final invoice for a job, plus "Request a deposit". */
export function InvoicesPanel({ workOrderId, invoices, jobTotal, canDeposit }: {
  workOrderId: string; invoices: Inv[]; jobTotal: number; canDeposit: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"$" | "%">("$");
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const n = parseFloat(value.replace(/[$,%\s]/g, ""));
  const amount = Number.isFinite(n) ? Math.round((mode === "%" ? (jobTotal * n) / 100 : n) * 100) / 100 : 0;
  const paidDeposits = invoices.filter((i) => i.kind === "DEPOSIT" && i.status !== "VOID").reduce((s, i) => s + i.paid, 0);

  if (!invoices.length && !canDeposit) return null;

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (!(amount >= 1)) return setError("Enter an amount of at least $1.");
    if (!confirm(`Create a ${fmt(amount)} deposit invoice? You'll review and send it on the next screen.`)) return;
    setBusy(true); setError("");
    const res = await fetch(`/api/work-orders/${workOrderId}/deposit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ amount, note: note || null }) });
    const r = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setError(r.error ?? "Couldn't create the deposit.");
    router.push(`/invoices/${r.id}`);
  }

  return (
    <section className="rounded-lg border border-gray-200 p-5">
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Invoices &amp; Deposits</h2>
      {invoices.length > 0 && (
        <ul className="divide-y divide-gray-100">
          {invoices.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <div className="min-w-0">
                <Link href={`/invoices/${i.id}`} className="font-medium text-blue-700 hover:underline">{i.number}</Link>
                <span className="ml-2 text-xs font-semibold uppercase text-gray-400">{i.kind === "DEPOSIT" ? "Deposit" : "Final"}</span>
                {i.kind === "FINAL" && i.credit > 0 && <p className="text-xs text-gray-500">Job {fmt(i.total)} − deposits {fmt(i.credit)}</p>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <span className="font-semibold">{fmt(Math.max(0, i.total - i.credit))}</span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS[i.status] ?? ""}`}>{i.status}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
      {paidDeposits > 0 && <p className="mt-2 text-xs text-gray-500">{fmt(paidDeposits)} in deposits paid. It&apos;s credited automatically on the final invoice.</p>}

      {canDeposit && (open ? (
        <form onSubmit={create} className="mt-3 space-y-2 rounded-md bg-gray-50 p-3">
          <div className="flex items-center gap-2">
            <div className="flex overflow-hidden rounded-md border border-gray-300">
              {(["$", "%"] as const).map((m) => (
                <button key={m} type="button" onClick={() => setMode(m)} disabled={m === "%" && jobTotal <= 0}
                  className={`px-3 py-1.5 text-sm font-semibold ${mode === m ? "bg-[#1e2833] text-white" : "bg-white text-gray-600"} disabled:opacity-40`}>{m}</button>
              ))}
            </div>
            <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder={mode === "$" ? "Amount, e.g. 500" : "Percent, e.g. 30"} inputMode="decimal" />
          </div>
          {mode === "%" && <p className="text-xs text-gray-500">{value ? `${fmt(amount)} — ` : ""}of the job total {fmt(jobTotal)} (estimate, or current parts &amp; labor with tax).</p>}
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note on the invoice (optional), e.g. Covers parts order" maxLength={500} />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <Button size="sm" type="submit" disabled={busy || !(amount >= 1)}>{busy ? "Creating…" : `Create ${amount >= 1 ? fmt(amount) + " " : ""}Deposit`}</Button>
            <Button size="sm" type="button" variant="ghost" onClick={() => { setOpen(false); setError(""); }}>Cancel</Button>
          </div>
        </form>
      ) : (
        <Button size="sm" variant="secondary" className="mt-3" onClick={() => setOpen(true)}>Request a Deposit</Button>
      ))}
    </section>
  );
}
