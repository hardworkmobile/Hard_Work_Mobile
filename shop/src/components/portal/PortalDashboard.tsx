"use client";

import { useState } from "react";
import Link from "next/link";
import { TestimonialForm } from "@/components/public/TestimonialForm";
import { VehiclesPanel, type PortalVehicle } from "./VehiclesPanel";
import { RequestActions } from "./RequestActions";
import { BookingPanel } from "./BookingPanel";
import { AccountPanel, type PortalProfile } from "./AccountPanel";
import { Badge, fmtDate, money, cardCls } from "./ui";

export type PortalJob = { id: string; number: string; service: string; vehicle: string; status: string; scheduledAt: string | null; completedAt: string | null; createdAt: string; enRoute: boolean; estimatePending: boolean; partsNeeded: number; unread: number };
export type PortalInvoice = { id: string; number: string; service: string; total: number; status: string; squareInvoiceUrl: string | null; paidAt: string | null; sentAt: string | null };
export type PortalRequest = { id: string; service: string; vehicle: string; status: string; open: boolean; slot: string; preferredDate: string; createdAt: string };

function Empty({ icon, title, subtitle }: { icon: string; title: string; subtitle: string }) {
  return (
    <div className="py-16 text-center">
      <div className="mb-3 text-4xl">{icon}</div>
      <p className="font-semibold text-gray-800">{title}</p>
      <p className="mt-1 text-sm text-gray-400">{subtitle}</p>
    </div>
  );
}

export function PortalDashboard({
  initialTab, profile, jobs, vehicles, invoices, requests, bookPrefill,
}: {
  bookPrefill?: { vehicleId?: string; details?: string };
  initialTab: string; profile: PortalProfile; jobs: PortalJob[]; vehicles: PortalVehicle[]; invoices: PortalInvoice[]; requests: PortalRequest[];
}) {
  const [tab, setTab] = useState(initialTab);
  const unpaid = invoices.filter((i) => i.status !== "PAID").length;
  const activeJobs = jobs.filter((j) => j.status !== "Complete").length;
  const openRequests = requests.filter((r) => r.status === "Submitted" || r.status === "Contacted").length;

  const tabs = [
    { id: "jobs", label: "Jobs", count: activeJobs },
    { id: "book", label: "Book", count: 0 },
    { id: "requests", label: "Requests", count: openRequests },
    { id: "invoices", label: "Invoices", count: unpaid },
    { id: "vehicles", label: "Vehicles", count: vehicles.length },
    { id: "account", label: "Account", count: 0 },
    { id: "reviews", label: "Review", count: 0 },
  ];
  const address = [profile.address, profile.city, [profile.state, profile.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
      <h1 className="text-2xl font-bold text-gray-900">Welcome back, {profile.firstName}</h1>

      <div className="mt-4 flex gap-1 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${tab === t.id ? "bg-[#1e2833] text-white" : "text-gray-500 hover:bg-gray-100"}`}
          >
            {t.label}
            {t.count > 0 && <span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-xs ${tab === t.id ? "bg-white/20" : "bg-gray-100 text-gray-500"}`}>{t.count}</span>}
          </button>
        ))}
      </div>

      <div className="mt-5 pb-12">
        {tab === "jobs" && (
          jobs.length === 0 ? <Empty icon="🔧" title="No jobs yet" subtitle="Your service jobs will appear here." /> : (
            <div className="space-y-3">
              {jobs.map((j) => (
                <Link key={j.id} href={`/portal/dashboard/jobs/${j.id}`} className={`${cardCls} block hover:border-[#d4af37]`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-gray-900">{j.service}</p>
                      <p className="mt-0.5 text-sm text-gray-500">{j.vehicle}</p>
                    </div>
                    <Badge status={j.status} />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-x-4 text-xs text-gray-400">
                    <span>{j.number}</span>
                    <span>{j.status === "Complete" ? `Completed ${fmtDate(j.completedAt)}` : j.scheduledAt ? `Appointment ${fmtDate(j.scheduledAt, true)}` : `Created ${fmtDate(j.createdAt)}`}</span>
                    {j.enRoute && <span className="font-semibold text-blue-600">On the way</span>}
                  </div>
                  {(j.estimatePending || j.partsNeeded > 0 || j.unread > 0) && (
                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-semibold">
                      {j.estimatePending && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-800">Estimate needs approval</span>}
                      {j.partsNeeded > 0 && <span className="rounded-full bg-blue-50 px-2 py-0.5 text-blue-700">{j.partsNeeded} part{j.partsNeeded > 1 ? "s" : ""} to get</span>}
                      {j.unread > 0 && <span className="rounded-full bg-[#1e2833] px-2 py-0.5 text-white">{j.unread} new message{j.unread > 1 ? "s" : ""}</span>}
                    </div>
                  )}
                </Link>
              ))}
            </div>
          )
        )}

        {tab === "book" && (
          <BookingPanel
            vehicles={vehicles.map((v) => ({ id: v.id, label: `${v.year} ${v.make} ${v.model}` }))}
            defaultAddress={address}
            hasEmail={!!profile.email}
            onGoVehicles={() => setTab("vehicles")}
            onDone={() => setTab("requests")}
            prefill={bookPrefill}
          />
        )}

        {tab === "requests" && (
          requests.length === 0 ? <Empty icon="📋" title="No booking requests" subtitle="Requests you submit will appear here." /> : (
            <div className="space-y-3">
              {requests.map((r) => (
                <div key={r.id} className={cardCls}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-gray-900">{r.service}</p>
                      <p className="mt-0.5 text-sm text-gray-500">{r.vehicle}</p>
                    </div>
                    <Badge status={r.status} />
                  </div>
                  <p className="mt-2 text-xs text-gray-400">Preferred {fmtDate(r.preferredDate, true)}{r.slot ? ` · ${r.slot.charAt(0) + r.slot.slice(1).toLowerCase()}` : ""} · Submitted {fmtDate(r.createdAt)}</p>
                  {r.open && <RequestActions id={r.id} />}
                </div>
              ))}
            </div>
          )
        )}

        {tab === "invoices" && (
          invoices.length === 0 ? <Empty icon="📄" title="No invoices" subtitle="Invoices for completed work appear here." /> : (
            <div className="space-y-3">
              {invoices.map((i) => {
                const paid = i.status === "PAID";
                const label = paid ? "Paid" : i.status === "OVERDUE" ? "Overdue" : "Unpaid";
                return (
                  <div key={i.id} className={cardCls}>
                    <Link href={`/portal/dashboard/invoices/${i.id}`} className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-gray-900">{i.service || i.number}</p>
                        <p className="mt-0.5 text-xs text-gray-400">{i.number}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-bold text-gray-900">{money(i.total)}</p>
                        <Badge status={label} />
                      </div>
                    </Link>
                    <div className="mt-3 flex items-center justify-between gap-3">
                      <span className="text-xs text-gray-400">{paid ? `Paid ${fmtDate(i.paidAt)}` : `Sent ${fmtDate(i.sentAt)}`}</span>
                      {!paid && i.squareInvoiceUrl && (
                        <a href={i.squareInvoiceUrl} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-[#d4af37] px-3 py-1.5 text-xs font-bold text-[#1e2833] hover:bg-[#c9a42e]">
                          Pay Now →
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        )}

        {tab === "vehicles" && <VehiclesPanel vehicles={vehicles} />}
        {tab === "account" && <AccountPanel profile={profile} />}

        {tab === "reviews" && (
          <div className="max-w-xl rounded-xl border border-gray-100 bg-white p-5 shadow-sm">
            <p className="mb-4 text-sm text-gray-600">Had a good experience? We&apos;d love to hear about it. Your review is posted after a quick approval.</p>
            <TestimonialForm hideName />
          </div>
        )}
      </div>
    </div>
  );
}
