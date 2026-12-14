import { prisma } from "@/lib/db";
import Link from "next/link";
import { FileText } from "lucide-react";
import { InvoiceStatus } from "@/generated/prisma";
import { Badge } from "@/components/ui/badge";

import { requireStaffPage } from "@/lib/require-staff-page";
interface Props {
  searchParams: Promise<{ status?: string; page?: string }>;
}

const STATUS_TABS: { label: string; value: InvoiceStatus | "ALL" }[] = [
  { label: "All",     value: "ALL" },
  { label: "Draft",   value: "DRAFT" },
  { label: "Sent",    value: "SENT" },
  { label: "Partial", value: "PARTIAL" },
  { label: "Paid",    value: "PAID" },
  { label: "Overdue", value: "OVERDUE" },
  { label: "Void",    value: "VOID" },
];

const STATUS_VARIANT: Record<InvoiceStatus, "default" | "success" | "warning" | "destructive" | "info"> = {
  DRAFT:   "default",
  SENT:    "info",
  PARTIAL: "warning",
  PAID:    "success",
  OVERDUE: "destructive",
  VOID:    "destructive",
};

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
}

export default async function InvoicesPage({ searchParams }: Props) {
  await requireStaffPage();
  const { status: statusParam = "ALL", page: pageStr = "1" } = await searchParams;
  const page = Math.max(1, Number(pageStr));
  const limit = 25;

  const statusFilter = statusParam !== "ALL" ? (statusParam as InvoiceStatus) : undefined;
  const where = statusFilter ? { status: statusFilter } : {};

  const [invoices, total] = await Promise.all([
    prisma.invoice.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      include: {
        customer: { select: { firstName: true, lastName: true } },
        workOrder: { select: { number: true, vehicle: { select: { year: true, make: true, model: true } } } },
      },
    }),
    prisma.invoice.count({ where }),
  ]);

  const totalPages = Math.ceil(total / limit);

  return (
    <div className="p-4 sm:p-8">
      <div className="mb-4 sm:mb-6 flex items-center justify-between">
        <div className="flex items-center gap-2 sm:gap-3">
          <FileText className="h-5 w-5 sm:h-6 sm:w-6 text-gray-500" />
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900">Invoices</h1>
          <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-sm text-gray-600">{total}</span>
        </div>
      </div>

      {/* Status tabs — scrollable on mobile */}
      <div className="mb-4 -mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto">
        <div className="flex gap-1 border-b border-gray-200 min-w-max">
          {STATUS_TABS.map(({ label, value }) => (
            <Link
              key={value}
              href={`/invoices?status=${value}`}
              className={`px-3 py-2 text-sm font-medium transition-colors border-b-2 -mb-px whitespace-nowrap ${
                statusParam === value
                  ? "border-blue-600 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-800"
              }`}
            >
              {label}
            </Link>
          ))}
        </div>
      </div>

      {invoices.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-200 py-16 text-center">
          <FileText className="mb-3 h-10 w-10 text-gray-300" />
          <p className="text-gray-500">No invoices yet</p>
          <p className="mt-1 text-sm text-gray-400">Invoices are created from completed work orders</p>
        </div>
      ) : (
        <>
          {/* Mobile cards */}
          <div className="space-y-3 sm:hidden">
            {invoices.map((inv) => (
              <Link
                key={inv.id}
                href={`/invoices/${inv.id}`}
                className="block rounded-lg border border-gray-200 p-4 hover:bg-gray-50 active:bg-gray-100"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-mono text-sm text-blue-600">{inv.number}</span>
                  <Badge variant={STATUS_VARIANT[inv.status]}>{inv.status}</Badge>
                </div>
                <p className="font-semibold text-gray-900">
                  {inv.customer.firstName} {inv.customer.lastName}
                </p>
                <p className="text-sm text-gray-600 mt-0.5">
                  {inv.workOrder.vehicle.year} {inv.workOrder.vehicle.make} {inv.workOrder.vehicle.model}
                </p>
                <div className="flex items-center justify-between mt-2">
                  <span className="text-lg font-bold text-gray-900">{fmt(Math.max(0, inv.total - inv.credit))}{inv.kind === "DEPOSIT" && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">Deposit</span>}</span>
                  {inv.dueDate && (
                    <span className="text-xs text-gray-400">
                      Due {new Date(inv.dueDate).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>

          {/* Desktop table */}
          <div className="hidden sm:block overflow-hidden rounded-lg border border-gray-200 shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                <tr>
                  <th className="px-4 py-3">Invoice #</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Vehicle</th>
                  <th className="px-4 py-3">Work Order</th>
                  <th className="px-4 py-3 text-right">Total</th>
                  <th className="px-4 py-3">Due</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 bg-white">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <Link href={`/invoices/${inv.id}`} className="font-mono text-blue-600 hover:underline">
                        {inv.number}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-900">
                      {inv.customer.lastName}, {inv.customer.firstName}
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {inv.workOrder.vehicle.year} {inv.workOrder.vehicle.make} {inv.workOrder.vehicle.model}
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/work-orders/${inv.workOrderId}`} className="font-mono text-gray-500 hover:text-blue-600 hover:underline">
                        {inv.workOrder.number}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-gray-900">{inv.kind === "DEPOSIT" && <span className="mr-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">Deposit</span>}{fmt(Math.max(0, inv.total - inv.credit))}</td>
                    <td className="px-4 py-3 text-gray-500">
                      {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString() : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={STATUS_VARIANT[inv.status]}>{inv.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between text-sm text-gray-500">
              <span>{(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total}</span>
              <div className="flex gap-2">
                {page > 1 && <Link href={`/invoices?status=${statusParam}&page=${page - 1}`} className="rounded-md border border-gray-300 px-3 py-1 hover:bg-gray-50">Prev</Link>}
                {page < totalPages && <Link href={`/invoices?status=${statusParam}&page=${page + 1}`} className="rounded-md border border-gray-300 px-3 py-1 hover:bg-gray-50">Next</Link>}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
