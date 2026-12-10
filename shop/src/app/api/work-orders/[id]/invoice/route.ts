import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { requireStaff } from "@/lib/require-staff";
import { createDraftInvoice } from "@/lib/invoicing";

type Params = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const result = await createDraftInvoice(id);
  if (!result.ok) {
    return NextResponse.json({ error: result.error, ...result.extra }, { status: result.status });
  }
  return NextResponse.json(result.data, { status: 201 });
}
