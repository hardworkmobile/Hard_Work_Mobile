import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { requireStaff } from "@/lib/require-staff";
import { currentCustomerId } from "@/lib/portal-session";

export const dynamic = "force-dynamic";

// Tells public pages who is signed in (customer, staff or nobody) so they can show
// "My Account" instead of "Customer Login". Reveals nothing else.
export async function GET() {
  const type = (await currentCustomerId()) ? "customer" : requireStaff(await auth()) ? "staff" : null;
  return NextResponse.json({ type }, { headers: { "Cache-Control": "private, no-store" } });
}
