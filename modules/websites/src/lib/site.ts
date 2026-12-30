import type { PlaceListing } from "@attentionos/core";
import type { SiteCopy } from "./schema.ts";

/** Colours by kind of business: [deep, accent, soft]. */
const PALETTES: [RegExp, [string, string, string]][] = [
  [/tow|roadside|wreck/i, ["#16181d", "#f5a524", "#fff6e5"]],
  [/plumb|drain|water heater/i, ["#0c2a4a", "#1e88e5", "#e8f3fd"]],
  [/lock/i, ["#1b2230", "#d4a72c", "#fbf5e3"]],
  [/mechanic|auto|car|tire|brake/i, ["#1d1f24", "#e5483d", "#fdeceb"]],
  [/landscap|lawn|garden|tree/i, ["#123524", "#3fa34d", "#eaf6ec"]],
  [/clean|maid|janitor/i, ["#0e3a3f", "#1fb5a8", "#e6f7f5"]],
  [/electric/i, ["#1a1d2b", "#f2c230", "#fdf8e2"]],
  [/roof|construct|contract|handyman|paint/i, ["#2a211b", "#d9733b", "#fbefe7"]],
];
const DEFAULT_PALETTE: [string, string, string] = ["#14213d", "#3a6ff7", "#ecf1fe"];

export function paletteFor(kind: string): [string, string, string] {
  return PALETTES.find(([re]) => re.test(kind))?.[1] ?? DEFAULT_PALETTE;
}

export function esc(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** "+16195550101" style digits for a tel: link; empty when the phone has too few digits. */
export function telHref(phone: string | undefined): string {
  const digits = (phone ?? "").replace(/[^\d+]/g, "");
  if (digits.replace(/\D/g, "").length < 7) return "";
  return digits.startsWith("+") ? digits : digits.length === 10 ? `+1${digits}` : digits;
}

/** Only http(s) links from the listing go on the page. */
function safeUrl(url: string | undefined): string {
  if (!url) return "";
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : "";
  } catch {
    return "";
  }
}

const stars = (n: number) => "★★★★★".slice(0, Math.max(0, Math.min(5, Math.round(n)))) + "☆☆☆☆☆".slice(0, 5 - Math.max(0, Math.min(5, Math.round(n))));

export type SiteOptions = { kind: string; area: string; year: number; madeBy?: string };

/** One self-contained page (no outside files, no scripts): code lays it out, every word from outside is escaped. */
export function renderSite(copy: SiteCopy, listing: PlaceListing, opts: SiteOptions): string {
  const [deep, accent, soft] = paletteFor(`${opts.kind} ${listing.category ?? ""}`);
  const name = esc(listing.name);
  const tel = telHref(listing.phone);
  const phone = listing.phone ? esc(listing.phone) : "";
  const maps = safeUrl(listing.mapsUrl);
  const call = (cls: string) => (tel ? `<a class="${cls}" href="tel:${esc(tel)}">${esc(copy.callToAction)}${phone ? ` · ${phone}` : ""}</a>` : "");
  const reviews = (listing.reviews ?? []).filter((r) => (r.rating ?? 5) >= 4 && r.text.length >= 15).slice(0, 3);
  const rating =
    listing.rating && listing.reviewCount
      ? `<p class="rating"><span class="stars" aria-hidden="true">${stars(listing.rating)}</span> ${listing.rating.toFixed(1)} from ${listing.reviewCount} Google reviews</p>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(copy.seoTitle)}</title>
<meta name="description" content="${esc(copy.seoDescription)}">
<meta name="theme-color" content="${deep}">
<style>
:root{--deep:${deep};--accent:${accent};--soft:${soft};--ink:#1c1f26;--muted:#5b6170}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;color:var(--ink);line-height:1.55;background:#fff}
a{color:inherit}
.wrap{max-width:1040px;margin:0 auto;padding:0 22px}
header.top{position:sticky;top:0;z-index:5;background:rgba(255,255,255,.94);backdrop-filter:blur(8px);border-bottom:1px solid #eceef2}
header.top .wrap{display:flex;align-items:center;justify-content:space-between;height:62px;gap:12px}
.brand{font-weight:800;letter-spacing:-.02em;font-size:1.06rem;text-decoration:none}
.brand i{display:inline-block;width:10px;height:10px;border-radius:3px;background:var(--accent);margin-right:8px;vertical-align:1px}
.btn{display:inline-block;background:var(--accent);color:#fff;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:12px;box-shadow:0 6px 18px rgba(0,0,0,.14)}
.btn.small{padding:9px 14px;border-radius:10px;font-size:.92rem;box-shadow:none}
.btn.ghost{background:transparent;color:#fff;border:2px solid rgba(255,255,255,.55);box-shadow:none}
.hero{background:radial-gradient(1200px 500px at 85% -10%,color-mix(in srgb,var(--accent) 38%,transparent),transparent),var(--deep);color:#fff;padding:76px 0 84px}
.hero h1{font-size:clamp(2rem,5.4vw,3.4rem);line-height:1.08;letter-spacing:-.03em;margin:0 0 16px;max-width:16ch}
.hero p.sub{font-size:1.14rem;opacity:.9;max-width:44ch;margin:0 0 28px}
.hero .ctas{display:flex;flex-wrap:wrap;gap:12px}
.rating{margin:26px 0 0;font-size:.95rem;opacity:.92}.stars{color:var(--accent);letter-spacing:2px;margin-right:6px}
section{padding:68px 0}
h2{font-size:clamp(1.5rem,3.4vw,2.1rem);letter-spacing:-.02em;margin:0 0 24px}
.grid{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(230px,1fr))}
.card{background:#fff;border:1px solid #e8eaef;border-radius:16px;padding:22px}
.card h3{margin:0 0 6px;font-size:1.08rem}.card p{margin:0;color:var(--muted)}
.card .dot{width:36px;height:36px;border-radius:10px;background:var(--soft);display:grid;place-items:center;margin-bottom:12px;color:var(--accent);font-weight:800}
.soft{background:var(--soft)}
.about{display:grid;gap:28px;grid-template-columns:1.3fr 1fr;align-items:start}
.about p{font-size:1.08rem;margin:0}
blockquote{margin:0;background:#fff;border-radius:16px;padding:20px 22px;border:1px solid #e8eaef}
blockquote p{margin:0 0 8px}blockquote cite{font-style:normal;color:var(--muted);font-size:.9rem}
.info{display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(260px,1fr))}
.info ul{list-style:none;padding:0;margin:0}.info li{padding:6px 0;border-bottom:1px dashed #e3e6ec;color:var(--muted)}
.final{background:var(--deep);color:#fff;text-align:center;padding:64px 0}
.final h2{margin-bottom:18px}
footer{padding:26px 0 96px;color:var(--muted);font-size:.86rem;text-align:center}
.callbar{position:fixed;left:12px;right:12px;bottom:12px;z-index:9;display:none}
.callbar a{display:block;text-align:center}
@media (max-width:760px){.about{grid-template-columns:1fr}.callbar{display:block}header.top .btn{display:none}.hero{padding:56px 0 64px}}
</style>
</head>
<body>
<header class="top"><div class="wrap"><a class="brand" href="#top"><i></i>${name}</a>${call("btn small")}</div></header>
<main id="top">
<section class="hero"><div class="wrap">
<h1>${esc(copy.headline)}</h1>
<p class="sub">${esc(copy.subheadline)}</p>
<div class="ctas">${call("btn")}${maps ? `<a class="btn ghost" href="${esc(maps)}" rel="noopener">Get directions</a>` : ""}</div>
${rating}
</div></section>
<section id="services"><div class="wrap">
<h2>What we do</h2>
<div class="grid">${copy.services
    .map((s, i) => `<div class="card"><div class="dot">${i + 1}</div><h3>${esc(s.name)}</h3><p>${esc(s.blurb)}</p></div>`)
    .join("")}</div>
</div></section>
<section class="soft" id="about"><div class="wrap about">
<div><h2>About ${name}</h2><p>${esc(copy.about)}</p></div>
${reviews.length ? `<div class="grid" style="grid-template-columns:1fr">${reviews.map((r) => `<blockquote><p>“${esc(r.text.length > 280 ? `${r.text.slice(0, 277).trimEnd()}…` : r.text)}”</p><cite>${r.rating ? `${stars(r.rating)} · ` : ""}Google review</cite></blockquote>`).join("")}</div>` : ""}
</div></section>
<section id="visit"><div class="wrap info">
<div class="card"><h3>Call or text</h3><p>${phone ? `<a href="tel:${esc(tel)}">${phone}</a>` : "Use the button above"}</p>${listing.address ? `<h3 style="margin-top:16px">Where we are</h3><p>${esc(listing.address)}</p>` : `<h3 style="margin-top:16px">Where we work</h3><p>${esc(opts.area)} and nearby</p>`}</div>
${listing.hours?.length ? `<div class="card"><h3>Hours</h3><ul>${listing.hours.map((h) => `<li>${esc(h)}</li>`).join("")}</ul></div>` : ""}
</div></section>
<section class="final"><div class="wrap"><h2>Call ${name} today</h2>${call("btn")}</div></section>
</main>
<footer><div class="wrap">© ${opts.year} ${name}${opts.madeBy ? ` · Site by ${esc(opts.madeBy)}` : ""}</div></footer>
${tel ? `<div class="callbar">${call("btn")}</div>` : ""}
</body>
</html>
`;
}
