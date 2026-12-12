import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/require-staff";
import { safeHttpUrl } from "@/lib/job-extras";

type Params = { params: Promise<{ id: string; partId: string }> };

const patch = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  partNumber: z.string().trim().max(60).nullable().optional(),
  quantity: z.number().int().min(1).max(99).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  link: z.string().trim().max(500).nullable().optional(),
  haveIt: z.boolean().optional(),
}).strict();

export async function PATCH(req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id, partId } = await params;
  const parsed = patch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the part details." }, { status: 422 });
  const d = parsed.data;
  if (d.link && !safeHttpUrl(d.link)) return NextResponse.json({ error: "The link must start with http:// or https://" }, { status: 422 });
  const part = await prisma.jobPart.findFirst({ where: { id: partId, workOrderId: id }, select: { id: true } });
  if (!part) return NextResponse.json({ error: "Part not found" }, { status: 404 });
  const updated = await prisma.jobPart.update({
    where: { id: partId },
    data: {
      ...d,
      ...(d.link !== undefined ? { link: safeHttpUrl(d.link) } : {}),
      ...(d.partNumber !== undefined ? { partNumber: d.partNumber || null } : {}),
      ...(d.notes !== undefined ? { notes: d.notes || null } : {}),
      ...(d.haveIt !== undefined ? { haveItAt: d.haveIt ? new Date() : null } : {}),
    },
  });
  return NextResponse.json(updated);
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id, partId } = await params;
  const { count } = await prisma.jobPart.deleteMany({ where: { id: partId, workOrderId: id } });
  if (!count) return NextResponse.json({ error: "Part not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
