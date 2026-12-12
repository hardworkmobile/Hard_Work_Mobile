import { prisma } from "@/lib/db";
import { appUrl, brandedEmail, escapeHtml, sendEmail } from "@/lib/email";
import { sendSms } from "@/lib/sms";

export const REMIND_DAYS_BEFORE = 14;

/** Booking link that opens the portal's Book tab with this vehicle and service filled in. */
export const reminderBookUrl = (r: { id: string; vehicleId: string }) =>
  `${appUrl()}/portal/dashboard?tab=book&vehicle=${encodeURIComponent(r.vehicleId)}&reminder=${encodeURIComponent(r.id)}`;

const dayStr = (d: Date) => d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

/**
 * Send every reminder that comes due within the next two weeks and hasn't been
 * sent or dismissed. Ones more than 30 days overdue are skipped (stale).
 * Each reminder is claimed before sending so a re-run never double-sends.
 */
export async function sendDueServiceReminders() {
  const today = new Date(new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date()) + "T00:00:00Z");
  const horizon = new Date(today.getTime() + REMIND_DAYS_BEFORE * 86400000);
  const stale = new Date(today.getTime() - 30 * 86400000);

  const due = await prisma.serviceReminder.findMany({
    where: { sentAt: null, dismissedAt: null, dueDate: { lte: horizon, gte: stale } },
    include: { customer: true, vehicle: true },
    take: 200,
  });

  let sent = 0;
  for (const r of due) {
    const claimed = await prisma.serviceReminder.updateMany({ where: { id: r.id, sentAt: null }, data: { sentAt: new Date() } });
    if (claimed.count !== 1) continue;
    const c = r.customer;
    const car = `${r.vehicle.year} ${r.vehicle.make} ${r.vehicle.model}`;
    const url = reminderBookUrl(r);
    const when = `due ${dayStr(r.dueDate)}${r.dueMileage ? ` or at ${r.dueMileage.toLocaleString("en-US")} miles` : ""}`;
    const tasks: Promise<unknown>[] = [];
    if (c.email) {
      tasks.push(sendEmail({
        to: c.email,
        subject: `${r.service} is coming up for your ${car}`,
        html: brandedEmail(
          `Time for ${escapeHtml(r.service.toLowerCase())}, ${escapeHtml(c.firstName)}`,
          `<p style="color:#475569;">Your ${escapeHtml(car)} is ${escapeHtml(when)}.</p>
           ${r.notes ? `<p style="color:#475569;white-space:pre-wrap;">${escapeHtml(r.notes)}</p>` : ""}
           <a href="${escapeHtml(url)}" style="display:inline-block;background:#d4af37;color:#1e2833;font-weight:700;padding:12px 28px;border-radius:6px;text-decoration:none;font-size:16px;">Book a Time</a>
           <p style="color:#94a3b8;font-size:13px;margin-top:20px;">Already taken care of? You can dismiss this reminder in your account.</p>`
        ),
      }));
    }
    if (c.smsOptIn) {
      tasks.push(sendSms({ to: c.phone, message: `Hard Work Mobile: ${r.service} for your ${car} is ${when}. Book a time: ${url}\n\nReply STOP to opt out` }));
    }
    if (!tasks.length) continue;
    const results = await Promise.allSettled(tasks);
    if (results.some((x) => x.status === "fulfilled")) sent++;
  }
  return { due: due.length, sent };
}
