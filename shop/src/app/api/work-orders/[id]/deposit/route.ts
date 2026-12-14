import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { requireStaff } from "@/lib/require-staff";
import { createDepositInvoice } from "@/lib/invoicing";

type Params = { params: Promise<{ id: string }> };
const body = z.object({ amount: z.number().min(1).max(100000), note: z.string().trim().max(500).optional().nullable() }).strict();

// Create a draft deposit invoice for this job. It's sent from the invoice page like any other invoice.
export async function POST(req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a deposit between $1 and $100,000" }, { status: 422 });
  const result = await createDepositInvoice(id, parsed.data.amount, parsed.data.note);
  if (!result.ok) return NextResponse.json({ error: result.error, ...result.extra }, { status: result.status });
  return NextResponse.json(result.data, { status: 201 });
}
