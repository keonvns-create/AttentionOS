import type { AgentKey } from "@attentionos/core";

/** What each agent does and which jobs Studio can start for it ("Run now"). Pure data, safe on client and server. */

export type RunnableJob = { id: string; label: string; description: string; ai: boolean };

export type AgentInfo = {
  key: AgentKey;
  name: string;
  monogram: string;
  role: string;
  about: string;
  owns: string[];
  jobs: RunnableJob[];
  /** Where to do this agent's work by hand when it has no native job. */
  studioLink?: { href: string; label: string };
};

export const AGENT_ORDER: AgentKey[] = ["chief_of_staff", "strategist", "copywriter", "art_director", "publisher", "community", "analyst", "store_manager", "marketer", "sports_analyst", "web_builder", "email_assistant", "trader"];

export const AGENT_INFO: Record<AgentKey, AgentInfo> = {
  chief_of_staff: {
    key: "chief_of_staff",
    name: "Chief of Staff",
    monogram: "Cs",
    role: "Runs the team and talks to you",
    about: "Sends your morning brief, routes your messages to the right agent, keeps the approvals queue moving and tells you when something breaks.",
    owns: ["Morning brief", "Chat", "Approvals", "Alerts and quiet hours"],
    jobs: [{ id: "ops.morning-brief", label: "Send the morning brief", description: "What to film, what's waiting and yesterday's results.", ai: false }],
  },
  strategist: {
    key: "strategist",
    name: "Strategist",
    monogram: "St",
    role: "Plans what to make and when",
    about: "Reads your lanes, funnel mix and last week's results, then picks what to film today and slots it on the calendar.",
    owns: ["Film today", "Calendar slots", "Funnel and lane balance"],
    jobs: [{ id: "strategy.daily-brief", label: "Plan today's filming", description: "News takes, outlier remixes and an offer piece, each with a deadline.", ai: false }],
  },
  copywriter: {
    key: "copywriter",
    name: "Copywriter",
    monogram: "Cw",
    role: "Writes scripts, hooks and captions",
    about: "Writes scripts in your voice, checks every claim, and drafts captions for each platform with the right keyword call to action.",
    owns: ["Scripts", "Hooks", "Captions per platform"],
    jobs: [{ id: "scripting.harvest-hooks", label: "Refresh hook banks", description: "Pulls fresh hooks from your best posts and competitor outliers.", ai: false }],
  },
  art_director: {
    key: "art_director",
    name: "Art Director",
    monogram: "Ad",
    role: "Edits video and visuals",
    about: "Cuts your raw takes into finished reels, applies your notes as new versions and runs a quality check before anything reaches you.",
    owns: ["Video edits", "Revisions", "Thumbnails", "Quality checks"],
    jobs: [],
    studioLink: { href: "/content", label: "Open Studio" },
  },
  publisher: {
    key: "publisher",
    name: "Publisher",
    monogram: "Pb",
    role: "Schedules and posts everywhere",
    about: "Schedules approved posts, cross-posts to every connected account, tracks links and reminds you when a post needs your hand.",
    owns: ["Scheduling", "Cross-posting", "Tracked links"],
    jobs: [{ id: "publishing.publish-due", label: "Publish what's due", description: "Sends approved posts and checks posts in flight. Safe any time.", ai: false }],
  },
  community: {
    key: "community",
    name: "Community",
    monogram: "Cm",
    role: "Handles comments, DMs and leads",
    about: "Sorts new comments and DMs, filters spam, drafts replies in your voice and flags hot leads for you to answer first.",
    owns: ["DM triage", "Reply drafts", "Keyword automations", "Lead handoff"],
    jobs: [{ id: "community.dm-triage", label: "Sort new DMs", description: "Filters noise and drafts replies. Never sends on its own.", ai: false }],
  },
  analyst: {
    key: "analyst",
    name: "Analyst",
    monogram: "An",
    role: "Researches and measures what works",
    about: "Watches competitors and trends, measures every post against your own normal and feeds what it learns back to the team.",
    owns: ["Competitor scans", "Trend radar", "Post-mortems", "Weekly briefing"],
    jobs: [
      { id: "research.competitor-scan", label: "Scan competitors", description: "Today's rotation of tracked creators, scored against their normal.", ai: false },
      { id: "research.trend-radar", label: "Check trends", description: "Which stories are moving fast enough to film today.", ai: false },
      { id: "learn.weekly-briefing", label: "Send the weekly briefing", description: "Your numbers for the week, best and weakest posts.", ai: false },
    ],
  },
  store_manager: {
    key: "store_manager",
    name: "Store Manager",
    monogram: "Sm",
    role: "Watches your stores and answers customers",
    about: "Checks your online store every evening for orders, sales, late shipments, $0 prices and low stock, and drafts replies to customer emails for you to send. It never changes the store or sends an email.",
    owns: ["Evening store check", "Customer email drafts", "Order lookups"],
    jobs: [
      { id: "stores.daily-check", label: "Check the store now", description: "Orders, sales, late shipments, $0 prices and low stock.", ai: false },
      { id: "support.check-inbox", label: "Check customer email now", description: "Reads new customer emails and drafts replies in your inbox.", ai: false },
    ],
  },
  marketer: {
    key: "marketer",
    name: "Marketer",
    monogram: "Mk",
    role: "Picks products to push and writes the promos",
    about: "Every Monday it reads your store, picks the products worth pushing this week, adds post ideas for them to your Scripts list and saves a promo email in your Drafts. It never posts, sends or changes the store.",
    owns: ["Weekly product picks", "Product post ideas", "Promo email drafts"],
    jobs: [{ id: "marketing.weekly-plan", label: "Plan this week's marketing now", description: "Picks products, adds post ideas and drafts a promo email.", ai: true }],
  },
  sports_analyst: {
    key: "sports_analyst",
    name: "Sports Analyst",
    monogram: "Sp",
    role: "Finds the best picks and checks yours",
    about: "Its own space, apart from the content team. Every afternoon it reads player lines from PrizePicks, Underdog, DraftKings Pick6 and the big sportsbooks, finds the picks the books think hit most with a fair price to beat on Sleeper, builds the best entries and spots cheap Polymarket prices. Ask the Chief to check any pick. It never places anything: you tap every pick in.",
    owns: ["Daily best picks", "Best entries and parlays", "Checking your picks", "Polymarket prices", "Your weekly spending"],
    jobs: [{ id: "sports.build-board", label: "Find today's best picks now", description: "Reads today's lines and builds the board. Uses odds credits.", ai: false }],
  },  web_builder: {
    key: "web_builder",
    name: "Web Builder",
    monogram: "Wb",
    role: "Finds businesses with no website and builds them one",
    about: "Its own space. Every night it searches map listings in your area for tow trucks, plumbers, locksmiths, mobile mechanics, landscapers and house cleaners with real customers and no website, builds each one a site, and by morning has a text ready that sends the owner the link with your price. When they say yes it drafts the invoice. Nothing is texted or billed without your yes: you send each one yourself.",
    owns: ["Finding businesses with no website", "A site for each", "Pitch texts", "Invoices"],
    jobs: [{ id: "websites.find", label: "Find businesses and build sites now", description: "Searches map listings and builds a site for each new find. Uses map search and AI.", ai: true }],
  },  email_assistant: {
    key: "email_assistant",
    name: "Email Assistant",
    monogram: "Em",
    role: "Sorts your email every morning",
    about: "Reads your own inbox every morning and sends you one short note: what's important (bills, orders, accounts, keys and codes), who is waiting on your reply, and what's just to know. It saves reply drafts in your Drafts and puts the junk on a list for your yes. On yes the junk moves to Trash, which Gmail keeps 30 days. It never sends an email and never deletes anything for good.",
    owns: ["Morning email note", "Reply drafts", "Junk list for your yes"],
    jobs: [{ id: "email.morning-sort", label: "Sort my email now", description: "Reads new email and sorts it. Uses AI.", ai: true }],
  },  trader: {
    key: "trader",
    name: "Trader",
    monogram: "Tr",
    role: "Finds trades and checks them against your limits",
    about: "In its own Trading room. After each market close it reads prices for your watchlist, finds setups and writes each one up with a buy price, a stop-loss, a target and a size set by your risk rules. On your real Alpaca account it reads your money and you place each trade yourself from its ticket. On a practice account it places a trade only after your yes, checked again against your daily loss limit.",
    owns: ["After-close trade ideas", "Risk checks and loss limits", "Practice trades after your yes", "Morning account brief"],
    jobs: [{ id: "trading.plan", label: "Find trade ideas now", description: "Reads prices for your watchlist and writes up setups. Places nothing.", ai: false }],
  },



};

export function isAgentKey(k: string): k is AgentKey {
  return k in AGENT_INFO;
}
