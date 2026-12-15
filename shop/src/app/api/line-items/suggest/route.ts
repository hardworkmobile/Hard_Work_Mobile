import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/require-staff";

// Suggestions from line items on past jobs: most-used first, each with the
// type, quantity, price and part number from the latest time it was used.
export async function GET(req: NextRequest) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 2) return NextResponse.json({ suggestions: [] });

  const rows = await prisma.lineItem.findMany({
    where: { description: { contains: q, mode: "insensitive" } },
    orderBy: { createdAt: "desc" },
    take: 300,
    select: { type: true, description: true, partNumber: true, quantity: true, unitPrice: true },
  });
  const byKey = new Map<string, { row: (typeof rows)[number]; uses: number }>();
  for (const r of rows) {
    const key = r.description.trim().toLowerCase();
    const hit = byKey.get(key);
    if (hit) hit.uses++;
    else byKey.set(key, { row: r, uses: 1 }); // rows are newest-first, so the first seen is the latest
  }
  const lower = q.toLowerCase();
  const suggestions = [...byKey.values()]
    .sort((a, b) => Number(b.row.description.toLowerCase().startsWith(lower)) - Number(a.row.description.toLowerCase().startsWith(lower)) || b.uses - a.uses)
    .slice(0, 8)
    .map(({ row, uses }) => ({ ...row, uses }));
  return NextResponse.json({ suggestions });
}
