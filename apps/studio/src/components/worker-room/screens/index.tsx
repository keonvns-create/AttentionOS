// Which screen each robot shows.

import type { ComponentType } from "react";
import type { RobotId } from "../cast";
import type { SceneProps } from "./bits";
import { Captions, Cutter, Remix } from "./editing";
import { CommentReplies, DmCloser, LeadLogger } from "./inbox";
import { FilmList, IdeaPicker, LaneBalance } from "./planning";
import { CrossPoster, Scheduler, Thumbnails } from "./publishing";
import { PostIdeas, ProductPicks, PromoEmail } from "./marketing";
import { EdgeFinder, LineWatch, ParlayBuilder } from "./sports";
import { MapScout, PitchInvoice, SiteBuilder } from "./websites";
import { JunkList, MailSorter, ReplyDrafter } from "./email";
import { EdgeFinder as MarketScan, LineWatch as RiskBoard, ParlayBuilder as OrderTicket } from "./sports";
import { CompetitorWatch, TranscriptReader, TrendScout } from "./research";
import { HookWriter, ScriptWriter, VoiceCheck } from "./scripting";
import { CustomerService, OrderLookup, StoreCheck } from "./stores";

export const SCENES: Record<RobotId, ComponentType<SceneProps>> = {
  trend: TrendScout,
  rival: CompetitorWatch,
  transcript: TranscriptReader,
  ideas: IdeaPicker,
  lanes: LaneBalance,
  slate: FilmList,
  hook: HookWriter,
  script: ScriptWriter,
  voice: VoiceCheck,
  cutter: Cutter,
  captions: Captions,
  remix: Remix,
  thumbs: Thumbnails,
  scheduler: Scheduler,
  poster: CrossPoster,
  comments: CommentReplies,
  dm: DmCloser,
  leads: LeadLogger,
  storecheck: StoreCheck,
  custmail: CustomerService,
  orders: OrderLookup,
  picks: ProductPicks,
  postideas: PostIdeas,
  promo: PromoEmail,
  linewatch: LineWatch,
  edgefinder: EdgeFinder,
  parlays: ParlayBuilder,
  mapscout: MapScout,
  sitebuilder: SiteBuilder,
  pitcher: PitchInvoice,
  mailsort: MailSorter,
  replydraft: ReplyDrafter,
  junklist: JunkList,
  marketscan: RiskBoard,
  riskcheck: MarketScan,
  orderdesk: OrderTicket,
};
