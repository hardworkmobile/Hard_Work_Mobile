"use server";

import { prisma } from "@/lib/db";
import bcrypt from "bcryptjs";
import { encode } from "next-auth/jwt";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

// Must match useSecureCookies: false in auth.config.ts
const COOKIE = "authjs.session-token";

export async function loginAction(_: unknown, formData: FormData) {
  const email    = String(formData.get("email")    ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!email || !password) return "Email and password are required.";

  try {
    // Lock out password guessing: 5 misses per email or 20 per network in 15 minutes.
    const h = await headers();
    const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
    const target = email.toLowerCase();
    const since = new Date(Date.now() - 15 * 60 * 1000);
    const [byEmail, byIp] = await Promise.all([
      prisma.loginAttempt.count({ where: { target, createdAt: { gt: since } } }),
      ip ? prisma.loginAttempt.count({ where: { ip, createdAt: { gt: since } } }) : 0,
    ]);
    if (byEmail >= 5 || byIp >= 20) return "Too many failed attempts. Wait 15 minutes and try again.";
    const failed = async () => {
      await prisma.loginAttempt.create({ data: { target, ip } });
      return "Invalid email or password.";
    };

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.active) return failed();

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) return failed();

    // Create a JWT in the exact format Auth.js middleware expects.
    // salt must match the cookie name so the middleware can decode it.
    const jwt = await encode({
      token: {
        sub:      user.id,
        name:     user.name,
        email:    user.email,
        role:     user.role,
        userType: "staff",
      },
      secret: process.env.AUTH_SECRET!,
      salt:   COOKIE,
      maxAge: 60 * 60 * 24 * 30,
    });

    (await cookies()).set(COOKIE, jwt, {
      httpOnly: true,
      secure:   process.env.NODE_ENV === "production", // HTTPS-only in prod; false on localhost dev
      sameSite: "lax",
      path:     "/",
      maxAge:   60 * 60 * 24 * 30,
    });
  } catch (err) {
    console.error("Login error:", err);
    return "An error occurred. Please try again.";
  }

  // redirect() throws a special Next.js error — must be outside try/catch
  redirect("/dashboard");
}
