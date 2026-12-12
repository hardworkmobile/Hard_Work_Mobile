import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { currentCustomerId } from "@/lib/portal-session";
import { notifyOwner, ownedJob, vehicleLabel } from "@/lib/job-extras";

type Params = { params: Promise<{ id: string; partId: string }> };
const body = z.object({ haveIt: z.boolean() }).strict();

// The customer ticks off parts they've bought. When the last one is ticked, the shop gets a text.
export async function PATCH(req: NextRequest, { params }: Params) {
  const customerId = await currentCustomerId();
  if (!customerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id, partId } = await params;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Bad request." }, { status: 422 });

  const wo = await ownedJob(id, customerId);
  if (!wo) return NextResponse.json({ ok: false, error: "Job not found." }, { status: 404 });
  const part = await prisma.jobPart.findFirst({ where: { id: partId, workOrderId: id } });
  if (!part) return NextResponse.json({ ok: false, error: "Part not found." }, { status: 404 });
  if (part.haveIt === parsed.data.haveIt) return NextResponse.json({ ok: true, part });

  const updated = await prisma.jobPart.update({
    where: { id: partId },
    data: { haveIt: parsed.data.haveIt, haveItAt: parsed.data.haveIt ? new Date() : null },
  });
  if (parsed.data.haveIt) {
    const remaining = await prisma.jobPart.count({ where: { workOrderId: id, haveIt: false } });
    if (remaining === 0) notifyOwner(`📦 ${wo.customer.firstName} ${wo.customer.lastName} has all parts for ${wo.number} (${vehicleLabel(wo.vehicle)}).`);
  }
  return NextResponse.json({ ok: true, part: updated });
}
