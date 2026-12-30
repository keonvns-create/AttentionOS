import { requireSession } from "@/server/auth";
import { workspace } from "@/server/workspace";

/**
 * Shows a site the website desk built, as the business would see it. The page is plain HTML made by code with every
 * outside word escaped; it is still served with a policy that blocks scripts, frames and outside files.
 */
export const dynamic = "force-dynamic";

const SLUG = /^[a-z0-9-]{1,80}$/;

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  await requireSession();
  const { slug } = await params;
  if (!SLUG.test(slug)) return new Response("Not found", { status: 404 });
  const ws = workspace();
  const [row] = await ws.sql<{ site_html: string | null }[]>`
    select site_html from web_leads where workspace_id = ${ws.id} and slug = ${slug}`.catch(() => []);
  if (!row?.site_html) return new Response("No site with that name yet", { status: 404, headers: { "cache-control": "no-store" } });
  return new Response(row.site_html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'self'",
      "x-content-type-options": "nosniff",
    },
  });
}
