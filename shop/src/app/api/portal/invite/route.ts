import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { createCustomerSession } from "@/lib/customer-auth";
import { checkCode, clientIp, issueCode, looksLikeEmail, normalizeEmail, sendCodeByEmail } from "@/lib/portal-codes";
import { consumeInvite, findActiveInvite } from "@/lib/portal-invite";

const token = z.string().min(30).max(100);
const opt = (n: number) => z.string().trim().max(n).optional().nullable();
const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("lookup"), token }),
  z.object({ action: z.literal("sendCode"), token, email: z.string().trim().max(200) }),
  z.object({
    action: z.literal("claim"), token,
    firstName: z.string().trim().min(1).max(60), lastName: z.string().trim().min(1).max(60),
    address: opt(200), city: opt(80), state: opt(30), zip: opt(10),
    email: opt(200), code: opt(10), smsOptIn: z.boolean(),
  }),
]);

const gone = () => NextResponse.json({ ok: false, error: "This link has expired or was already used. Sign in with your email, or ask James for a new link.", gone: true }, { status: 410 });
const fail = (error: string, status = 422) => NextResponse.json({ ok: false, error }, { status });

async function emailTaken(email: string, customerId: string) {
  return !!(await prisma.customer.findFirst({ where: { email: { equals: email, mode: "insensitive" }, NOT: { id: customerId } }, select: { id: true } }));
}

export async function POST(req: NextRequest) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Please check the form.");
  const d = parsed.data;
  const invite = await findActiveInvite(d.token);
  if (!invite) return gone();
  const c = invite.customer;

  if (d.action === "lookup") {
    const [vehicles, jobs, invoices] = await Promise.all([
      prisma.vehicle.findMany({ where: { customerId: c.id }, select: { year: true, make: true, model: true }, orderBy: { createdAt: "asc" } }),
      prisma.workOrder.count({ where: { customerId: c.id, status: { not: "CANCELLED" } } }),
      prisma.invoice.count({ where: { customerId: c.id, status: { notIn: ["DRAFT", "VOID"] } } }),
    ]);
    return NextResponse.json({
      ok: true,
      customer: { firstName: c.firstName, lastName: c.lastName, email: c.email, phone: c.phone, address: c.address, city: c.city, state: c.state, zip: c.zip, smsOptIn: c.smsOptIn },
      vehicles: vehicles.map((v) => `${v.year} ${v.make} ${v.model}`),
      jobs, invoices, expiresAt: invite.expiresAt,
    });
  }

  if (d.action === "sendCode") {
    if (!looksLikeEmail(d.email)) return fail("Enter a valid email address.");
    const email = normalizeEmail(d.email);
    if (await emailTaken(email, c.id)) return fail("That email is already used by another account. Call (484) 593-3875 and we'll sort it out.", 409);
    const issued = await issueCode({ purpose: "EMAIL_CHANGE", target: email, customerId: c.id, payload: `invite:${invite.id}`, ip: clientIp(req.headers) });
    if (!issued.ok) return fail("Too many codes requested. Wait a bit and try again.", 429);
    await sendCodeByEmail(email, issued.code, "Confirm your email");
    return NextResponse.json({ ok: true });
  }

  // claim
  const onFile = c.email ? normalizeEmail(c.email) : null;
  const wanted = d.email ? normalizeEmail(d.email) : null;
  if (wanted && !looksLikeEmail(wanted)) return fail("Enter a valid email address.");
  if (!wanted && !d.smsOptIn) return fail("Add an email, or allow texts, so you can sign in next time.");

  let email = onFile;
  let verified = c.emailVerified;
  if (wanted && wanted !== onFile) {
    // A new email must be proven with a code before it becomes their sign-in.
    if (!d.code) return NextResponse.json({ ok: false, needCode: true, error: "Enter the code we emailed you." }, { status: 422 });
    if (await emailTaken(wanted, c.id)) return fail("That email is already used by another account.", 409);
    const ok = await checkCode({ purpose: "EMAIL_CHANGE", target: wanted, code: d.code });
    if (!ok || ok.customerId !== c.id || ok.payload !== `invite:${invite.id}`) return fail("That code didn't work. Check it or send a new one.", 401);
    email = wanted;
    verified = true;
  } else if (!wanted) {
    email = onFile; // keep what we have; they chose texts for sign-in
  }

  if (!(await consumeInvite(invite.id))) return gone();
  const updated = await prisma.customer.update({
    where: { id: c.id },
    data: {
      firstName: d.firstName, lastName: d.lastName,
      address: d.address || null, city: d.city || null, state: d.state || null, zip: d.zip || null,
      email, emailVerified: verified,
      smsOptIn: d.smsOptIn,
    },
  });
  await createCustomerSession(updated);
  return NextResponse.json({ ok: true, next: "/portal/dashboard" });
}
