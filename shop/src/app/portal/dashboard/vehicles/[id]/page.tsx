import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { getRecalls } from "@/lib/recalls";
import { fmtDate, money } from "@/components/portal/ui";
import { PrintButton } from "@/components/portal/PrintButton";
import { RecallList } from "@/components/portal/RecallList";
import { ReminderList } from "@/components/portal/ReminderList";

export const metadata = { title: "Vehicle — Hard Work Mobile", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const DONE = ["COMPLETED", "INVOICED", "PAID"] as const;

export default async function PortalVehiclePage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  const u = session?.user as { id?: string; userType?: string } | undefined;
  if (!u?.id || u.userType !== "customer") redirect("/portal/login");
  const { id } = await params;

  const v = await prisma.vehicle.findFirst({
    where: { id, customerId: u.id },
    include: {
      customer: { select: { firstName: true, lastName: true } },
      serviceReminders: { where: { sentAt: null }, orderBy: { dueDate: "asc" } },
      workOrders: {
        where: { status: { in: [...DONE] } },
        orderBy: [{ completedAt: "desc" }, { createdAt: "desc" }],
        select: {
          id: true, number: true, description: true, workPerformed: true, recommendations: true, completedAt: true, createdAt: true,
          mileageIn: true, mileageOut: true,
          lineItems: { orderBy: { createdAt: "asc" }, select: { id: true, type: true, description: true, quantity: true, total: true } },
          invoices: { where: { kind: "FINAL", status: { notIn: ["DRAFT", "VOID"] } }, select: { total: true }, take: 1 },
        },
      },
    },
  });
  if (!v) notFound();
  const recalls = await getRecalls(v.year, v.make, v.model);
  const name = `${v.year} ${v.make} ${v.model}${v.trim ? ` ${v.trim}` : ""}`;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 pb-16 sm:px-6 print:max-w-none print:p-0">
      <Link href="/portal/dashboard?tab=vehicles" className="text-sm text-gray-500 hover:underline print:hidden">← All vehicles</Link>
      <div className="mt-3 flex items-start justify-between gap-3">
        <div>
          <p className="hidden text-xs font-semibold uppercase tracking-wide text-gray-500 print:block">Hard Work Mobile · Service Record</p>
          <h1 className="text-xl font-bold text-gray-900">{name}</h1>
          <p className="mt-1 text-sm text-gray-500">
            {[v.vin && `VIN ${v.vin}`, v.licensePlate && `Plate ${v.licensePlate}`, v.mileage != null && `${v.mileage.toLocaleString("en-US")} mi`].filter(Boolean).join(" · ")}
          </p>
          <p className="hidden text-sm text-gray-500 print:block">Owner: {v.customer.firstName} {v.customer.lastName} · Printed {fmtDate(new Date().toISOString())}</p>
        </div>
        <div className="print:hidden"><PrintButton /></div>
      </div>

      <section className="mt-5 rounded-xl border border-gray-100 bg-white p-4 shadow-sm print:hidden">
        <h2 className="mb-2 text-sm font-semibold text-gray-900">Safety recalls</h2>
        <RecallList recalls={recalls} vin={v.vin} />
      </section>

      <section className="mt-4 rounded-xl border border-gray-100 bg-white p-4 shadow-sm print:hidden">
        <h2 className="mb-1 text-sm font-semibold text-gray-900">Coming up</h2>
        <ReminderList
          vehicleId={v.id}
          initial={v.serviceReminders.map((r) => ({ id: r.id, service: r.service, dueDate: r.dueDate.toISOString(), dueMileage: r.dueMileage, notes: r.notes, dismissed: !!r.dismissedAt }))}
        />
      </section>

      <section className="mt-5 print:mt-6">
        <h2 className="mb-2 text-sm font-semibold text-gray-900">Service history</h2>
        {v.workOrders.length === 0 && <p className="text-sm text-gray-500">No completed work yet.</p>}
        <ol className="space-y-3">
          {v.workOrders.map((w) => {
            const billed = w.invoices[0];
            const miles = w.mileageOut ?? w.mileageIn;
            return (
              <li key={w.id} className="break-inside-avoid rounded-xl border border-gray-100 bg-white p-4 shadow-sm print:rounded-none print:border-0 print:border-b print:shadow-none">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold text-gray-900">{w.description}</p>
                    <p className="text-xs text-gray-500">{fmtDate((w.completedAt ?? w.createdAt).toISOString())}{miles != null ? ` · ${miles.toLocaleString("en-US")} mi` : ""} · {w.number}</p>
                  </div>
                  {billed && <span className="shrink-0 text-sm font-semibold">{money(billed.total)}</span>}
                </div>
                {w.workPerformed && <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700">{w.workPerformed}</p>}
                {billed && w.lineItems.length > 0 && (
                  <ul className="mt-2 text-xs text-gray-500">
                    {w.lineItems.map((l) => <li key={l.id}>{l.type !== "LABOR" && l.quantity > 1 ? `${l.quantity}× ` : ""}{l.description}</li>)}
                  </ul>
                )}
                {w.recommendations && <p className="mt-2 text-xs text-gray-500"><span className="font-semibold">Recommended:</span> {w.recommendations}</p>}
                <span className="mt-2 flex gap-4 print:hidden">
                  <Link href={`/portal/dashboard/jobs/${w.id}`} className="text-xs font-medium text-[#1e2833] underline">Full details</Link>
                  <Link href={`/portal/dashboard?tab=book&vehicle=${v.id}&again=${w.id}`} className="text-xs font-medium text-[#1e2833] underline">Book again</Link>
                </span>
              </li>
            );
          })}
        </ol>
      </section>
      <p className="mt-6 hidden text-xs text-gray-400 print:block">Hard Work Mobile · Mobile Mechanic · Chester County, PA · (484) 593-3875 · hardworkmobile.com</p>
    </div>
  );
}
