# Email assistant

Sorts the owner's own inbox every morning (`email.morning-sort`, 6:41 am) and sends one short note to his chat:
important (money, bills, orders, accounts, keys and codes, legal, health, work), waiting on his reply, just to know,
and junk.

- **Sorting** (`email.sort`): a tool-less sorter reads sender, subject and the start of each email as data. Code keeps
  anything about money, accounts, keys or codes, orders, or a real person off the junk list, honours `keepFrom`, and
  hides anything that looks like a key or code before it reaches a summary.
- **Replies**: for email waiting on him, a short draft is saved in his Drafts (`draftReplies`, up to `maxDrafts`). It
  never sends.
- **Junk** (`email.apply-trash`): the list goes to Approvals (and his chat, with Approve and Reject). On yes the emails
  move to Trash, which Gmail keeps for 30 days. Nothing is ever deleted for good.

Setup: `providers.personalMail: imap`, `PERSONAL_MAIL_ADDRESS` and `PERSONAL_MAIL_APP_PASSWORD` (a Gmail app password
from myaccount.google.com/apppasswords, with 2-Step Verification on). Separate from the customer inbox (`mailbox`).
