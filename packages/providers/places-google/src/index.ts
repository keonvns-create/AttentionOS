import { z } from "zod";
import { ProviderError, type AttentionOSConfig, type Logger, type PlaceListing, type Places, type ProviderHealth } from "@attentionos/core";
import { HttpClient, type FetchLike } from "@attentionos/provider-shared";

/**
 * Google Maps listings through the Places API (New), read only. The website desk searches listings by category and
 * area and keeps the ones with no website. It can't change a listing or contact anyone.
 *
 * Auth: `GOOGLE_PLACES_API_KEY` (Google Cloud console, Places API (New) switched on). Cost: one Text Search request
 * per page of up to 20 listings; Google's monthly free usage covers a few hundred pages.
 */

export const PLACES_SECRETS = { key: "GOOGLE_PLACES_API_KEY" } as const;
const PROVIDER = "places-google";
const BASE = "https://places.googleapis.com";
const MAX_RESULTS = 60;

/** Only the fields the desk uses: Google bills by the fields asked for. */
export const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.primaryTypeDisplayName",
  "places.types",
  "places.nationalPhoneNumber",
  "places.formattedAddress",
  "places.websiteUri",
  "places.googleMapsUri",
  "places.rating",
  "places.userRatingCount",
  "places.regularOpeningHours.weekdayDescriptions",
  "places.businessStatus",
  "places.location",
  "places.reviews",
  "nextPageToken",
].join(",");

export type PlacesCreateOptions = {
  secret(name: string): string | undefined;
  config: AttentionOSConfig;
  log: Logger;
  fetch?: FetchLike;
  sleep?: (ms: number) => Promise<void>;
};

const text = z.looseObject({ text: z.string() });
const placeSchema = z.looseObject({
  id: z.string(),
  displayName: text.nullish(),
  primaryTypeDisplayName: text.nullish(),
  types: z.array(z.string()).nullish(),
  nationalPhoneNumber: z.string().nullish(),
  formattedAddress: z.string().nullish(),
  websiteUri: z.string().nullish(),
  googleMapsUri: z.string().nullish(),
  rating: z.number().nullish(),
  userRatingCount: z.number().nullish(),
  regularOpeningHours: z.looseObject({ weekdayDescriptions: z.array(z.string()).nullish() }).nullish(),
  businessStatus: z.string().nullish(),
  location: z.looseObject({ latitude: z.number(), longitude: z.number() }).nullish(),
  reviews: z.array(z.looseObject({ rating: z.number().nullish(), text: text.nullish(), originalText: text.nullish() })).nullish(),
});
const pageSchema = z.looseObject({ places: z.array(placeSchema).default([]), nextPageToken: z.string().nullish() });

export function toListing(p: z.output<typeof placeSchema>): PlaceListing | null {
  const name = p.displayName?.text?.trim();
  if (!name) return null;
  const reviews = (p.reviews ?? [])
    .map((r) => ({ rating: r.rating ?? undefined, text: (r.text?.text ?? r.originalText?.text ?? "").trim() }))
    .filter((r) => r.text)
    .slice(0, 5)
    .map((r) => (r.rating === undefined ? { text: r.text } : { rating: r.rating, text: r.text }));
  const out: PlaceListing = { id: p.id, name, types: p.types ?? [] };
  if (p.primaryTypeDisplayName?.text) out.category = p.primaryTypeDisplayName.text;
  if (p.nationalPhoneNumber) out.phone = p.nationalPhoneNumber;
  if (p.formattedAddress) out.address = p.formattedAddress;
  if (p.websiteUri) out.website = p.websiteUri;
  if (p.googleMapsUri) out.mapsUrl = p.googleMapsUri;
  if (typeof p.rating === "number") out.rating = p.rating;
  if (typeof p.userRatingCount === "number") out.reviewCount = p.userRatingCount;
  if (p.regularOpeningHours?.weekdayDescriptions?.length) out.hours = p.regularOpeningHours.weekdayDescriptions;
  if (p.businessStatus) out.status = p.businessStatus;
  if (p.location) {
    out.lat = p.location.latitude;
    out.lng = p.location.longitude;
  }
  if (reviews.length) out.reviews = reviews;
  return out;
}

export function createGooglePlaces(opts: PlacesCreateOptions): Places {
  const key = opts.secret(PLACES_SECRETS.key)?.trim();
  const http = new HttpClient({
    provider: PROVIDER, baseUrl: BASE, log: opts.log, fetch: opts.fetch, sleep: opts.sleep, maxRetries: 3, minSpacingMs: 250,
    headers: () => ({ "X-Goog-Api-Key": key ?? "", "X-Goog-FieldMask": FIELD_MASK, "content-type": "application/json" }),
    describeError: (status, body) => {
      const err = body && typeof body === "object" && "error" in body ? (body as { error?: { message?: string; status?: string } }).error : undefined;
      if (status === 401 || status === 403 || err?.status === "PERMISSION_DENIED")
        return { code: "auth", message: "Google refused the map listings key. Check GOOGLE_PLACES_API_KEY and that Places API (New) is on." };
      if (status === 429 || err?.status === "RESOURCE_EXHAUSTED") return { code: "budget_exceeded", message: "Out of Google map listing searches for now." };
      return err?.message ? { message: err.message } : {};
    },
  });
  const need = () => {
    if (!key) throw new ProviderError(PROVIDER, "auth", `No map listings key. Add ${PLACES_SECRETS.key} in Studio → Settings → Connections.`);
  };

  return {
    id: "google",

    async search(query, o = {}) {
      need();
      const limit = Math.min(MAX_RESULTS, Math.max(1, Math.round(o.limit ?? 20)));
      const out: PlaceListing[] = [];
      const seen = new Set<string>();
      let pageToken: string | undefined;
      do {
        const page = await http.request("POST", "/v1/places:searchText", {
          body: { textQuery: query, pageSize: Math.min(20, limit - out.length), ...(pageToken ? { pageToken } : {}) },
          schema: pageSchema,
        });
        for (const p of page.places) {
          const l = toListing(p);
          if (l && !seen.has(l.id)) {
            seen.add(l.id);
            out.push(l);
          }
        }
        pageToken = page.nextPageToken ?? undefined;
      } while (pageToken && out.length < limit);
      return out.slice(0, limit);
    },

    async health(): Promise<ProviderHealth> {
      if (!key) return { ok: false, detail: "No map listings key", fix: `Add ${PLACES_SECRETS.key} from the Google Cloud console (Studio → Settings → Connections)` };
      return { ok: true, detail: "Key saved. It's checked on the first search, so this check costs nothing." };
    },
  };
}

/** Picks the adapter from `config.providers.places`; `none` means no map listings are connected. */
export function create(opts: PlacesCreateOptions): Places | undefined {
  return opts.config.providers.places === "google" ? createGooglePlaces(opts) : undefined;
}
export const createPlaces = create;
