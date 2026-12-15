import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/require-staff";

type Params = { params: Promise<{ id: string }> };
const body = z.object({ category: z.string().max(100).nullable().optional() }).strict();

// "Mark the rest Good": every item not yet inspected (in one section, or the whole sheet) becomes GOOD.
export async function PATCH(req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Bad request" }, { status: 422 });
  const { count } = await prisma.inspectionItem.updateMany({
    where: { inspectionId: id, condition: "NOT_INSPECTED", ...(parsed.data.category ? { category: parsed.data.category } : {}) },
    data: { condition: "GOOD" },
  });
  return NextResponse.json({ ok: true, updated: count });
}
