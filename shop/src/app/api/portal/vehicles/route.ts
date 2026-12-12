import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { currentCustomerId } from "@/lib/portal-session";
import { VIN_RE } from "@/lib/portal-config";

const MAX_VEHICLES = 15;
const select = { id: true, year: true, make: true, model: true, trim: true, vin: true, licensePlate: true, color: true, mileage: true } as const;

const text = (max: number) => z.string().trim().min(1).max(max);
const create = z.object({
  year: z.number().int().min(1900).max(new Date().getFullYear() + 2),
  make: text(60),
  model: text(60),
  trim: text(60).optional(),
  vin: z.string().trim().toUpperCase().regex(VIN_RE, "A VIN has 17 letters and numbers (no I, O or Q)").optional(),
  licensePlate: text(12).optional(),
  color: text(40).optional(),
  mileage: z.number().int().min(0).max(2_000_000).optional(),
}).strict();

export async function GET() {
  const customerId = await currentCustomerId();
  if (!customerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ vehicles: await prisma.vehicle.findMany({ where: { customerId }, select, orderBy: { createdAt: "desc" } }) });
}

export async function POST(req: NextRequest) {
  const customerId = await currentCustomerId();
  if (!customerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = create.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: parsed.error.issues[0]?.message ?? "Check the vehicle details." }, { status: 422 });
  const d = parsed.data;

  const mine = await prisma.vehicle.findMany({ where: { customerId }, select });
  const same = mine.find((v) =>
    d.vin ? v.vin?.toUpperCase() === d.vin
          : !v.vin && v.year === d.year && v.make.toLowerCase() === d.make.toLowerCase() && v.model.toLowerCase() === d.model.toLowerCase()
  );
  if (same) return NextResponse.json({ ok: true, duplicate: true, vehicle: same });
  if (mine.length >= MAX_VEHICLES) return NextResponse.json({ ok: false, error: "That's the most vehicles we can store. Call us to add more." }, { status: 409 });

  const vehicle = await prisma.vehicle.create({ data: { ...d, customerId, addedByCustomer: true }, select });
  return NextResponse.json({ ok: true, vehicle }, { status: 201 });
}
