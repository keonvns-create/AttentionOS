import type { PlaceListing } from "@attentionos/core";

/** Links that are a profile on someone else's site, not the business's own website. */
const NOT_A_WEBSITE = [
  "facebook.com", "fb.com", "fb.me", "instagram.com", "yelp.com", "linktr.ee", "nextdoor.com", "tiktok.com", "x.com",
  "twitter.com", "business.site", "g.page", "maps.app.goo.gl", "google.com", "thumbtack.com", "angi.com", "homeadvisor.com",
  "yellowpages.com", "bbb.org", "linkedin.com", "youtube.com", "wa.me", "booksy.com", "square.site",
];

export type WebsiteCheck = { has: boolean; why?: string };

/** Whether the listing's website is the business's own site. A Facebook page or a Yelp profile is not. */
export function ownWebsite(url: string | undefined): WebsiteCheck {
  if (!url?.trim()) return { has: false, why: "No website on the listing" };
  let host: string;
  try {
    host = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return { has: false, why: "The listing's website link is broken" };
  }
  const profile = NOT_A_WEBSITE.find((d) => host === d || host.endsWith(`.${d}`));
  if (profile) return { has: false, why: `The listing only links to ${profile}` };
  return { has: true };
}

const normal = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export type Candidate = { listing: PlaceListing; search: string; why: string };

/**
 * Picks the businesses worth building a site for: open, a phone to text, real customers (reviews and rating), no
 * website of their own, not a chain (the same name twice in one search), not already found. Most-reviewed first.
 */
export function pickLeads(
  found: { search: string; listings: PlaceListing[] }[],
  opts: { minReviews: number; minRating: number; known: Set<string>; limit: number },
): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<string>();
  for (const { search, listings } of found) {
    const names = new Map<string, number>();
    for (const l of listings) names.set(normal(l.name), (names.get(normal(l.name)) ?? 0) + 1);
    for (const l of listings) {
      if (seen.has(l.id) || opts.known.has(l.id)) continue;
      if (l.status && l.status !== "OPERATIONAL") continue;
      if (!l.phone) continue;
      if ((names.get(normal(l.name)) ?? 0) > 1) continue;
      if ((l.reviewCount ?? 0) < opts.minReviews || (l.rating ?? 0) < opts.minRating) continue;
      const site = ownWebsite(l.website);
      if (site.has) continue;
      seen.add(l.id);
      out.push({ listing: l, search, why: site.why ?? "No website" });
    }
  }
  return out.sort((a, b) => (b.listing.reviewCount ?? 0) - (a.listing.reviewCount ?? 0) || (b.listing.rating ?? 0) - (a.listing.rating ?? 0)).slice(0, opts.limit);
}

/** The kinds of business searched tonight: `count` of them, moving along the list one night at a time. */
export function categoriesForNight(categories: string[], count: number, day: string): string[] {
  if (!categories.length) return [];
  const n = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  const take = Math.min(count, categories.length);
  const start = (((n * take) % categories.length) + categories.length) % categories.length;
  return Array.from({ length: take }, (_, i) => categories[(start + i) % categories.length]!);
}

/** A short web-address-safe name: "Demo Towing Co" in "Chula Vista, CA" → "demo-towing-co-chula-vista". */
export function slugFor(name: string, area: string, taken: Set<string>): string {
  const city = area.split(",")[0] ?? "";
  const base = `${name} ${city}`.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/g, "") || "site";
  let slug = base;
  for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;
  return slug;
}
