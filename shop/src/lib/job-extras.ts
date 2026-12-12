import { after } from "next/server";
import { prisma } from "@/lib/db";
import { appUrl, brandedEmail, escapeHtml, sendEmail } from "@/lib/email";
import { sendSms } from "@/lib/sms";
import { PA_SALES_TAX } from "@/lib/invoicing";

// ─── Estimates ──────────────────────────────────────────────────────────────

export type EstimateItem = { type: string; description: string; quantity: number; unitPrice: number; total: number };
type ItemLike = { type: string; description: string; quantity: number; unitPrice: number; total: number };

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Snapshot of line items with totals, using the same tax math as invoices. */
export function buildEstimate(items: ItemLike[]) {
  const snapshot: EstimateItem[] = items.map((i) => ({
    type: i.type, description: i.description, quantity: i.quantity, unitPrice: i.unitPrice, total: round2(i.total),
  }));
  const subtotal = round2(snapshot.reduce((s, i) => s + i.total, 0));
  const tax = round2(subtotal * PA_SALES_TAX);
  return { items: snapshot, subtotal, tax, total: round2(subtotal + tax) };
}

/** True when the job's current line items differ from what the customer was sent. */
export function estimateChanged(current: ItemLike[], sent: unknown) {
  if (!Array.isArray(sent)) return current.length > 0;
  const key = (i: ItemLike) => `${i.type}|${i.description}|${i.quantity}|${i.unitPrice}|${round2(i.total)}`;
  const a = current.map(key).sort().join("\n");
  const b = (sent as ItemLike[]).map(key).sort().join("\n");
  return a !== b;
}

export type EstimateState = "none" | "sent" | "approved" | "declined";
export function estimateState(wo: { estimateSentAt: Date | null; estimateApprovedAt: Date | null; estimateDeclinedAt: Date | null }): EstimateState {
  if (!wo.estimateSentAt) return "none";
  if (wo.estimateApprovedAt) return "approved";
  if (wo.estimateDeclinedAt) return "declined";
  return "sent";
}

// ─── Links ──────────────────────────────────────────────────────────────────

/** Only plain web links may be stored and shown as "where to buy". */
export function safeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

export const portalJobUrl = (id: string) => `${appUrl()}/portal/dashboard/jobs/${id}`;

// ─── Notifications (call from inside a request handler: uses after()) ────────

/** Text the shop owner. Truncated so one alert stays one or two SMS segments. */
export function notifyOwner(text: string) {
  const to = process.env.OWNER_PHONE ?? "";
  if (!to) return;
  const msg = text.length > 300 ? text.slice(0, 297) + "…" : text;
  after(() => sendSms({ to, message: msg }));
}

type Reachable = { firstName: string; email: string | null; phone: string; smsOptIn: boolean };

/**
 * Email the customer (and text them if they opted in) with a button to the job
 * in their portal. `lines` are plain text; they are escaped here.
 */
export function notifyCustomer(c: Reachable, jobId: string, opts: { subject: string; heading: string; lines: string[]; button: string; sms: string }) {
  const url = portalJobUrl(jobId);
  if (c.email) {
    const body = opts.lines.map((l) => `<p style="color:#475569;white-space:pre-wrap;">${escapeHtml(l)}</p>`).join("");
    after(() => sendEmail({
      to: c.email!,
      subject: opts.subject,
      html: brandedEmail(
        escapeHtml(opts.heading),
        `${body}<a href="${escapeHtml(url)}" style="display:inline-block;background:#d4af37;color:#1e2833;font-weight:700;padding:12px 28px;border-radius:6px;text-decoration:none;font-size:16px;">${escapeHtml(opts.button)}</a>`
      ),
    }));
  }
  if (c.smsOptIn) {
    after(() => sendSms({ to: c.phone, message: `Hard Work Mobile: ${opts.sms} ${url}\n\nReply STOP to opt out` }));
  }
  return !!c.email || c.smsOptIn;
}

// ─── Lookups ────────────────────────────────────────────────────────────────

/** A job that belongs to this customer, or null. Cancelled jobs are excluded. */
export function ownedJob(id: string, customerId: string) {
  return prisma.workOrder.findFirst({
    where: { id, customerId, status: { not: "CANCELLED" } },
    include: { customer: true, vehicle: true },
  });
}

export const vehicleLabel = (v: { year: number; make: string; model: string }) => `${v.year} ${v.make} ${v.model}`;
