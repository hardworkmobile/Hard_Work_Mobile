import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/require-staff";

type Params = { params: Promise<{ id: string; reminderId: string }> };

export async function DELETE(_req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id, reminderId } = await params;
  const wo = await prisma.workOrder.findUnique({ where: { id }, select: { vehicleId: true } });
  if (!wo) return NextResponse.json({ error: "Work order not found" }, { status: 404 });
  const { count } = await prisma.serviceReminder.deleteMany({ where: { id: reminderId, vehicleId: wo.vehicleId } });
  if (!count) return NextResponse.json({ error: "Reminder not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
