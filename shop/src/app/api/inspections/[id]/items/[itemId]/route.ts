import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/require-staff";

type Params = { params: Promise<{ id: string; itemId: string }> };
const body = z.object({
  condition: z.enum(["GOOD", "FAIR", "NEEDS_SERVICE", "NOT_INSPECTED"]).optional(),
  notes: z.string().max(2000).optional(),
});

export async function PATCH(req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, itemId } = await params;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 422 });
  const { condition, notes } = parsed.data;

  const found = await prisma.inspectionItem.findFirst({ where: { id: itemId, inspectionId: id }, select: { id: true } });
  if (!found) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const item = await prisma.inspectionItem.update({
    where: { id: itemId },
    data: {
      ...(condition !== undefined && { condition }),
      ...(notes     !== undefined && { notes     }),
    },
    include: { photos: true },
  });

  return NextResponse.json(item);
}
