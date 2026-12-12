import { after } from "next/server";
import { sendEmail, brandedEmail, escapeHtml as esc } from "@/lib/email";
import { sendSms } from "@/lib/sms";

export type NewBooking = {
  name: string;
  email: string;
  phone: string;
  vehicleYear: number;
  vehicleMake: string;
  vehicleModel: string;
  service: string;
  serviceOther?: string;
  issueDetails?: string;
  preferredDate: Date;
  preferredTimeSlot: "morning" | "afternoon" | "evening";
  serviceAddress: string;
  smsOptIn: boolean;
};

// Customer confirmation + owner alerts for a new booking request. Shared by the
// public form and the customer portal so both behave identically.
// Call from inside a request handler (uses after()).
export function notifyNewBooking(d: NewBooking) {
  const serviceName = d.service === "Other" ? d.serviceOther ?? "Other" : d.service;
  const dateStr = d.preferredDate.toLocaleDateString("en-US", {
    weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC",
  });
  const timeSlotLabel = { morning: "Morning (8 AM – 12 PM)", afternoon: "Afternoon (12 PM – 5 PM)", evening: "Evening (5 PM – 7 PM)" }[d.preferredTimeSlot] ?? d.preferredTimeSlot;
  const firstName = d.name.split(" ")[0] ?? d.name;

  // NOTE: notifications go through `after()` rather than a bare floating
  // promise. On Vercel the serverless function can freeze the moment the
  // response is returned, killing in-flight requests to Twilio/Resend — which
  // showed up as SMS and email arriving only sometimes. `after()` extends the
  // invocation (waitUntil) until these settle.

  // SMS confirmation to the customer (only if they opted in)
  if (d.smsOptIn) {
    after(() => sendSms({
      to: d.phone,
      message: `Hi ${firstName}, Hard Work Mobile received your booking request for ${serviceName} on ${dateStr}. We'll call or text within a few hours to confirm. Questions? (484) 593-3875\n\nReply STOP to opt out`,
    }));
  }

  // SMS notification to the shop owner
  after(() => sendSms({
    to: process.env.OWNER_PHONE ?? "",
    message: `New booking: ${d.name} — ${serviceName}, ${d.vehicleYear} ${d.vehicleMake} ${d.vehicleModel}, ${dateStr} ${timeSlotLabel}. Phone: ${d.phone}`,
  }));

  // Everything below goes into HTML, so customer-typed text is escaped first.
  const h = {
    first: esc(firstName), name: esc(d.name), email: esc(d.email), phone: esc(d.phone),
    make: esc(d.vehicleMake), model: esc(d.vehicleModel), service: esc(serviceName),
    address: esc(d.serviceAddress), issue: esc(d.issueDetails), year: esc(d.vehicleYear),
  };

  // Email confirmation to the customer
  after(() => sendEmail({
    to: d.email,
    subject: "We Got Your Request — Hard Work Mobile",
    html: brandedEmail(
      `Thanks, ${h.first}!`,
      `<p style="color:#475569;">We received your booking request and will review it shortly. Here's a summary:</p>
       <table style="width:100%;border-collapse:collapse;margin:16px 0;">
         <tr><td style="padding:8px 0;color:#94a3b8;width:120px;">Service</td><td style="padding:8px 0;color:#1e2833;font-weight:600;">${h.service}</td></tr>
         <tr><td style="padding:8px 0;color:#94a3b8;">Vehicle</td><td style="padding:8px 0;color:#1e2833;font-weight:600;">${h.year} ${h.make} ${h.model}</td></tr>
         <tr><td style="padding:8px 0;color:#94a3b8;">Date</td><td style="padding:8px 0;color:#1e2833;font-weight:600;">${dateStr}</td></tr>
         <tr><td style="padding:8px 0;color:#94a3b8;">Time</td><td style="padding:8px 0;color:#1e2833;font-weight:600;">${timeSlotLabel}</td></tr>
         <tr><td style="padding:8px 0;color:#94a3b8;">Location</td><td style="padding:8px 0;color:#1e2833;font-weight:600;">${h.address}</td></tr>
       </table>
       <p style="color:#475569;">We'll usually call or text within a few hours to confirm your appointment. If you need to reach us sooner:</p>
       <a href="tel:4845933875" style="display:inline-block;background:#d4af37;color:#1e2833;font-weight:700;padding:12px 28px;border-radius:6px;text-decoration:none;font-size:16px;">(484) 593-3875</a>`
    ),
  }));

  // Notification to the shop owner
  const ownerEmail = process.env.RESEND_REPLY_TO ?? "JamesFerzanden@hardworkmobile.com";
  after(() => sendEmail({
    to: ownerEmail,
    subject: `New Booking Request — ${firstName} · ${serviceName}`,
    html: brandedEmail(
      "New Booking Request",
      `<p style="color:#475569;">A new request just came in from the website:</p>
       <table style="width:100%;border-collapse:collapse;margin:16px 0;">
         <tr><td style="padding:8px 0;color:#94a3b8;width:120px;">Name</td><td style="padding:8px 0;color:#1e2833;font-weight:600;">${h.name}</td></tr>
         <tr><td style="padding:8px 0;color:#94a3b8;">Phone</td><td style="padding:8px 0;color:#1e2833;font-weight:600;"><a href="tel:${h.phone}" style="color:#1e2833;">${h.phone}</a></td></tr>
         <tr><td style="padding:8px 0;color:#94a3b8;">Email</td><td style="padding:8px 0;color:#1e2833;font-weight:600;"><a href="mailto:${h.email}" style="color:#1e2833;">${h.email}</a></td></tr>
         <tr><td style="padding:8px 0;color:#94a3b8;">Service</td><td style="padding:8px 0;color:#1e2833;font-weight:600;">${h.service}</td></tr>
         <tr><td style="padding:8px 0;color:#94a3b8;">Vehicle</td><td style="padding:8px 0;color:#1e2833;font-weight:600;">${h.year} ${h.make} ${h.model}</td></tr>
         <tr><td style="padding:8px 0;color:#94a3b8;">Date</td><td style="padding:8px 0;color:#1e2833;font-weight:600;">${dateStr}</td></tr>
         <tr><td style="padding:8px 0;color:#94a3b8;">Time</td><td style="padding:8px 0;color:#1e2833;font-weight:600;">${timeSlotLabel}</td></tr>
         <tr><td style="padding:8px 0;color:#94a3b8;">Location</td><td style="padding:8px 0;color:#1e2833;font-weight:600;">${h.address}</td></tr>
       </table>
       ${d.issueDetails ? `<div style="background:#fffbeb;border:1px solid #fde68a;border-radius:8px;padding:14px 16px;margin:0 0 20px;">
         <p style="margin:0 0 4px;font-size:12px;font-weight:700;color:#92400e;text-transform:uppercase;letter-spacing:.05em;">Customer's Description</p>
         <p style="margin:0;color:#78350f;white-space:pre-wrap;">${h.issue}</p>
       </div>` : ""}
       <a href="${process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"}/booking-requests" style="display:inline-block;background:#d4af37;color:#1e2833;font-weight:700;padding:12px 28px;border-radius:6px;text-decoration:none;font-size:16px;">View in Admin →</a>`
    ),
  }));
}
