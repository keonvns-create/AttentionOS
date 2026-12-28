import { z } from "zod";

export const replySchema = z.object({
  id: z.string().uuid(),
  needsReply: z.boolean(),
  category: z.enum(["order_status", "return_refund", "product_question", "complaint", "other"]),
  sensitive: z.boolean(),
  summary: z.string().min(1).max(300),
  draftReply: z.string().max(4000).optional(),
});
export const replyBatchSchema = z.object({ replies: z.array(replySchema).min(1).max(50) });
export type ReplyBatch = z.output<typeof replyBatchSchema>;
