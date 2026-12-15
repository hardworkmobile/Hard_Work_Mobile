import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { PortalDashboard } from "@/components/portal/PortalDashboard";

export const metadata = { title: "My Account — Hard Work Mobile" };
export const dynamic = "force-dynamic";

const WO_STATUS: Record<string, string> = {
  PENDING: "Pending", SCHEDULED: "Scheduled", IN_PROGRESS: "In Progress",
  COMPLETED: "Complete", INVOICED: "Complete", PAID: "Complete", CANCELLED: "Cancelled",
};
const BR_STATUS: Record<string, string> = {
  NEW: "Submitted", CONTACTED: "Contacted", SCHEDULED: "Scheduled", COMPLETED: "Completed",
  CONVERTED: "Confirmed", DECLINED: "Declined", CANCELLED: "Cancelled",
};
const TABS = ["jobs", "book", "requests", "invoices", "vehicles", "account", "reviews"];

export default async function PortalDashboardPage({ searchParams }: { searchParams: Promise<{ tab?: string; vehicle?: string; reminder?: string; again?: string }> }) {
  const session = await auth();
  const u = session?.user as { id?: string; userType?: string } | undefined;
  if (!u?.id || u.userType !== "customer") redirect("/portal/login");
  const { tab, vehicle: prefillVehicle, reminder: prefillReminder, again } = await searchParams;

  const customer = await prisma.customer.findUnique({
    where: { id: u.id },
    select: {
      firstName: true, lastName: true, email: true, phone: true, address: true, city: true, state: true, zip: true, smsOptIn: true,
      vehicles: {
        orderBy: { createdAt: "desc" },
        include: { serviceReminders: { where: { sentAt: null, dismissedAt: null }, orderBy: { dueDate: "asc" }, take: 1 } },
      },
      workOrders: {
        orderBy: { createdAt: "desc" },
        include: {
          vehicle: true,
          parts: { select: { haveIt: true } },
          messages: { where: { fromCustomer: false, readAt: null }, select: { id: true } },
        },
      },
      invoices: { orderBy: { createdAt: "desc" }, include: { workOrder: { select: { description: true } } } },
      bookingRequests: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!customer) redirect("/portal/login");

  const visibleJobs = customer.workOrders.filter((w) => w.status !== "CANCELLED");
  const jobs = visibleJobs.map((w) => ({
    id: w.id,
    number: w.number,
    service: w.description,
    vehicle: `${w.vehicle.year} ${w.vehicle.make} ${w.vehicle.model}`,
    status: WO_STATUS[w.status] ?? w.status,
    scheduledAt: w.scheduledAt?.toISOString() ?? null,
    completedAt: w.completedAt?.toISOString() ?? null,
    createdAt: w.createdAt.toISOString(),
    enRoute: !!w.enRouteAt && !w.completedAt && w.status !== "COMPLETED" && w.status !== "INVOICED" && w.status !== "PAID",
    estimatePending: !!w.estimateSentAt && !w.estimateApprovedAt && !w.estimateDeclinedAt,
    partsNeeded: ["COMPLETED", "INVOICED", "PAID"].includes(w.status) ? 0 : w.parts.filter((p) => !p.haveIt).length,
    unread: w.messages.length,
  }));

  const vehicles = customer.vehicles.map((v) => ({
    id: v.id, year: v.year, make: v.make, model: v.model, trim: v.trim, vin: v.vin,
    licensePlate: v.licensePlate, color: v.color, mileage: v.mileage,
    history: visibleJobs
      .filter((w) => w.vehicleId === v.id && ["COMPLETED", "INVOICED", "PAID"].includes(w.status))
      .slice(0, 5)
      .map((w) => ({ id: w.id, number: w.number, service: w.description, completedAt: w.completedAt?.toISOString() ?? null })),
    nextService: v.serviceReminders[0] ? { service: v.serviceReminders[0].service, dueDate: v.serviceReminders[0].dueDate.toISOString() } : null,
  }));

  // A reminder's "Book" link pre-fills the booking form (only with this customer's own data).
  const reminder = prefillReminder
    ? await prisma.serviceReminder.findFirst({ where: { id: prefillReminder, customerId: u.id }, select: { service: true, vehicleId: true } })
    : null;
  // "Book again" pre-fills from one of this customer's own past jobs.
  const pastJob = again ? customer.workOrders.find((w) => w.id === again) : undefined;
  const bookPrefill = {
    vehicleId: reminder?.vehicleId ?? pastJob?.vehicleId ?? (vehicles.some((v) => v.id === prefillVehicle) ? prefillVehicle! : undefined),
    details: reminder ? `Scheduled maintenance: ${reminder.service}` : pastJob ? `Same as last time (${pastJob.number}): ${pastJob.description}` : undefined,
  };

  const invoices = customer.invoices
    .filter((i) => i.status !== "DRAFT" && i.status !== "VOID")
    .map((i) => ({
      id: i.id, number: i.number, service: `${i.kind === "DEPOSIT" ? "Deposit · " : ""}${i.workOrder?.description ?? ""}`, total: Math.max(0, i.total - i.credit), status: i.status,
      squareInvoiceUrl: i.squareInvoiceUrl, paidAt: i.paidAt?.toISOString() ?? null, sentAt: i.sentAt?.toISOString() ?? null,
    }));

  const requests = customer.bookingRequests.map((b) => ({
    id: b.id,
    service: b.service === "Other" ? `Other — ${b.serviceOther ?? ""}` : b.service,
    vehicle: `${b.vehicleYear} ${b.vehicleMake} ${b.vehicleModel}`,
    status: BR_STATUS[b.status] ?? b.status,
    open: b.status === "NEW" || b.status === "CONTACTED",
    slot: b.preferredTimeSlot,
    preferredDate: b.preferredDate.toISOString(),
    createdAt: b.createdAt.toISOString(),
  }));

  const profile = {
    firstName: customer.firstName, lastName: customer.lastName, email: customer.email, phone: customer.phone,
    address: customer.address, city: customer.city, state: customer.state, zip: customer.zip, smsOptIn: customer.smsOptIn,
  };

  return (
    <PortalDashboard
      initialTab={tab && TABS.includes(tab) ? tab : "jobs"}
      bookPrefill={bookPrefill}
      profile={profile}
      jobs={jobs}
      vehicles={vehicles}
      invoices={invoices}
      requests={requests}
    />
  );
}
