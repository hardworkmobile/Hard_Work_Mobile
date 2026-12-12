import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { currentCustomerId } from "@/lib/portal-session";
import { notifyOwner, ownedJob, vehicleLabel } from "@/lib/job-extras";
import { changeRule } from "@/lib/job-schedule";
import { deleteCalendarEvent } from "@/lib/google-calendar";
import { CHANGE_CUTOFF_HOURS } from "@/lib/portal-config";

type Params = { params: Promise<{ id: string }> };
const body = z.object({ reason: z.string().trim().max(500).optional() }).strict();

export async function POST(req: NextRequest, { params }: Params) {
  const customerId = await currentCustomerId();
  if (!customerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Bad request." }, { status: 422 });

  const wo = await ownedJob(id, customerId);
  if (!wo) return NextResponse.json({ ok: false, error: "Job not found." }, { status: 404 });
  const rule = changeRule(wo);
  if (!rule.canCancel) {
    return NextResponse.json({ ok: false, error: rule.reason === "cutoff"
      ? `It's less than ${CHANGE_CUTOFF_HOURS} hours until your appointment. Please call (484) 593-3875.`
      : "This job can't be cancelled online. Please call (484) 593-3875." }, { status: 409 });
  }

  const { count } = await prisma.workOrder.updateMany({
    where: { id, customerId, status: { in: ["PENDING", "SCHEDULED"] }, startedAt: null, enRouteAt: null },
    data: { status: "CANCELLED", googleEventId: null },
  });
  if (count !== 1) return NextResponse.json({ ok: false, error: "This job can't be cancelled online." }, { status: 409 });
  if (wo.googleEventId) await deleteCalendarEvent(wo.googleEventId);

  const reason = parsed.data.reason;
  notifyOwner(`🚫 ${wo.customer.firstName} ${wo.customer.lastName} CANCELLED ${wo.number} (${vehicleLabel(wo.vehicle)}).${reason ? ` Reason: ${reason}` : ""} Calendar event removed.`);
  return NextResponse.json({ ok: true });
}
