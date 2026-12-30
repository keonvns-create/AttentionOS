import { registerBuiltins } from "@attentionos/runtime";

/**
 * Every module and provider adapter shipped in the attentionos package. Static imports let the bundler include
 * them (each in its own chunk, loaded on first use). Regenerate with `node apps/cli/gen-builtins.cjs`.
 */
registerBuiltins({
  "@attentionos/module-community": () => import("@attentionos/module-community"),
  "@attentionos/module-editing": () => import("@attentionos/module-editing"),
  "@attentionos/module-knowledge": () => import("@attentionos/module-knowledge"),
  "@attentionos/module-learn": () => import("@attentionos/module-learn"),
  "@attentionos/module-onboarding": () => import("@attentionos/module-onboarding"),
  "@attentionos/module-ops": () => import("@attentionos/module-ops"),
  "@attentionos/module-production": () => import("@attentionos/module-production"),
  "@attentionos/module-publishing": () => import("@attentionos/module-publishing"),
  "@attentionos/module-research": () => import("@attentionos/module-research"),
  "@attentionos/module-scripting": () => import("@attentionos/module-scripting"),
  "@attentionos/module-stores": () => import("@attentionos/module-stores"),
  "@attentionos/module-strategy": () => import("@attentionos/module-strategy"),
  "@attentionos/module-support": () => import("@attentionos/module-support"),
  "@attentionos/module-marketing": () => import("@attentionos/module-marketing"),
  "@attentionos/module-sports": () => import("@attentionos/module-sports"),
  "@attentionos/module-websites": () => import("@attentionos/module-websites"),
  "@attentionos/module-email": () => import("@attentionos/module-email"),
  "@attentionos/module-trading": () => import("@attentionos/module-trading"),
  "@attentionos/module-trial-reels": () => import("@attentionos/module-trial-reels"),
  "@attentionos/provider-analytics-csv": () => import("@attentionos/provider-analytics-csv"),
  "@attentionos/provider-asr-whispercpp": () => import("@attentionos/provider-asr-whispercpp"),
  "@attentionos/provider-commerce-shopify": () => import("@attentionos/provider-commerce-shopify"),
  "@attentionos/provider-crm-webhook": () => import("@attentionos/provider-crm-webhook"),
  "@attentionos/provider-mailbox-imap": () => import("@attentionos/provider-mailbox-imap"),
  "@attentionos/provider-odds-theoddsapi": () => import("@attentionos/provider-odds-theoddsapi"),
  "@attentionos/provider-places-google": () => import("@attentionos/provider-places-google"),
  "@attentionos/provider-broker-alpaca": () => import("@attentionos/provider-broker-alpaca"),
  "@attentionos/provider-notify-console": () => import("@attentionos/provider-notify-console"),
  "@attentionos/provider-notify-discord": () => import("@attentionos/provider-notify-discord"),
  "@attentionos/provider-notify-telegram": () => import("@attentionos/provider-notify-telegram"),
  "@attentionos/provider-publish-blotato": () => import("@attentionos/provider-publish-blotato"),
  "@attentionos/provider-publish-zernio": () => import("@attentionos/provider-publish-zernio"),
  "@attentionos/provider-scrape-apify": () => import("@attentionos/provider-scrape-apify"),
  "@attentionos/provider-scrape-iggraph": () => import("@attentionos/provider-scrape-iggraph"),
  "@attentionos/provider-scrape-ytdlp": () => import("@attentionos/provider-scrape-ytdlp"),
  "@attentionos/provider-trends-web": () => import("@attentionos/provider-trends-web"),
});
