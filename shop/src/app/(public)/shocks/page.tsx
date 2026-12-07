import type { Metadata } from "next";
import Image from "next/image";
import { Check, X, Phone } from "lucide-react";
import BookingRequestForm from "@/components/public/BookingRequestForm";
import { TrustSignals } from "@/components/public/TrustSignals";
import { PHONE, PHONE_HREF } from "@/lib/marketing";
import { SHOCKS_FAQ, SHOCKS_PRICE, SHOCKS_PRICE_NOTE, WORKMANSHIP_WARRANTY } from "@/lib/shock-niche";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
  title: `Mobile Shock & Strut Replacement — ${SHOCKS_PRICE} Labor for All Four | Hard Work Mobile`,
  description: `OEM-style shock and strut replacement at your home: we compress the springs and rebuild the original assembly instead of fitting quick struts. ${SHOCKS_PRICE} ${SHOCKS_PRICE_NOTE}. Chester, Delaware & Montgomery Counties, PA.`,
  path: "/shocks",
});

const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: SHOCKS_FAQ.map((f) => ({
    "@type": "Question",
    name: f.q,
    acceptedAnswer: { "@type": "Answer", text: f.a },
  })),
};

const QUICK_STRUT = [
  "Pre-assembled unit built to hit a price",
  "Spring rate and valving can differ from your original",
  "Widely known for a harsher or floatier ride",
  "Often wears out sooner",
];

const OUR_METHOD = [
  "Original assembly rebuilt around a quality shock",
  "Your car's own spring reused, with new strut mounts wherever your vehicle has them",
  "Ride and handling the way the car was designed",
  "Built to last, with a workmanship warranty",
];

const STEPS = [
  { n: "1", title: "Tell us your car", desc: "Send the year, make and model. We confirm it qualifies (no air suspension, no commercial trucks)." },
  { n: "2", title: "We help you pick the parts", desc: "We research top-quality shocks, struts and the matching mounts for your vehicle so you buy the right ones. You order them directly." },
  { n: "3", title: "We come to you", desc: "At your home or office we compress the springs and rebuild all four corners the OEM way." },
  { n: "4", title: "Final checks", desc: "Torque check and a ride check, plus advice on getting a wheel alignment afterward." },
];

const INCLUDED = [
  "Labor to replace all four shocks or struts",
  "Safe spring compression and full reassembly",
  "New strut mounts installed on every strut, wherever your vehicle has them",
  "Your original springs reused",
  "Final torque and ride check",
  `${WORKMANSHIP_WARRANTY} workmanship warranty`,
];

const NOT_INCLUDED = [
  "The shocks, struts and mounts themselves (you buy these, we help you choose)",
  "Wheel alignment (needs a shop rack; recommended afterward)",
  "Seized hardware or other worn parts we find, quoted for your approval first",
  "Vehicles with air suspension and commercial trucks",
];

export default function ShocksPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema).replace(/</g, "\\u003c") }}
      />

      {/* Hero */}
      <section className="relative overflow-hidden bg-[#1e2833] text-white">
        <Image src="/images/services-hero.jpg" alt="" fill priority sizes="100vw" className="object-cover" />
        <div className="absolute inset-0 bg-[#12181f]/85" />
        <div className="relative mx-auto max-w-4xl px-4 py-20 text-center sm:px-6 sm:py-24">
          <span className="inline-block rounded-full bg-[#d4af37] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#1e2833]">
            Mobile Shock &amp; Strut Replacement
          </span>
          <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-extrabold leading-tight sm:text-5xl">
            Shocks &amp; Struts Done the <span className="text-[#d4af37]">Right Way.</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-gray-300">
            No quick-strut shortcuts. We compress your coil springs and rebuild the original assembly
            around a quality shock for a true OEM-level ride, right in your driveway.
          </p>
          <div className="mx-auto mt-8 inline-block rounded-2xl border-2 border-[#d4af37] bg-[#12181f]/70 px-8 py-5">
            <p className="text-5xl font-extrabold text-[#d4af37]">{SHOCKS_PRICE}</p>
            <p className="mt-1 text-sm font-semibold uppercase tracking-wider text-gray-200">{SHOCKS_PRICE_NOTE}</p>
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <a href="#request-form" className="rounded-lg bg-[#d4af37] px-6 py-3 font-bold text-[#1e2833] hover:bg-[#c9a42e]">
              Get My Flat-Rate Quote
            </a>
            <a href={PHONE_HREF} className="rounded-lg border-2 border-white/40 px-6 py-3 font-semibold text-white hover:border-[#d4af37] hover:text-[#d4af37]">
              <Phone className="mr-2 inline h-4 w-4" />
              {PHONE}
            </a>
          </div>
          <p className="mt-4 text-xs text-gray-400">
            Labor only, with new strut mounts installed. We help you choose the parts. Not available for air suspension or commercial trucks.
          </p>
        </div>
      </section>

      {/* Trust bar */}
      <div className="bg-[#d4af37]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-10 gap-y-2 px-4 py-3.5 text-sm font-bold text-[#1e2833]">
          <span>{SHOCKS_PRICE} Flat Labor</span>
          <span>OEM-Style Rebuild</span>
          <span>We Come to You</span>
          <span>{WORKMANSHIP_WARRANTY} Workmanship Warranty</span>
        </div>
      </div>

      {/* Quick strut vs our method */}
      <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
        <h2 className="text-center text-3xl font-bold text-[#1e2833]">Why Not Just Bolt In a Quick Strut?</h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-gray-600">
          Quick struts aren&apos;t useless, they&apos;re fast and convenient. But anyone in the trade who cares about
          the result knows the downsides: ride quality and durability.
        </p>
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-gray-200 bg-white p-6">
            <h3 className="text-lg font-bold text-gray-700">Quick strut</h3>
            <ul className="mt-4 space-y-3">
              {QUICK_STRUT.map((t) => (
                <li key={t} className="flex items-start gap-3 text-sm text-gray-600">
                  <X className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl border-2 border-[#d4af37] bg-white p-6 shadow-sm">
            <h3 className="text-lg font-bold text-[#1e2833]">Our method: spring-compression rebuild</h3>
            <ul className="mt-4 space-y-3">
              {OUR_METHOD.map((t) => (
                <li key={t} className="flex items-start gap-3 text-sm text-gray-700">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="bg-[#1e2833] py-16 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-center text-3xl font-bold">How It Works</h2>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s) => (
              <div key={s.n} className="rounded-xl border border-white/10 bg-white/5 p-6">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#d4af37] font-bold text-[#1e2833]">
                  {s.n}
                </span>
                <h3 className="mt-4 font-bold">{s.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-gray-400">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Included / not included */}
      <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
        <h2 className="text-center text-3xl font-bold text-[#1e2833]">Exactly What the {SHOCKS_PRICE} Covers</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <div className="rounded-xl bg-green-50 p-6 ring-1 ring-green-100">
            <h3 className="font-bold text-[#1e2833]">Included</h3>
            <ul className="mt-4 space-y-3">
              {INCLUDED.map((t) => (
                <li key={t} className="flex items-start gap-3 text-sm text-gray-700">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
                  {t}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-xl bg-gray-50 p-6 ring-1 ring-gray-200">
            <h3 className="font-bold text-[#1e2833]">Not included</h3>
            <ul className="mt-4 space-y-3">
              {NOT_INCLUDED.map((t) => (
                <li key={t} className="flex items-start gap-3 text-sm text-gray-600">
                  <X className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className="mx-auto mt-6 max-w-2xl text-center text-sm text-gray-600">
          Parts are covered by the manufacturer&apos;s or supplier&apos;s warranty. Our labor is covered by a{" "}
          {WORKMANSHIP_WARRANTY} workmanship warranty.
        </p>
      </section>

      {/* Trust signals */}
      <section className="bg-gray-50 px-4 py-12 sm:px-6">
        <TrustSignals />
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <h2 className="text-center text-3xl font-bold text-[#1e2833]">Shock &amp; Strut FAQ</h2>
        <div className="mt-10 divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white">
          {SHOCKS_FAQ.map((f) => (
            <details key={f.q} className="group p-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-[#1e2833]">
                {f.q}
                <span className="shrink-0 text-xl text-[#d4af37] transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-gray-600">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Booking form */}
      <section id="request-form" className="bg-white py-16">
        <div className="mx-auto max-w-2xl px-4 sm:px-6">
          <BookingRequestForm defaultService="Suspension Repair" source="landing-shocks" />
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="bg-[#1e2833] py-14 text-center text-white">
        <div className="mx-auto max-w-3xl px-4">
          <h2 className="text-2xl font-bold">Ready for a Better Ride?</h2>
          <p className="mt-2 text-gray-400">Book above or give us a call and we&apos;ll help you pick the right shocks.</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <a href="#request-form" className="rounded-lg border-2 border-white/40 px-6 py-3 font-semibold text-white hover:border-[#d4af37] hover:text-[#d4af37]">
              Book Above
            </a>
            <a href={PHONE_HREF} className="rounded-lg bg-[#d4af37] px-6 py-3 font-bold text-[#1e2833] hover:bg-[#c9a42e]">
              <Phone className="mr-2 inline h-4 w-4" />
              {PHONE}
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
