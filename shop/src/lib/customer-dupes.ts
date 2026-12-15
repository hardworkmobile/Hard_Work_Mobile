import { prisma } from "@/lib/db";

/** A customer with the same phone number, however it was typed ("(610) 555-0001" = "6105550001"). */
export async function findByPhone(phone: string, exceptId?: string) {
  const digits = phone.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  if (digits.length < 7) return null;
  const rows = await prisma.$queryRaw<{ id: string; firstName: string; lastName: string }[]>`
    SELECT id, "firstName", "lastName" FROM "Customer"
    WHERE right(regexp_replace(phone, '\\D', '', 'g'), 10) = right(${digits}, 10)
    LIMIT 2`;
  return rows.find((r) => r.id !== exceptId) ?? null;
}
