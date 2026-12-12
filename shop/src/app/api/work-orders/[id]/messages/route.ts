import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/require-staff";
import { notifyCustomer, vehicleLabel } from "@/lib/job-extras";

type Params = { params: Promise<{ id: string }> };
const body = z.object({ body: z.string().trim().min(1).max(2000) });

// Opening the thread marks the customer's messages as read.
export async function GET(_req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  await prisma.jobMessage.updateMany({ where: { workOrderId: id, fromCustomer: true, readAt: null }, data: { readAt: new Date() } });
  return NextResponse.json(await prisma.jobMessage.findMany({ where: { workOrderId: id }, orderBy: { createdAt: "asc" } }));
}

// Reply to the customer. They get an email (and a text if opted in) with a link.
export async function POST(req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Type a message (up to 2000 characters)." }, { status: 422 });
  const wo = await prisma.workOrder.findUnique({ where: { id }, include: { customer: true, vehicle: true } });
  if (!wo) return NextResponse.json({ error: "Work order not found" }, { status: 404 });

  const msg = await prisma.jobMessage.create({ data: { workOrderId: id, fromCustomer: false, body: parsed.data.body } });
  await prisma.jobMessage.updateMany({ where: { workOrderId: id, fromCustomer: true, readAt: null }, data: { readAt: new Date() } });

  const delivered = notifyCustomer(wo.customer, id, {
    subject: `New message about your ${vehicleLabel(wo.vehicle)} — Hard Work Mobile`,
    heading: `Message from Hard Work Mobile`,
    lines: [parsed.data.body],
    button: "View & Reply",
    sms: `new message about your ${vehicleLabel(wo.vehicle)}. Read and reply:`,
  });
  return NextResponse.json({ ...msg, delivered }, { status: 201 });
}
