import { auth } from "@/auth";
import { prisma } from "@/lib/db";

// The signed-in customer's id, or null. Customer sessions and staff sessions share
// one cookie, so every portal route must go through this rather than auth() alone.
export async function currentCustomerId(): Promise<string | null> {
  const u = (await auth())?.user as { id?: string; userType?: string } | undefined;
  if (!u?.id || u.userType !== "customer") return null;
  const exists = await prisma.customer.findUnique({ where: { id: u.id }, select: { id: true } });
  return exists ? exists.id : null;
}
