import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/require-staff";

type Params = { params: Promise<{ id: string }> };

// Addresses on file for a customer: their saved address, then places we've worked
// or they've asked us to come, newest first, without repeats.
export async function GET(_req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const c = await prisma.customer.findUnique({
    where: { id },
    select: {
      address: true, city: true, state: true, zip: true,
      workOrders: { where: { serviceLocation: { not: null } }, orderBy: { createdAt: "desc" }, take: 20, select: { serviceLocation: true } },
      bookingRequests: { orderBy: { createdAt: "desc" }, take: 20, select: { serviceAddress: true } },
    },
  });
  if (!c) return NextResponse.json({ error: "Customer not found" }, { status: 404 });

  const home = c.address ? [c.address, c.city, [c.state, c.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ") : null;
  const seen = new Set<string>();
  const key = (a: string) => a.toLowerCase().replace(/[^a-z0-9]/g, "");
  const out: { label: string; address: string }[] = [];
  const add = (address: string | null | undefined, label: string) => {
    const a = address?.trim();
    if (!a || seen.has(key(a))) return;
    seen.add(key(a));
    out.push({ label, address: a });
  };
  add(home, "Saved address");
  c.workOrders.forEach((w) => add(w.serviceLocation, "Past job"));
  c.bookingRequests.forEach((b) => add(b.serviceAddress, "Booking request"));
  return NextResponse.json({ addresses: out.slice(0, 6) });
}
