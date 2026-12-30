import { createServer, type Server } from "node:http";
import type { WorkspaceContext } from "@attentionos/core";

/**
 * The public side of the website desk: serves each site the desk built at `/<name>`, read only. Nothing else is here:
 * no Studio, no forms, no scripts. Started only when the owner sets SITES_DOMAIN, and reached from the internet only
 * through the stack's `sites` web server (Caddy), which adds HTTPS.
 */

const SLUG = /^\/([a-z0-9-]{1,80})\/?$/;
const HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  // A site isn't the business's until they buy it: keep it out of search results until then.
  "x-robots-tag": "noindex",
  "cache-control": "public, max-age=300",
};

const page = (title: string, body: string) =>
  `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title></head><body style="font-family:system-ui,sans-serif;max-width:40rem;margin:4rem auto;padding:0 1.5rem;color:#222"><h1 style="font-size:1.4rem">${title}</h1><p>${body}</p></body></html>`;

export async function siteHtml(ws: WorkspaceContext, slug: string): Promise<string | null> {
  const [row] = await ws.sql<{ site_html: string | null }[]>`
    select site_html from web_leads where workspace_id = ${ws.id} and slug = ${slug} and site_html is not null`.catch(() => []);
  return row?.site_html ?? null;
}

export function createSitesServer(ws: WorkspaceContext, port: number, host = "0.0.0.0"): Promise<{ server: Server; close(): Promise<void> }> {
  const server = createServer(async (req, res) => {
    try {
      if (req.method !== "GET" && req.method !== "HEAD") {
        res.writeHead(405, { allow: "GET, HEAD" }).end();
        return;
      }
      const path = new URL(req.url ?? "/", "http://localhost").pathname;
      if (path === "/healthz") {
        res.writeHead(200, { "content-type": "text/plain" }).end("ok");
        return;
      }
      const m = SLUG.exec(path);
      const html = m ? await siteHtml(ws, m[1]!) : null;
      if (!html) {
        res.writeHead(404, HEADERS).end(page("Nothing here", "This page doesn't exist."));
        return;
      }
      res.writeHead(200, HEADERS).end(req.method === "HEAD" ? undefined : html);
    } catch (err) {
      ws.log.error("sites: a page failed", { error: (err as Error).message });
      res.writeHead(500, { "content-type": "text/plain" }).end("Something went wrong.");
    }
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => resolve({ server, close: () => new Promise<void>((r) => server.close(() => r())) }));
  });
}
