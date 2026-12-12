import { NextRequest, NextResponse, after } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { currentCustomerId } from "@/lib/portal-session";
import {
  checkCode, clientIp, issueCode, looksLikeEmail, normalizeEmail, phoneDigits, isUsPhone,
  sendCodeByEmail, sendCodeBySms,
} from "@/lib/portal-codes";

const request = z.object({ field: z.enum(["email", "phone"]), value: z.string().trim().min(3).max(200) });
const confirm = request.extend({ code: z.string().trim().regex(/^\d{6}$/) });

function normalized(field: "email" | "phone", value: string) {
  if (field === "email") return looksLikeEmail(value) ? normalizeEmail(value) : null;
  return isUsPhone(value) ? phoneDigits(value) : null;
}

// Step 1: send a code to the NEW email or phone.
export async function POST(req: NextRequest) {
  const customerId = await currentCustomerId();
  if (!customerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = request.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Enter a valid email or 10-digit phone number." }, { status: 422 });
  const { field, value } = parsed.data;
  const target = normalized(field, value);
  if (!target) return NextResponse.json({ ok: false, error: field === "email" ? "Enter a valid email address." : "Enter a 10-digit US phone number." }, { status: 422 });

  if (field === "email") {
    const taken = await prisma.customer.findFirst({ where: { email: target, NOT: { id: customerId } }, select: { id: true } });
    if (taken) return NextResponse.json({ ok: false, error: "That email can't be used. Call us and we'll sort it out." }, { status: 409 });
  }

  const issued = await issueCode({
    purpose: field === "email" ? "EMAIL_CHANGE" : "PHONE_CHANGE",
    target, customerId, payload: target, ip: clientIp(req.headers),
  });
  if (!issued.ok) return NextResponse.json({ ok: false, error: "Too many requests. Try again in an hour." }, { status: 429 });
  after(() => (field === "email" ? sendCodeByEmail(target, issued.code, "Confirm your new email") : sendCodeBySms(value, issued.code)));
  return NextResponse.json({ ok: true });
}

// Step 2: the code proves they control the new value, then it is saved.
export async function PUT(req: NextRequest) {
  const customerId = await currentCustomerId();
  if (!customerId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = confirm.safeParse(await req.json().catch(() => null));
  const bad = NextResponse.json({ ok: false, error: "That code didn't work. Check it or ask for a new one." }, { status: 401 });
  if (!parsed.success) return bad;
  const { field, value, code } = parsed.data;
  const target = normalized(field, value);
  if (!target) return bad;

  const checked = await checkCode({ purpose: field === "email" ? "EMAIL_CHANGE" : "PHONE_CHANGE", target, code });
  if (!checked || checked.customerId !== customerId || checked.payload !== target) return bad;

  try {
    const data = field === "email" ? { email: target, emailVerified: true } : { phone: target };
    const profile = await prisma.customer.update({
      where: { id: customerId }, data,
      select: { email: true, phone: true },
    });
    return NextResponse.json({ ok: true, profile });
  } catch {
    return NextResponse.json({ ok: false, error: "That value can't be used. Call us and we'll sort it out." }, { status: 409 });
  }
}
