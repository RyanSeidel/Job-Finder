import type { Category } from '../db/schema'

export type RuleResult = { category: Category; confidence: number }

// Each rule: a category and the phrases that point to it.
// /…/i is a regular expression; the "i" means upper/lower case doesn't matter.
// \s+ means "one or more spaces", and (a|b) means "a or b".
//
// ORDER MATTERS: the first rule that matches wins.
// - Rejections go first because they often reuse words from the other categories:
//   "we're unable to extend an offer" or "thank you for interviewing with us, unfortunately…"
// - Offers before interviews: an offer email may mention "your interviews".
// - Recruiter outreach goes last because its phrases are the vaguest.
const RULES: { category: Category; patterns: RegExp[] }[] = [
  {
    category: 'rejection',
    patterns: [
      /unfortunately/i,
      /not\s+(be\s+)?moving\s+forward/i,
      /(decided|chosen)\s+to\s+(move|proceed|pursue)\s+(forward\s+)?with\s+other/i,
      /other\s+candidates/i,
      /(will\s+not|won't)\s+be\s+(proceeding|progressing)/i,
      /no\s+longer\s+(under\s+consideration|being\s+considered)/i,
      /position\s+has\s+been\s+filled/i,
      /regret\s+to\s+inform/i,
      /(unable|not\s+able)\s+to\s+(extend|offer|move)/i,
      /(will\s+not|won't)\s+be\s+(extending|offering)/i,
      /not\s+(been\s+)?selected/i
    ]
  },
  {
    category: 'offer',
    patterns: [
      /pleased\s+to\s+offer/i,
      /offer\s+letter/i,
      /offer\s+of\s+employment/i,
      /extend\s+(you\s+)?an\s+offer/i,
      /job\s+offer/i
    ]
  },
  {
    category: 'interview',
    patterns: [
      /schedule\s+(a|an|your|the)\s+(call|interview|time|chat|conversation)/i,
      /interview\s+(invitation|invite|request)/i,
      /invite\s+you\s+to\s+(an?\s+)?interview/i,
      /phone\s+screen/i,
      /your\s+availability/i,
      /next\s+round/i,
      /calendly\.com/i,
      /would\s+(like|love)\s+to\s+(speak|chat|talk)\s+with\s+you/i
    ]
  },
  {
    category: 'confirmation',
    patterns: [
      /thanks?\s+(you\s+)?for\s+applying/i,
      /application\s+(has\s+been\s+|was\s+)?(received|submitted|sent)/i,
      /received\s+your\s+(job\s+)?application/i,
      /application\s+is\s+complete/i, // ZipRecruiter ("is incomplete" doesn't match)
      /thank\s+you\s+for\s+completing\s+(your|the)\s+application/i,
      /thank\s+you\s+for\s+your\s+(interest|application)/i
    ]
  },
  {
    category: 'recruiter',
    patterns: [
      /came\s+across\s+your\s+(profile|resume|background)/i,
      /your\s+(profile|background)\s+(caught|stood)/i,
      /i'?m\s+a\s+(technical\s+)?recruiter/i,
      /opportunity\s+(that|which)\s+(might|may)\s+(interest|be\s+a\s+fit)/i
    ]
  }
]

// Keyword rules are quick and usually right, but not as sure as a person would be
const RULE_CONFIDENCE = 0.9

// Look at the subject and preview. Returns null when no rule matches;
// those emails are left for the AI (Step 2).
export function classifyByRules(subject: string, snippet: string): RuleResult | null {
  const text = `${subject}\n${snippet}`
  for (const rule of RULES) {
    if (rule.patterns.some((pattern) => pattern.test(text))) {
      return { category: rule.category, confidence: RULE_CONFIDENCE }
    }
  }
  return null
}
