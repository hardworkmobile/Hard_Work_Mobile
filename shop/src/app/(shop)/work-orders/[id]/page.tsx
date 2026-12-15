import { prisma } from "@/lib/db";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, Phone, Car, MapPin, Clock, Pencil, User, ClipboardCheck, CalendarCheck } from "lucide-react";
import { StatusBadge } from "@/components/work-orders/StatusBadge";
import { StatusChanger } from "@/components/work-orders/StatusChanger";
import { LineItemsEditor } from "@/components/work-orders/LineItemsEditor";
import { WorkOrderNotes } from "./WorkOrderNotes";
import { StartInspectionButton } from "@/components/inspections/StartInspectionButton";
import { EnRouteTracker } from "@/components/work-orders/EnRouteTracker";
import { PhotoMessenger } from "@/components/work-orders/PhotoMessenger";
import { EstimatePanel } from "@/components/work-orders/EstimatePanel";
import { PartsPanel } from "@/components/work-orders/PartsPanel";
import { MessagesPanel } from "@/components/work-orders/MessagesPanel";
import { RemindersPanel } from "@/components/work-orders/RemindersPanel";
import { InvoicesPanel } from "@/components/work-orders/InvoicesPanel";
import { UnscheduleButton } from "@/components/work-orders/UnscheduleButton";
import { PA_SALES_TAX } from "@/lib/invoicing";
import { RecallList } from "@/components/portal/RecallList";
import { getRecalls } from "@/lib/recalls";
import { estimateChanged, estimateState } from "@/lib/job-extras";
import { formatPhone } from "@/lib/utils";

import { requireStaffPage } from "@/lib/require-staff-page";
type Params = { params: Promise<{ id: string }> };

const EDITABLE_STATUSES = new Set(["PENDING", "SCHEDULED", "IN_PROGRESS"]);

const SLOT_LABELS: Record<string, string> = {
  MORNING: "Morning",
  AFTERNOON: "Afternoon",
  EVENING: "Evening",
};

export default async function WorkOrderDetailPage({ params }: Params) {
  await requireStaffPage();
  const { id } = await params;

  const wo = await prisma.workOrder.findUnique({
    where: { id },
    include: {
      customer: true,
      vehicle: true,
      lineItems: { orderBy: [{ type: "asc" }, { createdAt: "asc" }] },
      invoices: { orderBy: { createdAt: "asc" }, include: { payments: { where: { status: "COMPLETED" }, select: { amount: true } } } },
      photos: { orderBy: { createdAt: "asc" } },
      parts: { orderBy: { createdAt: "asc" } },
      messages: { orderBy: { createdAt: "asc" } },
      inspection: {
        select: {
          id: true,
          items: {
            where: { photos: { some: {} } },
            select: { name: true, photos: { select: { id: true, url: true } } },
          },
        },
      },
    },
  });

  if (!wo) notFound();

  const editable = EDITABLE_STATUSES.has(wo.status);

  // Opening the job counts as reading the customer's messages.
  if (wo.messages.some((m) => m.fromCustomer && !m.readAt)) {
    await prisma.jobMessage.updateMany({ where: { workOrderId: id, fromCustomer: true, readAt: null }, data: { readAt: new Date() } });
  }
  const [reminders, recalls] = await Promise.all([
    prisma.serviceReminder.findMany({ where: { vehicleId: wo.vehicleId }, orderBy: { dueDate: "asc" } }),
    getRecalls(wo.vehicle.year, wo.vehicle.make, wo.vehicle.model),
  ]);
  const estState = estimateState(wo);
  const finals = wo.invoices.filter((i) => i.kind === "FINAL");
  const liveFinal = finals.find((i) => i.status !== "VOID");
  const finalVoided = finals.length > 0 && !liveFinal;
  const itemsTotal = wo.lineItems.reduce((s, l) => s + l.total, 0);
  // Base for a % deposit: the approved/sent estimate, else current parts & labor with tax.
  const jobTotal = wo.estimateTotal ?? Math.round(itemsTotal * (1 + PA_SALES_TAX) * 100) / 100;
  const canDeposit = !liveFinal && ["PENDING", "SCHEDULED", "IN_PROGRESS", "COMPLETED"].includes(wo.status);
  const reachable = !!wo.customer.email || wo.customer.smsOptIn;

  // Both job photos and inspection photos can be texted to the customer.
  const sendablePhotos = [
    ...wo.photos.map((p) => ({ id: p.id, url: p.url, source: "job" as const })),
    ...(wo.inspection?.items.flatMap((item) =>
      item.photos.map((p) => ({ id: p.id, url: p.url, label: item.name, source: "inspection" as const }))
    ) ?? []),
  ];

  return (
    <div className="p-8 max-w-4xl">
      {/* Breadcrumb */}
      <Link href="/work-orders" className="mb-6 flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800">
        <ChevronLeft className="h-4 w-4" />
        Work Orders
      </Link>

      {/* Header */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-mono text-xl font-bold text-gray-900">{wo.number}</h1>
            <StatusBadge status={wo.status} />
          </div>
          <p className="mt-1 text-sm text-gray-500">
            Created {new Date(wo.createdAt).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {editable && (
            <Link
              href={`/work-orders/${id}/edit`}
              className="flex items-center gap-1.5 rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit Details
            </Link>
          )}
          <StatusChanger
            workOrderId={id}
            currentStatus={wo.status}
            invoiceVoided={finalVoided}
            hasSchedule={!!(wo.scheduledAt && wo.scheduledTimeSlot)}
            finish={{
              subtotal: Math.round(itemsTotal * 100) / 100,
              tax: Math.round(itemsTotal * PA_SALES_TAX * 100) / 100,
              deposits: Math.round(wo.invoices.filter((i) => i.kind === "DEPOSIT" && i.status === "PAID").reduce((t, i) => t + i.payments.reduce((a, p) => a + p.amount, 0), 0) * 100) / 100,
              itemCount: wo.lineItems.length,
              mileageIn: wo.mileageIn,
              mileageOut: wo.mileageOut,
            }}
          />
          <StartInspectionButton
            workOrderId={id}
            existingInspectionId={wo.inspection?.id ?? null}
          />
        </div>
      </div>

      {/* En-route customer tracking — only meaningful for upcoming jobs */}
      {wo.status === "SCHEDULED" && (
        <div className="mb-6">
          <EnRouteTracker workOrderId={id} alreadyEnRoute={!!wo.enRouteAt} />
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left: main content */}
        <div className="lg:col-span-2 space-y-6">

          {/* Customer complaint */}
          <section className="rounded-lg border border-gray-200 p-5">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">Customer Complaint</h2>
            <p className="text-gray-800">{wo.description}</p>
          </section>

          {/* Tech notes — inline editable */}
          <WorkOrderNotes
            workOrderId={id}
            diagnosis={wo.diagnosis ?? ""}
            workPerformed={wo.workPerformed ?? ""}
            recommendations={wo.recommendations ?? ""}
            editable={editable}
          />

          {/* Line Items */}
          <section className="rounded-lg border border-gray-200 p-5">
            <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-gray-500">Parts & Labor</h2>
            <LineItemsEditor
              workOrderId={id}
              initialItems={wo.lineItems}
              editable={editable}
            />
          </section>

          <EstimatePanel
            workOrderId={id}
            state={estState}
            sentAt={wo.estimateSentAt?.toISOString() ?? null}
            total={wo.estimateTotal}
            approvedName={wo.estimateApprovedName}
            decidedAt={(wo.estimateApprovedAt ?? wo.estimateDeclinedAt)?.toISOString() ?? null}
            declineReason={wo.estimateDeclineReason}
            changed={estState !== "none" && estimateChanged(wo.lineItems, wo.estimateItems)}
            hasItems={wo.lineItems.length > 0}
            reachable={reachable}
            closed={!editable}
          />

          <PartsPanel
            workOrderId={id}
            initialParts={wo.parts.map((p) => ({ id: p.id, name: p.name, partNumber: p.partNumber, quantity: p.quantity, notes: p.notes, link: p.link, haveIt: p.haveIt }))}
            editable={wo.status !== "CANCELLED"}
          />

          {/* Photos to text/email the customer */}
          <PhotoMessenger
            workOrderId={id}
            initialPhotos={sendablePhotos}
            customerFirstName={wo.customer.firstName}
            smsOptIn={wo.customer.smsOptIn}
            hasEmail={!!wo.customer.email}
          />

          <MessagesPanel
            workOrderId={id}
            initialMessages={wo.messages.map((m) => ({ id: m.id, fromCustomer: m.fromCustomer, body: m.body, createdAt: m.createdAt.toISOString() }))}
            customerFirstName={wo.customer.firstName}
            reachable={reachable}
          />

          <RemindersPanel
            workOrderId={id}
            mileage={wo.mileageOut ?? wo.mileageIn ?? wo.vehicle.mileage}
            initial={reminders.map((x) => ({ id: x.id, service: x.service, dueDate: x.dueDate.toISOString(), dueMileage: x.dueMileage, notes: x.notes, sentAt: x.sentAt?.toISOString() ?? null, dismissedAt: x.dismissedAt?.toISOString() ?? null }))}
          />

          <InvoicesPanel
            workOrderId={id}
            jobTotal={jobTotal}
            canDeposit={canDeposit}
            invoices={wo.invoices.map((i) => ({ id: i.id, number: i.number, kind: i.kind, status: i.status, total: i.total, credit: i.credit, paid: i.payments.reduce((t, p) => t + p.amount, 0) }))}
          />
        </div>

        {/* Right: sidebar details */}
        <div className="space-y-4">

          {/* Customer */}
          <div className="rounded-lg border border-gray-200 p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Customer</h3>
            <Link href={`/customers/${wo.customer.id}`} className="font-semibold text-blue-600 hover:underline">
              {wo.customer.firstName} {wo.customer.lastName}
            </Link>
            <div className="mt-2 space-y-1 text-sm text-gray-600">
              <p className="flex items-center gap-1.5">
                <Phone className="h-3.5 w-3.5 text-gray-400" />
                {formatPhone(wo.customer.phone)}
              </p>
              {wo.customer.email && <p className="truncate">{wo.customer.email}</p>}
            </div>
          </div>

          {/* Vehicle */}
          <div className="rounded-lg border border-gray-200 p-4">
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">Vehicle</h3>
            <div className="flex items-start gap-2">
              <Car className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
              <div className="text-sm">
                <p className="font-semibold text-gray-900">
                  {wo.vehicle.year} {wo.vehicle.make} {wo.vehicle.model}
                  {wo.vehicle.trim && <span className="ml-1 font-normal text-gray-500">{wo.vehicle.trim}</span>}
                </p>
                {wo.vehicle.licensePlate && <p className="text-gray-500">Plate: {wo.vehicle.licensePlate.toUpperCase()}</p>}
                {wo.vehicle.vin && <p className="font-mono text-xs text-gray-400">VIN: {wo.vehicle.vin.toUpperCase()}</p>}
                {wo.mileageIn && <p className="text-gray-500">Mileage in: {wo.mileageIn.toLocaleString()}</p>}
                {wo.mileageOut && <p className="text-gray-500">Mileage out: {wo.mileageOut.toLocaleString()}</p>}
              </div>
            </div>
          </div>

          {/* Safety recalls (NHTSA, by model) */}
          <details className="rounded-lg border border-gray-200 p-4" open={!!recalls?.some((x) => x.parkIt)}>
            <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-gray-500">
              Recalls {recalls === null ? "(unavailable)" : recalls.length ? <span className="ml-1 rounded-full bg-red-100 px-2 py-0.5 text-red-700">{recalls.length}</span> : <span className="ml-1 text-green-700">none</span>}
            </summary>
            <div className="mt-3"><RecallList recalls={recalls} vin={wo.vehicle.vin} compact /></div>
          </details>

          {/* Schedule & Location */}
          <div className="rounded-lg border border-gray-200 p-4 space-y-2">
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">Job Details</h3>
            {wo.scheduledAt && (
              <p className="flex items-center gap-1.5 text-sm text-gray-700">
                <Clock className="h-3.5 w-3.5 text-gray-400" />
                {new Date(wo.scheduledAt).toLocaleDateString(undefined, {
                  weekday: "short", month: "short", day: "numeric", timeZone: "UTC",
                })}
                {wo.scheduledTimeSlot && (
                  <span className="text-gray-400">({SLOT_LABELS[wo.scheduledTimeSlot]})</span>
                )}
              </p>
            )}
            {!wo.scheduledAt && ["PENDING", "SCHEDULED"].includes(wo.status) && (
              <p className="flex items-center gap-1.5 text-sm text-amber-700"><Clock className="h-3.5 w-3.5" /> Date to be set</p>
            )}
            {wo.status === "SCHEDULED" && !wo.startedAt && !wo.enRouteAt && <UnscheduleButton workOrderId={id} />}
            {wo.googleEventId && (
              <p className="flex items-center gap-1.5 text-xs text-green-600">
                <CalendarCheck className="h-3.5 w-3.5" />
                On Google Calendar
              </p>
            )}
            {wo.serviceLocation && (
              <p className="flex items-start gap-1.5 text-sm text-gray-700">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400" />
                {wo.serviceLocation}
              </p>
            )}
            {wo.technician && (
              <p className="flex items-center gap-1.5 text-sm text-gray-700">
                <User className="h-3.5 w-3.5 text-gray-400" />
                {wo.technician}
              </p>
            )}
          </div>

          {/* Internal notes */}
          {wo.internalNotes && (
            <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4">
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-yellow-700">Internal Notes</h3>
              <p className="text-sm text-yellow-800">{wo.internalNotes}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
