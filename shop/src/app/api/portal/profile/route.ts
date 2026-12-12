import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { currentCustomerId } from "@/lib/portal-session";

const select = {
  firstName: true, lastName: true, email: true, phone: true,
  address: true, city: true, state: true, zip: true, smsOptIn: true,
} as const;

const optional = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v));

const patch = z.object({
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().min(1).max(80).optional(),
  address: optional(200).optional(),
  city: optional(80).optional(),
  state: optional(20).optional(),
  zip: optional(10).optional(),
  smsOptIn: z.boolean().optional(),
}).strict();

export async function GET() {
  const id = await currentCustomerId();
  if (!id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ profile: await prisma.customer.findUnique({ where: { id }, select }) });
}

// Name, address and text opt-in only. Email and phone change through /contact,
// which verifies the new value first.
export async function PATCH(req: NextRequest) {
  const id = await currentCustomerId();
  if (!id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = patch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Check the details and try again." }, { status: 422 });
  const profile = await prisma.customer.update({ where: { id }, data: parsed.data, select });
  return NextResponse.json({ ok: true, profile });
}
