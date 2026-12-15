import { prisma } from "@/lib/db";

/** Line items freeze once a final invoice exists (void it to edit). Returns an error message, or null. */
export async function lineItemsLocked(workOrderId: string): Promise<string | null> {
  const wo = await prisma.workOrder.findUnique({
    where: { id: workOrderId },
    select: { status: true, invoices: { where: { kind: "FINAL", status: { not: "VOID" } }, select: { number: true }, take: 1 } },
  });
  if (!wo) return "Work order not found";
  if (wo.status === "CANCELLED") return "This job is cancelled.";
  if (wo.invoices[0]) return `Invoice ${wo.invoices[0].number} is already made from these items. Void it to make changes.`;
  return null;
}
