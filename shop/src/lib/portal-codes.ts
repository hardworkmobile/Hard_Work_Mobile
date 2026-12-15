import crypto from "crypto";
import { prisma } from "@/lib/db";
import { sendEmail, brandedEmail, appUrl } from "@/lib/email";
import { sendSms } from "@/lib/sms";
import type { VerificationPurpose } from "@/generated/prisma";

// One-time codes for customer sign-in and contact changes. Only an HMAC of the
// code is stored (keyed by AUTH_SECRET), codes live 10 minutes, allow 5 wrong
// guesses, and request volume is capped per address and per IP.

const TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const MAX_PER_TARGET_PER_HOUR = 5;
const MAX_PER_IP_PER_HOUR = 20;

export const normalizeEmail = (s: string) => s.trim().toLowerCase();
export const looksLikeEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());
export const phoneDigits = (s: string) => s.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
export const isUsPhone = (s: string) => phoneDigits(s).length === 10;

export function hashCode(purpose: VerificationPurpose, target: string, code: string) {
  return crypto.createHmac("sha256", process.env.AUTH_SECRET!).update(`${purpose}:${target}:${code}`).digest("hex");
}

export function clientIp(h: Headers) {
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

function newCode() {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
}

export type IssueResult = { ok: true; code: string } | { ok: false; limited: true };

export async function issueCode(opts: {
  purpose: VerificationPurpose;
  target: string;
  customerId?: string | null;
  payload?: string | null;
  ip: string;
}): Promise<IssueResult> {
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const [byTarget, byIp] = await Promise.all([
    prisma.verificationCode.count({ where: { target: opts.target, createdAt: { gt: hourAgo } } }),
    prisma.verificationCode.count({ where: { ip: opts.ip, createdAt: { gt: hourAgo } } }),
  ]);
  if (byTarget >= MAX_PER_TARGET_PER_HOUR || byIp >= MAX_PER_IP_PER_HOUR) return { ok: false, limited: true };

  // Only the newest code for this address and purpose stays valid.
  await prisma.verificationCode.updateMany({
    where: { target: opts.target, purpose: opts.purpose, usedAt: null },
    data: { usedAt: new Date() },
  });

  const code = newCode();
  await prisma.verificationCode.create({
    data: {
      purpose: opts.purpose,
      target: opts.target,
      customerId: opts.customerId ?? null,
      payload: opts.payload ?? null,
      codeHash: hashCode(opts.purpose, opts.target, code),
      ip: opts.ip,
      expiresAt: new Date(Date.now() + TTL_MS),
    },
  });
  return { ok: true, code };
}

export type CheckedCode = { customerId: string | null; payload: string | null };

// Returns the code's details when it matches, otherwise null. A matching code
// is consumed atomically so it can't be used twice.
export async function checkCode(opts: { purpose: VerificationPurpose; target: string; code: string }): Promise<CheckedCode | null> {
  const row = await prisma.verificationCode.findFirst({
    where: { purpose: opts.purpose, target: opts.target, usedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
  });
  if (!row || row.attempts >= MAX_ATTEMPTS) return null;

  const given = Buffer.from(hashCode(opts.purpose, opts.target, opts.code.trim()));
  const real = Buffer.from(row.codeHash);
  const match = given.length === real.length && crypto.timingSafeEqual(given, real);

  if (!match) {
    await prisma.verificationCode.update({ where: { id: row.id }, data: { attempts: { increment: 1 } } });
    return null;
  }
  const claimed = await prisma.verificationCode.updateMany({
    where: { id: row.id, usedAt: null },
    data: { usedAt: new Date() },
  });
  if (claimed.count !== 1) return null;
  return { customerId: row.customerId, payload: row.payload };
}

export function sendCodeByEmail(to: string, code: string, heading = "Your sign-in code") {
  return sendEmail({
    to,
    subject: `${code} is your Hard Work Mobile code`,
    html: brandedEmail(
      heading,
      `<p style="color:#475569;">Enter this code to continue. It expires in 10 minutes.</p>
       <p style="font-size:34px;font-weight:700;letter-spacing:8px;color:#1e2833;margin:20px 0;">${code}</p>
       <p style="color:#94a3b8;font-size:13px;">If you didn't ask for this, you can ignore this email. Nobody can sign in without the code.</p>`
    ),
  });
}

export function sendCodeBySms(to: string, code: string) {
  // The last line is the standard "domain-bound code" format: phones offer the code
  // above the keyboard on this site with one tap.
  const host = (() => { try { return new URL(appUrl()).hostname; } catch { return "hardworkmobile.com"; } })();
  return sendSms({ to, message: `Hard Work Mobile: your code is ${code}. It expires in 10 minutes. Don't share it.\n\n@${host} #${code}` });
}
