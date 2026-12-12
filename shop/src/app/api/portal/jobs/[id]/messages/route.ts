import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { currentCustomerId } from "@/lib/portal-session";
import { notifyOwner, ownedJob, vehicleLabel } from "@/lib/job-extras";

type Params = { params: Promise<{ id: string }> };
const body = z.object({ body: z.string().trim().min(1).max(2000) }).strict();
const MAX_PER_HOUR = 20;

export async function GET(_req: NextRequest, { params }: Params) {
  const customerId = await currentCustomerId();
  if (!customerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!(await ownedJob(id, customerId))) return NextResponse.json({ error: "Job not found." }, { status: 404 });
  await prisma.jobMessage.updateMany({ where: { workOrderId: id, fromCustomer: false, readAt: null }, data: { readAt: new Date() } });
  const messages = await prisma.jobMessage.findMany({
    where: { workOrderId: id }, orderBy: { createdAt: "asc" },
    select: { id: true, fromCustomer: true, body: true, createdAt: true },
  });
  return NextResponse.json({ messages });
}

export async function POST(req: NextRequest, { params }: Params) {
  const customerId = await currentCustomerId();
  if (!customerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Type a message (up to 2000 characters)." }, { status: 422 });

  const wo = await ownedJob(id, customerId);
  if (!wo) return NextResponse.json({ ok: false, error: "Job not found." }, { status: 404 });
  const recent = await prisma.jobMessage.count({
    where: { fromCustomer: true, createdAt: { gt: new Date(Date.now() - 3_600_000) }, workOrder: { customerId } },
  });
  if (recent >= MAX_PER_HOUR) return NextResponse.json({ ok: false, error: "That's a lot of messages. Give us a call at (484) 593-3875." }, { status: 429 });

  const msg = await prisma.jobMessage.create({
    data: { workOrderId: id, fromCustomer: true, body: parsed.data.body },
    select: { id: true, fromCustomer: true, body: true, createdAt: true },
  });
  notifyOwner(`💬 ${wo.customer.firstName} ${wo.customer.lastName} (${wo.number}, ${vehicleLabel(wo.vehicle)}): ${parsed.data.body}`);
  return NextResponse.json({ ok: true, message: msg }, { status: 201 });
}
