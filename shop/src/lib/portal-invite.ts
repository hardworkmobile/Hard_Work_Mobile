import crypto from "crypto";
import { prisma } from "@/lib/db";
import { appUrl } from "@/lib/email";

export const INVITE_DAYS = 14;

const hashToken = (t: string) => crypto.createHash("sha256").update(t).digest("hex");

/**
 * New one-time invite for a customer. Any earlier unused invite is cancelled.
 * The secret goes after "#", so it's never sent to the server in page requests,
 * never written to logs, and link previews can't use it up.
 */
export async function createInvite(customerId: string) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + INVITE_DAYS * 86400000);
  await prisma.$transaction([
    prisma.portalInvite.updateMany({ where: { customerId, usedAt: null, revokedAt: null }, data: { revokedAt: new Date() } }),
    prisma.portalInvite.create({ data: { customerId, tokenHash: hashToken(token), expiresAt } }),
  ]);
  return { url: `${appUrl()}/portal/invite#${token}`, expiresAt };
}

/** The invite behind a token, only if it's still usable. */
export async function findActiveInvite(token: unknown) {
  if (typeof token !== "string" || token.length < 30 || token.length > 100) return null;
  return prisma.portalInvite.findFirst({
    where: { tokenHash: hashToken(token), usedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
    include: { customer: true },
  });
}

/** Mark an invite used. False if someone else got there first. */
export async function consumeInvite(id: string) {
  const { count } = await prisma.portalInvite.updateMany({
    where: { id, usedAt: null, revokedAt: null, expiresAt: { gt: new Date() } },
    data: { usedAt: new Date() },
  });
  return count === 1;
}

/** Text James can paste into a message from his Quo line. */
export function inviteMessage(firstName: string, url: string) {
  return `Hi ${firstName}, it's James from Hard Work Mobile. You now have an online account where you can see your vehicle's service history, inspection reports and invoices, approve estimates, and book your next visit. Set it up here (link works once, for ${INVITE_DAYS} days): ${url}`;
}
