// Shared by the web app's invoice routes and the Claude connector, so both
// create and deliver invoices the same way.
import type { Currency } from "square";
import { prisma } from "@/lib/db";
import { squareClient, squareLocationId } from "@/lib/square";
import { sendEmail, brandedEmail } from "@/lib/email";
import { sendSms } from "@/lib/sms";

export type Result<T> = { ok: true; data: T } | { ok: false; status: number; error: string; extra?: Record<string, unknown> };

export const PA_SALES_TAX = 0.06;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** What the customer still has to pay on this invoice (final invoices subtract paid deposits). */
export const amountDue = (inv: { total: number; credit: number }) => round2(Math.max(0, inv.total - inv.credit));

/**
 * After a payment: mark the invoice PAID/PARTIAL against its amount due, and mark the
 * job PAID only when its FINAL invoice is settled. Deposits never close a job.
 * Pass the transaction client when called inside one.
 */
export async function settleAfterPayment(
  db: Pick<typeof prisma, "payment" | "invoice" | "workOrder">,
  invoice: { id: string; total: number; credit: number; kind: "DEPOSIT" | "FINAL"; workOrderId: string },
) {
  const paid = (await db.payment.findMany({ where: { invoiceId: invoice.id, status: "COMPLETED" }, select: { amount: true } }))
    .reduce((s, p) => s + p.amount, 0);
  const full = paid >= amountDue(invoice) - 0.01;
  await db.invoice.update({ where: { id: invoice.id }, data: full ? { status: "PAID", paidAt: new Date() } : { status: "PARTIAL" } });
  if (full && invoice.kind === "FINAL") await db.workOrder.update({ where: { id: invoice.workOrderId }, data: { status: "PAID" } });
  return full;
}

const OPEN_JOB = ["PENDING", "SCHEDULED", "IN_PROGRESS", "COMPLETED"];

/**
 * A deposit invoice for part of a job, payable before the work is done.
 * No sales tax here: tax is charged once on the final invoice, and paid deposits are credited there.
 */
export async function createDepositInvoice(workOrderId: string, amount: number, note?: string | null) {
  const fail = (status: number, error: string, extra?: Record<string, unknown>) => ({ ok: false as const, status, error, extra });
  const amt = round2(amount);
  if (!(amt >= 1) || amt > 100000) return fail(422, "Enter a deposit between $1 and $100,000");
  const wo = await prisma.workOrder.findUnique({ where: { id: workOrderId }, include: { invoices: true } });
  if (!wo) return fail(404, "Work order not found");
  if (!OPEN_JOB.includes(wo.status)) return fail(409, "This job is closed, so it can't take a deposit");
  if (wo.invoices.some((i) => i.kind === "FINAL" && i.status !== "VOID")) return fail(409, "This job already has a final invoice");

  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 7);
  const invoice = await prisma.invoice.create({
    data: {
      number: await nextInvoiceNumber(), workOrderId, customerId: wo.customerId, kind: "DEPOSIT",
      subtotal: amt, taxRate: 0, taxAmount: 0, total: amt, dueDate, status: "DRAFT", notes: note || null,
    },
  });
  return { ok: true as const, data: invoice };
}

async function nextInvoiceNumber(): Promise<string> {
  const now = new Date();
  const prefix = `INV-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;
  const last = await prisma.invoice.findFirst({
    where: { number: { startsWith: prefix } },
    orderBy: { number: "desc" },
    select: { number: true },
  });
  const seq = last ? parseInt(last.number.split("-")[2] ?? "0") + 1 : 1;
  return `${prefix}-${String(seq).padStart(4, "0")}`;
}

export async function createDraftInvoice(workOrderId: string) {
  const wo = await prisma.workOrder.findUnique({
    where: { id: workOrderId },
    include: { lineItems: true, invoices: { include: { payments: { where: { status: "COMPLETED" }, select: { amount: true } } } } },
  });

  const fail = (status: number, error: string, extra?: Record<string, unknown>) =>
    ({ ok: false as const, status, error, extra });

  if (!wo) return fail(404, "Work order not found");
  if (!["COMPLETED", "INVOICED"].includes(wo.status)) {
    return fail(422, "Work order must be completed before invoicing");
  }
  const finals = wo.invoices.filter((i) => i.kind === "FINAL");
  const liveFinal = finals.find((i) => i.status !== "VOID");
  if (liveFinal) return fail(409, "Invoice already exists", { invoiceId: liveFinal.id });
  const deposits = wo.invoices.filter((i) => i.kind === "DEPOSIT" && i.status !== "VOID");
  // An unpaid deposit would be double-billed: collect it or void it first.
  const openDeposit = deposits.find((i) => i.status !== "PAID");
  if (openDeposit) return fail(409, `Deposit ${openDeposit.number} isn't fully paid yet. Collect it or void it before the final invoice.`, { invoiceId: openDeposit.id });
  // A voided final with no payments can be replaced; one with payments must stay on record.
  for (const v of finals) {
    if (v.payments.length > 0) return fail(409, "Voided invoice has recorded payments and cannot be replaced", { invoiceId: v.id });
  }
  if (finals.length) await prisma.invoice.deleteMany({ where: { id: { in: finals.map((f) => f.id) } } });

  const subtotal = round2(wo.lineItems.reduce((s, i) => s + i.total, 0));
  const taxAmount = round2(subtotal * PA_SALES_TAX);
  const total = round2(subtotal + taxAmount);
  const paidDeposits = round2(deposits.reduce((s, d) => s + d.payments.reduce((a, p) => a + p.amount, 0), 0));
  const credit = Math.min(paidDeposits, total);
  const coveredByDeposits = total - credit <= 0.005;

  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + 30);

  const number = await nextInvoiceNumber();
  const [invoice] = await prisma.$transaction([
    prisma.invoice.create({
      data: {
        number,
        workOrderId,
        customerId: wo.customerId,
        subtotal,
        taxRate: PA_SALES_TAX,
        taxAmount,
        total,
        credit,
        kind: "FINAL",
        dueDate,
        // Deposits already cover it: nothing left to collect.
        ...(coveredByDeposits ? { status: "PAID" as const, paidAt: new Date() } : { status: "DRAFT" as const }),
      },
    }),
    prisma.workOrder.update({ where: { id: workOrderId }, data: { status: coveredByDeposits ? "PAID" : "INVOICED" } }),
  ]);

  return { ok: true as const, data: invoice };
}

export type Channel = "email" | "text";

/** How this customer can be reached with a bill, best option first. */
export function deliveryChannels(c: { email: string | null; phone: string; smsOptIn: boolean }): Channel[] {
  const channels: Channel[] = [];
  if (c.email) channels.push("email");
  if (c.smsOptIn && c.phone) channels.push("text");
  return channels;
}

export async function sendInvoice(id: string, channel?: Channel) {
  const fail = (status: number, error: string, extra?: Record<string, unknown>) =>
    ({ ok: false as const, status, error, extra });

  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: { customer: true, workOrder: { include: { lineItems: true, vehicle: true } } },
  });

  if (!invoice) return fail(404, "Invoice not found");
  if (invoice.status === "VOID") return fail(422, "Invoice is voided");
  if (invoice.status === "PAID" || invoice.status === "PARTIAL") {
    return fail(409, "This invoice already has a payment on it");
  }
  // A draft that already has a link is one whose delivery failed: retry it.
  if (invoice.squareInvoiceId && invoice.status !== "DRAFT") return fail(409, "Already sent via Square");

  // Check we can actually reach the customer BEFORE creating anything.
  const available = deliveryChannels(invoice.customer);
  const via = channel ?? available[0];
  if (!via || !available.includes(via)) {
    return fail(
      422,
      channel === "text"
        ? "This customer has not opted in to texts. Add an email address instead."
        : "No way to deliver this invoice: add an email address to the customer (texts need an SMS opt-in)."
    );
  }

  const vehicle = invoice.workOrder.vehicle;
  const due = amountDue(invoice);
  if (due <= 0) return fail(409, "Nothing is owed on this invoice");
  const what = invoice.kind === "DEPOSIT" ? "deposit invoice" : "invoice";
  let paymentUrl = invoice.squareInvoiceUrl;

  if (!paymentUrl) {
    // Square requires integer quantities unless a quantity_unit is defined.
    // For fractional quantities (e.g. 1.5 hrs labor), collapse to qty 1 at the line total.
    const single = invoice.kind === "DEPOSIT" || invoice.credit > 0 || invoice.workOrder.lineItems.length === 0;
    const singleName = invoice.kind === "DEPOSIT"
      ? `Deposit — ${invoice.workOrder.number}, ${vehicle.year} ${vehicle.make} ${vehicle.model}`
      : invoice.credit > 0
        ? `Balance due — ${invoice.number} (job total $${invoice.total.toFixed(2)} incl. tax, less $${invoice.credit.toFixed(2)} deposit)`
        : `Invoice ${invoice.number} — ${vehicle.year} ${vehicle.make} ${vehicle.model}`;
    const lineItems = !single
      ? invoice.workOrder.lineItems.map((item) =>
          Number.isInteger(item.quantity)
            ? {
                name: item.description,
                quantity: String(item.quantity),
                basePriceMoney: { amount: BigInt(Math.round(item.unitPrice * 100)), currency: "USD" as Currency },
              }
            : {
                name: `${item.description} (${item.quantity} × $${item.unitPrice.toFixed(2)})`,
                quantity: "1",
                basePriceMoney: { amount: BigInt(Math.round(item.quantity * item.unitPrice * 100)), currency: "USD" as Currency },
              }
        )
      : [
          {
            name: singleName,
            quantity: "1",
            basePriceMoney: { amount: BigInt(Math.round(due * 100)), currency: "USD" as Currency },
          },
        ];

    try {
      const response = await squareClient.checkout.paymentLinks.create({
        idempotencyKey: `paylink-${id}-${Math.round(due * 100)}`,
        order: {
          locationId: squareLocationId,
          lineItems,
          // Tax is already inside a single balance/deposit line, so only itemized invoices add it.
          taxes: !single && invoice.taxRate > 0
            ? [{
                uid: "sales-tax",
                name: `Sales Tax (${(invoice.taxRate * 100).toFixed(0)}%)`,
                percentage: String(invoice.taxRate * 100),
                scope: "ORDER",
                type: "ADDITIVE",
              }]
            : undefined,
        },
        checkoutOptions: { allowTipping: false },
        prePopulatedData: invoice.customer.email ? { buyerEmail: invoice.customer.email } : undefined,
      });

      const paymentLink = response.paymentLink!;
      paymentUrl = paymentLink.url!;
      await prisma.invoice.update({
        where: { id },
        data: {
          squareInvoiceId: paymentLink.id,
          squareInvoiceUrl: paymentUrl,
          squareOrderId: paymentLink.orderId ?? null,
        },
      });
    } catch (err: unknown) {
      if (err && typeof err === "object" && "body" in err) {
        return fail(502, "Square API error", { detail: (err as { body: unknown }).body });
      }
      return fail(502, err instanceof Error ? err.message : "Square API error");
    }
  }

  let delivery: { ok: boolean; error?: string };
  if (via === "email") {
    const dueStr = invoice.dueDate
      ? new Date(invoice.dueDate).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
      : null;
    delivery = await sendEmail({
      to: invoice.customer.email!,
      subject: `${invoice.kind === "DEPOSIT" ? "Deposit" : "Invoice"} ${invoice.number} from Hard Work Mobile — $${due.toFixed(2)}`,
      html: brandedEmail(
        `Hi ${escapeHtml(invoice.customer.firstName)},`,
        `<p style="color:#475569;">${invoice.kind === "DEPOSIT" ? "Here's the deposit for your upcoming job, so we can get parts and time lined up. It's credited in full against your final bill." : "Your invoice from Hard Work Mobile is ready."} You can pay securely online with the button below.</p>
         <table style="width:100%;border-collapse:collapse;margin:16px 0;">
           <tr><td style="padding:8px 0;color:#94a3b8;width:120px;">Invoice</td><td style="padding:8px 0;color:#1e2833;font-weight:600;">${invoice.number}</td></tr>
           <tr><td style="padding:8px 0;color:#94a3b8;">Vehicle</td><td style="padding:8px 0;color:#1e2833;font-weight:600;">${vehicle.year} ${escapeHtml(vehicle.make)} ${escapeHtml(vehicle.model)}</td></tr>
           ${invoice.credit > 0 ? `<tr><td style="padding:8px 0;color:#94a3b8;">Job total</td><td style="padding:8px 0;color:#1e2833;">$${invoice.total.toFixed(2)}</td></tr><tr><td style="padding:8px 0;color:#94a3b8;">Deposit paid</td><td style="padding:8px 0;color:#1e2833;">−$${invoice.credit.toFixed(2)}</td></tr>` : ""}
           <tr><td style="padding:8px 0;color:#94a3b8;">${invoice.kind === "DEPOSIT" ? "Deposit" : invoice.credit > 0 ? "Balance due" : "Total"}</td><td style="padding:8px 0;color:#1e2833;font-weight:600;">$${due.toFixed(2)}</td></tr>
           ${dueStr ? `<tr><td style="padding:8px 0;color:#94a3b8;">Due</td><td style="padding:8px 0;color:#1e2833;font-weight:600;">${dueStr}</td></tr>` : ""}
         </table>
         <a href="${paymentUrl}" style="display:inline-block;background:#d4af37;color:#1e2833;font-weight:700;padding:12px 28px;border-radius:6px;text-decoration:none;font-size:16px;">${invoice.kind === "DEPOSIT" ? "Pay Deposit Online" : "Pay Invoice Online"}</a>
         <p style="color:#475569;margin-top:24px;">Questions about this invoice? Give us a call at <a href="tel:4845933875" style="color:#1e2833;font-weight:600;">(484) 593-3875</a>.</p>`
      ),
    });
  } else {
    delivery = await sendSms({
      to: invoice.customer.phone,
      message: `Hard Work Mobile: ${what} ${invoice.number} for $${due.toFixed(2)} is ready. Pay here: ${paymentUrl}`,
    });
  }

  if (!delivery.ok) {
    return fail(502, `Payment link created but not delivered: ${delivery.error ?? "send failed"}`, { paymentUrl });
  }

  const updated = await prisma.invoice.update({ where: { id }, data: { status: "SENT", sentAt: new Date() } });
  return { ok: true as const, data: { invoice: updated, paymentUrl: paymentUrl!, sentBy: via } };
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
