import Link from "next/link";
import { SHOCKS_PRICE, SHOCKS_PRICE_NOTE, WORKMANSHIP_WARRANTY } from "@/lib/shock-niche";

/** Featured shock & strut offer, linking to /shocks. Used on the homepage and services page. */
export function FeaturedShocks({ className = "" }: { className?: string }) {
  return (
    <Link
      href="/shocks"
      className={`group flex flex-col gap-4 rounded-2xl bg-[#1e2833] p-6 text-white shadow-lg transition-all hover:-translate-y-1 hover:shadow-xl sm:flex-row sm:items-center sm:justify-between sm:p-8 ${className}`}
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
  );
}
