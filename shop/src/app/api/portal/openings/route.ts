import { NextRequest, NextResponse } from "next/server";
type PreferredTimeSlot = "MORNING" | "AFTERNOON" | "EVENING";
import { busyFor, firstBookableDay, hoursUntil, slotStart } from "@/lib/job-schedule";
import { currentCustomerId } from "@/lib/portal-session";

const ORDER: PreferredTimeSlot[] = ["MORNING", "AFTERNOON", "EVENING"];
const DAYS = 14, WANT = 4;

// The first few open slots over the next two weeks, so customers can book in one tap.
// Fails closed like /availability: days the calendar can't confirm are skipped.
// ?minHours= skips slots starting sooner than that (used by reschedule's 24h rule).
export async function GET(req: NextRequest) {
  if (!(await currentCustomerId())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const minHours = Math.min(Math.max(Number(req.nextUrl.searchParams.get("minHours")) || 0, 0), 72);
  const start = new Date(`${firstBookableDay()}T00:00:00Z`); // no same-day
  const days = Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(start); d.setUTCDate(d.getUTCDate() + i);
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), iso: d.toISOString().slice(0, 10) };
  });

  const openings: { date: string; slot: string }[] = [];
  // A week at a time in parallel; stop once we have enough.
  for (let i = 0; i < days.length && openings.length < WANT; i += 7) {
    const batch = days.slice(i, i + 7);
    const maps = await Promise.all(batch.map((d) => busyFor(d).catch(() => null)));
    batch.forEach((d, j) => {
      const busy = maps[j];
      if (!busy) return;
      for (const s of ORDER) {
        if (busy[s]) continue;
        if (minHours && hoursUntil(slotStart(d, s)) < minHours) continue;
        openings.push({ date: d.iso, slot: s.toLowerCase() });
      }
    });
  }
  return NextResponse.json({ openings: openings.slice(0, WANT) }, { headers: { "Cache-Control": "private, no-store" } });
}
