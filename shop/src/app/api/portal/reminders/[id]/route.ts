import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { currentCustomerId } from "@/lib/portal-session";

type Params = { params: Promise<{ id: string }> };
const body = z.object({ dismissed: z.boolean() }).strict();

// Customer dismisses (or restores) a maintenance reminder.
export async function PATCH(req: NextRequest, { params }: Params) {
  const customerId = await currentCustomerId();
  if (!customerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Bad request." }, { status: 422 });
  const { count } = await prisma.serviceReminder.updateMany({
    where: { id, customerId },
    data: { dismissedAt: parsed.data.dismissed ? new Date() : null },
  });
  if (!count) return NextResponse.json({ ok: false, error: "Reminder not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
