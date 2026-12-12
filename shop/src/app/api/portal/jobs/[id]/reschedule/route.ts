import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { currentCustomerId } from "@/lib/portal-session";
import { notifyOwner, ownedJob, vehicleLabel } from "@/lib/job-extras";
import { busyFor, changeRule, emailAppointment, hoursUntil, inBookingWindow, moveCalendarEvent, parseDay, SLOT_KEY, SLOT_LABEL, slotStart } from "@/lib/job-schedule";
import { CHANGE_CUTOFF_HOURS } from "@/lib/portal-config";

type Params = { params: Promise<{ id: string }> };
const body = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), slot: z.enum(["morning", "afternoon", "evening"]) }).strict();
const fail = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status });

// Move a confirmed appointment to another open slot on the calendar.
export async function POST(req: NextRequest, { params }: Params) {
  const customerId = await currentCustomerId();
  if (!customerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Pick a date and time.", 422);

  const wo = await ownedJob(id, customerId);
  if (!wo) return fail("Job not found.", 404);
  const rule = changeRule(wo);
  if (!rule.canReschedule) {
    return fail(rule.reason === "cutoff"
      ? `It's less than ${CHANGE_CUTOFF_HOURS} hours until your appointment. Please call (484) 593-3875 to change it.`
      : "This appointment can't be changed online. Please call (484) 593-3875.", 409);
  }

  const slot = SLOT_KEY[parsed.data.slot];
  const day = parseDay(parsed.data.date);
  if (!inBookingWindow(parsed.data.date)) return fail("Pick a date within the next 90 days.", 422);
  if (hoursUntil(slotStart(day, slot)) < CHANGE_CUTOFF_HOURS) return fail(`Pick a time at least ${CHANGE_CUTOFF_HOURS} hours from now.`, 422);
  const sameAsNow = wo.scheduledAt!.toISOString().slice(0, 10) === parsed.data.date && wo.scheduledTimeSlot === slot;
  if (sameAsNow) return fail("That's your current appointment time.", 422);

  const busy = await busyFor(day);
  if (!busy) return fail("We can't check the calendar right now. Please call us to reschedule.", 503);
  if (busy[slot]) return fail("That time isn't available. Pick another.", 409);

  const eventId = await moveCalendarEvent(wo, day, slot);
  if (!eventId) return fail("We couldn't update the calendar. Please call us to reschedule.", 503);

  const oldWhen = `${wo.scheduledAt!.toISOString().slice(0, 10)} ${SLOT_LABEL[wo.scheduledTimeSlot!]}`;
  await prisma.workOrder.update({
    where: { id },
    data: { scheduledAt: new Date(`${parsed.data.date}T00:00:00Z`), scheduledTimeSlot: slot, googleEventId: eventId },
  });
  emailAppointment(wo, day, slot);
  notifyOwner(`📅 ${wo.customer.firstName} ${wo.customer.lastName} moved ${wo.number} (${vehicleLabel(wo.vehicle)}) from ${oldWhen} to ${parsed.data.date} ${SLOT_LABEL[slot]}. Calendar updated.`);
  return NextResponse.json({ ok: true });
}
