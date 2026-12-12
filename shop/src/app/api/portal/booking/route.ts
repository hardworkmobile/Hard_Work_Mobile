import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { currentCustomerId } from "@/lib/portal-session";
import { getBusySlotsForDate } from "@/lib/google-calendar";
import { notifyNewBooking } from "@/lib/booking-notify";
import { MAX_BOOKING_DAYS_AHEAD, PORTAL_SERVICES } from "@/lib/portal-config";
import type { PreferredTimeSlot } from "@/generated/prisma";

const SLOT: Record<string, PreferredTimeSlot> = { morning: "MORNING", afternoon: "AFTERNOON", evening: "EVENING" };
const MAX_OPEN_REQUESTS = 5;

const body = z.object({
  vehicleId: z.string().min(1).max(100),
  service: z.enum(PORTAL_SERVICES),
  serviceOther: z.string().trim().max(200).optional(),
  issueDetails: z.string().trim().max(2000).optional(),
  preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  preferredTimeSlot: z.enum(["morning", "afternoon", "evening"]),
  serviceAddress: z.string().trim().min(5).max(300),
}).strict();

const fail = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status });

// Today's calendar date in the shop's time zone, as YYYY-MM-DD.
function todayET() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
}

export async function POST(req: NextRequest) {
  const customerId = await currentCustomerId();
  if (!customerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Check the details and try again.", 422);
  const d = parsed.data;
  if (d.service === "Other" && !d.serviceOther) return fail("Tell us what you need done.", 422);

  const customer = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!customer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!customer.email) return fail("Add an email to your account before booking.", 409);

  const vehicle = await prisma.vehicle.findFirst({ where: { id: d.vehicleId, customerId } });
  if (!vehicle) return fail("Pick one of your vehicles.", 422);

  // Date window: today through 90 days out.
  const today = todayET();
  const last = new Date(`${today}T00:00:00Z`);
  last.setUTCDate(last.getUTCDate() + MAX_BOOKING_DAYS_AHEAD);
  if (d.preferredDate < today || d.preferredDate > last.toISOString().slice(0, 10)) return fail("Pick a date within the next 90 days.", 422);

  const open = await prisma.bookingRequest.count({ where: { customerId, status: { in: ["NEW", "CONTACTED"] } } });
  if (open >= MAX_OPEN_REQUESTS) return fail("You have several requests waiting. Call us to add another.", 429);

  const [y, m, day] = d.preferredDate.split("-").map(Number);
  const busy = await getBusySlotsForDate({ year: y, month: m, day });
  if (!busy) return fail("We can't check the calendar right now. Please call us to book.", 503);
  const key = d.preferredTimeSlot.toUpperCase() as "MORNING" | "AFTERNOON" | "EVENING";
  if (busy[key]) return fail("That time was just taken. Pick another slot.", 409);

  const preferredDate = new Date(`${d.preferredDate}T00:00:00Z`);
  const clash = await prisma.bookingRequest.findFirst({
    where: { customerId, preferredDate, preferredTimeSlot: SLOT[d.preferredTimeSlot], status: { in: ["NEW", "CONTACTED", "SCHEDULED"] } },
    select: { id: true },
  });
  if (clash) return fail("You already have a request for that time.", 409);

  const created = await prisma.bookingRequest.create({
    data: {
      name: `${customer.firstName} ${customer.lastName}`.trim(),
      email: customer.email,
      phone: customer.phone,
      vehicleYear: vehicle.year,
      vehicleMake: vehicle.make,
      vehicleModel: vehicle.model,
      vehicleId: vehicle.id,
      service: d.service,
      serviceOther: d.serviceOther,
      issueDetails: d.issueDetails,
      preferredDate,
      preferredTimeSlot: SLOT[d.preferredTimeSlot],
      serviceAddress: d.serviceAddress,
      source: "portal",
      smsOptIn: customer.smsOptIn,
      customerId,
    },
    select: { id: true },
  });

  notifyNewBooking({
    name: `${customer.firstName} ${customer.lastName}`.trim(),
    email: customer.email,
    phone: customer.phone,
    vehicleYear: vehicle.year, vehicleMake: vehicle.make, vehicleModel: vehicle.model,
    service: d.service, serviceOther: d.serviceOther, issueDetails: d.issueDetails,
    preferredDate, preferredTimeSlot: d.preferredTimeSlot,
    serviceAddress: d.serviceAddress, smsOptIn: customer.smsOptIn,
  });
  return NextResponse.json({ ok: true, id: created.id }, { status: 201 });
}
