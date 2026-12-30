import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ProviderError, parseConfig, silentLogger } from "@attentionos/core";
import { create, FIELD_MASK } from "../src/index.ts";
import { fakeFetch, fixture, noSleep, type Route } from "./fake-fetch.ts";

const dir = fileURLToPath(new URL("./fixtures", import.meta.url));

function setup(routes: Route[], key: string | undefined = "test-key", places: "google" | "none" = "google") {
  const ff = fakeFetch(routes);
  const provider = create({ secret: (n) => (n === "GOOGLE_PLACES_API_KEY" ? key : undefined), config: parseConfig({ providers: { places } }), log: silentLogger, fetch: ff.fetch, sleep: noSleep().sleep });
  return { provider, calls: ff.calls };
}

const pages: Route = { method: "POST", match: "/v1/places:searchText", respond: [{ body: fixture(dir, "search-page1.json") }, { body: fixture(dir, "search-page2.json") }] };

describe("Google map listings", () => {
  it("is off unless chosen", () => {
    expect(setup([], "k", "none").provider).toBeUndefined();
  });

  it("searches by text, follows pages and keeps each listing once", async () => {
    const { provider, calls } = setup([pages]);
    const found = await provider!.search("tow truck in Exampletown, CA", { limit: 40 });
    expect(found.map((p) => p.id)).toEqual(["place-demo-1", "place-demo-2", "place-demo-4"]);
    expect(calls).toHaveLength(2);
    expect(calls[0]!.headers["x-goog-api-key"]).toBe("test-key");
    expect(calls[0]!.headers["x-goog-fieldmask"]).toBe(FIELD_MASK);
    expect(calls[0]!.body).toEqual({ textQuery: "tow truck in Exampletown, CA", pageSize: 20 });
    expect(calls[1]!.body).toEqual({ textQuery: "tow truck in Exampletown, CA", pageSize: 20, pageToken: "page-2" });
  });

  it("turns a listing into plain fields and drops empty reviews", async () => {
    const { provider } = setup([pages]);
    const [first, second] = await provider!.search("tow truck", { limit: 3 });
    expect(first).toEqual({
      id: "place-demo-1", name: "Demo Towing Co", category: "Towing service", types: ["towing_service", "point_of_interest"],
      phone: "(555) 010-0101", address: "100 Example St, Exampletown, CA 90000, USA", mapsUrl: "https://maps.example/place-demo-1", // brand-literal-guard: allow (555-01xx is the made-up range)
      rating: 4.8, reviewCount: 57, hours: ["Monday: Open 24 hours", "Tuesday: Open 24 hours"], status: "OPERATIONAL", lat: 32.64, lng: -117.08,
      reviews: [{ rating: 5, text: "Came out fast at 2am and was fair on price." }, { rating: 4, text: "Friendly driver." }],
    });
    expect(second!.website).toBe("https://towpros.example");
  });

  it("stops at the limit without asking for another page", async () => {
    const { provider, calls } = setup([pages]);
    expect(await provider!.search("tow truck", { limit: 1 })).toHaveLength(1);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.body).toEqual({ textQuery: "tow truck", pageSize: 1 });
  });

  it("explains a missing or refused key", async () => {
    const none = setup([pages], "");
    await expect(none.provider!.search("x")).rejects.toBeInstanceOf(ProviderError);
    expect((await none.provider!.health()).ok).toBe(false);
    const refused = setup([{ method: "POST", match: "/v1/places:searchText", respond: { status: 403, body: { error: { status: "PERMISSION_DENIED", message: "nope" } } } }]);
    await expect(refused.provider!.search("x")).rejects.toThrow(/GOOGLE_PLACES_API_KEY/);
  });
});
