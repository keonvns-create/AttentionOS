# Customer service

The customer service desk answers your store's customer emails for you, up to the last click. Every 30 minutes
(7:00 to 22:30) it reads the inbox your customers write to, skips newsletters and automatic emails, looks up the
order a customer mentions, and writes a reply in your voice. The reply is saved in that inbox's **Drafts**. You open
it, change anything you like, and press send.

It **never sends**. It never promises refunds, discounts or delivery dates, never asks for card details, and holds
back any draft with a link that isn't your own site.

| | |
|---|---|
| Agent | Store Manager (`Sm`) |
| Tier | Opt-in |
| Setup level | [Level 1](../setup/level-1.md) |
| Needs | The customer inbox over IMAP (`providers.mailbox: "imap"`); your store (`providers.commerce`) to look up orders |
| Schedule | `support.check-inbox` every 30 minutes, 7:00 to 22:30 |

## Turn it on (Gmail)

1. Sign in to the Gmail account customers write to. At **myaccount.google.com → Security**, turn on
   **2-Step Verification** if it's off, then open **App passwords**, make one named "AttentionOS" and copy the
   16 letters.
2. In Studio → **Settings → Connections**, fill in **Customer email address** and **Customer email app password**.
3. In `config/attentionos.config.ts` set `providers.mailbox: "imap"` and turn on `modules: { support: { enabled: true } }`.
   Studio's **Modules** page can switch it on too.
4. Run `attentionos doctor`: the inbox line should say "Reading" your address.

## Settings

`config.modules.support.settings`:

| Setting | Default | What it does |
|---|---|---|
| `signature` | empty | Line every draft ends with, e.g. your name and the store |
| `ignoreSenders` | `[]` | Addresses or `@domains` never answered |
| `firstLookbackHours` | `48` | How far back the first check reads |
| `maxPerCheck` | `20` | Most emails drafted per check |
| `notify` | `true` | Ping your chat when drafts are waiting |

Ask the Store Manager "any customer emails?": it answers from `support_list_emails`.
