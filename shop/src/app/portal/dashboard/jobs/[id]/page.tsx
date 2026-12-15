import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { Badge, fmtDate, fmtDateTime, money } from "@/components/portal/ui";
import { EstimateCard } from "@/components/portal/EstimateCard";
import { PartsChecklist } from "@/components/portal/PartsChecklist";
import { JobMessages } from "@/components/portal/JobMessages";
import { AppointmentActions } from "@/components/portal/AppointmentActions";
import { estimateState, type EstimateItem } from "@/lib/job-extras";
import { changeRule, partsOf, SLOT_LABEL } from "@/lib/job-schedule";
import { slotWindow } from "@/lib/google-calendar";

export const metadata = { title: "Job — Hard Work Mobile", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const STATUS: Record<string, string> = {
  PENDING: "Pending", SCHEDULED: "Scheduled", IN_PROGRESS: "In Progress",
  COMPLETED: "Complete", INVOICED: "Complete", PAID: "Complete", CANCELLED: "Cancelled",
};
const CONDITION: Record<string, { label: string; cls: string }> = {
  GOOD: { label: "Good", cls: "bg-green-50 text-green-700 border-green-200" },
  FAIR: { label: "Fair", cls: "bg-yellow-50 text-yellow-700 border-yellow-200" },
  NEEDS_SERVICE: { label: "Needs service", cls: "bg-red-50 text-red-700 border-red-200" },
};
const TYPE: Record<string, string> = { LABOR: "Labor", PART: "Part", FLUID: "Fluid", SUBLET: "Sublet", FEE: "Fee" };

export default async function PortalJobPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  const u = session?.user as { id?: string; userType?: string } | undefined;
  if (!u?.id || u.userType !== "customer") redirect("/portal/login");
  const { id } = await params;

  // Scoped to the signed-in customer. Internal notes are never selected.
  const job = await prisma.workOrder.findFirst({
    where: { id, customerId: u.id },
    select: {
      id: true, number: true, status: true, description: true, diagnosis: true, workPerformed: true, vehicleId: true,
      recommendations: true, customerNotes: true, serviceLocation: true,
      scheduledAt: true, enRouteAt: true, startedAt: true, completedAt: true, createdAt: true, trackingToken: true,
      scheduledTimeSlot: true,
      estimateSentAt: true, estimateItems: true, estimateSubtotal: true, estimateTax: true, estimateTotal: true,
      estimateApprovedAt: true, estimateApprovedName: true, estimateDeclinedAt: true, estimateDeclineReason: true,
      parts: { orderBy: { createdAt: "asc" }, select: { id: true, name: true, partNumber: true, quantity: true, notes: true, link: true, haveIt: true } },
      messages: { orderBy: { createdAt: "asc" }, select: { id: true, fromCustomer: true, body: true, createdAt: true, readAt: true } },
      vehicle: { select: { year: true, make: true, model: true } },
      lineItems: { orderBy: { createdAt: "asc" }, select: { id: true, type: true, description: true, quantity: true, unitPrice: true, total: true } },
      photos: { orderBy: { createdAt: "asc" }, select: { id: true, url: true, caption: true } },
      invoices: { where: { status: { notIn: ["DRAFT", "VOID"] } }, orderBy: { createdAt: "asc" }, select: { id: true, number: true, kind: true, status: true, total: true, credit: true, paidAt: true, squareInvoiceUrl: true } },
      inspection: {
        select: {
          notes: true,
          items: {
            where: { condition: { not: "NOT_INSPECTED" } },
            orderBy: [{ category: "asc" }, { name: "asc" }],
            select: { id: true, category: true, name: true, condition: true, notes: true, photos: { select: { id: true, url: true } } },
          },
        },
      },
    },
  });
  if (!job || job.status === "CANCELLED") notFound();

  // Viewing the job counts as reading the shop's replies.
  if (job.messages.some((m) => !m.fromCustomer && !m.readAt)) {
    await prisma.workOrder.update({ where: { id: job.id }, data: { messages: { updateMany: { where: { fromCustomer: false, readAt: null }, data: { readAt: new Date() } } } } });
  }
  const est = estimateState(job);
  const rule = changeRule(job);
  // "Add to Google Calendar" link for the appointment window.
  const gcal = job.scheduledAt && job.scheduledTimeSlot ? (() => {
    const { startUtc, endUtc } = slotWindow(partsOf(job.scheduledAt), job.scheduledTimeSlot);
    const z = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const qs = new URLSearchParams({
      action: "TEMPLATE",
      text: `Hard Work Mobile — ${job.description}`,
      dates: `${z(startUtc)}/${z(endUtc)}`,
      details: `${job.vehicle.year} ${job.vehicle.make} ${job.vehicle.model} · ${job.number} · (484) 593-3875`,
      ...(job.serviceLocation ? { location: job.serviceLocation } : {}),
    });
    return `https://calendar.google.com/calendar/render?${qs}`;
  })() : null;

  const status = STATUS[job.status] ?? job.status;
  const done = ["COMPLETED", "INVOICED", "PAID"].includes(job.status);
  const invoice = job.invoices.find((i) => i.kind === "FINAL") ?? null;
  const deposits = job.invoices.filter((i) => i.kind === "DEPOSIT");
  const live = !!job.enRouteAt && !done && !!job.trackingToken;

  const steps = [
    { label: "Requested", at: job.createdAt },
    { label: "Scheduled", at: job.scheduledAt, day: true },
    { label: "On the way", at: job.enRouteAt },
    { label: "Work started", at: job.startedAt },
    { label: "Completed", at: job.completedAt },
    { label: "Paid", at: invoice?.paidAt ?? null },
  ];

  const items = job.inspection?.items ?? [];
  const groups = [...new Set(items.map((i) => i.category))];
  const counts = { GOOD: 0, FAIR: 0, NEEDS_SERVICE: 0 } as Record<string, number>;
  for (const i of items) counts[i.condition] = (counts[i.condition] ?? 0) + 1;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 pb-16 sm:px-6">
      <Link href="/portal/dashboard?tab=jobs" className="text-sm text-gray-500 hover:underline">← All jobs</Link>
      <div className="mt-3 flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900">{job.description}</h1>
          <p className="mt-1 text-sm text-gray-500">{job.vehicle.year} {job.vehicle.make} {job.vehicle.model} · {job.number}</p>
        </div>
        <Badge status={status} />
      </div>

      {live && (
        <Link href={`/track/${job.trackingToken}`} className="mt-4 block rounded-xl bg-blue-600 px-4 py-3 text-center font-semibold text-white hover:bg-blue-700">
          Your mechanic is on the way. Track arrival →
        </Link>
      )}

      {est !== "none" && (
        <EstimateCard
          jobId={job.id}
          state={est}
          sentAt={job.estimateSentAt!.toISOString()}
          items={(job.estimateItems as EstimateItem[] | null) ?? []}
          subtotal={job.estimateSubtotal ?? 0}
          tax={job.estimateTax ?? 0}
          total={job.estimateTotal ?? 0}
          approvedName={job.estimateApprovedName}
          decidedAt={(job.estimateApprovedAt ?? job.estimateDeclinedAt)?.toISOString() ?? null}
          declineReason={job.estimateDeclineReason}
        />
      )}

      {job.parts.length > 0 && <PartsChecklist jobId={job.id} initialParts={job.parts} readOnly={done} />}

      <section className="mt-5 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
        <ol className="space-y-2.5">
          {steps.map((s) => (
            <li key={s.label} className="flex items-center gap-3 text-sm">
              <span className={`h-2.5 w-2.5 rounded-full ${s.at ? "bg-[#d4af37]" : "bg-gray-200"}`} />
              <span className={s.at ? "font-medium text-gray-900" : "text-gray-400"}>{s.label}</span>
              <span className="ml-auto text-xs text-gray-400">{s.at ? ("day" in s && s.day ? fmtDate(s.at, true) : fmtDateTime(s.at)) : ""}</span>
            </li>
          ))}
        </ol>
        {job.serviceLocation && <p className="mt-3 border-t border-gray-100 pt-3 text-xs text-gray-500">Service location: {job.serviceLocation}</p>}
        {!job.scheduledAt && !done && <p className="mt-2 text-sm font-medium text-amber-700">Appointment date: to be set — we&apos;ll confirm it with you.</p>}
        {job.scheduledAt && job.scheduledTimeSlot && !done && (
          <>
            <p className="mt-2 text-sm font-medium text-gray-900">Appointment: {fmtDate(job.scheduledAt, true)} · {SLOT_LABEL[job.scheduledTimeSlot]}</p>
            <p className="mt-1.5 flex flex-wrap gap-3 text-xs font-medium">
              <a href={`/api/portal/jobs/${job.id}/calendar`} className="text-[#1e2833] underline">Add to calendar</a>
              {gcal && <a href={gcal} target="_blank" rel="noopener noreferrer" className="text-[#1e2833] underline">Add to Google Calendar</a>}
            </p>
          </>
        )}
      </section>

      {!done && <AppointmentActions jobId={job.id} canReschedule={rule.canReschedule} canCancel={rule.canCancel} reason={rule.reason} />}

      {(job.diagnosis || job.workPerformed || job.recommendations || job.customerNotes) && (
        <section className="mt-4 space-y-3 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
          {([["Diagnosis", job.diagnosis], ["Work performed", job.workPerformed], ["Recommendations", job.recommendations], ["Notes", job.customerNotes]] as const).map(([h, t]) =>
            t ? <div key={h}><h2 className="text-xs font-semibold uppercase tracking-wide text-gray-400">{h}</h2><p className="mt-1 whitespace-pre-wrap text-sm text-gray-800">{t}</p></div> : null
          )}
        </section>
      )}

      {job.photos.length > 0 && (
        <section className="mt-4">
          <h2 className="mb-2 text-sm font-semibold text-gray-900">Photos</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {job.photos.map((p) => (
              <a key={p.id} href={p.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-lg border border-gray-100 bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={p.caption ?? "Job photo"} loading="lazy" className="aspect-square w-full object-cover" />
                {p.caption && <p className="px-2 py-1 text-xs text-gray-500">{p.caption}</p>}
              </a>
            ))}
          </div>
        </section>
      )}

      {items.length > 0 && (
        <section className="mt-5">
          <h2 className="mb-2 text-sm font-semibold text-gray-900">Inspection report</h2>
          <div className="mb-3 flex gap-2 text-xs">
            {(["GOOD", "FAIR", "NEEDS_SERVICE"] as const).map((c) => (
              <span key={c} className={`rounded-full border px-2.5 py-1 font-semibold ${CONDITION[c].cls}`}>{counts[c] ?? 0} {CONDITION[c].label}</span>
            ))}
          </div>
          {job.inspection?.notes && <p className="mb-3 whitespace-pre-wrap rounded-lg bg-white p-3 text-sm text-gray-700 shadow-sm">{job.inspection.notes}</p>}
          <div className="space-y-3">
            {groups.map((g) => (
              <div key={g} className="rounded-xl border border-gray-100 bg-white p-3 shadow-sm">
                <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-400">{g}</p>
                <ul className="divide-y divide-gray-50">
                  {items.filter((i) => i.category === g).map((i) => (
                    <li key={i.id} className="py-2">
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="text-gray-800">{i.name}</span>
                        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold ${CONDITION[i.condition]?.cls ?? ""}`}>{CONDITION[i.condition]?.label ?? i.condition}</span>
                      </div>
                      {i.notes && <p className="mt-1 text-xs text-gray-500">{i.notes}</p>}
                      {i.photos.length > 0 && (
                        <div className="mt-2 flex gap-2 overflow-x-auto">
                          {i.photos.map((p) => (
                            <a key={p.id} href={p.url} target="_blank" rel="noopener noreferrer">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={p.url} alt={`${i.name} photo`} loading="lazy" className="h-20 w-20 rounded-md object-cover" />
                            </a>
                          ))}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {invoice && job.lineItems.length > 0 && (
        <section className="mt-5">
          <h2 className="mb-2 text-sm font-semibold text-gray-900">Charges</h2>
          <div className="rounded-xl border border-gray-100 bg-white p-3 shadow-sm">
            <ul className="divide-y divide-gray-50 text-sm">
              {job.lineItems.map((l) => (
                <li key={l.id} className="flex justify-between gap-3 py-2">
                  <span className="min-w-0 text-gray-800">{l.description}<span className="ml-1 text-xs text-gray-400">{TYPE[l.type]} · {l.quantity} × {money(l.unitPrice)}</span></span>
                  <span className="shrink-0 font-medium">{money(l.total)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-2 flex justify-between border-t border-gray-100 pt-2 text-sm font-bold"><span>Total with tax</span><span>{money(invoice.total)}</span></div>
            {invoice.credit > 0 && (
              <>
                <div className="flex justify-between text-sm text-gray-600"><span>Deposits paid</span><span>−{money(invoice.credit)}</span></div>
                <div className="flex justify-between text-sm font-bold"><span>Balance</span><span>{money(Math.max(0, invoice.total - invoice.credit))}</span></div>
              </>
            )}
          </div>
          <Link href={`/portal/dashboard/invoices/${invoice.id}`} className="mt-2 inline-block text-sm font-medium text-[#1e2833] hover:underline">View invoice {invoice.number} →</Link>
        </section>
      )}

      {deposits.length > 0 && (
        <section className="mt-5">
          <h2 className="mb-2 text-sm font-semibold text-gray-900">Deposits</h2>
          <ul className="divide-y divide-gray-50 rounded-xl border border-gray-100 bg-white px-3 text-sm shadow-sm">
            {deposits.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-2.5">
                <Link href={`/portal/dashboard/invoices/${d.id}`} className="font-medium text-[#1e2833] hover:underline">Deposit {d.number}</Link>
                <span className="flex items-center gap-2">
                  <span className="font-semibold">{money(d.total)}</span>
                  {d.status === "PAID"
                    ? <span className="rounded-full bg-green-50 px-2 py-0.5 text-xs font-semibold text-green-700">Paid</span>
                    : d.squareInvoiceUrl
                      ? <a href={d.squareInvoiceUrl} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-[#d4af37] px-2.5 py-1 text-xs font-bold text-[#1e2833]">Pay</a>
                      : <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-700">Due</span>}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-gray-400">Deposits are credited in full on your final invoice.</p>
        </section>
      )}
      <JobMessages jobId={job.id} initialMessages={job.messages.map((m) => ({ id: m.id, fromCustomer: m.fromCustomer, body: m.body, createdAt: m.createdAt.toISOString() }))} />

      {done && (
        <Link href={`/portal/dashboard?tab=book&vehicle=${job.vehicleId}&again=${job.id}`} className="mt-5 block rounded-xl border border-[#d4af37] bg-amber-50 px-4 py-3 text-center text-sm font-semibold text-[#1e2833] hover:bg-amber-100">
          Book again for this vehicle →
        </Link>
      )}

      <p className="mt-6 text-xs text-gray-400">{job.scheduledAt ? `Appointment ${fmtDate(job.scheduledAt, true)} · ` : ""}Questions? Call (484) 593-3875</p>
    </div>
  );
}
