// Guess which company and job an email is about, using patterns.
// A rough first version: the AI in Step 2 will do this better. Patterns are based on
// real confirmation emails (Workday, ZipRecruiter, Greenhouse, LinkedIn, …).

export type Extracted = { company: string | null; role: string | null }

// Where a company name ends: punctuation followed by a space, an opening bracket,
// a line break (the end of the subject) or the end of the text.
// (?=…) is a "lookahead": it checks what comes next without including it in the match.
// Careful: without the "m" flag, $ means the end of the WHOLE text, not of a line, hence \n.
const END = String.raw`(?=[.!?,](?:\s|$)|\s\(|\n|$)`
// Same, but also stops at a possessive: "applying to Vizient’s Software Engineer" → "Vizient".
// Only used where a job title can follow, or "DICK'S Sporting Goods" would become "DICK".
const END_POSSESSIVE = String.raw`(?=[.!?,](?:\s|$)|\s\(|['’]s\s|\n|$)`

// Patterns that find the company (and sometimes the role) in the subject or preview.
// (?<company>…) and (?<role>…) are "named groups": they let us pull out just that part.
// [^.!?\n]+? means "some characters that aren't sentence endings", as few as possible.
const TEXT_PATTERNS: RegExp[] = [
  // ZipRecruiter: "Your application is complete for Help Desk Technician at The Judge Group!"
  new RegExp(
    String.raw`application is complete for (?<role>[^!?\n]+?) at (?<company>[^!?\n]+?)${END}`,
    'i'
  ),
  // "application for the position of Technical Analyst II (Job ID: 5166276) at Medical City Dallas."
  new RegExp(
    String.raw`application for (?:the )?(?:position of )?(?<role>[^.!?\n]+?) at (?<company>[^!?\n]+?)${END}`,
    'i'
  ),
  // "If you're a good match for the Tutor at Mathnasium FFG (…"
  new RegExp(
    String.raw`for the (?<role>[^.!?\n]+?) (?:position )?at (?<company>[^!?\n]+?)${END}`,
    'i'
  ),
  // "Thank you for applying to Amazon!" / "Thanks for applying to Liberty Software."
  new RegExp(
    String.raw`thanks? (?:you )?for applying (?:to|at|with) (?<company>[^!?\n]+?)${END_POSSESSIVE}`,
    'i'
  ),
  // LinkedIn: "Your application was sent to Public Storage"
  new RegExp(String.raw`application (?:was )?sent to (?<company>[^!?\n]+?)${END}`, 'i'),
  // "interest in joining Geek Squad!" / "a career with DICK'S Sporting Goods, Inc."
  new RegExp(
    String.raw`(?:interest in joining|career with|opportunity with) (?<company>[^!?\n]+?)${END}`,
    'i'
  ),
  // "the Cloud Engineer position at Toyota." / "position with MOEM IT SERVICES LLC."
  new RegExp(String.raw`position (?:at|with) (?<company>[^!?\n]+?)${END}`, 'i')
]

// Last resort, after the sender: "Thank you for your interest in Lockheed Martin."
// Tried late because some emails put the job title there instead ("interest in Security Engineer").
const INTEREST = new RegExp(String.raw`interest in (?:the )?(?<company>[^!?\n]+?)${END}`, 'i')

// Patterns for the job title only
const ROLE_PATTERNS: RegExp[] = [
  /applying for the position of (?<role>[^.!?\n]+?)[.!]/i, // Workday
  /position ['"](?<role>[^'"\n]+)['"]/i, // "the position 'Systems Administrator'"
  /position of ['"]?(?<role>[^.!?\n'"]+?)['"]? (?:position|here|at|and)\b/i,
  /interest in (?:the|our) (?<role>[^.!?\n]+?) (?:position|opportunity|role)\b/i,
  // "and" only counts as the end right after "position"/"job", because titles can contain it:
  // "Security Engineer, Identity and Access Management"
  /application for (?:the )?(?<role>[^.!?\n]+?)(?: (?:job|position)(?: (?:was|is|has|and|here)\b|[.!])| (?:was|is|has|here)\b|[.!])/i,
  /application to (?<role>[^.!?\n]+?)(?: \(|[.!])/i,
  /the role of (?<role>[^.!?\n]+?)[.!](?:\s|$)/i,
  /applied for (?<role>[^.!?\n]+?)[.!]/i,
  /applying to [^\n]+?['’]s (?<role>[^\n]+)$/im // "Thank you for applying to Vizient’s Software Engineer 35250R"
]

// Job boards and hiring systems that send email for many companies:
// their name or domain says nothing about the employer.
const SERVICES = [
  'ziprecruiter',
  'linkedin',
  'indeed',
  'glassdoor',
  'handshake',
  'joinhandshake',
  'bebee',
  'workable',
  'workablemail',
  'greenhouse',
  'lever',
  'myworkday',
  'workday',
  'adp',
  'brassring',
  'careerplug',
  'saashr',
  'successfactors',
  'smartrecruiters',
  'icims',
  'sprockets',
  'sprocketssurvey',
  'vssend',
  'gmail',
  'google',
  'outlook',
  'yahoo'
]
// Domain parts that aren't the company name, e.g. the "mail" in mail.amazon.jobs
const GENERIC_PARTS = [
  'mail',
  'email',
  'e',
  'jobs',
  'careers',
  'notifications',
  'notices',
  'alerts',
  'trm',
  'us',
  'candidates',
  'talent',
  'com',
  'org',
  'net',
  'edu',
  'io',
  'co',
  'hr',
  'noreply',
  'no-reply'
]

// Words in a sender name that aren't part of the company: "Citi Human Resources" → "Citi"
const SENDER_NOISE =
  /\b(human resources|talent acquisition( team)?|recruiting|recruitment|careers?|hiring team|hr|jobs|workday(_notifications)?|notifications?|no-?reply|do not reply)\b/gi

// If this doesn't look like a company name, return null; otherwise tidy it up
function cleanCompany(raw: string | undefined): string | null {
  if (!raw) return null
  const name = raw
    .replace(/^the\s+/i, '')
    .replace(/[.,\s]+$/, '')
    .trim()
  if (name.length < 2 || name.length > 50) return null
  // "the Software Engineer opportunity at Rise" is a sentence, not a company
  if (/\b(position|role|job|opportunit|application|team|you|your)\b/i.test(name)) return null
  return name
}

// Remove job ids: "R0000384650 2027 Summer Intern" → "2027 Summer Intern", "Engineer - 1057690BR" → "Engineer"
function cleanRole(raw: string | undefined): string | null {
  if (!raw) return null
  const role = raw
    .replace(/\s*\((?:job\s*)?(?:id|hr title)[^)]*\)?/gi, '') // "(Job ID: 5166276)"
    .replace(/\s*\(\d+\)/g, '') // "(21714)"
    .replace(/^R?\d{5,}\s+/i, '') // leading "R0000384650 "
    .replace(/\s*[-,]\s*[\w-]*\d{4,}[\w-]*$/, '') // trailing " - 1057690BR" or ", 5071597"
    .replace(/\s+\d{4,}R?$/i, '') // trailing " 35250R"
    .replace(/['"]/g, '')
    .trim()
  if (role.length < 2 || role.length > 80) return null
  return role
}

// "Citi Human Resources <citi@myworkday.com>" → "Citi"
function companyFromSenderName(from: string): string | null {
  const name = from.replace(/<.*>/, '').replace(/"/g, '').trim()
  if (!name || name.includes('@')) return null
  // Remove the noise words first, so "7Eleven Workday" isn't mistaken for Workday itself
  const cleaned = name
    .replace(SENDER_NOISE, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
  if (SERVICES.some((s) => cleaned.toLowerCase().replace(/\s/g, '').includes(s))) return null
  return cleanCompany(cleaned)
}

// "noreply@mail.amazon.jobs" → "Amazon", "pnc@myworkday.com" → "PNC"
function companyFromAddress(from: string): string | null {
  const address = (from.match(/<([^>]+)>/)?.[1] ?? from).trim().toLowerCase()
  const [local, domain] = address.split('@')
  if (!domain) return null

  let candidate: string | undefined
  // Hiring systems like Workday put the company in the part before the @: "pnc@myworkday.com"
  if (/myworkday|adp\.com/.test(domain)) {
    candidate = local.split(/[._]/)[0]
  } else {
    candidate = domain
      .split('.')
      .find((part) => !GENERIC_PARTS.includes(part) && !SERVICES.includes(part))
  }
  if (!candidate || GENERIC_PARTS.includes(candidate) || /reply|notif/.test(candidate)) return null
  candidate = candidate.replace(/(careers|jobs|inc)$/, '') // "hcacareers" → "hca"
  if (candidate.length < 2) return null
  // Short names are usually initials: "pnc" → "PNC". Otherwise capitalize: "amazon" → "Amazon"
  return candidate.length <= 4
    ? candidate.toUpperCase()
    : candidate[0].toUpperCase() + candidate.slice(1)
}

export function extractCompanyAndRole(from: string, subject: string, snippet: string): Extracted {
  const text = `${subject}\n${snippet}`

  let company: string | null = null
  let role: string | null = null

  // 1. Phrases in the email itself
  for (const pattern of TEXT_PATTERNS) {
    const groups = pattern.exec(text)?.groups
    company = cleanCompany(groups?.company)
    if (company) {
      role = cleanRole(groups?.role)
      break
    }
  }

  // 2. The sender's name, then their email domain, then "interest in X"
  company ??= companyFromSenderName(from)
  company ??= companyFromAddress(from)
  company ??= cleanCompany(INTEREST.exec(text)?.groups?.company)

  // The job title, if a pattern above didn't already find it
  if (!role) {
    for (const pattern of ROLE_PATTERNS) {
      role = cleanRole(pattern.exec(text)?.groups?.role)
      if (role) break
    }
  }

  return { company, role }
}

// For comparing company names: "DICK'S Sporting Goods, Inc." and "Dick's Sporting Goods" → "dickssportinggoods"
export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/^the\s+/, '')
    .replace(/[,\s]+(inc|llc|corp|corporation|co|ltd|l\.?p)\.?$/, '')
    .replace(/[^a-z0-9]/g, '')
}
