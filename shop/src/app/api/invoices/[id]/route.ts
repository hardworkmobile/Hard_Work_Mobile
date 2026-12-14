import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/require-staff";

const updateSchema = z.object({
  taxRate: z.number().min(0).max(1).optional(),
  dueDate: z.string().datetime().optional().nullable(),
  notes: z.string().optional().nullable(),
});

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: {
      customer: true,
      workOrder: {
        include: {
          vehicle: true,
          lineItems: { orderBy: [{ type: "asc" }, { createdAt: "asc" }] },
        },
      },
      payments: { orderBy: { processedAt: "desc" } },
    },
  });

  if (!invoice) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });

  return NextResponse.json(invoice);
}

export async function PUT(req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const body = await req.json();
  const result = updateSchema.safeParse(body);

  if (!result.success) {
    return NextResponse.json({ error: "Validation failed", issues: result.error.flatten() }, { status: 422 });
  }

  const existing = await prisma.invoice.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (existing.kind === "DEPOSIT" && result.data.taxRate !== undefined && result.data.taxRate !== 0) {
    return NextResponse.json({ error: "Deposits carry no tax; it's charged on the final invoice." }, { status: 422 });
  }
  // A sent payment link is for a fixed amount, so totals can't change once sent.
  if (result.data.taxRate !== undefined && result.data.taxRate !== existing.taxRate && existing.status !== "DRAFT") {
    return NextResponse.json({ error: "This invoice was already sent. Void it and make a new one to change tax." }, { status: 409 });
  }

  // Recalculate totals if tax rate changed
  const taxRate = result.data.taxRate ?? existing.taxRate;
  const taxAmount = Math.round(existing.subtotal * taxRate * 100) / 100;
  const total = Math.round((existing.subtotal + taxAmount) * 100) / 100;

  const invoice = await prisma.invoice.update({
    where: { id },
    data: { ...result.data, taxRate, taxAmount, total },
  });

  return NextResponse.json(invoice);
}
