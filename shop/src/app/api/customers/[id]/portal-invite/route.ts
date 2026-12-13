import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/require-staff";
import { createInvite, inviteMessage } from "@/lib/portal-invite";

type Params = { params: Promise<{ id: string }> };

// Create a fresh invite link (cancels any earlier unused one). The link is shown once.
export async function POST(_req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const c = await prisma.customer.findUnique({ where: { id }, select: { firstName: true } });
  if (!c) return NextResponse.json({ error: "Customer not found" }, { status: 404 });
  const { url, expiresAt } = await createInvite(id);
  return NextResponse.json({ url, expiresAt, message: inviteMessage(c.firstName, url) }, { status: 201 });
}

// Cancel any unused invite.
export async function DELETE(_req: NextRequest, { params }: Params) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const { count } = await prisma.portalInvite.updateMany({ where: { customerId: id, usedAt: null, revokedAt: null }, data: { revokedAt: new Date() } });
  return NextResponse.json({ ok: true, cancelled: count });
}
