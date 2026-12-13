import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/public/Icon";
import { SERVICES, PHONE, PHONE_HREF, RATE } from "@/lib/marketing";
import { buildMetadata } from "@/lib/seo";
import { SHOCKS_PRICE, SHOCKS_PRICE_NOTE, WORKMANSHIP_WARRANTY } from "@/lib/shock-niche";

export const metadata: Metadata = buildMetadata({
  title: "Services — Hard Work Mobile",
  description: "On-site auto repair services across Chester County, PA: diagnostics, brakes, engine, suspension, electrical, and scheduled maintenance.",
  path: "/services",
});

export default function ServicesPage() {
  return (
    <>
      <section className="bg-[#1e2833] py-16 text-center text-white">
        <div className="mx-auto max-w-3xl px-4">
          <h1 className="text-4xl font-extrabold">Our Services</h1>
          <p className="mx-auto mt-4 max-w-2xl text-gray-300">
            Everything a traditional shop offers — performed at your home or office at {RATE}.
            Pick a service to learn more and request a booking.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        {/* Featured offer: shock & strut niche */}
        <Link
          href="/shocks"
          className="group mb-8 flex flex-col gap-4 rounded-2xl bg-[#1e2833] p-6 text-white shadow-lg transition-all hover:-translate-y-1 hover:shadow-xl sm:flex-row sm:items-center sm:justify-between sm:p-8"
        >
          <div>
            <span className="inline-block rounded-full bg-[#d4af37] px-3 py-1 text-xs font-bold uppercase tracking-wide text-[#1e2833]">Featured</span>
            <h2 className="mt-3 text-2xl font-extrabold">Shock &amp; Strut Replacement</h2>
            <p className="mt-2 max-w-2xl text-gray-300">
              We rebuild your original strut assemblies around quality shocks instead of fitting cheap quick struts, so your car rides the way it was designed.
              Backed by a {WORKMANSHIP_WARRANTY} workmanship warranty.
            </p>
          </div>
          <div className="shrink-0 text-left sm:text-right">
            <p className="text-4xl font-extrabold text-[#d4af37]">{SHOCKS_PRICE}</p>
            <p className="text-sm text-gray-300">{SHOCKS_PRICE_NOTE}</p>
            <span className="mt-3 inline-block font-bold text-[#d4af37]">See the details →</span>
          </div>
        </Link>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {SERVICES.map((s) => (
            <Link
              key={s.slug}
              href={`/services/${s.slug}`}
              className="group rounded-xl border-l-4 border-[#d4af37] bg-white p-6 shadow-sm ring-1 ring-gray-100 transition-all hover:-translate-y-1 hover:shadow-lg"
            >
              <Icon icon={s.icon} className="h-6 w-6 text-[#d4af37]" />
              <h3 className="mt-3 font-bold text-[#1e2833]">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-gray-600">{s.desc}</p>
              <span className="mt-3 inline-block text-sm font-bold text-[#d4af37]">Learn More →</span>
            </Link>
          ))}
        </div>

        <div className="mt-12 rounded-2xl bg-gray-50 p-8 text-center ring-1 ring-gray-100">
          <h2 className="text-xl font-bold text-[#1e2833]">Don&apos;t see what you need?</h2>
          <p className="mt-2 text-gray-600">We handle most repairs. Give us a call and we&apos;ll let you know.</p>
          <a href={PHONE_HREF} className="mt-5 inline-block rounded-lg bg-[#d4af37] px-6 py-3 font-bold text-[#1e2833] transition-colors hover:bg-[#c9a42e]">
            <Icon icon="fa-solid fa-phone" className="mr-2 inline h-4 w-4" />{PHONE}
          </a>
        </div>
      </section>
    </>
  );
}
