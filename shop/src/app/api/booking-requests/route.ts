import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { requireStaff } from "@/lib/require-staff";
import { prisma } from "@/lib/db";
import { notifyNewBooking } from "@/lib/booking-notify";
import { BOOKING_WINDOW_MSG, inBookingWindow } from "@/lib/job-schedule";
import type { BookingRequestStatus, PreferredTimeSlot } from "@/generated/prisma";

const STATUSES = ["NEW", "CONTACTED", "SCHEDULED", "COMPLETED", "CANCELLED", "CONVERTED", "DECLINED"] as const;

// GET — admin list, optionally filtered by status. (staff only)
export async function GET(req: NextRequest) {
  const session = await auth();
  if (!requireStaff(session)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const statusParam = req.nextUrl.searchParams.get("status")?.toUpperCase();
  const status = STATUSES.includes(statusParam as (typeof STATUSES)[number])
    ? (statusParam as BookingRequestStatus)
    : undefined;

  const requests = await prisma.bookingRequest.findMany({
    where: status ? { status } : undefined,
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return NextResponse.json({ requests });
}

// POST — public booking-request submission from the marketing site.
const TIME_SLOT_MAP: Record<string, PreferredTimeSlot> = {
  morning: "MORNING",
  afternoon: "AFTERNOON",
  evening: "EVENING",
};

const createSchema = z.object({
  name: z.string().trim().min(1),
  email: z.string().trim().email(),
  phone: z.string().trim().min(1),
  vehicleYear: z.coerce.number().int(),
  vehicleMake: z.string().trim().min(1),
  vehicleModel: z.string().trim().min(1),
  service: z.string().trim().min(1),
  serviceOther: z.string().trim().optional(),
  issueDetails: z.string().trim().max(2000).optional(),
  preferredDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  preferredTimeSlot: z.string().transform((v) => v.toLowerCase()).pipe(z.enum(["morning", "afternoon", "evening"])),
  serviceAddress: z.string().trim().min(1),
  source: z.string().trim().optional(),
  smsOptIn: z.boolean().default(false),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid submission", details: parsed.error.flatten() }, { status: 422 });
  }
  const d = parsed.data;
  // Online requests start tomorrow; same-day work is by phone.
  if (!inBookingWindow(d.preferredDate)) {
    return NextResponse.json({ error: BOOKING_WINDOW_MSG }, { status: 422 });
  }
  if (/oil change/i.test(d.service)) {
    return NextResponse.json({ error: "We don't offer oil changes. Pick another service, or call (484) 593-3875." }, { status: 422 });
  }

  // Each request texts and emails the address given, so cap how often one
  // email or phone can be used, and how fast the form can be hit overall.
  const now = Date.now();
  const [sameContact, recentAll] = await Promise.all([
    prisma.bookingRequest.count({
      where: { createdAt: { gt: new Date(now - 24 * 60 * 60 * 1000) }, OR: [{ email: d.email.toLowerCase() }, { phone: d.phone }] },
    }),
    prisma.bookingRequest.count({ where: { createdAt: { gt: new Date(now - 10 * 60 * 1000) } } }),
  ]);
  if (sameContact >= 3 || recentAll >= 20) {
    return NextResponse.json({ error: "We already have your request. Call (484) 593-3875 if you need anything else." }, { status: 429 });
  }

  // Link to an existing customer by email if one exists.
  const customer = await prisma.customer.findFirst({
    where: { email: d.email.toLowerCase() },
    select: { id: true },
  });

  const created = await prisma.bookingRequest.create({
    data: {
      name: d.name,
      email: d.email.toLowerCase(),
      phone: d.phone,
      vehicleYear: d.vehicleYear,
      vehicleMake: d.vehicleMake,
      vehicleModel: d.vehicleModel,
      service: d.service,
      serviceOther: d.serviceOther,
      issueDetails: d.issueDetails,
      preferredDate: new Date(`${d.preferredDate}T00:00:00Z`),
      preferredTimeSlot: TIME_SLOT_MAP[d.preferredTimeSlot],
      serviceAddress: d.serviceAddress,
      source: d.source ?? "contact",
      smsOptIn: d.smsOptIn,
      customerId: customer?.id,
    },
    select: { id: true },
  });

  notifyNewBooking({ ...d, preferredDate: new Date(`${d.preferredDate}T00:00:00Z`) });

  return NextResponse.json({ id: created.id }, { status: 201 });
}
