import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { LineItemType } from "@/generated/prisma";
import { requireStaff } from "@/lib/require-staff";
import { lineItemsLocked } from "@/lib/line-item-lock";

const schema = z.object({
  type: z.nativeEnum(LineItemType).optional(),
  description: z.string().min(1).optional(),
  partNumber: z.string().optional().nullable(),
  quantity: z.number().positive().optional(),
  unitPrice: z.number().nonnegative().optional(),
});

type Params = { params: Promise<{ id: string; lineItemId: string }> };

export async function PUT(req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, lineItemId } = await params;
  const body = await req.json().catch(() => null);
  const result = schema.safeParse(body);

  if (!result.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: result.error.flatten() },
      { status: 422 }
    );
  }

  const existing = await prisma.lineItem.findFirst({ where: { id: lineItemId, workOrderId: id } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const locked = await lineItemsLocked(id);
  if (locked) return NextResponse.json({ error: locked }, { status: 409 });

  const quantity = result.data.quantity ?? existing.quantity;
  const unitPrice = result.data.unitPrice ?? existing.unitPrice;
  const total = Math.round(quantity * unitPrice * 100) / 100;

  const lineItem = await prisma.lineItem.update({
    where: { id: lineItemId },
    data: { ...result.data, quantity, unitPrice, total },
  });

  return NextResponse.json(lineItem);
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id, lineItemId } = await params;
  const locked = await lineItemsLocked(id);
  if (locked) return NextResponse.json({ error: locked }, { status: 409 });
  const { count } = await prisma.lineItem.deleteMany({ where: { id: lineItemId, workOrderId: id } });
  if (!count) return NextResponse.json({ error: "Not found" }, { status: 404 });

  return new NextResponse(null, { status: 204 });
}
