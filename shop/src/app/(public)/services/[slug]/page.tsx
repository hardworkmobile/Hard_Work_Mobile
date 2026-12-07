import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import BookingRequestForm from "@/components/public/BookingRequestForm";
import { Icon } from "@/components/public/Icon";
import { TrustSignals } from "@/components/public/TrustSignals";
import { SERVICE_DATA, SERVICE_LABELS, PHONE, PHONE_HREF, RATE } from "@/lib/marketing";
import { buildMetadata } from "@/lib/seo";

type Params = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return Object.keys(SERVICE_DATA).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const data = SERVICE_DATA[slug];
  if (!data) return { title: "Service — Hard Work Mobile" };
  return buildMetadata({ title: `${data.eyebrow} — Hard Work Mobile`, description: data.subheadline, path: `/services/${slug}` });
}

const WHY = [
  { icon: "fa-solid fa-car", title: "We Come to You", desc: "Skip the tow truck and the waiting room. We come to your home, office, or wherever your vehicle is parked." },
  { icon: "fa-solid fa-dollar-sign", title: `${RATE} — Competitive Rate`, desc: `At ${RATE}, our labor rate is significantly lower than most area shops — and there's no shop overhead padding the bill.` },
  { icon: "fa-solid fa-file-invoice-dollar", title: "Upfront, Honest Pricing", desc: "You know exactly what you're paying before any work begins. No surprises, no upselling, no tricks." },
  { icon: "fa-solid fa-shield-halved", title: "Quality Guaranteed", desc: "All work comes with our satisfaction guarantee. We stand behind every repair we perform, full stop." },
];

export default async function ServiceLandingPage({ params }: Params) {
  const { slug } = await params;
  const data = SERVICE_DATA[slug];
  if (!data) notFound();

  const { eyebrow, headline, subheadline, services } = data;

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-[#1e2833] text-white">
        <Image src="/images/services-hero.jpg" alt="" fill priority sizes="100vw" className="object-cover" />
        <div className="absolute inset-0 bg-[#12181f]/80" />
        <div className="relative mx-auto max-w-4xl px-4 py-20 text-center sm:px-6 sm:py-24">
          <span className="inline-block rounded-full bg-[#d4af37] px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#1e2833]">
            {eyebrow}
          </span>
          <h1 className="mx-auto mt-5 max-w-3xl text-4xl font-extrabold leading-tight sm:text-5xl">
            {headline[0]}
            <span className="text-[#d4af37]">{headline[1]}</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-gray-300">{subheadline}</p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <a href={PHONE_HREF} className="rounded-lg bg-[#d4af37] px-6 py-3 font-bold text-[#1e2833] hover:bg-[#c9a42e]">
              <Icon icon="fa-solid fa-phone" className="mr-2 inline h-4 w-4" />{PHONE}
            </a>
            <a href="#request-form" className="rounded-lg border-2 border-white/40 px-6 py-3 font-semibold text-white hover:border-[#d4af37] hover:text-[#d4af37]">
              Request Service
            </a>
          </div>
        </div>
      </section>

      {/* Trust bar */}
      <div className="bg-[#d4af37]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-10 gap-y-2 px-4 py-3.5 text-sm font-bold text-[#1e2833]">
          <span><Icon icon="fa-solid fa-car" className="mr-2 inline h-4 w-4" />We Come to You</span>
          <span><Icon icon="fa-solid fa-dollar-sign" className="mr-2 inline h-4 w-4" />{RATE} Labor</span>
          <span><Icon icon="fa-solid fa-file-invoice-dollar" className="mr-2 inline h-4 w-4" />Upfront Pricing</span>
          <span><Icon icon="fa-solid fa-map-location-dot" className="mr-2 inline h-4 w-4" />Chester, Delaware &amp; Montgomery Co.</span>
        </div>
      </div>

      {/* What's included */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <h2 className="text-center text-3xl font-bold text-[#1e2833]">What&apos;s Included</h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-gray-600">
          All services performed at your home, workplace, or anywhere your vehicle is parked.
        </p>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {services.map((s) => (
            <div key={s.title} className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-gray-100">
              <Icon icon={s.icon} className="h-6 w-6 text-[#d4af37]" />
              <h3 className="mt-3 font-bold text-[#1e2833]">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-gray-600">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Why Hard Work Mobile */}
      <section className="bg-[#1e2833] py-16 text-white">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-center text-3xl font-bold">Why Hard Work Mobile?</h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-gray-400">
            The same quality you&apos;d expect from a top-tier shop — delivered to your driveway.
          </p>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {WHY.map((c) => (
              <div key={c.title} className="rounded-xl border border-white/10 bg-white/5 p-6 text-center">
                <Icon icon={c.icon} className="mx-auto h-6 w-6 text-[#d4af37]" />
                <h3 className="mt-3 font-bold">{c.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-gray-400">{c.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Trust signals */}
      <section className="bg-gray-50 px-4 py-12 sm:px-6">
        <TrustSignals />
      </section>

      {/* Service area */}
      <section className="py-16">
        <div className="mx-auto max-w-3xl px-4 text-center sm:px-6">
          <h2 className="text-3xl font-bold text-[#1e2833]">Service Area</h2>
          <p className="mx-auto mt-3 max-w-2xl text-gray-600">Proudly serving Southeast Pennsylvania.</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            {["Chester County, PA", "Delaware County, PA", "Montgomery County, PA"].map((c) => (
              <span key={c} className="rounded-full border-2 border-[#d4af37] bg-white px-5 py-2 text-sm font-semibold text-[#1e2833]">{c}</span>
            ))}
          </div>
          <p className="mt-6 text-sm text-gray-600">
            Not sure if we cover your area? Call us at{" "}
            <a href={PHONE_HREF} className="font-semibold text-[#1e2833] hover:underline">{PHONE}</a>{" "}
            or send a message — we&apos;re happy to check.
          </p>
        </div>
      </section>

      {/* Booking form */}
      <section id="request-form" className="bg-white py-16">
        <div className="mx-auto max-w-2xl px-4 sm:px-6">
          <BookingRequestForm defaultService={SERVICE_LABELS[slug] ?? ""} source={`landing-${slug}`} />
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="bg-[#1e2833] py-14 text-center text-white">
        <div className="mx-auto max-w-3xl px-4">
          <h2 className="text-2xl font-bold">Ready to Get Started?</h2>
          <p className="mt-2 text-gray-400">Book above or give us a call — we&apos;ll get you squared away.</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <a href="#request-form" className="rounded-lg border-2 border-white/40 px-6 py-3 font-semibold text-white hover:border-[#d4af37] hover:text-[#d4af37]">
              Book Above
            </a>
            <a href={PHONE_HREF} className="rounded-lg bg-[#d4af37] px-6 py-3 font-bold text-[#1e2833] hover:bg-[#c9a42e]">
              <Icon icon="fa-solid fa-phone" className="mr-2 inline h-4 w-4" />{PHONE}
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
