import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { Badge, fmtDate, money } from "@/components/portal/ui";
import { PrintButton } from "@/components/portal/PrintButton";

export const metadata = { title: "Invoice — Hard Work Mobile", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const TYPE: Record<string, string> = { LABOR: "Labor", PART: "Part", FLUID: "Fluid", SUBLET: "Sublet", FEE: "Fee" };
const METHOD: Record<string, string> = { CASH: "Cash", CHECK: "Check", CARD: "Card", SQUARE: "Card (Square)", VENMO: "Venmo", ZELLE: "Zelle", OTHER: "Other" };

export default async function PortalInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  const u = session?.user as { id?: string; userType?: string } | undefined;
  if (!u?.id || u.userType !== "customer") redirect("/portal/login");
  const { id } = await params;

  const inv = await prisma.invoice.findFirst({
    where: { id, customerId: u.id, status: { notIn: ["DRAFT", "VOID"] } },
    select: {
      id: true, number: true, status: true, subtotal: true, taxRate: true, taxAmount: true, total: true, kind: true, credit: true,
      dueDate: true, sentAt: true, paidAt: true, squareInvoiceUrl: true, notes: true,
      payments: { where: { status: "COMPLETED" }, orderBy: { processedAt: "asc" }, select: { id: true, amount: true, method: true, processedAt: true } },
      workOrder: {
        select: {
          id: true, number: true, description: true,
          vehicle: { select: { year: true, make: true, model: true } },
          lineItems: { orderBy: { createdAt: "asc" }, select: { id: true, type: true, description: true, quantity: true, unitPrice: true, total: true } },
        },
      },
    },
  });
  if (!inv) notFound();

  const paid = inv.status === "PAID";
  const label = paid ? "Paid" : inv.status === "OVERDUE" ? "Overdue" : "Unpaid";
  const paidSoFar = inv.payments.reduce((s, p) => s + p.amount, 0);
  const isDeposit = inv.kind === "DEPOSIT";
  const due = Math.max(0, inv.total - inv.credit);

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 pb-16 sm:px-6">
      <Link href="/portal/dashboard?tab=invoices" className="text-sm text-gray-500 hover:underline print:hidden">← All invoices</Link>
      <div className="mt-3 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">{isDeposit ? "Deposit" : "Invoice"} {inv.number}</h1>
          <p className="mt-1 text-sm text-gray-500">{inv.workOrder.description} · {inv.workOrder.vehicle.year} {inv.workOrder.vehicle.make} {inv.workOrder.vehicle.model}</p>
          <p className="mt-0.5 text-xs text-gray-400">Sent {fmtDate(inv.sentAt)}{inv.dueDate && !paid ? ` · Due ${fmtDate(inv.dueDate)}` : ""}{paid ? ` · Paid ${fmtDate(inv.paidAt)}` : ""}</p>
        </div>
        <Badge status={label} />
      </div>

      <section className="mt-5 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
        {isDeposit ? (
          <p className="text-sm text-gray-700">Deposit toward your job. It&apos;s credited in full on your final invoice.</p>
        ) : (
        <ul className="divide-y divide-gray-50 text-sm">
          {inv.workOrder.lineItems.map((l) => (
            <li key={l.id} className="flex justify-between gap-3 py-2">
              <span className="min-w-0 text-gray-800">{l.description}<span className="ml-1 text-xs text-gray-400">{TYPE[l.type]} · {l.quantity} × {money(l.unitPrice)}</span></span>
              <span className="shrink-0 font-medium">{money(l.total)}</span>
            </li>
          ))}
        </ul>
        )}
        <dl className="mt-3 space-y-1 border-t border-gray-100 pt-3 text-sm">
          {!isDeposit && <div className="flex justify-between"><dt className="text-gray-500">Subtotal</dt><dd>{money(inv.subtotal)}</dd></div>}
          {!isDeposit && <div className="flex justify-between"><dt className="text-gray-500">Tax ({(inv.taxRate * 100).toFixed(0)}%)</dt><dd>{money(inv.taxAmount)}</dd></div>}
          <div className="flex justify-between text-base font-bold"><dt>{isDeposit ? "Deposit" : "Total"}</dt><dd>{money(inv.total)}</dd></div>
          {inv.credit > 0 && <div className="flex justify-between"><dt className="text-gray-500">Deposits paid</dt><dd>−{money(inv.credit)}</dd></div>}
          {inv.credit > 0 && <div className="flex justify-between text-base font-bold"><dt>Amount due</dt><dd>{money(due)}</dd></div>}
          {paidSoFar > 0 && !paid && <div className="flex justify-between"><dt className="text-gray-500">Paid so far</dt><dd>{money(paidSoFar)}</dd></div>}
        </dl>
        {inv.notes && <p className="mt-3 whitespace-pre-wrap border-t border-gray-100 pt-3 text-xs text-gray-500">{inv.notes}</p>}
      </section>

      {inv.payments.length > 0 && (
        <section className="mt-4 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Payments</h2>
          <ul className="space-y-1 text-sm">
            {inv.payments.map((p) => (
              <li key={p.id} className="flex justify-between"><span>{fmtDate(p.processedAt)} · {METHOD[p.method] ?? p.method}</span><span className="font-medium">{money(p.amount)}</span></li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3 print:hidden">
        {!paid && inv.squareInvoiceUrl && (
          <a href={inv.squareInvoiceUrl} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-[#d4af37] px-5 py-2.5 text-sm font-bold text-[#1e2833] hover:bg-[#c9a42e]">Pay Now →</a>
        )}
        <PrintButton />
        <Link href={`/portal/dashboard/jobs/${inv.workOrder.id}`} className="text-sm font-medium text-[#1e2833] hover:underline">View job {inv.workOrder.number}</Link>
      </div>
    </div>
  );
}
