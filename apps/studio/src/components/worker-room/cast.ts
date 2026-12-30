import type { AgentKey } from "@attentionos/core";

/**
 * The cast of the worker room. One floor pad per real agent, three little robots per pad (the agent's skills), and
 * the Chief of Staff on the dais. Team order is the order work moves around the room (clockwise from the Chief).
 */

export type TeamId = "research" | "planning" | "scripting" | "editing" | "publishing" | "inbox" | "stores" | "marketing" | "sports" | "websites" | "email" | "trading";

export type RobotId =
  | "trend" | "rival" | "transcript"
  | "ideas" | "lanes" | "slate"
  | "hook" | "script" | "voice"
  | "cutter" | "captions" | "remix"
  | "thumbs" | "scheduler" | "poster"
  | "comments" | "dm" | "leads"
  | "storecheck" | "custmail" | "orders"
  | "picks" | "postideas" | "promo"
  | "linewatch" | "edgefinder" | "parlays"
  | "mapscout" | "sitebuilder" | "pitcher"
  | "mailsort" | "replydraft" | "junklist"
  | "marketscan" | "riskcheck" | "orderdesk";

export interface Team {
  id: TeamId;
  /** The real agent that runs this pad. */
  agent: Exclude<AgentKey, "chief_of_staff">;
  name: string;
  /** One short line for the camera bar while this team is resting. */
  line: string;
  /** Accent color for the pad, screens and packets. */
  tint: string;
  /** What a packet handed to this team is called. */
  ticket: string;
  robots: readonly [RobotId, RobotId, RobotId];
}

export const CHIEF_NAME = "Chief of Staff";
export const CORE_NAME = "Brand Brain";

export const TEAMS: readonly Team[] = [
  { id: "research", agent: "analyst", name: "Research", line: "Research finds what is working.", tint: "#8b5cf6", ticket: "Research", robots: ["trend", "rival", "transcript"] },
  { id: "planning", agent: "strategist", name: "Planning", line: "Planning picks what to film and when.", tint: "#b77dff", ticket: "Plan", robots: ["ideas", "lanes", "slate"] },
  { id: "scripting", agent: "copywriter", name: "Scripting", line: "Scripting writes it in your voice.", tint: "#d0a6ff", ticket: "Script", robots: ["hook", "script", "voice"] },
  { id: "editing", agent: "art_director", name: "Editing", line: "Editing cuts your takes into reels.", tint: "#8139fa", ticket: "Edit", robots: ["cutter", "captions", "remix"] },
  { id: "publishing", agent: "publisher", name: "Publishing", line: "Publishing posts it everywhere.", tint: "#a78bfa", ticket: "Post", robots: ["thumbs", "scheduler", "poster"] },
  { id: "inbox", agent: "community", name: "Inbox", line: "Inbox answers every comment and DM.", tint: "#6d7cff", ticket: "Reply", robots: ["comments", "dm", "leads"] },
  { id: "stores", agent: "store_manager", name: "Stores", line: "Stores watches your shop and answers customers.", tint: "#5b8cff", ticket: "Order", robots: ["storecheck", "custmail", "orders"] },
  { id: "marketing", agent: "marketer", name: "Marketing", line: "Marketing picks products to push and writes the promos.", tint: "#f0a04b", ticket: "Promo", robots: ["picks", "postideas", "promo"] },
  { id: "sports", agent: "sports_analyst", name: "Sports", line: "Sports finds the best picks and checks yours. Its own space.", tint: "#2fd08a", ticket: "Pick", robots: ["linewatch", "edgefinder", "parlays"] },
  { id: "websites", agent: "web_builder", name: "Websites", line: "Websites finds businesses with no website and builds them one. Its own space.", tint: "#ff7a45", ticket: "Site", robots: ["mapscout", "sitebuilder", "pitcher"] },
  { id: "email", agent: "email_assistant", name: "Email", line: "Email sorts your inbox every morning. In the office annex.", tint: "#3b82f6", ticket: "Mail", robots: ["mailsort", "replydraft", "junklist"] },
  { id: "trading", agent: "trader", name: "Trading", line: "Trading finds setups and checks every trade against your limits. Practice money.", tint: "#0ea5e9", ticket: "Trade", robots: ["marketscan", "riskcheck", "orderdesk"] },
];

export const ROBOT_NAME: Record<RobotId, string> = {
  trend: "Trend Scout",
  rival: "Competitor Watch",
  transcript: "Transcript Reader",
  ideas: "Idea Picker",
  lanes: "Lane Balance",
  slate: "Film List",
  hook: "Hook Writer",
  script: "Script Writer",
  voice: "Voice Check",
  cutter: "Cutter",
  captions: "Captions",
  remix: "Remix",
  thumbs: "Thumbnails",
  scheduler: "Scheduler",
  poster: "Cross-Poster",
  comments: "Comment Replies",
  dm: "DM Replies",
  leads: "Lead Logger",
  storecheck: "Store Check",
  custmail: "Customer Service",
  orders: "Order Lookup",
  picks: "Product Picks",
  postideas: "Post Ideas",
  promo: "Promo Email",
  linewatch: "Line Watch",
  edgefinder: "Edge Finder",
  parlays: "Parlay Builder",
  mapscout: "Map Scout",
  sitebuilder: "Site Builder",
  pitcher: "Pitch and Invoice",
  mailsort: "Mail Sorter",
  replydraft: "Reply Drafter",
  junklist: "Junk List",
  marketscan: "Market Scanner",
  riskcheck: "Risk Check",
  orderdesk: "Order Desk",
};

export const TEAM_BY_AGENT: Record<string, Team> = Object.fromEntries(TEAMS.map((t) => [t.agent, t]));

export function teamById(id: TeamId): Team {
  const t = TEAMS.find((x) => x.id === id);
  if (!t) throw new Error(`Unknown team: ${id}`);
  return t;
}
