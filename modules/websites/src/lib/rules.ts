import type { SiteCopy } from "./schema.ts";

/**
 * Claims a site must not make: the listing can't back them up, and a business owner would be on the hook for them.
 * The writer is told the same rules; code is what holds them.
 */
const CLAIMS: [RegExp, string][] = [
  [/\blicen[cs]ed\b|\binsured\b|\bbonded\b|\bcertified\b|\baccredited\b/i, "says licensed, insured or certified"],
  [/\bguarantee|\bwarrant(y|ies)\b/i, "promises a guarantee or warranty"],
  [/\bfree\b/i, "offers something free"],
  [/\$|\bprice[sd]?\b|\bcheapest\b|\blowest\b|\bdiscount/i, "talks about prices"],
  [/#\s*1\b|\bnumber one\b|\bbest in\b|\baward/i, "claims to be the best or award-winning"],
  [/\b\d+\+?\s*(years?|yrs)\b|\bsince (19|20)\d\d\b|\bfamily[- ]owned\b|\bveteran[- ]owned\b/i, "claims years in business or who owns it"],
  [/\b\d{1,2}\s*(min(ute)?s?|hours?)\b/i, "promises an arrival or finish time"],
  [/https?:\/\/|www\.|\b[\w.+-]+@[\w-]+\.\w+/i, "has a link or email address"],
  [/(\d[\s().-]*){7,}/, "has a phone number"],
];

/** Problems with the writer's words, in plain language. None means the page can be built. */
export function copyProblems(copy: SiteCopy): string[] {
  const parts: [string, string][] = [
    ["headline", copy.headline],
    ["subheadline", copy.subheadline],
    ["about", copy.about],
    ["button", copy.callToAction],
    ["search title", copy.seoTitle],
    ["search description", copy.seoDescription],
    ...copy.services.flatMap((s, i): [string, string][] => [[`service ${i + 1}`, `${s.name} ${s.blurb}`]]),
  ];
  const out: string[] = [];
  for (const [where, text] of parts) for (const [re, what] of CLAIMS) if (re.test(text)) out.push(`The ${where} ${what}`);
  const names = copy.services.map((s) => s.name.toLowerCase().trim());
  if (new Set(names).size !== names.length) out.push("Two services have the same name");
  return out;
}
