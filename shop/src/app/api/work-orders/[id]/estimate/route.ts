import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { Prisma } from "@/generated/prisma";
import { requireStaff } from "@/lib/require-staff";
import { buildEstimate, notifyCustomer, vehicleLabel } from "@/lib/job-extras";

type Params = { params: Promise<{ id: string }> };
const CLOSED = ["COMPLETED", "INVOICED", "PAID", "CANCELLED"];

const CLEARED = {
  estimateSentAt: null, estimateItems: Prisma.DbNull, estimateSubtotal: null, estimateTax: null, estimateTotal: null,
  estimateApprovedAt: null, estimateApprovedName: null, estimateApprovedIp: null, estimateDeclinedAt: null, estimateDeclineReason: null,
};

// Send (or resend) the estimate: snapshots the current line items and asks the
// customer to approve them in the portal. Any earlier decision is cleared.
export async function POST(_req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const wo = await prisma.workOrder.findUnique({ where: { id }, include: { customer: true, vehicle: true, lineItems: { orderBy: [{ type: "asc" }, { createdAt: "asc" }] } } });
  if (!wo) return NextResponse.json({ error: "Work order not found" }, { status: 404 });
  if (CLOSED.includes(wo.status)) return NextResponse.json({ error: "This job is closed." }, { status: 409 });
  if (wo.lineItems.length === 0) return NextResponse.json({ error: "Add parts & labor before sending an estimate." }, { status: 422 });
  if (!wo.customer.email && !wo.customer.smsOptIn) {
    return NextResponse.json({ error: "This customer has no email and hasn't agreed to texts, so they can't be reached." }, { status: 422 });
  }

  const est = buildEstimate(wo.lineItems);
  const updated = await prisma.workOrder.update({
    where: { id },
    data: {
      ...CLEARED,
      estimateSentAt: new Date(),
      estimateItems: est.items,
      estimateSubtotal: est.subtotal,
      estimateTax: est.tax,
      estimateTotal: est.total,
    },
    select: { estimateSentAt: true, estimateTotal: true },
  });

  notifyCustomer(wo.customer, id, {
    subject: `Estimate for your ${vehicleLabel(wo.vehicle)} — Hard Work Mobile`,
    heading: `Your estimate is ready, ${wo.customer.firstName}`,
    lines: [
      `Here's the estimate for your ${vehicleLabel(wo.vehicle)} (${wo.description}).`,
      `Total with tax: $${est.total.toFixed(2)}. Review the details and approve it online so we can get started.`,
    ],
    button: "Review & Approve",
    sms: `your estimate for the ${vehicleLabel(wo.vehicle)} is ready ($${est.total.toFixed(2)}). Review and approve:`,
  });

  return NextResponse.json({ ok: true, ...updated });
}

// Withdraw the estimate (e.g. sent by mistake).
export async function DELETE(_req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const found = await prisma.workOrder.findUnique({ where: { id }, select: { id: true } });
  if (!found) return NextResponse.json({ error: "Work order not found" }, { status: 404 });
  await prisma.workOrder.update({ where: { id }, data: CLEARED });
  return NextResponse.json({ ok: true });
}
