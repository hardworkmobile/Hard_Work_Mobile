import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { LineItemType } from "@/generated/prisma";
import { requireStaff } from "@/lib/require-staff";
import { lineItemsLocked } from "@/lib/line-item-lock";

const schema = z.object({
  type: z.nativeEnum(LineItemType),
  description: z.string().min(1, "Description required"),
  partNumber: z.string().optional().nullable(),
  quantity: z.number().positive(),
  unitPrice: z.number().nonnegative(),
});

type Params = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: workOrderId } = await params;
  const body = await req.json().catch(() => null);
  const result = schema.safeParse(body);

  if (!result.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: result.error.flatten() },
      { status: 422 }
    );
  }

  const locked = await lineItemsLocked(workOrderId);
  if (locked) return NextResponse.json({ error: locked }, { status: locked === "Work order not found" ? 404 : 409 });

  const { quantity, unitPrice, ...rest } = result.data;
  const total = Math.round(quantity * unitPrice * 100) / 100;

  const lineItem = await prisma.lineItem.create({
    data: { workOrderId, quantity, unitPrice, total, ...rest },
  });

  return NextResponse.json(lineItem, { status: 201 });
}
