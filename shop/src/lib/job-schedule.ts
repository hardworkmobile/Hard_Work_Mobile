import { after } from "next/server";
import { createCalendarEvent, deleteCalendarEvent, getBusySlotsForDate, slotWindow } from "@/lib/google-calendar";
import { brandedEmail, escapeHtml, sendEmail } from "@/lib/email";
import { buildIcs } from "@/lib/ics";
import { CHANGE_CUTOFF_HOURS, MAX_BOOKING_DAYS_AHEAD } from "@/lib/portal-config";
import type { PreferredTimeSlot } from "@/generated/prisma";

export const SLOT_KEY: Record<string, PreferredTimeSlot> = { morning: "MORNING", afternoon: "AFTERNOON", evening: "EVENING" };
export const SLOT_LABEL: Record<PreferredTimeSlot, string> = {
  MORNING: "Morning (8 AM – 12 PM)", AFTERNOON: "Afternoon (12 PM – 5 PM)", EVENING: "Evening (5 PM – 7 PM)",
};

/** Dates are stored as UTC midnight of the calendar day. */
export const partsOf = (d: Date) => ({ year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() });
export const parseDay = (s: string) => {
  const [year, month, day] = s.split("-").map(Number);
  return { year, month, day };
};

export function todayET() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());
}

/** YYYY-MM-DD plus n days. */
export function addDaysISO(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Earliest day customers can book online: tomorrow (no same-day requests). */
export const firstBookableDay = () => addDaysISO(todayET(), 1);

/** Customer-facing message when a date is outside the window. */
export const BOOKING_WINDOW_MSG = `Pick a date from tomorrow through the next ${MAX_BOOKING_DAYS_AHEAD} days. For same-day help, call (484) 593-3875.`;

/** YYYY-MM-DD within tomorrow … today + 90 days (Eastern). Same-day requests aren't taken online. */
export function inBookingWindow(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  return day >= firstBookableDay() && day <= addDaysISO(todayET(), MAX_BOOKING_DAYS_AHEAD);
}

export const slotStart = (date: Date | { year: number; month: number; day: number }, slot: PreferredTimeSlot) =>
  slotWindow(date instanceof Date ? partsOf(date) : date, slot).startUtc;

/** Hours from now until a slot starts. */
export const hoursUntil = (start: Date) => (start.getTime() - Date.now()) / 3_600_000;

type Job = {
  status: string; scheduledAt: Date | null; scheduledTimeSlot: PreferredTimeSlot | null; startedAt: Date | null; enRouteAt: Date | null;
};

/** Whether the customer may change this job themselves, and why not. */
export function changeRule(wo: Job): { canReschedule: boolean; canCancel: boolean; reason?: string } {
  if (wo.startedAt || wo.enRouteAt || !["PENDING", "SCHEDULED"].includes(wo.status)) {
    return { canReschedule: false, canCancel: false, reason: "started" };
  }
  if (wo.status === "SCHEDULED" && wo.scheduledAt && wo.scheduledTimeSlot) {
    const ok = hoursUntil(slotStart(wo.scheduledAt, wo.scheduledTimeSlot)) >= CHANGE_CUTOFF_HOURS;
    return ok ? { canReschedule: true, canCancel: true } : { canReschedule: false, canCancel: false, reason: "cutoff" };
  }
  // Not on the calendar yet: nothing to move, but it can be called off.
  return { canReschedule: false, canCancel: true };
}

/** Busy map for a day, or null when the calendar can't be read (callers fail closed). */
export async function busyFor(day: { year: number; month: number; day: number }) {
  const busy = await getBusySlotsForDate(day);
  if (!busy) return null;
  // A slot that has already started can't be booked.
  for (const s of Object.keys(busy) as PreferredTimeSlot[]) if (slotStart(day, s) <= new Date()) busy[s] = true;
  return busy;
}

type FullJob = Job & {
  id: string; number: string; description: string; serviceLocation: string | null; googleEventId: string | null;
  customer: { firstName: string; lastName: string; email: string | null; phone: string };
  vehicle: { year: number; make: string; model: string };
};

/** Put the job on the calendar at a new day/slot (old event removed). Returns the new event id or null on failure. */
export async function moveCalendarEvent(wo: FullJob, day: { year: number; month: number; day: number }, slot: PreferredTimeSlot) {
  const eventId = await createCalendarEvent({
    date: day,
    slot,
    summary: `${wo.customer.firstName} ${wo.customer.lastName} — ${wo.description}`,
    description: `Vehicle: ${wo.vehicle.year} ${wo.vehicle.make} ${wo.vehicle.model}\nWork Order: ${wo.number}\nPhone: ${wo.customer.phone}\n(Rescheduled by the customer in the portal)`,
    location: wo.serviceLocation ?? undefined,
  });
  if (!eventId) return null;
  if (wo.googleEventId) await deleteCalendarEvent(wo.googleEventId);
  return eventId;
}

/** Email the customer the new appointment with a calendar file. */
export function emailAppointment(wo: FullJob, day: { year: number; month: number; day: number }, slot: PreferredTimeSlot) {
  if (!wo.customer.email) return;
  const { startUtc, endUtc } = slotWindow(day, slot);
  const dateStr = startUtc.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "America/New_York" });
  const ics = buildIcs({
    uid: `${wo.id}@hardworkmobile.com`,
    start: startUtc,
    end: endUtc,
    summary: `Hard Work Mobile — ${wo.description}`,
    description: `Vehicle: ${wo.vehicle.year} ${wo.vehicle.make} ${wo.vehicle.model}\nWork Order: ${wo.number}\nQuestions? (484) 593-3875`,
    location: wo.serviceLocation ?? undefined,
  });
  const row = (k: string, v: string) => `<tr><td style="padding:8px 0;color:#94a3b8;width:120px;">${k}</td><td style="padding:8px 0;color:#1e2833;font-weight:600;">${escapeHtml(v)}</td></tr>`;
  after(() => sendEmail({
    to: wo.customer.email!,
    subject: "Your appointment was moved — Hard Work Mobile",
    html: brandedEmail(
      `New time confirmed, ${escapeHtml(wo.customer.firstName)}`,
      `<p style="color:#475569;">Your appointment has been moved. The attached file updates your calendar.</p>
       <table style="width:100%;border-collapse:collapse;margin:16px 0;">
         ${row("Service", wo.description)}${row("Vehicle", `${wo.vehicle.year} ${wo.vehicle.make} ${wo.vehicle.model}`)}${row("Date", dateStr)}${row("Time", SLOT_LABEL[slot])}
       </table>`
    ),
    attachments: [{ filename: "appointment.ics", content: Buffer.from(ics).toString("base64") }],
  }));
}
