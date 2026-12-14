import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { PaymentMethod } from "@/generated/prisma";
import { requireStaff } from "@/lib/require-staff";
import { settleAfterPayment } from "@/lib/invoicing";

const schema = z.object({
  amount: z.number().positive("Amount must be positive"),
  method: z.nativeEnum(PaymentMethod),
  note: z.string().optional(),
});

type Params = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id: invoiceId } = await params;
  const body = await req.json();
  const result = schema.safeParse(body);

  if (!result.success) {
    return NextResponse.json({ error: "Validation failed", issues: result.error.flatten() }, { status: 422 });
  }

  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: { payments: true },
  });

  if (!invoice) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
  if (invoice.status === "VOID") return NextResponse.json({ error: "Invoice is voided" }, { status: 422 });

  const payment = await prisma.payment.create({
    data: {
      invoiceId,
      amount: result.data.amount,
      method: result.data.method,
      note: result.data.note,
      status: "COMPLETED",
    },
  });

  // Paid in full against the amount due? Only a FINAL invoice closes the job.
  await settleAfterPayment(prisma, invoice);

  return NextResponse.json(payment, { status: 201 });
}
