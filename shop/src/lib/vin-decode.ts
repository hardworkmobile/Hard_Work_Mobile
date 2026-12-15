// Browser-side VIN decode through NHTSA's free vPIC service.

export const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/i;

const titleCase = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\bBmw\b|\bGmc\b|\bRam\b/g, (m) => m.toUpperCase());

export type DecodedVin = { vin: string; year: number; make: string; model: string; trim: string | null };

/** Decoded year/make/model/trim, or null when the VIN can't be read or the service is down. */
export async function decodeVin(raw: string): Promise<DecodedVin | null> {
  const vin = raw.trim().toUpperCase();
  if (!VIN_PATTERN.test(vin)) return null;
  try {
    const res = await fetch(`https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${encodeURIComponent(vin)}?format=json`);
    const r = ((await res.json()).Results?.[0] ?? {}) as Record<string, string>;
    const year = parseInt(r.ModelYear, 10);
    if (!r.Make || !r.Model || !year) return null;
    return { vin, year, make: titleCase(r.Make), model: r.Model, trim: r.Trim || null };
  } catch {
    return null;
  }
}
