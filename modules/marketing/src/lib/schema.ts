import { z } from "zod";

export const ideaSchema = z.object({
  title: z.string().min(3).max(90),
  hook: z.string().min(3).max(160),
  shots: z.string().min(3).max(500),
  caption: z.string().min(3).max(700),
});
export const productPlanSchema = z.object({ id: z.string().min(1), ideas: z.array(ideaSchema).min(1).max(4) });
export const promoSchema = z.object({ subject: z.string().min(3).max(120), body: z.string().min(20).max(2500) });
export const planOutputSchema = z.object({ products: z.array(productPlanSchema).min(1).max(6), promo: promoSchema.optional() });
export type PlanOutput = z.output<typeof planOutputSchema>;
export type Idea = z.output<typeof ideaSchema>;
