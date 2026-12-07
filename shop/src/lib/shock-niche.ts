// Content + commitments for the shock/strut replacement niche page (/shocks).
// Kept in one place so the page, sitemap, ads copy and future niche pages
// quote the same numbers.

export const SHOCKS_PRICE = "$500";

// Labor only — the customer buys the shocks/struts (we help pick them), so the
// parts warranty belongs to the parts supplier/manufacturer.
export const SHOCKS_PRICE_NOTE = "flat labor for all four";

// Workmanship warranty on our labor (36 months / 60,000 miles). Change it
// here if the commitment ever changes.
export const WORKMANSHIP_WARRANTY = "3 years / 60,000 miles";

export type Faq = { q: string; a: string };

export const SHOCKS_FAQ: Faq[] = [
  {
    q: "What is a “quick strut,” and why do you avoid them?",
    a: "A quick strut is a pre-assembled unit: new strut, new spring and new mount in one box, so a shop can swap it without compressing your springs. It's fast and convenient, which is why many shops use them. The trade-off is that they're built to a price. They can have different spring rates and valving than your car's original assembly, and they're widely known in the trade for a harsher or floatier ride and a shorter life. We'd rather rebuild the original assembly around a quality shock.",
  },
  {
    q: "What do you do differently?",
    a: "We remove the strut assembly, safely compress the coil spring, fit a high-quality shock or strut cartridge and new mounts, and reassemble it with your car's own spring. That's the same approach the factory takes, so the car rides and handles the way it was designed to. It takes more labor than bolting in a quick strut, and that labor is what the flat price covers.",
  },
  {
    q: "Do you replace the strut mounts too?",
    a: "Always, wherever your vehicle has them. Strut mounts and bearings wear alongside the shocks, and once the assembly is apart it's the right time to replace them. Putting old mounts under brand-new shocks means noise, vague steering and a shorter life for the new parts. Installing new mounts is included in the flat labor. You buy the mounts along with the shocks, and we'll tell you exactly which ones your car needs.",
  },
  {
    q: "Does the $500 include parts?",
    a: "No. The $500 is flat labor for all four corners. You buy the shocks or struts and the mounts, and we help you research and pick high-quality ones for your specific vehicle so you're not guessing. Because you buy them directly, the parts warranty is handled by the manufacturer or the supplier you buy from.",
  },
  {
    q: "Which shocks and struts should I buy?",
    a: "It depends on your vehicle and how you drive, so we'll walk you through the best options once you request a quote. The goal is OEM-level quality or better, not whatever happens to be cheapest online.",
  },
  {
    q: "What vehicles do you NOT do this on?",
    a: "We don't take this job on vehicles with air suspension or on commercial trucks. If you're not sure whether your vehicle qualifies, call or mention it in the form and we'll tell you honestly.",
  },
  {
    q: "What if I only need two shocks, not four?",
    a: "The flat $500 rate is for replacing all four. If you only need a pair, call or mention it in the form and we'll quote it separately. Shocks and struts should always be replaced at least in pairs, both on the same axle, so the car rides evenly.",
  },
  {
    q: "Will I need an alignment afterward?",
    a: "Often, yes. A wheel alignment is normally recommended after replacing struts because the assembly comes apart. Alignments need a shop alignment rack, so they can't be done in your driveway. It's a separate stop and isn't part of the $500.",
  },
  {
    q: "What if you find something else worn out while the suspension is apart?",
    a: "We'll show you and quote it separately before doing anything. Seized or broken hardware and worn control-arm bushings or ball joints are the usual suspects. Nothing gets added to the job without your approval and a price first.",
  },
  {
    q: "How do I know my shocks are worn?",
    a: "Common signs are a bouncy or floaty ride, the nose diving when you brake, clunking over bumps, uneven tire wear, and fluid leaking down the body of the shock or strut. If any of those sound familiar, request a quote and we'll confirm before you commit to anything.",
  },
  {
    q: "What warranty do you give?",
    a: `Our labor is covered by a ${WORKMANSHIP_WARRANTY} workmanship warranty. If something we installed or assembled fails because of our work, we'll make it right. The parts themselves are covered by the manufacturer's or supplier's warranty.`,
  },
];
