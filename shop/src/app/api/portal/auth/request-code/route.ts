import { NextRequest, NextResponse, after } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  clientIp, issueCode, looksLikeEmail, normalizeEmail, phoneDigits, isUsPhone,
  sendCodeByEmail, sendCodeBySms,
} from "@/lib/portal-codes";

const body = z.object({ identifier: z.string().trim().min(3).max(200) });

// Always answers the same way whether or not an account exists.
const SENT = { ok: true as const };

export async function POST(req: NextRequest) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Enter your email or mobile number." }, { status: 422 });
  const raw = parsed.data.identifier;
  const ip = clientIp(req.headers);

  if (looksLikeEmail(raw)) {
    const email = normalizeEmail(raw);
    const customer = await prisma.customer.findUnique({ where: { email }, select: { id: true } });
    const issued = await issueCode({ purpose: "LOGIN", target: email, customerId: customer?.id, ip });
    if (!issued.ok) return NextResponse.json({ ok: false, error: "Too many requests. Try again in an hour." }, { status: 429 });
    after(() => sendCodeByEmail(email, issued.code));
    return NextResponse.json(SENT);
  }

  if (!isUsPhone(raw)) {
    return NextResponse.json({ ok: false, error: "Enter a valid email or 10-digit mobile number." }, { status: 422 });
  }

  // Text codes only go to numbers that agreed to texts, and only when exactly
  // one customer has that number.
  const digits = phoneDigits(raw);
  const candidates = await prisma.customer.findMany({
    where: { phone: { contains: digits.slice(-4) }, smsOptIn: true },
    select: { id: true, phone: true },
  });
  const matches = candidates.filter((c) => phoneDigits(c.phone) === digits);
  if (matches.length === 1) {
    const issued = await issueCode({ purpose: "LOGIN", target: digits, customerId: matches[0].id, ip });
    if (!issued.ok) return NextResponse.json({ ok: false, error: "Too many requests. Try again in an hour." }, { status: 429 });
    after(() => sendCodeBySms(raw, issued.code));
  }
  return NextResponse.json(SENT);
}
