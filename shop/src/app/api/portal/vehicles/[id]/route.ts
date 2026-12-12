import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { currentCustomerId } from "@/lib/portal-session";

const blankToNull = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v));
const patch = z.object({
  mileage: z.number().int().min(0).max(2_000_000).nullable().optional(),
  color: blankToNull(40).optional(),
  licensePlate: blankToNull(12).optional(),
}).strict();

type Ctx = { params: Promise<{ id: string }> };

// Customers can keep mileage, color and plate current. Year, make, model and VIN
// stay as recorded, since work history is tied to them.
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const customerId = await currentCustomerId();
  if (!customerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const parsed = patch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Check the details and try again." }, { status: 422 });

  const owned = await prisma.vehicle.findFirst({ where: { id, customerId }, select: { id: true } });
  if (!owned) return NextResponse.json({ ok: false, error: "Vehicle not found." }, { status: 404 });
  const vehicle = await prisma.vehicle.update({
    where: { id }, data: parsed.data,
    select: { id: true, year: true, make: true, model: true, trim: true, vin: true, licensePlate: true, color: true, mileage: true },
  });
  return NextResponse.json({ ok: true, vehicle });
}
