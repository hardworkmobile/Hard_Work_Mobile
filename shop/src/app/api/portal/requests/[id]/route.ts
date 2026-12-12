import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { currentCustomerId } from "@/lib/portal-session";
import { notifyOwner } from "@/lib/job-extras";
import { busyFor, inBookingWindow, parseDay, SLOT_KEY, SLOT_LABEL } from "@/lib/job-schedule";

type Params = { params: Promise<{ id: string }> };
const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cancel") }),
  z.object({ action: z.literal("change"), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), slot: z.enum(["morning", "afternoon", "evening"]) }),
]);
const fail = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status });
const OPEN = ["NEW", "CONTACTED"] as const;

// A request isn't on the calendar yet, so it can be changed or withdrawn any time before it's confirmed.
export async function PATCH(req: NextRequest, { params }: Params) {
  const customerId = await currentCustomerId();
  if (!customerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Bad request.", 422);

  const br = await prisma.bookingRequest.findFirst({ where: { id, customerId } });
  if (!br) return fail("Request not found.", 404);
  if (!(OPEN as readonly string[]).includes(br.status)) return fail("This request has already been handled. Call us to make changes.", 409);
  const d = parsed.data;

  if (d.action === "cancel") {
    await prisma.bookingRequest.updateMany({ where: { id, customerId, status: { in: [...OPEN] } }, data: { status: "CANCELLED" } });
    notifyOwner(`🚫 ${br.name} withdrew their booking request (${br.service}, ${br.vehicleYear} ${br.vehicleMake} ${br.vehicleModel}).`);
    return NextResponse.json({ ok: true });
  }

  if (!inBookingWindow(d.date)) return fail("Pick a date within the next 90 days.", 422);
  const slot = SLOT_KEY[d.slot];
  const busy = await busyFor(parseDay(d.date));
  if (!busy) return fail("We can't check the calendar right now. Please call us.", 503);
  if (busy[slot]) return fail("That time isn't available. Pick another.", 409);

  const preferredDate = new Date(`${d.date}T00:00:00Z`);
  const clash = await prisma.bookingRequest.findFirst({
    where: { customerId, preferredDate, preferredTimeSlot: slot, status: { in: ["NEW", "CONTACTED", "SCHEDULED"] }, NOT: { id } },
    select: { id: true },
  });
  if (clash) return fail("You already have a request for that time.", 409);

  await prisma.bookingRequest.update({ where: { id }, data: { preferredDate, preferredTimeSlot: slot } });
  notifyOwner(`📅 ${br.name} changed their booking request (${br.service}) to ${d.date} ${SLOT_LABEL[slot]}.`);
  return NextResponse.json({ ok: true });
}
