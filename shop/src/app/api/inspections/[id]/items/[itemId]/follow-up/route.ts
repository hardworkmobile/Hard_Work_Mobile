import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/require-staff";
import { lineItemsLocked } from "@/lib/line-item-lock";

type Params = { params: Promise<{ id: string; itemId: string }> };
const body = z.object({ action: z.enum(["lineItem", "reminder"]), months: z.number().int().min(1).max(24).default(3) }).strict();

// Turn an inspection finding into a line item on this job, or a next-service reminder.
export async function POST(req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id, itemId } = await params;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 422 });

  const item = await prisma.inspectionItem.findFirst({
    where: { id: itemId, inspectionId: id },
    include: { inspection: { select: { workOrder: { select: { id: true, customerId: true, vehicleId: true } } } } },
  });
  if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const wo = item.inspection.workOrder;
  const what = `${item.name}${item.notes?.trim() ? ` — ${item.notes.trim()}` : ""}`.slice(0, 200);

  if (parsed.data.action === "lineItem") {
    const locked = await lineItemsLocked(wo.id);
    if (locked) return NextResponse.json({ error: locked }, { status: 409 });
    const line = await prisma.lineItem.create({
      data: { workOrderId: wo.id, type: "LABOR", description: what, quantity: 1, unitPrice: 100, total: 100 },
    });
    return NextResponse.json({ ok: true, lineItem: line }, { status: 201 });
  }

  const due = new Date();
  due.setMonth(due.getMonth() + parsed.data.months);
  const dueDate = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(due)}T00:00:00Z`);
  const reminder = await prisma.serviceReminder.create({
    data: { customerId: wo.customerId, vehicleId: wo.vehicleId, workOrderId: wo.id, service: item.name.slice(0, 120), notes: item.notes?.trim() || null, dueDate },
  });
  return NextResponse.json({ ok: true, reminder }, { status: 201 });
}
