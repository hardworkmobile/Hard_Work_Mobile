import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/require-staff";

type Params = { params: Promise<{ id: string }> };
const body = z.object({
  service: z.string().trim().min(2).max(120),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  dueMileage: z.number().int().min(0).max(2_000_000).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
}).strict();

// Upcoming reminders for this job's vehicle (from any job).
export async function GET(_req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const wo = await prisma.workOrder.findUnique({ where: { id }, select: { vehicleId: true } });
  if (!wo) return NextResponse.json({ error: "Work order not found" }, { status: 404 });
  return NextResponse.json(await prisma.serviceReminder.findMany({ where: { vehicleId: wo.vehicleId }, orderBy: { dueDate: "asc" } }));
}

export async function POST(req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter what's due and a due date." }, { status: 422 });
  const d = parsed.data;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
  if (d.dueDate <= today) return NextResponse.json({ error: "The due date must be in the future." }, { status: 422 });
  const wo = await prisma.workOrder.findUnique({ where: { id }, select: { customerId: true, vehicleId: true } });
  if (!wo) return NextResponse.json({ error: "Work order not found" }, { status: 404 });
  const open = await prisma.serviceReminder.count({ where: { vehicleId: wo.vehicleId, sentAt: null, dismissedAt: null } });
  if (open >= 10) return NextResponse.json({ error: "This vehicle already has 10 upcoming reminders." }, { status: 409 });
  const r = await prisma.serviceReminder.create({
    data: {
      customerId: wo.customerId, vehicleId: wo.vehicleId, workOrderId: id,
      service: d.service, dueDate: new Date(`${d.dueDate}T00:00:00Z`), dueMileage: d.dueMileage ?? null, notes: d.notes || null,
    },
  });
  return NextResponse.json(r, { status: 201 });
}
