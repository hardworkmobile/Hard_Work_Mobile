import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { encode } from "next-auth/jwt";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { checkCode, looksLikeEmail, normalizeEmail, phoneDigits } from "@/lib/portal-codes";
import { createCustomerSession } from "@/lib/customer-auth";

const SIGNUP_COOKIE = "portal-signup";
const body = z.object({ identifier: z.string().trim().min(3).max(200), code: z.string().trim().regex(/^\d{6}$/) });
const BAD = NextResponse.json({ ok: false, error: "That code didn't work. Check it or ask for a new one." }, { status: 401 });

export async function POST(req: NextRequest) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return BAD;
  const isEmail = looksLikeEmail(parsed.data.identifier);
  const target = isEmail ? normalizeEmail(parsed.data.identifier) : phoneDigits(parsed.data.identifier);

  const checked = await checkCode({ purpose: "LOGIN", target, code: parsed.data.code });
  if (!checked) return BAD;

  if (checked.customerId) {
    const customer = await prisma.customer.findUnique({ where: { id: checked.customerId } });
    if (!customer) return BAD;
    // Proving control of the email on file also verifies it.
    if (isEmail && !customer.emailVerified) {
      await prisma.customer.update({ where: { id: customer.id }, data: { emailVerified: true } });
    }
    await createCustomerSession(customer);
    return NextResponse.json({ ok: true, next: "/portal/dashboard" });
  }

  // A verified email with no customer yet: let them finish a short profile.
  if (!isEmail) return BAD;
  const existing = await prisma.customer.findUnique({ where: { email: target } });
  if (existing) {
    await createCustomerSession(existing);
    return NextResponse.json({ ok: true, next: "/portal/dashboard" });
  }
  const jwt = await encode({
    token: { email: target, purpose: "portal-signup" },
    secret: process.env.AUTH_SECRET!,
    salt: SIGNUP_COOKIE,
    maxAge: 30 * 60,
  });
  (await cookies()).set(SIGNUP_COOKIE, jwt, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 30 * 60,
  });
  return NextResponse.json({ ok: true, next: "/portal/welcome" });
}
