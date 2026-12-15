import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/require-staff";

type Hit = { kind: "customer" | "vehicle" | "job" | "invoice"; id: string; title: string; sub: string; href: string };
const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });

// One search box for the shop app: customers, phones, plates, VINs, job and invoice numbers.
export async function GET(req: NextRequest) {
  if (!requireStaff(await auth())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json({ results: [] });
  const digits = q.replace(/\D/g, "");
  const words = q.split(/\s+/).filter(Boolean);

  const phoneIds = digits.length >= 4
    ? (await prisma.$queryRaw<{ id: string }[]>`SELECT id FROM "Customer" WHERE regexp_replace(phone, '\\D', '', 'g') LIKE ${"%" + digits + "%"} LIMIT 8`).map((r) => r.id)
    : [];

  const [customers, vehicles, jobs, invoices] = await Promise.all([
    prisma.customer.findMany({
      where: {
        OR: [
          { id: { in: phoneIds } },
          { email: ci(q) },
          // "jane smith" matches first + last
          { AND: words.map((w) => ({ OR: [{ firstName: ci(w) }, { lastName: ci(w) }] })) },
        ],
      },
      take: 6,
      select: { id: true, firstName: true, lastName: true, phone: true, email: true },
    }),
    prisma.vehicle.findMany({
      where: {
        OR: [
          { licensePlate: ci(q.replace(/\s/g, "")) },
          { vin: ci(q.replace(/\s/g, "")) },
          { AND: words.map((w) => ({ OR: [{ make: ci(w) }, { model: ci(w) }, ...(/^\d{4}$/.test(w) ? [{ year: Number(w) }] : [])] })) },
        ],
      },
      take: 6,
      select: { id: true, year: true, make: true, model: true, licensePlate: true, vin: true, customerId: true, customer: { select: { firstName: true, lastName: true } } },
    }),
    prisma.workOrder.findMany({
      where: { OR: [{ number: ci(q) }, { description: ci(q) }] },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { id: true, number: true, description: true, status: true, customer: { select: { firstName: true, lastName: true } } },
    }),
    prisma.invoice.findMany({
      where: { number: ci(q) },
      orderBy: { createdAt: "desc" },
      take: 4,
      select: { id: true, number: true, status: true, total: true, credit: true, kind: true, customer: { select: { firstName: true, lastName: true } } },
    }),
  ]);

  const results: Hit[] = [
    ...customers.map((c) => ({ kind: "customer" as const, id: c.id, title: `${c.firstName} ${c.lastName}`, sub: [c.phone, c.email].filter(Boolean).join(" · "), href: `/customers/${c.id}` })),
    ...vehicles.map((v) => ({ kind: "vehicle" as const, id: v.id, title: `${v.year} ${v.make} ${v.model}`, sub: [`${v.customer.firstName} ${v.customer.lastName}`, v.licensePlate?.toUpperCase(), v.vin].filter(Boolean).join(" · "), href: `/customers/${v.customerId}` })),
    ...jobs.map((w) => ({ kind: "job" as const, id: w.id, title: `${w.number} · ${w.description}`, sub: `${w.customer.firstName} ${w.customer.lastName} · ${w.status.replace("_", " ").toLowerCase()}`, href: `/work-orders/${w.id}` })),
    ...invoices.map((i) => ({ kind: "invoice" as const, id: i.id, title: `${i.number}${i.kind === "DEPOSIT" ? " (deposit)" : ""}`, sub: `${i.customer.firstName} ${i.customer.lastName} · $${Math.max(0, i.total - i.credit).toFixed(2)} · ${i.status.toLowerCase()}`, href: `/invoices/${i.id}` })),
  ];
  return NextResponse.json({ results });
}
