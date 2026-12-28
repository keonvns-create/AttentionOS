# Support: the customer service desk

Opt-in module, setup level 1. Every 30 minutes (7:00 to 22:30) it reads the inbox customers write to, skips
automatic and bulk mail in code, looks up any order the customer mentions in the store, and has the Store Manager
write a reply. The reply is saved in that inbox's **Drafts**; the owner checks and sends it. **It never sends.**

User guide: [docs/modules/support.md](../../docs/modules/support.md).

| Path | What it does |
|---|---|
| `src/lib/rules.ts` | Skip rules, order-number lookup, draft checks (code, no model) |
| `src/lib/prompt.ts` | The drafting prompt; emails go in as untrusted JSON |
| `src/lib/inbox.ts` | Reads mail, files `support_tickets`, queues drafting, saves drafts, pings the owner |
| `src/jobs/index.ts` | `support.check-inbox` (native) and `support.draft-replies` (LLM, no tools; Store Manager) |
| `src/tools/tickets.ts` | MCP tool `support_list_emails` (read only) |

Needs a `mailbox` provider (`providers.mailbox: "imap"`); reads orders through `commerce` when one is set.
