import { NextRequest, NextResponse } from "next/server";
import { currentCustomerId } from "@/lib/portal-session";
import { ownedJob } from "@/lib/job-extras";
import { buildIcs } from "@/lib/ics";
import { slotWindow } from "@/lib/google-calendar";
import { partsOf } from "@/lib/job-schedule";

type Params = { params: Promise<{ id: string }> };

// The customer's appointment as a calendar file (opens in Apple/Google/Outlook calendars).
export async function GET(_req: NextRequest, { params }: Params) {
  const customerId = await currentCustomerId();
  if (!customerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const wo = await ownedJob(id, customerId);
  if (!wo || !wo.scheduledAt || !wo.scheduledTimeSlot) return NextResponse.json({ error: "No appointment on this job" }, { status: 404 });
  const { startUtc, endUtc } = slotWindow(partsOf(wo.scheduledAt), wo.scheduledTimeSlot);
  const ics = buildIcs({
    uid: `${wo.id}@hardworkmobile.com`,
    start: startUtc,
    end: endUtc,
    summary: `Hard Work Mobile — ${wo.description}`,
    description: `Vehicle: ${wo.vehicle.year} ${wo.vehicle.make} ${wo.vehicle.model}\nWork Order: ${wo.number}\nQuestions? (484) 593-3875`,
    location: wo.serviceLocation ?? undefined,
  });
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="hard-work-mobile-${wo.number}.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
