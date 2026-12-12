import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { decode } from "next-auth/jwt";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { createCustomerSession } from "@/lib/customer-auth";
import { isUsPhone } from "@/lib/portal-codes";

const COOKIE = "portal-signup";
const body = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  phone: z.string().trim().refine(isUsPhone, "Enter a 10-digit US phone number"),
  smsOptIn: z.boolean().default(false),
});

// Finishes account creation after the email was proven with a code.
export async function POST(req: NextRequest) {
  const jar = await cookies();
  const raw = jar.get(COOKIE)?.value;
  const token = raw ? await decode({ token: raw, secret: process.env.AUTH_SECRET!, salt: COOKIE }).catch(() => null) : null;
  const email = typeof token?.email === "string" && token.purpose === "portal-signup" ? token.email : null;
  if (!email) return NextResponse.json({ ok: false, error: "Your sign-in expired. Start again." }, { status: 401 });

  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Add your first and last name and a 10-digit phone number." }, { status: 422 });

  const customer =
    (await prisma.customer.findUnique({ where: { email } })) ??
    (await prisma.customer.create({
      data: { ...parsed.data, email, emailVerified: true },
    }));
  jar.delete(COOKIE);
  await createCustomerSession(customer);
  return NextResponse.json({ ok: true, next: "/portal/dashboard" });
}
