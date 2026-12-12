// Shared by the web app's invoice routes and the Claude connector, so both
// create and deliver invoices the same way.
import type { Currency } from "square";
import { prisma } from "@/lib/db";
import { squareClient, squareLocationId } from "@/lib/square";
import { sendEmail, brandedEmail } from "@/lib/email";
import { sendSms } from "@/lib/sms";

export type Result<T> = { ok: true; data: T } | { ok: false; status: number; error: string; extra?: Record<string, unknown> };

export const PA_SALES_TAX = 0.06;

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
    include: { lineItems: true, invoice: { include: { payments: { select: { id: true } } } } },
  });

  const fail = (status: number, error: string, extra?: Record<string, unknown>) =>
    ({ ok: false as const, status, error, extra });

  if (!wo) return fail(404, "Work order not found");
  if (wo.invoice && wo.invoice.status !== "VOID") {
    return fail(409, "Invoice already exists", { invoiceId: wo.invoice.id });
  }
  if (wo.invoice && wo.invoice.payments.length > 0) {
    return fail(409, "Voided invoice has recorded payments and cannot be replaced", { invoiceId: wo.invoice.id });
  }
  // A voided invoice no longer blocks re-invoicing — replace it with a fresh one.
  if (wo.invoice) {
    await prisma.invoice.delete({ where: { id: wo.invoice.id } });
  }
  if (!["COMPLETED", "INVOICED"].includes(wo.status)) {
    return fail(422, "Work order must be completed before invoicing");
  }

  const subtotal = wo.lineItems.reduce((s, i) => s + i.total, 0);
  const taxAmount = Math.round(subtotal * PA_SALES_TAX * 100) / 100;
  const total = Math.round((subtotal + taxAmount) * 100) / 100;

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
        dueDate,
        status: "DRAFT",
      },
    }),
    prisma.workOrder.update({ where: { id: workOrderId }, data: { status: "INVOICED" } }),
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
  let paymentUrl = invoice.squareInvoiceUrl;

  if (!paymentUrl) {
    // Square requires integer quantities unless a quantity_unit is defined.
    // For fractional quantities (e.g. 1.5 hrs labor), collapse to qty 1 at the line total.
    const lineItems = invoice.workOrder.lineItems.length > 0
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
            name: `Invoice ${invoice.number} — ${vehicle.year} ${vehicle.make} ${vehicle.model}`,
            quantity: "1",
            basePriceMoney: { amount: BigInt(Math.round(invoice.total * 100)), currency: "USD" as Currency },
          },
        ];

    try {
      const response = await squareClient.checkout.paymentLinks.create({
        idempotencyKey: `paylink-${id}`,
        order: {
          locationId: squareLocationId,
          lineItems,
          taxes: invoice.taxRate > 0 && invoice.workOrder.lineItems.length > 0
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
      subject: `Invoice ${invoice.number} from Hard Work Mobile — $${invoice.total.toFixed(2)}`,
      html: brandedEmail(
        `Hi ${escapeHtml(invoice.customer.firstName)},`,
        `<p style="color:#475569;">Your invoice from Hard Work Mobile is ready. You can pay securely online with the button below.</p>
         <table style="width:100%;border-collapse:collapse;margin:16px 0;">
           <tr><td style="padding:8px 0;color:#94a3b8;width:120px;">Invoice</td><td style="padding:8px 0;color:#1e2833;font-weight:600;">${invoice.number}</td></tr>
           <tr><td style="padding:8px 0;color:#94a3b8;">Vehicle</td><td style="padding:8px 0;color:#1e2833;font-weight:600;">${vehicle.year} ${escapeHtml(vehicle.make)} ${escapeHtml(vehicle.model)}</td></tr>
           <tr><td style="padding:8px 0;color:#94a3b8;">Total</td><td style="padding:8px 0;color:#1e2833;font-weight:600;">$${invoice.total.toFixed(2)}</td></tr>
           ${dueStr ? `<tr><td style="padding:8px 0;color:#94a3b8;">Due</td><td style="padding:8px 0;color:#1e2833;font-weight:600;">${dueStr}</td></tr>` : ""}
         </table>
         <a href="${paymentUrl}" style="display:inline-block;background:#d4af37;color:#1e2833;font-weight:700;padding:12px 28px;border-radius:6px;text-decoration:none;font-size:16px;">Pay Invoice Online</a>
         <p style="color:#475569;margin-top:24px;">Questions about this invoice? Give us a call at <a href="tel:4845933875" style="color:#1e2833;font-weight:600;">(484) 593-3875</a>.</p>`
      ),
    });
  } else {
    delivery = await sendSms({
      to: invoice.customer.phone,
      message: `Hard Work Mobile: invoice ${invoice.number} for $${invoice.total.toFixed(2)} is ready. Pay here: ${paymentUrl}`,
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
