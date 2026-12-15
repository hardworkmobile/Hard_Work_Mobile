// Address suggestions via Google Places API (New). Uses the same key as drive
// times (GOOGLE_PLACES_API_KEY); "Places API (New)" must be enabled on it.
// Session tokens group a typing session + the final pick into one billed session.

const KEY = () => process.env.GOOGLE_PLACES_API_KEY ?? "";

export type AddressSuggestion = { placeId: string; text: string; main: string; secondary: string };
export type AddressParts = { line1: string; city: string; state: string; zip: string; full: string };

const tidy = (s: string) => s.replace(/, USA$/, "");

export async function suggestAddresses(input: string, sessionToken: string): Promise<AddressSuggestion[] | null> {
  if (!KEY()) return null;
  try {
    const res = await fetch("https://places.googleapis.com/v1/places:autocomplete", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": KEY() },
      body: JSON.stringify({
        input,
        sessionToken,
        includedRegionCodes: ["us"],
        // Prefer Chester County (Exton) and nearby.
        locationBias: { circle: { center: { latitude: 40.029, longitude: -75.621 }, radius: 50000 } },
      }),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) { console.error("[places] autocomplete", res.status, (await res.text()).slice(0, 200)); return null; }
    const data = (await res.json()) as { suggestions?: { placePrediction?: { placeId: string; text?: { text: string }; structuredFormat?: { mainText?: { text: string }; secondaryText?: { text: string } } } }[] };
    return (data.suggestions ?? []).flatMap((s) => {
      const p = s.placePrediction;
      if (!p?.placeId || !p.text?.text) return [];
      return [{ placeId: p.placeId, text: tidy(p.text.text), main: p.structuredFormat?.mainText?.text ?? p.text.text, secondary: tidy(p.structuredFormat?.secondaryText?.text ?? "") }];
    }).slice(0, 5);
  } catch (err) {
    console.error("[places] autocomplete error", err);
    return null;
  }
}

export async function addressDetails(placeId: string, sessionToken: string): Promise<AddressParts | null> {
  if (!KEY() || !/^[A-Za-z0-9_-]{10,300}$/.test(placeId)) return null;
  try {
    const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?sessionToken=${encodeURIComponent(sessionToken)}`, {
      headers: { "X-Goog-Api-Key": KEY(), "X-Goog-FieldMask": "addressComponents,formattedAddress" },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) { console.error("[places] details", res.status); return null; }
    const d = (await res.json()) as { formattedAddress?: string; addressComponents?: { longText: string; shortText: string; types: string[] }[] };
    const get = (t: string, short = false) => { const c = d.addressComponents?.find((x) => x.types.includes(t)); return c ? (short ? c.shortText : c.longText) : ""; };
    const line1 = [get("street_number"), get("route", true)].filter(Boolean).join(" ") + (get("subpremise") ? ` #${get("subpremise")}` : "");
    const city = get("locality") || get("sublocality") || get("postal_town") || get("administrative_area_level_3");
    return { line1, city, state: get("administrative_area_level_1", true), zip: get("postal_code"), full: tidy(d.formattedAddress ?? "") };
  } catch (err) {
    console.error("[places] details error", err);
    return null;
  }
}
