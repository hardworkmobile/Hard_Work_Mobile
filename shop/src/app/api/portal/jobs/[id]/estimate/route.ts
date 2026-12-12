import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { currentCustomerId } from "@/lib/portal-session";
import { clientIp } from "@/lib/portal-codes";
import { estimateState, notifyOwner, ownedJob, vehicleLabel } from "@/lib/job-extras";

type Params = { params: Promise<{ id: string }> };
const body = z.discriminatedUnion("action", [
  // sentAt pins the decision to the exact estimate the customer was looking at.
  z.object({ action: z.literal("approve"), sentAt: z.string(), name: z.string().trim().min(2).max(120), agree: z.literal(true) }),
  z.object({ action: z.literal("decline"), sentAt: z.string(), reason: z.string().trim().max(1000).optional() }),
]);

export async function POST(req: NextRequest, { params }: Params) {
  const customerId = await currentCustomerId();
  if (!customerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Type your full name and tick the box to approve." }, { status: 422 });
  const d = parsed.data;

  const wo = await ownedJob(id, customerId);
  if (!wo) return NextResponse.json({ ok: false, error: "Job not found." }, { status: 404 });
  if (estimateState(wo) !== "sent") return NextResponse.json({ ok: false, error: "There's no estimate waiting on this job." }, { status: 409 });
  if (wo.estimateSentAt!.toISOString() !== d.sentAt) {
    return NextResponse.json({ ok: false, error: "This estimate was just updated. Reload the page to see the latest version." }, { status: 409 });
  }

  // Only one decision per sent estimate, even if two taps race.
  const now = new Date();
  const data = d.action === "approve"
    ? { estimateApprovedAt: now, estimateApprovedName: d.name, estimateApprovedIp: clientIp(req.headers) }
    : { estimateDeclinedAt: now, estimateDeclineReason: d.reason || null };
  const { count } = await prisma.workOrder.updateMany({
    where: { id, customerId, estimateSentAt: wo.estimateSentAt, estimateApprovedAt: null, estimateDeclinedAt: null },
    data,
  });
  if (count !== 1) return NextResponse.json({ ok: false, error: "This estimate was already answered." }, { status: 409 });

  const who = `${wo.customer.firstName} ${wo.customer.lastName}`;
  notifyOwner(d.action === "approve"
    ? `✅ ${who} APPROVED the estimate on ${wo.number} (${vehicleLabel(wo.vehicle)}) — $${wo.estimateTotal?.toFixed(2)}. Signed: ${d.name}`
    : `❌ ${who} declined the estimate on ${wo.number} (${vehicleLabel(wo.vehicle)}).${d.reason ? ` Reason: ${d.reason}` : ""}`);
  return NextResponse.json({ ok: true });
}
