import { z } from "zod";

/** What the writer returns for one business's site. Code builds the page; the writer only writes the words. */
export const siteCopySchema = z.object({
  headline: z.string().min(3).max(70),
  subheadline: z.string().min(3).max(160),
  services: z.array(z.object({ name: z.string().min(2).max(40), blurb: z.string().min(3).max(160) })).min(3).max(6),
  about: z.string().min(20).max(600),
  callToAction: z.string().min(2).max(30),
  seoTitle: z.string().min(3).max(65),
  seoDescription: z.string().min(20).max(160),
});
export type SiteCopy = z.output<typeof siteCopySchema>;
