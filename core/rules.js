// Red-flag rules for job postings. Plain ES module with no platform APIs.
// A false "Likely scam" harms a genuine employer, so every match is checked against its
// surroundings (warnings, negations, job duties, employer-paid costs) before it counts.
// All gaps in the patterns are bounded, so long input cannot cause runaway backtracking.

const re = (source) => new RegExp(source, 'i');
const any = (...sources) => new RegExp(sources.join('|'), 'gi');
const words = (max) => `(?:[\\w'$£€.,/-]+ ){0,${max}}?`;

// --- fee ---
const FEE_NOUN = '(?:fees?|deposits?)\\b(?! (?:slips?|accounts?|schedules?|invoices?|notices?|structures?))';
const FEE = any(
  '\\b(?:registration|training|joining|enrol?ment|placement|onboarding) fees?\\b',
  '\\b(?:application|processing|verification|activation) fees?\\b(?= (?:of\\b|is required|is payable|today|now))',
  `\\b(?:pay|send|transfer|submit|remit|deposit)(?: us| me)? (?:a|an|the|your|this|small|one[- ]time|refundable|non-refundable|[$£€] ?\\d{1,6}|rs\\.? ?\\d{1,7}|pkr|usd)(?![\\w]) ?${words(4)}${FEE_NOUN}`,
  '\\bfee of [$£€] ?\\d{1,6} (?:is )?(?:required|payable)\\b',
  '\\brefundable (?:security )?(?:deposit|fee)\\b',
  '\\b(?:buy|purchase|pay for|order) (?:(?:a|the|your|our) )?(?:[\\w-]+ )?(?:starter|training|welcome|business) (?:kit|pack)\\b',
);

// --- bank and identity details ---
const ASK = '(?:send|share|provide|submit|give|e-?mail|forward|message|text|whats ?app|attach|upload|enter|confirm|dm|inbox)';
const TO_YOU = `\\b${ASK}(?: us| me)?(?: with)? (?:(?:a |the )?(?:clear )?(?:copy|copies|scan|photo|picture) of )?your `;
const BANK = '(?:bank(?:ing)?(?: account)? (?:details|numbers?|info(?:rmation)?|login|password)|account number|(?:(?:credit|debit|atm|bank) )?card (?:numbers?|details|info(?:rmation)?|pin)|cvv|otp)\\b';
const IDENTITY = '(?:cnic|passport(?![- ]size)|national id(?:entity)?(?: card)?|social security number|ssn)\\b';
const BANK_DETAILS = any(`${TO_YOU}${words(4)}${BANK}`);
const ID_DETAILS = any(`${TO_YOU}${words(4)}${IDENTITY}`);

// --- contact outside the job platform ---
const APP = '(?:whats ?app|telegram)\\b';
const OFFPLATFORM = any(
  `\\b(?:contact|message|text|dm|reach|ping|inbox|add|chat with|write to) (?:me|us)\\b[^.!?\\n]{0,40}?\\b${APP}`,
  `\\b(?:apply|(?:send|share) (?:your )?(?:cv|resume|details)|interviews?)\\b[^.!?\\n]{0,30}?\\b(?:on|via|through|at|to) (?:our )?${APP}`,
  '\\bwhats ?app (?:me|us)\\b',
  `\\b${APP} only\\b`,
  `\\b${APP} ?(?:number|no\\.?)? ?[:@-]? ?\\+\\d[\\d ()-]{6,18}`,
);

// --- pay that is too good: a large short-period amount AND an "anyone can do it" claim ---
const PAY = /[$£€] ?(\d{1,3}(?:,\d{3}){0,3}|\d{1,7})(?:\.\d\d)?\+?(?: ?(?:-|to) ?[$£€]? ?[\d,]{1,9})? ?(?:(?:per|a|an|each|every|\/) ?(day|week)|(daily|weekly))\b/gi;
const TOO_EASY = /\bno (?:prior |previous )?(?:experience|skills?)\b|\beasy (?:money|work|job|income)\b|\b(?:just|only) \d{1,2}(?: ?- ?\d{1,2})? (?:minutes|hours?)\b/i;
const MINIMUM = { day: 150, daily: 150, week: 1000, weekly: 1000 };

// --- reasons to ignore a match ---
// "before" is up to WINDOW characters of the same sentence ahead of the match.
const WINDOW = 120;
const NOT = "(?:never|not|nor|cannot|\\w{1,6}n't)";
const NOT_AN_ASK = '(?! (?:[\\w-]+ ){0,2}(?:experience|degree|qualifications?|interviews?|skills?|cv|resume))';
const NEGATED = [
  /\bat no (?:point|time|stage)\b/i,
  // "we will never, under any circumstances, ask you to ..."
  re(`\\b${NOT}\\b.{0,50}?\\b(?:ask(?:s|ed|ing)?|request(?:s|ed)?|require[sd]?|charge[sd]?|demand(?:s|ed)?|collect|accept|expect(?:ed)?|pay|send|share|provide|contact)\\b${NOT_AN_ASK}`),
  // "never pay ...", "you do not need to ..."
  re(`\\b${NOT}(?: (?:be|ever|to|need|have|required|asked|expected)){0,3} $`),
  // "no registration or training fee", "without paying any fee"
  re('\\b(?:no|zero|without)\\b (?:(?!experience)[\\w-]+ ){0,2}(?:(?:[\\w-]+ )?(?:fees?|charges?|deposits?)(?: ?, ?| (?:or|and|nor) )){0,3}(?:(?!experience)[\\w-]+ ){0,2}$'),
];
const WARNING = /\b(?:beware|be (?:wary|cautious|careful|aware)|(?:scam|fraud) (?:alert|warning)|fraudsters|scammers|(?:if|anyone|someone)\b.{0,30}?\b(?:asks?|asking|asked|requests?|requesting))\b/i;
const EMPLOYER_PAYS = /\b(?:we|we'll|company|employer)\b(?: will| also)? (?:pays?|covers?|reimburses?|funds?|sponsors?)\b[^,:]{0,40}$/i;
const SOMEONE_ELSE = /\b(?:(?:collect|process|manag|handl|record|reconcil|track|explain|invoic|calculat|review|administer|chas)\w{0,4}|customers?|clients?|students?|tenants?|guests?|patients?|parents?|merchants?|job ?seekers?|users?|subscribers?) (?:[\w-]+ ){0,3}$/i;
const COVERED_AFTER = /^[^,]{0,30}?\b(?:(?:not|never) (?:required|needed|charged|applicable)|waived|covered|reimburse(?:d|ment)|allowance|assistance|paid by|borne by|(?:from|for) (?:external )?(?:tenants|clients|customers)|from students)\b/i;
// Genuine employers do ask for ID (and bank details) once someone is actually hired.
const AFTER_HIRE = /\b(?:once (?:you are |you're )?hired|after (?:you (?:are hired|join)|an offer|signing)|(?:up)?on (?:hire|joining|your first day)|first day)\b/i;
const ID_CHECK = /\b(?:right to work|background (?:check|verification|screening)|visa (?:processing|application|sponsorship))\b/i;

const negated = ({ before }) => NEGATED.some((pattern) => pattern.test(before));
const warned = ({ before }) => WARNING.test(before);

function feeExcused(hit) {
  const { before, match, after } = hit;
  return negated(hit) || warned(hit) || SOMEONE_ELSE.test(before)
    || EMPLOYER_PAYS.test(before + match) || COVERED_AFTER.test(after);
}
const bankExcused = (hit) => negated(hit) || warned(hit) || AFTER_HIRE.test(hit.sentence);
const idExcused = (hit) => bankExcused(hit) || ID_CHECK.test(hit.sentence);

// First match of the pattern in any sentence that is not excused, as a snippet of the raw text.
function find(sentences, pattern, excused) {
  for (const { raw, plain } of sentences) {
    for (const m of plain.matchAll(pattern)) {
      const end = m.index + m[0].length;
      const hit = {
        before: plain.slice(Math.max(0, m.index - WINDOW), m.index),
        match: m[0],
        after: plain.slice(end, end + 60),
        sentence: plain.slice(Math.max(0, m.index - WINDOW), end + WINDOW),
        groups: m,
      };
      if (!excused(hit)) return raw.slice(m.index, end);
    }
  }
  return null;
}

export function findRedFlags(text) {
  const source = String(text ?? '');
  // Same length as the raw sentence, so match positions carry over.
  const sentences = source
    .split(/[!?;\n\r•]+|\.(?=\s|$)/)
    .map((raw) => ({ raw, plain: raw.replace(/’/g, "'").replace(/\s/g, ' ') }));
  const tooEasy = TOO_EASY.test(source);

  const rules = [
    ['fee', 'Asks you to pay money', true,
      () => find(sentences, FEE, feeExcused)],
    ['bank_details', 'Asks for bank or ID details', true,
      () => find(sentences, BANK_DETAILS, bankExcused) ?? find(sentences, ID_DETAILS, idExcused)],
    ['offplatform_contact', 'Moves the conversation to WhatsApp or Telegram', false,
      () => find(sentences, OFFPLATFORM, (hit) => negated(hit) || warned(hit))],
    ['unrealistic_pay', 'Promises very high pay for little work', false,
      () => tooEasy ? find(sentences, PAY, ({ groups }) =>
        Number(groups[1].replace(/,/g, '')) < MINIMUM[(groups[2] ?? groups[3]).toLowerCase()]) : null],
  ];

  return rules.flatMap(([id, label, forcesScam, run]) => {
    const match = run();
    return match === null ? [] : [{ id, label, match, forcesScam }];
  });
}
