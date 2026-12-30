import { describe, expect, it } from "vitest";
import { parseConfig, silentLogger } from "@attentionos/core";
import { buildDraft, create, createPersonalMail, parseMessage, stripQuoted, type ImapSession } from "../src/index.ts";

const raw = (headers: string[], body: string) => Buffer.from([...headers, "", body].join("\r\n"));
const customer = raw([
  "From: Demo Buyer <buyer@demo.example>",
  "To: help@examplebrand.example",
  "Subject: Where is order #1042?",
  "Date: Mon, 12 Oct 2026 10:00:00 +0000",
  "Message-ID: <abc123@demo.example>",
  "Content-Type: text/plain; charset=utf-8",
], "Hi, I ordered last week and nothing yet.\r\n\r\nOn Sun, 11 Oct 2026 Examplebrand wrote:\r\n> Thanks for your order");
const newsletter = raw([
  "From: News <news@deals.example>", "To: help@examplebrand.example", "Subject: Big sale", "Date: Mon, 12 Oct 2026 11:00:00 +0000",
  "Message-ID: <n1@deals.example>", "List-Unsubscribe: <https://deals.example/u>", "Content-Type: text/plain",
], "50% off");

function setup(sources: Buffer[], secrets: Record<string, string> = { MAILBOX_ADDRESS: "Help@Examplebrand.example", MAILBOX_APP_PASSWORD: "abcd efgh ijkl mnop" }) {
  const seen: { host?: string; user?: string; pass?: string; drafts: string[]; closed: number } = { drafts: [], closed: 0 };
  const session: ImapSession = {
    fetchSince: async () => sources,
    appendDraft: async (s) => void seen.drafts.push(s),
    close: async () => void seen.closed++,
  };
  const mailbox = create({
    secret: (n) => secrets[n],
    config: parseConfig({ providers: { mailbox: "imap" } }),
    log: silentLogger,
    connect: async (o) => { Object.assign(seen, o); return session; },
  });
  return { mailbox: mailbox!, seen };
}

describe("imap mailbox", () => {
  it("is off unless config picks imap", () => {
    expect(create({ secret: () => undefined, config: parseConfig({}), log: silentLogger })).toBeUndefined();
  });

  it("reads messages, marks bulk mail and cuts quoted history", async () => {
    const { mailbox, seen } = setup([newsletter, customer]);
    const msgs = await mailbox.listMessages({ since: "2026-10-12T00:00:00Z" });
    expect(seen).toMatchObject({ host: "imap.gmail.com", user: "help@examplebrand.example", pass: "abcdefghijklmnop", closed: 1 });
    expect(msgs.map((m) => m.from)).toEqual(["buyer@demo.example", "news@deals.example"]);
    expect(msgs[0]).toMatchObject({ fromName: "Demo Buyer", subject: "Where is order #1042?", messageId: "<abc123@demo.example>", bulk: false });
    expect(msgs[0]!.text).toBe("Hi, I ordered last week and nothing yet.");
    expect(msgs[1]!.bulk).toBe(true);
  });

  it("saves a threaded draft and never anything else", async () => {
    const { mailbox, seen } = setup([]);
    await mailbox.saveDraft({ to: "buyer@demo.example", subject: "Where is order #1042?", text: "Hi! It shipped today.\nThanks", inReplyTo: "<abc123@demo.example>" });
    expect(seen.drafts).toHaveLength(1);
    const d = seen.drafts[0]!;
    expect(d).toContain("Subject: Re: Where is order #1042?");
    expect(d).toContain("In-Reply-To: <abc123@demo.example>");
    const parsed = await parseMessage(Buffer.from(d.replace("\r\nTo:", "\r\nMessage-ID: <d1@x.example>\r\nTo:")));
    expect(parsed?.text).toBe("Hi! It shipped today.\nThanks");
  });

  it("refuses a draft with no valid address", async () => {
    const { mailbox } = setup([]);
    await expect(mailbox.saveDraft({ to: "not an address", subject: "x", text: "y" })).rejects.toMatchObject({ code: "invalid_request" });
  });

  it("reports missing setup without connecting", async () => {
    const { mailbox, seen } = setup([], {});
    const h = await mailbox.health();
    expect(h.ok).toBe(false);
    expect(seen.user).toBeUndefined();
  });

  it("strips quoted lines and encodes non-ASCII subjects", () => {
    expect(stripQuoted("Thanks!\n> old\n-----Original Message-----\nmore")).toBe("Thanks!");
    expect(buildDraft("a@b.example", { to: "c@d.example", subject: "Café order", text: "ok" }, new Date(0))).toContain("Subject: =?UTF-8?B?");
  });
});

describe("moving mail to Trash and the personal inbox", () => {
  it("moves messages by Message-ID and never touches bad ids", async () => {
    const moved: string[][] = [];
    const session: ImapSession = {
      fetchSince: async () => [],
      appendDraft: async () => {},
      trashByMessageId: async (ids) => { moved.push(ids); return { trashed: ids.length, notFound: 0 }; },
      close: async () => {},
    };
    const mailbox = create({
      secret: (n) => ({ MAILBOX_ADDRESS: "help@examplebrand.example", MAILBOX_APP_PASSWORD: "pw" })[n],
      config: parseConfig({ providers: { mailbox: "imap" } }),
      log: silentLogger,
      connect: async () => session,
    })!;
    expect(await mailbox.trash!(["<a1@deals.example>", "<a1@deals.example>", "not an id", ""])).toEqual({ trashed: 1, notFound: 0 });
    expect(moved).toEqual([["<a1@deals.example>"]]);
    expect(await mailbox.trash!(["nope"])).toEqual({ trashed: 0, notFound: 0 });
  });

  it("reads the personal inbox with its own secrets, only when chosen", async () => {
    const seen: { user?: string } = {};
    const opts = (personalMail: "imap" | "none") => ({
      secret: (n: string) => ({ PERSONAL_MAIL_ADDRESS: "Owner@Demo.example", PERSONAL_MAIL_APP_PASSWORD: "pw", MAILBOX_ADDRESS: "help@examplebrand.example" })[n],
      config: parseConfig({ providers: { personalMail } }),
      log: silentLogger,
      connect: async (o: { user: string }) => { seen.user = o.user; return { fetchSince: async () => [], appendDraft: async () => {}, close: async () => {} }; },
    });
    expect(createPersonalMail(opts("none"))).toBeUndefined();
    const personal = createPersonalMail(opts("imap"))!;
    expect(personal.address()).toBe("owner@demo.example");
    await personal.listMessages({ since: new Date().toISOString() });
    expect(seen.user).toBe("owner@demo.example");
  });
});
