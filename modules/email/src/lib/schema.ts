import { z } from "zod";

export const BUCKETS = ["important", "reply", "fyi", "junk"] as const;
export type Bucket = (typeof BUCKETS)[number];

/** What the sorter returns: for each email by its number, a bucket, a one-line summary and maybe a reply draft. */
export const sortOutputSchema = z.object({
  emails: z
    .array(
      z.object({
        n: z.number().int().min(1).max(500),
        bucket: z.enum(BUCKETS),
        summary: z.string().min(2).max(160),
        reply: z.string().min(10).max(1500).optional(),
      }),
    )
    .max(300),
});
export type SortOutput = z.output<typeof sortOutputSchema>;
