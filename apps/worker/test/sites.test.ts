import { afterEach, describe, expect, it } from "vitest";
import type { WorkspaceContext } from "@attentionos/core";
import { createSitesServer } from "../src/sites.ts";

let close: (() => Promise<void>) | undefined;
afterEach(async () => {
  await close?.();
  close = undefined;
});

function fakeWs(sites: Record<string, string>): WorkspaceContext {
  const sql = (_s: TemplateStringsArray, ...vals: unknown[]) => {
    const slug = vals.find((v) => typeof v === "string" && v in sites) as string | undefined;
    return Promise.resolve(slug ? [{ site_html: sites[slug] }] : []);
  };
  return { id: "ws1", sql, log: { error() {}, warn() {}, info() {} } } as unknown as WorkspaceContext;
}

async function start(sites: Record<string, string>) {
  const s = await createSitesServer(fakeWs(sites), 0, "127.0.0.1");
  close = s.close;
  const addr = s.server.address();
  return `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
}

describe("public sites server", () => {
  it("serves a built site by name, locked down and kept out of search", async () => {
    const base = await start({ "demo-towing-co": "<!DOCTYPE html><p>Demo</p>" });
    const res = await fetch(`${base}/demo-towing-co`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Demo");
    expect(res.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(res.headers.get("x-robots-tag")).toBe("noindex");
  });

  it("answers nothing else: unknown names, odd paths and writes", async () => {
    const base = await start({ "demo-towing-co": "x" });
    expect((await fetch(`${base}/other`)).status).toBe(404);
    expect((await fetch(`${base}/../etc/passwd`)).status).toBe(404);
    expect((await fetch(`${base}/`)).status).toBe(404);
    expect((await fetch(`${base}/demo-towing-co`, { method: "POST", body: "x" })).status).toBe(405);
  });
});
