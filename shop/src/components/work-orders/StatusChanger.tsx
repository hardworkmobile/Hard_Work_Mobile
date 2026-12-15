"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { WorkOrderStatus } from "@/generated/prisma";
import { TimeSlotPicker } from "./TimeSlotPicker";

const NEXT_STATUS: Partial<Record<WorkOrderStatus, WorkOrderStatus>> = {
  PENDING:     "SCHEDULED",
  SCHEDULED:   "IN_PROGRESS",
  IN_PROGRESS: "COMPLETED",
};

const NEXT_LABEL: Partial<Record<WorkOrderStatus, string>> = {
  PENDING:     "Mark Scheduled",
  SCHEDULED:   "Start Job",
  IN_PROGRESS: "Mark Complete",
};

export function StatusChanger({
  workOrderId,
  currentStatus,
  invoiceVoided = false,
  hasSchedule = false,
  finish,
}: {
  workOrderId: string;
  currentStatus: WorkOrderStatus;
  invoiceVoided?: boolean;
  hasSchedule?: boolean;
  /** Totals for the one-step "Complete & Invoice". */
  finish?: { subtotal: number; tax: number; deposits: number; itemCount: number; mileageIn: number | null; mileageOut: number | null };
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [showSchedulePrompt, setShowSchedulePrompt] = useState(false);
  const [promptDate, setPromptDate] = useState("");
  const [promptSlot, setPromptSlot] = useState("");

  const [showFinish, setShowFinish] = useState(false);
  const [mileageOut, setMileageOut] = useState(finish?.mileageOut != null ? String(finish.mileageOut) : "");
  const nextStatus = NEXT_STATUS[currentStatus];
  const label = NEXT_LABEL[currentStatus];

  async function patchStatus(status: WorkOrderStatus) {
    const res = await fetch(`/api/work-orders/${workOrderId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) return null;
    return res.json();
  }

  async function confirmSchedule() {
    if (!promptDate || !promptSlot) return;
    setLoading(true);
    setMessage(null);

    const putRes = await fetch(`/api/work-orders/${workOrderId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scheduledDate: promptDate, scheduledTimeSlot: promptSlot }),
    });
    if (!putRes.ok) {
      setMessage({ text: "Couldn't save the date/time. Try again.", error: true });
      setLoading(false);
      return;
    }

    const updated = await patchStatus("SCHEDULED");
    setLoading(false);
    setShowSchedulePrompt(false);
    if (!updated) {
      setMessage({ text: "Couldn't update status. Try again.", error: true });
      return;
    }
    setMessage(
      updated.googleEventId
        ? { text: "Scheduled — added to Google Calendar." }
        : { text: "Scheduled — but couldn't sync to Google Calendar. Check your calendar setup.", error: true }
    );
    router.refresh();
  }

  async function handleCancel() {
    if (!confirm("Cancel this work order?")) return;
    setLoading(true);
    await fetch(`/api/work-orders/${workOrderId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "CANCELLED" }),
    });
    router.refresh();
    setLoading(false);
  }

  async function advance() {
    if (!nextStatus) return;

    // Scheduling needs a date/time to put on the calendar — prompt for one
    // instead of silently scheduling with nothing to sync.
    if (nextStatus === "SCHEDULED" && !hasSchedule) {
      setShowSchedulePrompt(true);
      return;
    }

    setLoading(true);
    setMessage(null);
    const updated = await patchStatus(nextStatus);
    setLoading(false);
    if (!updated) {
      setMessage({ text: "Couldn't update status. Try again.", error: true });
      return;
    }
    if (nextStatus === "SCHEDULED") {
      setMessage(
        updated.googleEventId
          ? { text: "Scheduled — added to Google Calendar." }
          : { text: "Scheduled — but couldn't sync to Google Calendar. Check your calendar setup.", error: true }
      );
    }
    router.refresh();
  }

  // Complete the job and create its final invoice in one go, then open the invoice to send or charge.
  async function completeAndInvoice() {
    setLoading(true); setMessage(null);
    const miles = mileageOut.trim() ? parseInt(mileageOut.replace(/[^0-9]/g, ""), 10) : null;
    if (miles != null && Number.isFinite(miles)) {
      const put = await fetch(`/api/work-orders/${workOrderId}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mileageOut: miles }) });
      if (!put.ok) { setLoading(false); setMessage({ text: "Couldn't save mileage out. Try again.", error: true }); return; }
    }
    if (currentStatus === "IN_PROGRESS") {
      const done = await patchStatus("COMPLETED");
      if (!done) { setLoading(false); setMessage({ text: "Couldn't mark the job complete. Try again.", error: true }); return; }
    }
    const res = await fetch(`/api/work-orders/${workOrderId}/invoice`, { method: "POST" });
    const r = await res.json().catch(() => ({}));
    setLoading(false);
    if (res.ok) { router.push(`/invoices/${r.id}`); return; }
    // The job is complete either way; show why the invoice wasn't made.
    setShowFinish(false);
    setMessage({ text: `Job marked complete, but no invoice yet: ${r.error ?? "try Create Invoice."}`, error: true });
    router.refresh();
  }

  async function createInvoice() {
    setLoading(true);
    const res = await fetch(`/api/work-orders/${workOrderId}/invoice`, { method: "POST" });
    if (res.ok) {
      const inv = await res.json();
      router.push(`/invoices/${inv.id}`);
    } else {
      const err = await res.json();
      alert(err.error ?? "Failed to create invoice.");
    }
    setLoading(false);
  }

  async function markPaidCash() {
    if (!confirm("Mark this work order as paid (cash)?")) return;
    setLoading(true);
    await fetch(`/api/work-orders/${workOrderId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "PAID" }),
    });
    router.refresh();
    setLoading(false);
  }

  if (currentStatus === "PAID" || currentStatus === "CANCELLED") return null;

  const showCashButton = currentStatus === "COMPLETED" || currentStatus === "INVOICED";
  const canCreateInvoice =
    currentStatus === "COMPLETED" || (currentStatus === "INVOICED" && invoiceVoided);

  if (showFinish && finish) {
    const total = Math.round((finish.subtotal + finish.tax) * 100) / 100;
    const due = Math.max(0, Math.round((total - finish.deposits) * 100) / 100);
    const fmt = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
    return (
      <div className="w-full max-w-sm space-y-2 rounded-lg border border-gray-200 bg-white p-3 text-sm">
        <p className="font-semibold text-gray-900">Complete &amp; invoice</p>
        <dl className="space-y-0.5 text-gray-600">
          <div className="flex justify-between"><dt>{finish.itemCount} line item{finish.itemCount === 1 ? "" : "s"}</dt><dd>{fmt(finish.subtotal)}</dd></div>
          <div className="flex justify-between"><dt>Tax</dt><dd>{fmt(finish.tax)}</dd></div>
          {finish.deposits > 0 && <div className="flex justify-between"><dt>Deposits paid</dt><dd>−{fmt(finish.deposits)}</dd></div>}
          <div className="flex justify-between border-t border-gray-100 pt-1 font-bold text-gray-900"><dt>Amount due</dt><dd>{fmt(due)}</dd></div>
        </dl>
        <label className="block text-xs font-medium text-gray-500">
          Mileage out {finish.mileageIn != null && <span className="font-normal text-gray-400">(in: {finish.mileageIn.toLocaleString()})</span>}
          <Input value={mileageOut} onChange={(e) => setMileageOut(e.target.value)} inputMode="numeric" placeholder="Optional" className="mt-1" />
        </label>
        <div className="flex gap-2 pt-1">
          <Button onClick={completeAndInvoice} disabled={loading}>{loading ? "Working…" : "Complete & Open Invoice"}</Button>
          <Button variant="ghost" onClick={() => setShowFinish(false)} disabled={loading}>Back</Button>
        </div>
        <p className="text-xs text-gray-400">Next screen: text/email the payment link or charge the card reader.</p>
      </div>
    );
  }

  if (showSchedulePrompt) {
    return (
      <div className="w-full max-w-sm space-y-2 rounded-lg border border-gray-200 bg-white p-3">
        <p className="text-xs font-medium text-gray-500">When is this job scheduled?</p>
        <Input type="date" value={promptDate} onChange={(e) => setPromptDate(e.target.value)} />
        <TimeSlotPicker value={promptSlot} onChange={setPromptSlot} />
        <div className="flex gap-2 pt-1">
          <Button onClick={confirmSchedule} disabled={loading || !promptDate || !promptSlot}>
            {loading ? "Scheduling…" : "Confirm Schedule"}
          </Button>
          <Button variant="ghost" onClick={() => setShowSchedulePrompt(false)} disabled={loading}>
            Cancel
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {canCreateInvoice && !(finish && finish.itemCount > 0 && currentStatus === "COMPLETED" && !invoiceVoided) && (
          <Button onClick={createInvoice} disabled={loading}>
            {loading ? "Creating…" : invoiceVoided ? "Create New Invoice" : "Create Invoice"}
          </Button>
        )}
        {finish && finish.itemCount > 0 && (currentStatus === "IN_PROGRESS" || (currentStatus === "COMPLETED" && !invoiceVoided)) && (
          <Button onClick={() => setShowFinish(true)} disabled={loading}>Complete &amp; Invoice</Button>
        )}
        {nextStatus && label && currentStatus !== "COMPLETED" && (
          <Button onClick={advance} disabled={loading} variant={currentStatus === "IN_PROGRESS" && finish && finish.itemCount > 0 ? "secondary" : "primary"}>
            {loading ? "Updating…" : label}
          </Button>
        )}
        {showCashButton && (
          <Button variant="secondary" onClick={markPaidCash} disabled={loading}>
            {loading ? "Updating…" : "Mark Paid (Cash)"}
          </Button>
        )}
        {!["INVOICED", "COMPLETED"].includes(currentStatus) && (
          <Button variant="ghost" onClick={handleCancel} disabled={loading} className="text-red-600 hover:bg-red-50 hover:text-red-700">
            Cancel Job
          </Button>
        )}
      </div>
      {message && (
        <p className={`mt-1.5 text-xs ${message.error ? "text-red-600" : "text-green-600"}`}>{message.text}</p>
      )}
    </div>
  );
}
