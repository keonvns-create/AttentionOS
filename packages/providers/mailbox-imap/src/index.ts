import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import {
  ProviderError,
  type AttentionOSConfig,
  type Logger,
  type MailDraft,
  type MailMessage,
  type Mailbox,
  type ProviderHealth,
} from "@attentionos/core";

/**
 * The owner's customer inbox over IMAP (Gmail by default). Reads new mail and saves reply drafts into the
 * mailbox's own Drafts folder. It has no way to send: the owner sends from their mail app.
 *
 * Secrets (workspace `.env`): `MAILBOX_ADDRESS`, `MAILBOX_APP_PASSWORD` (for Gmail an app password, which needs
 * 2-Step Verification), optional `MAILBOX_IMAP_HOST` (default `imap.gmail.com`, port 993, TLS).
 */

export const MAILBOX_SECRETS = { address: "MAILBOX_ADDRESS", password: "MAILBOX_APP_PASSWORD", host: "MAILBOX_IMAP_HOST" } as const;
const PROVIDER = "mailbox-imap";
const MAX_SOURCE_BYTES = 2_000_000;

/** The few IMAP calls this adapter makes, so tests can stand in for a server. */
export type ImapSession = {
  /** Raw RFC 822 sources of INBOX messages received on or after `since`. */
  fetchSince(since: Date, limit: number): Promise<Buffer[]>;
  /** Appends a message to the Drafts folder, flagged as a draft. */
  appendDraft(source: string): Promise<void>;
  close(): Promise<void>;
};
export type ImapConnect = (opts: { host: string; user: string; pass: string }) => Promise<ImapSession>;

export type MailboxCreateOptions = {
  secret(name: string): string | undefined;
  config: AttentionOSConfig;
  log: Logger;
  /** Injectable for tests. */
  connect?: ImapConnect;
};

const connectImap: ImapConnect = async ({ host, user, pass }) => {
  const client = new ImapFlow({ host, port: 993, secure: true, auth: { user, pass }, logger: false });
  await client.connect();
  return {
    async fetchSince(since, limit) {
      const lock = await client.getMailboxLock("INBOX");
      try {
        const uids = (await client.search({ since }, { uid: true })) || [];
        const pick = uids.slice(-limit);
        if (!pick.length) return [];
        const out: Buffer[] = [];
        for await (const msg of client.fetch(pick, { source: { maxLength: MAX_SOURCE_BYTES } }, { uid: true })) {
          if (msg.source) out.push(msg.source);
        }
        return out;
      } finally {
        lock.release();
      }
    },
    async appendDraft(source) {
      const boxes = await client.list();
      const drafts = boxes.find((b) => b.specialUse === "\\Drafts")?.path ?? "Drafts";
      await client.append(drafts, source, ["\\Draft", "\\Seen"]);
    },
    async close() {
      await client.logout().catch(() => client.close());
    },
  };
};

const addr = (a: { address?: string; name?: string } | undefined) => a?.address?.toLowerCase();

/** Cuts quoted history ("On Mon, X wrote:" and "> " lines) so only the new part reaches the desk. */
export function stripQuoted(text: string): string {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  for (const line of lines) {
    if (/^On .{4,200}wrote:\s*$/.test(line.trim()) || /^-{2,}\s*Original Message\s*-{2,}/i.test(line.trim()) || /^From: .+/.test(line) && out.length > 2) break;
    if (line.startsWith(">")) continue;
    out.push(line);
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export async function parseMessage(source: Buffer): Promise<MailMessage | null> {
  const m = await simpleParser(source, { skipImageLinks: true, skipTextToHtml: true });
  const from = m.from?.value?.[0];
  if (!m.messageId || !addr(from)) return null;
  const toList = ([] as { value: { address?: string }[] }[]).concat((m.to as never) ?? []).flatMap((t) => t.value.map((v) => v.address?.toLowerCase() ?? "")).filter(Boolean);
  const headers = m.headers;
  const bulk = headers.has("list") || headers.has("list-unsubscribe") || headers.has("list-id") || /^(bulk|list|junk)$/i.test(String(headers.get("precedence") ?? "")) || /auto-(generated|replied)/i.test(String(headers.get("auto-submitted") ?? ""));
  const refs = m.references ? ([] as string[]).concat(m.references) : undefined;
  return {
    messageId: m.messageId,
    from: addr(from)!,
    ...(from?.name ? { fromName: from.name } : {}),
    to: toList,
    subject: (m.subject ?? "").slice(0, 300),
    date: (m.date ?? new Date()).toISOString(),
    text: stripQuoted(m.text ?? "").slice(0, 8000),
    ...(refs?.length ? { references: refs } : {}),
    bulk,
  };
}

const header = (v: string) => v.replace(/[\r\n]+/g, " ").trim();
/** Encodes a header value as RFC 2047 UTF-8 when it isn't plain ASCII. */
const encodeWord = (v: string) => (/^[\x20-\x7e]*$/.test(v) ? v : `=?UTF-8?B?${Buffer.from(v, "utf8").toString("base64")}?=`);

export function buildDraft(from: string, d: MailDraft, now: Date): string {
  const subject = /^re:/i.test(d.subject) ? d.subject : `Re: ${d.subject}`;
  const refs = [...(d.references ?? []), ...(d.inReplyTo ? [d.inReplyTo] : [])].map(header).filter(Boolean);
  const lines = [
    `From: ${header(from)}`,
    `To: ${header(d.to)}`,
    `Subject: ${encodeWord(header(subject))}`,
    `Date: ${now.toUTCString()}`,
    ...(d.inReplyTo ? [`In-Reply-To: ${header(d.inReplyTo)}`] : []),
    ...(refs.length ? [`References: ${refs.join(" ")}`] : []),
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    (Buffer.from(d.text.replace(/\r?\n/g, "\r\n"), "utf8").toString("base64").match(/.{1,76}/g) ?? []).join("\r\n"),
  ];
  return lines.join("\r\n");
}

export function createImapMailbox(opts: MailboxCreateOptions): Mailbox {
  const user = opts.secret(MAILBOX_SECRETS.address)?.trim().toLowerCase();
  const pass = opts.secret(MAILBOX_SECRETS.password)?.replace(/\s+/g, "");
  const host = opts.secret(MAILBOX_SECRETS.host)?.trim() || "imap.gmail.com";
  const connect = opts.connect ?? connectImap;

  async function session<T>(fn: (s: ImapSession) => Promise<T>): Promise<T> {
    if (!user) throw new ProviderError(PROVIDER, "auth", `Set ${MAILBOX_SECRETS.address} to the email address customers write to.`);
    if (!pass) throw new ProviderError(PROVIDER, "auth", `Set ${MAILBOX_SECRETS.password} to an app password for ${user}.`);
    let s: ImapSession;
    try {
      s = await connect({ host, user, pass });
    } catch (err) {
      const msg = (err as Error).message ?? "";
      if (/auth|credential|login|password/i.test(msg) || (err as { authenticationFailed?: boolean }).authenticationFailed) {
        throw new ProviderError(PROVIDER, "auth", `The mail server refused the app password for ${user}.`);
      }
      throw new ProviderError(PROVIDER, "upstream", `Couldn't reach ${host}: ${msg}`);
    }
    try {
      return await fn(s);
    } finally {
      await s.close().catch(() => undefined);
    }
  }

  return {
    id: PROVIDER,
    address: () => user ?? "",

    async health(): Promise<ProviderHealth> {
      if (!user) return { ok: false, detail: "No email address", fix: `Add ${MAILBOX_SECRETS.address} in Studio → Settings → Connections` };
      if (!pass) return { ok: false, detail: "No app password", fix: `Add ${MAILBOX_SECRETS.password}: for Gmail, myaccount.google.com → Security → App passwords` };
      try {
        await session(async (s) => s.fetchSince(new Date(Date.now() - 3_600_000), 1));
        return { ok: true, detail: `Reading ${user}` };
      } catch (err) {
        return { ok: false, detail: (err as Error).message, fix: "Check the address and make a new app password" };
      }
    },

    async listMessages({ since, limit = 50 }) {
      const sources = await session((s) => s.fetchSince(new Date(since), Math.min(limit, 200)));
      const out: MailMessage[] = [];
      for (const src of sources) {
        try {
          const m = await parseMessage(src);
          if (m && Date.parse(m.date) >= Date.parse(since) - 86_400_000) out.push(m);
        } catch (err) {
          opts.log.warn("mailbox: skipped a message that couldn't be read", { error: (err as Error).message });
        }
      }
      return out.sort((a, b) => a.date.localeCompare(b.date));
    },

    async saveDraft(draft) {
      if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(draft.to)) throw new ProviderError(PROVIDER, "invalid_request", "That reply has no valid address to go to.");
      const source = buildDraft(user ?? "", draft, new Date());
      await session((s) => s.appendDraft(source));
      return { saved: true as const };
    },
  };
}

export function create(opts: MailboxCreateOptions): Mailbox | undefined {
  return opts.config.providers.mailbox === "imap" ? createImapMailbox(opts) : undefined;
}
export const createMailbox = create;
