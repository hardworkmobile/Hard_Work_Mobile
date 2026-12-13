import { prisma } from "@/lib/db";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { encode } from "next-auth/jwt";
import { cookies } from "next/headers";

// Mirrors the staff login flow in src/app/(auth)/login/actions.ts:
// we mint the Auth.js session JWT ourselves so the cookie name/salt stay
// consistent regardless of protocol. Customer sessions carry userType:"customer".
const COOKIE = "authjs.session-token";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export function hashPassword(plain: string) {
  return bcrypt.hash(plain, 10);
}

export function verifyPassword(plain: string, hash: string) {
  return bcrypt.compare(plain, hash);
}

type SessionCustomer = {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
};

export async function createCustomerSession(customer: SessionCustomer) {
  // Lets the shop see who actually uses the portal. Best effort.
  await prisma.customer.update({ where: { id: customer.id }, data: { portalLastLoginAt: new Date() } }).catch(() => {});
  const jwt = await encode({
    token: {
      sub: customer.id,
      name: `${customer.firstName} ${customer.lastName}`.trim(),
      email: customer.email ?? undefined,
      userType: "customer",
    },
    secret: process.env.AUTH_SECRET!,
    salt: COOKIE,
    maxAge: MAX_AGE,
  });

  (await cookies()).set(COOKIE, jwt, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production", // HTTPS-only in prod; false on localhost dev
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

// Password-reset tokens: a random token is emailed to the customer; only its
// SHA-256 hash is stored, valid for one hour.
export function makeResetToken() {
  const raw = crypto.randomBytes(32).toString("hex");
  return {
    raw,
    hash: crypto.createHash("sha256").update(raw).digest("hex"),
    expires: new Date(Date.now() + 60 * 60 * 1000),
  };
}

export function hashResetToken(raw: string) {
  return crypto.createHash("sha256").update(raw).digest("hex");
}
