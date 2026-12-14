import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/require-staff";
import { deleteCalendarEvent } from "@/lib/google-calendar";
import { notifyCustomer, vehicleLabel } from "@/lib/job-extras";

type Params = { params: Promise<{ id: string }> };
const body = z.object({ notify: z.boolean().default(true) }).strict();

// Put a scheduled job back to "date to be set": removed from the calendar, everything else kept.
export async function POST(req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 422 });

  const wo = await prisma.workOrder.findUnique({ where: { id }, include: { customer: true, vehicle: true } });
  if (!wo) return NextResponse.json({ error: "Work order not found" }, { status: 404 });
  const { count } = await prisma.workOrder.updateMany({
    where: { id, status: "SCHEDULED", startedAt: null, enRouteAt: null },
    data: { status: "PENDING", scheduledAt: null, scheduledTimeSlot: null, googleEventId: null },
  });
  if (count !== 1) return NextResponse.json({ error: "Only a scheduled job that hasn't started can be unscheduled." }, { status: 409 });
  if (wo.googleEventId) await deleteCalendarEvent(wo.googleEventId);

  if (parsed.data.notify && wo.scheduledAt) {
    const day = wo.scheduledAt.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
    notifyCustomer(wo.customer, id, {
      subject: `Your ${day} appointment is on hold — Hard Work Mobile`,
      heading: `Appointment on hold, ${wo.customer.firstName}`,
      lines: [
        `We've taken your ${day} appointment for your ${vehicleLabel(wo.vehicle)} (${wo.description}) off the calendar while we work out the details. You can remove it from your calendar.`,
        "Your job, estimate and parts list are all still in your account. We'll be in touch with a new date.",
      ],
      button: "View Your Job",
      sms: `your ${day} appointment for the ${vehicleLabel(wo.vehicle)} is on hold; we'll set a new date with you. Details:`,
    });
  }
  return NextResponse.json({ ok: true });
}
