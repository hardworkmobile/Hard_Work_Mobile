import { NextRequest, NextResponse } from "next/server";
import { getBusySlotsForDate } from "@/lib/google-calendar";
import { currentCustomerId } from "@/lib/portal-session";

// Unlike the public form, the portal fails CLOSED: if the calendar can't be read,
// no slot is offered, so customers only ever see what the calendar confirms is open.
export async function GET(req: NextRequest) {
  if (!(await currentCustomerId())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(req.nextUrl.searchParams.get("date") ?? "");
  if (!m) return NextResponse.json({ error: "Bad date" }, { status: 422 });
  const busy = await getBusySlotsForDate({ year: +m[1], month: +m[2], day: +m[3] });
  if (!busy) return NextResponse.json({ available: false, unknown: true, morning: true, afternoon: true, evening: true });
  return NextResponse.json({ available: true, morning: busy.MORNING, afternoon: busy.AFTERNOON, evening: busy.EVENING });
}
