// Federal safety recalls from NHTSA for a year/make/model. Cached for a day.
// NHTSA's public API is by model, not VIN, so these are recalls that *may* apply;
// whether a specific car was already fixed is checked with its VIN at nhtsa.gov.

export type Recall = {
  campaign: string;
  reported: string | null;
  component: string;
  summary: string;
  consequence: string;
  remedy: string;
  parkIt: boolean;
};

type Raw = {
  NHTSACampaignNumber?: string; ReportReceivedDate?: string; Component?: string; Summary?: string;
  Consequence?: string; Remedy?: string; parkIt?: boolean; parkOutSide?: boolean;
};

export const NHTSA_RECALLS_PAGE = "https://www.nhtsa.gov/recalls";

/** Recalls for this model, newest first. Null when NHTSA can't be reached (show nothing, not "no recalls"). */
export async function getRecalls(year: number, make: string, model: string): Promise<Recall[] | null> {
  if (!year || !make.trim() || !model.trim()) return [];
  const url = `https://api.nhtsa.gov/recalls/recallsByVehicle?make=${encodeURIComponent(make.trim())}&model=${encodeURIComponent(model.trim())}&modelYear=${year}`;
  try {
    const res = await fetch(url, { next: { revalidate: 86400 }, signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { results?: Raw[] };
    const seen = new Set<string>();
    return (data.results ?? [])
      .filter((r) => r.NHTSACampaignNumber && !seen.has(r.NHTSACampaignNumber) && seen.add(r.NHTSACampaignNumber))
      .map((r) => ({
        campaign: r.NHTSACampaignNumber!,
        reported: r.ReportReceivedDate ?? null,
        component: (r.Component ?? "").replace(/:/g, " › "),
        summary: r.Summary ?? "",
        consequence: r.Consequence ?? "",
        remedy: r.Remedy ?? "",
        parkIt: !!(r.parkIt || r.parkOutSide),
      }))
      .sort((a, b) => b.campaign.localeCompare(a.campaign));
  } catch {
    return null;
  }
}
