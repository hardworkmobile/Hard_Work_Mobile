import { NextRequest, NextResponse } from "next/server";
import { addressDetails, suggestAddresses } from "@/lib/places";
import { clientIp } from "@/lib/portal-codes";

// Public (the booking form uses it), so it's limited per address and only answers this site's pages.
const hits = new Map<string, { n: number; reset: number }>();
const LIMIT = 150, WINDOW = 10 * 60 * 1000;

function allowed(ip: string) {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || h.reset < now) { hits.set(ip, { n: 1, reset: now + WINDOW }); if (hits.size > 5000) hits.clear(); return true; }
  return ++h.n <= LIMIT;
}

export async function GET(req: NextRequest) {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!allowed(clientIp(req.headers) ?? "unknown")) return NextResponse.json({ suggestions: [] }, { status: 429 });

  const sp = req.nextUrl.searchParams;
  const session = (sp.get("s") ?? "").slice(0, 64);
  if (!/^[A-Za-z0-9-]{8,64}$/.test(session)) return NextResponse.json({ error: "Bad request" }, { status: 422 });

  const place = sp.get("place");
  if (place) {
    const parts = await addressDetails(place, session);
    return NextResponse.json({ parts }, { headers: { "Cache-Control": "private, no-store" } });
  }
  const q = (sp.get("q") ?? "").trim().slice(0, 120);
  if (q.length < 4) return NextResponse.json({ suggestions: [] });
  const suggestions = await suggestAddresses(q, session);
  return NextResponse.json({ suggestions: suggestions ?? [], unavailable: suggestions === null }, { headers: { "Cache-Control": "private, no-store" } });
}
