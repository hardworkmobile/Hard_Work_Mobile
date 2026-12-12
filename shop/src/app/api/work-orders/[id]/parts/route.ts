import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/require-staff";
import { safeHttpUrl } from "@/lib/job-extras";

type Params = { params: Promise<{ id: string }> };

const partBody = z.object({
  name: z.string().trim().min(1).max(120),
  partNumber: z.string().trim().max(60).optional().nullable(),
  quantity: z.number().int().min(1).max(99).default(1),
  notes: z.string().trim().max(500).optional().nullable(),
  link: z.string().trim().max(500).optional().nullable(),
});

export async function GET(_req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  return NextResponse.json(await prisma.jobPart.findMany({ where: { workOrderId: id }, orderBy: { createdAt: "asc" } }));
}

export async function POST(req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const parsed = partBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Add a part name (quantity 1–99)." }, { status: 422 });
  const d = parsed.data;
  if (d.link && !safeHttpUrl(d.link)) return NextResponse.json({ error: "The link must start with http:// or https://" }, { status: 422 });
  const wo = await prisma.workOrder.findUnique({ where: { id }, select: { id: true } });
  if (!wo) return NextResponse.json({ error: "Work order not found" }, { status: 404 });
  if ((await prisma.jobPart.count({ where: { workOrderId: id } })) >= 40) return NextResponse.json({ error: "That's a lot of parts — 40 max per job." }, { status: 409 });
  const part = await prisma.jobPart.create({
    data: { workOrderId: id, name: d.name, partNumber: d.partNumber || null, quantity: d.quantity, notes: d.notes || null, link: safeHttpUrl(d.link) },
  });
  return NextResponse.json(part, { status: 201 });
}
