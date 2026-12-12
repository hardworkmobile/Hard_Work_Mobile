import { NextRequest, NextResponse, after } from "next/server";
import { auth } from "@/auth";
import { requireStaff } from "@/lib/require-staff";
import { prisma } from "@/lib/db";
import { sendEmail, escapeHtml } from "@/lib/email";
import { sendSms } from "@/lib/sms";
import { slotWindow, createCalendarEvent } from "@/lib/google-calendar";
import { buildIcs } from "@/lib/ics";
import { RATE } from "@/lib/marketing";
import type { PreferredTimeSlot } from "@/generated/prisma";

type Params = { params: Promise<{ id: string }> };

const TIME_SLOT_LABELS: Record<PreferredTimeSlot, string> = {
  MORNING: "Morning (8 AM – 12 PM)",
  AFTERNOON: "Afternoon (12 PM – 5 PM)",
  EVENING: "Evening (5 PM – 7 PM)",
};

function splitName(full: string): { firstName: string; lastName: string } {
  const idx = full.indexOf(" ");
  if (idx === -1) return { firstName: full, lastName: "" };
  return { firstName: full.slice(0, idx), lastName: full.slice(idx + 1) };
}

function formatDate(value: Date | string) {
  return new Date(value).toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

async function nextWorkOrderNumber(): Promise<string> {
  const now = new Date();
  const prefix = `WO-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}`;
  const last = await prisma.workOrder.findFirst({
    where: { number: { startsWith: prefix } },
    orderBy: { number: "desc" },
    select: { number: true },
  });
  const seq = last ? parseInt(last.number.split("-")[2] ?? "0") + 1 : 1;
  return `${prefix}-${String(seq).padStart(4, "0")}`;
}

function approvalEmailHtml(params: {
  firstName: string;
  woNumber: string;
  vehicleYear: number;
  vehicleMake: string;
  vehicleModel: string;
  service: string;
  preferredDate: Date | string;
  preferredTimeSlot: PreferredTimeSlot;
  serviceAddress: string;
}) {
  const e = (v: string | number) => escapeHtml(v);
  const { preferredDate, preferredTimeSlot } = params;
  const firstName = e(params.firstName), woNumber = e(params.woNumber), vehicleYear = e(params.vehicleYear);
  const vehicleMake = e(params.vehicleMake), vehicleModel = e(params.vehicleModel), service = e(params.service), serviceAddress = e(params.serviceAddress);
  return `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;">
      <div style="background:#1e2833;padding:24px;border-radius:8px 8px 0 0;text-align:center;">
        <h1 style="color:#d4af37;margin:0;font-size:24px;">Hard Work Mobile</h1>
        <p style="color:#94a3b8;margin:8px 0 0;">Mobile Auto Repair · Chester County, PA</p>
      </div>
      <div style="border:1px solid #e2e8f0;border-top:none;border-radius:0 0 8px 8px;padding:32px 24px;">
        <h2 style="color:#1e2833;margin-top:0;">You're on the schedule, ${firstName}!</h2>
        <p style="color:#475569;">Great news — we've confirmed your service request and created a work order. We'll call or text you 30 minutes before arrival.</p>
        <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:20px;margin:24px 0;">
          <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#166534;text-transform:uppercase;letter-spacing:.05em;">Work Order ${woNumber}</p>
          <table style="border-collapse:collapse;width:100%;font-size:15px;">
            <tr><td style="padding:5px 16px 5px 0;color:#64748b;">Vehicle</td><td style="padding:5px 0;font-weight:600;">${vehicleYear} ${vehicleMake} ${vehicleModel}</td></tr>
            <tr><td style="padding:5px 16px 5px 0;color:#64748b;">Service</td><td style="padding:5px 0;font-weight:600;">${service}</td></tr>
            <tr><td style="padding:5px 16px 5px 0;color:#64748b;">Date</td><td style="padding:5px 0;font-weight:600;">${formatDate(preferredDate)}</td></tr>
            <tr><td style="padding:5px 16px 5px 0;color:#64748b;">Time</td><td style="padding:5px 0;font-weight:600;">${TIME_SLOT_LABELS[preferredTimeSlot] ?? preferredTimeSlot}</td></tr>
            <tr><td style="padding:5px 16px 5px 0;color:#64748b;">Location</td><td style="padding:5px 0;font-weight:600;">${serviceAddress}</td></tr>
          </table>
        </div>
        <p style="color:#475569;">Questions or need to reschedule? Give us a call:</p>
        <a href="tel:4845933875" style="display:inline-block;background:#d4af37;color:#1e2833;font-weight:700;padding:12px 28px;border-radius:6px;text-decoration:none;font-size:16px;">(484) 593-3875</a>
        <p style="color:#94a3b8;font-size:13px;margin-top:32px;">Hard Work Mobile · Chester County, PA<br>${RATE} · We come to you</p>
      </div>
    </div>
  `;
}

export async function POST(_req: NextRequest, { params }: Params) {
  const session = await auth();
  if (!requireStaff(session)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  // 1. Load the booking request
  const booking = await prisma.bookingRequest.findUnique({ where: { id } });
  if (!booking) {
    return NextResponse.json({ error: "Booking request not found" }, { status: 404 });
  }
  if (booking.status !== "NEW") {
    return NextResponse.json({ error: `Booking is already ${booking.status.toLowerCase()}` }, { status: 409 });
  }

  // 2. Find or create the customer (match by email)
  const { firstName, lastName } = splitName(booking.name);
  const email = booking.email.toLowerCase();
  let customer = await prisma.customer.findFirst({ where: { email } });

  if (!customer) {
    customer = await prisma.customer.create({
      data: {
        firstName,
        lastName,
        email,
        phone: booking.phone,
        address: booking.serviceAddress,
        notes: "Created from booking request form.",
        smsOptIn: booking.smsOptIn,
      },
    });
  } else if (booking.smsOptIn && !customer.smsOptIn) {
    // A fresh opt-in on the booking form upgrades the existing customer record.
    customer = await prisma.customer.update({
      where: { id: customer.id },
      data: { smsOptIn: true },
    });
  }

  // 3. Find or create the vehicle
  let vehicle = await prisma.vehicle.findFirst({
    where: {
      customerId: customer.id,
      year: booking.vehicleYear,
      make: booking.vehicleMake,
      model: booking.vehicleModel,
    },
  });

  if (!vehicle) {
    vehicle = await prisma.vehicle.create({
      data: {
        customerId: customer.id,
        year: booking.vehicleYear,
        make: booking.vehicleMake,
        model: booking.vehicleModel,
      },
    });
  }

  // 4. Create the work order
  const woNumber = await nextWorkOrderNumber();
  const serviceLabel =
    booking.service === "Other" ? `Other: ${booking.serviceOther ?? ""}` : booking.service;
  const description = booking.issueDetails
    ? `${serviceLabel} — ${booking.issueDetails}`
    : serviceLabel;

  const pd = new Date(booking.preferredDate);
  const dateParts = { year: pd.getUTCFullYear(), month: pd.getUTCMonth() + 1, day: pd.getUTCDate() };
  const { startUtc, endUtc } = slotWindow(dateParts, booking.preferredTimeSlot);

  const workOrder = await prisma.workOrder.create({
    data: {
      number: woNumber,
      customerId: customer.id,
      vehicleId: vehicle.id,
      description,
      serviceLocation: booking.serviceAddress,
      status: "SCHEDULED",
      scheduledAt: startUtc,
      scheduledTimeSlot: booking.preferredTimeSlot,
      customerNotes: `Preferred time: ${TIME_SLOT_LABELS[booking.preferredTimeSlot]}. Source: ${booking.source}.`,
    },
  });

  // Approving a booking IS the scheduling action — put it on the calendar now.
  const googleEventId = await createCalendarEvent({
    date: dateParts,
    slot: booking.preferredTimeSlot,
    summary: `${firstName} ${lastName} — ${serviceLabel}`,
    description: `Vehicle: ${booking.vehicleYear} ${booking.vehicleMake} ${booking.vehicleModel}\nWork Order: ${woNumber}\nPhone: ${booking.phone}`,
    location: booking.serviceAddress,
    attendeeEmail: booking.email,
  });
  if (googleEventId) {
    await prisma.workOrder.update({ where: { id: workOrder.id }, data: { googleEventId } });
  }

  // 5. Mark booking as converted and link the customer
  await prisma.bookingRequest.update({
    where: { id },
    data: { status: "CONVERTED", customerId: customer.id },
  });

  // 6. Send confirmation SMS + email. Scheduled with `after()` so the
  // serverless function isn't frozen mid-send when the response returns.
  if (booking.smsOptIn) {
    after(() => sendSms({
      to: booking.phone,
      message: `Hi ${firstName}, your booking with Hard Work Mobile is confirmed! Work Order ${woNumber} for ${serviceLabel} on ${formatDate(booking.preferredDate)}. We'll call 30 min before arrival. Questions? (484) 593-3875`,
    }));
  }

  // Attach a .ics so the customer can add the appointment to their own
  // calendar — Google blocks the service account from inviting them directly.
  const ics = buildIcs({
    uid: `${workOrder.id}@hardworkmobile.com`,
    start: startUtc,
    end: endUtc,
    summary: `Hard Work Mobile — ${serviceLabel}`,
    description: `Vehicle: ${booking.vehicleYear} ${booking.vehicleMake} ${booking.vehicleModel}\nWork Order: ${woNumber}\nQuestions? (484) 593-3875`,
    location: booking.serviceAddress,
  });

  after(() => sendEmail({
    to: booking.email,
    subject: `Your Service Appointment is Confirmed — Hard Work Mobile`,
    html: approvalEmailHtml({
      firstName,
      woNumber,
      vehicleYear: booking.vehicleYear,
      vehicleMake: booking.vehicleMake,
      vehicleModel: booking.vehicleModel,
      service: serviceLabel,
      preferredDate: booking.preferredDate,
      preferredTimeSlot: booking.preferredTimeSlot,
      serviceAddress: booking.serviceAddress,
    }),
    attachments: [{ filename: "appointment.ics", content: Buffer.from(ics).toString("base64") }],
  }));

  return NextResponse.json({
    workOrderId: workOrder.id,
    workOrderNumber: workOrder.number,
    customerId: customer.id,
  });
}
