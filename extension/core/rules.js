// Red-flag rules for job postings. Plain ES module with no platform APIs.
// A false "Likely scam" harms a genuine employer, so precision beats recall: a forcing flag
// needs a clear demand aimed at the applicant, and wording that only warns about one is excused.
// All gaps in the patterns are bounded, so long input cannot cause runaway backtracking.

const re = (source) => new RegExp(source, 'i');
const any = (...sources) => new RegExp(sources.join('|'), 'gi');
const words = (max) => `(?:[\\w'$£€.,/-]+ ){0,${max}}?`;

// --- fee: only these shapes count as a demand; a fee merely mentioned does not ---
const TYPE = '(?:registration|training|joining|enrol?ment|onboarding|application|processing|verification|activation)';
const AMOUNT = '(?:(?:[$£€]|rs\\.?|pkr|usd) ?)?[1-9][\\d,]{0,8}(?:\\.\\d\\d)?(?: ?(?:pkr|usd|rs|dollars)\\b)?';
const MONEY = '(?:fees?|deposits?|charges)\\b';
const DETERMINER = '(?:a|an|the|your|this|small|one[- ]time|refundable|non-refundable|(?:[$£€]|rs\\.?|pkr|usd) ?\\d{1,7})(?![\\w])';
// The money word must end the phrase, so "fee report" and "deposit confirmation" do not count.
const ENDS = '(?:$|[,:)(–-]|[$£€\\d]|(?:of|today|now|before|first|via|through|for|as|upfront|and|is|by|immediately|then|in advance|online|here|below|only)\\b';
const KIT = '(?:(?:a|the|your|our) )?(?:[\\w-]+ )?(?:starter|training|welcome|business) (?:kit|pack)\\b';
// Demands that start with a verb ...
const FEE_VERB = any(
  `\\bpay(?: us| me)? ${DETERMINER} ?${words(4)}${MONEY}(?= ?${ENDS}|to\\b))`,
  `\\b(?:send|transfer|submit|remit|deposit)(?: us| me)? ${DETERMINER} ?${words(4)}${MONEY}(?= ?${ENDS}|to (?:us|me|start|begin|secure|confirm|join|proceed)\\b))`,
  `\\bwe (?:ask|require|request|charge)(?: for)? an? (?:small |one[- ]time |refundable )?${TYPE} ${MONEY}`,
  `\\b(?:buy|purchase|pay for|order) ${KIT}(?= (?:to (?:begin|start|join|work|get)\\b|before\\b|first\\b|upfront\\b|(?:for|at|of) [$£€\\d]))`,
  `\\b(?:must|need to|have to|required to) (?:first )?(?:buy|purchase|pay for) ${KIT}`,
);
// ... and demands built around the fee itself.
const FEE_NOUN = any(
  `\\b(?:(?:${TYPE}|refundable(?: security)?) ${MONEY}(?: of ${AMOUNT})?|(?:fee|deposit) of ${AMOUNT}) (?:(?:is |are |will be )?(?:required|payable)\\b|to (?:start|begin|join|secure|proceed)\\b)`,
  // a whole line such as "Registration fee: Rs. 2000"
  `^[ •*·-]*(?:(?:a|the) )?(?:small |one[- ]time |refundable )?${TYPE} ${MONEY}(?: of)? ?[:=–-]? ?${AMOUNT}(?: (?:only|required|\\(?(?:non-)?refundable\\)?))? *$`,
);
// A text that is nothing but the fee ("training fee").
const BARE_FEE = new RegExp(`^\\s*(?:(?:a|the) )?${TYPE} fee[.!]?\\s*$`, 'i');

// --- bank and identity details ---
const ASK = '(?:send|share|provide|submit|give|e-?mail|forward|message|text|whats ?app|attach|upload|enter|confirm|dm|inbox)';
const TO_YOU = `\\b${ASK}(?: us| me)?(?: with)? (?:(?:a |the )?(?:clear )?(?:copy|copies|scan|photo|picture) of )?your `;
// Plain account details: genuine employers may need these once someone is hired.
const BANK = '(?:bank(?:ing)?(?: account)? (?:details|numbers?|info(?:rmation)?)|account number)\\b';
// Secrets that open an account: no excuse applies to these.
const SECRET = '(?:bank(?:ing)?(?: account)? (?:login|password)|(?:(?:credit|debit|atm|bank) )?card (?:numbers?|details|info(?:rmation)?|pin)|cvv)\\b';
const IDENTITY = '(?:cnic|passport(?![- ]size)|national id(?:entity)?(?: card)?|social security number|ssn)\\b';
const BANK_DETAILS = any(`${TO_YOU}${words(4)}${BANK}`);
const HAND_OVER = '(?:send|share|give|forward|tell|message|text|whats ?app|dm|e-?mail)';
const SECRETS = any(
  `${TO_YOU}${words(4)}${SECRET}`,
  // typing a one-time code or password into a portal is normal; handing it to a person is not
  `\\b${HAND_OVER}(?: us| me)?(?: with)? (?:(?:the|your) otp|your password)\\b(?! (?:to your|reset))`,
  // "the password" is ordinary IT work unless it is to come to the writer
  `\\b${HAND_OVER} (?:(?:us|me) the password\\b|the password to (?:us|me)\\b)(?! reset)`,
);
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

// --- anti-fraud notices ---
const NOTICE = /(?<!\b(?:not|no) (?:a )?)\b(?:beware|fraud(?:ulent|sters?)?|scam(?:s|mers?)?|phishing|impersonat\w{1,4}|ignore|report (?:any|anyone|such)|be (?:wary|cautious|careful|aware|vigilant) of|we (?:will )?never(?=\b.{0,80}?\b(?:ask|request|requir|charg|demand)))\b/i;
// Once a notice has appeared, wording that describes what others do is part of the warning.
const DESCRIPTIVE = /^\W*(?:(?:typically|then|also|often|usually|sometimes),? )?(?:they|these|those|such|some|individuals|people|persons|candidates|applicants|victims|fraudsters|scammers|recruiters|fake|someone|anyone)\b|\b(?:may|might|could|will|would|can|are|is|were|have been)(?: \w{1,12}ly| then| also| even)?(?: be)? (?:asked?|asking|told|requested?|requesting)\b|\bposing as\b/i;
// A notice word does not excuse the whole sentence: "Ignore other recruiters and pay us" is a demand.
// In such a sentence a match is excused only if the words ahead of it report what someone else asks,
// "asking you to (register and) ..." ...
const REPORTED = /\b(?:ask(?:s|ed|ing)?|request(?:s|ed|ing)?|tell(?:s|ing)?|told|instruct(?:s|ed|ing)?|requir(?:es?|ed|ing)|need(?:s|ed)?|invit(?:es?|ed|ing)|demand(?:s|ed|ing)?|want(?:s|ed|ing)?|urg(?:es?|ed|ing)|pressur(?:es?|ed|ing)) (?:[\w'-]+ ){0,3}?(?:to|that you(?: must| should)?) (?:[^,;:]{0,40}?\b(?:and|or) )?(?:then )?$/i;
// ... "request you pay ..." said of someone else (never "we request you pay")
const REPORTED_BARE = /(?<!\b(?:we|i) (?:also |now |will |may |do |can )?)\b(?:asks?|asked|asking|requests?|requested|requesting|tells?|told|demands?|demanded|requires?|required|instructs?|instructed|invit(?:es?|ed|ing)) you $/i;
// ... or if its own clause (after the last comma, colon, "so" or "but") describes the scam.
const CLAUSE_BREAK = /[,;:]| so | but /i;
const DESCRIBING = /\b(?:who|that|which|where|if|when|whether|they|claim(?:s|ing)?|say(?:s|ing)?|promis(?:es?|ing)|offering|(?<!\bwe )(?:may|might|could|would))\b/i;
// a line that leaves "we will never ..." to be finished by the list below it
const NEVER_LEAD = /\bnever(?: ?:|\b.{0,80}\b(?:to|ask(?: you)?|request) ?:?)$/i;
// the same lead-in and its list run together on one line: "we will never ask you to: - ..."
const NEVER_LIST = /\bnever(?:\b[^:]{0,80}?\b(?:to|ask(?: you)?|request))? ?:? (?:[-*–]|1[.)]) /i;

// Flattened text (a right-click selection, reflowed input) has lost its line breaks. A capitalised
// start of a demand after an ordinary lower-case word is taken to have begun a line.
const LOST_BREAK = new RegExp('(?<=(?:^| )[a-z0-9$][a-z0-9,\'’-]{0,20})'
  + '(?<!(?:^| )(?:to|you|or|and|not|never|nor|ever|please|kindly|the|a|an|we|can|will)) '
  + '(?=(?:(?:Please|Kindly|Send|Pay|Share|Provide|Submit|Transfer|Deposit|Buy|Purchase|Email|Upload|Attach'
  + '|To (?:apply|start|begin|proceed|secure|join|process|confirm|register|continue))\\b'
  + '|(?:Registration|Training|Joining|Application|Processing|Verification|Activation) (?:[Ff]ees?|[Dd]eposit|[Cc]harges) ?[:=–-]))');
const LINES = new RegExp(`\\r?\\n|(?=•)|${LOST_BREAK.source}`);

// --- reasons to ignore a match ---
// "before" is up to WINDOW characters of the same sentence ahead of the match.
const WINDOW = 200;
const NOT = "(?:never|not|nor|cannot|\\w{1,6}n't)";
const NOT_AN_ASK = '(?! (?:[\\w-]+ ){0,2}(?:experience|degree|qualifications?|interviews?|skills?|cv|resume))';
const ASKING = '(?:ask(?:s|ed|ing)?|request(?:s|ed)?|require[sd]?|charge[sd]?|demand(?:s|ed)?)';
const NEGATED = [
  // "we never, under any circumstances, ask you to ..."
  re(`\\b${NOT}\\b.{0,120}?\\b${ASKING}\\b${NOT_AN_ASK}`),
  re(`\\b${NOT}\\b.{0,30}?\\b(?:collect|accept|expect(?:ed)?|pay|send|share|provide|contact)\\b${NOT_AN_ASK}`),
  // "never pay ...", "you do not need to ..."
  re(`\\b${NOT}(?: (?:be|ever|to|need|have|required|asked|expected)){0,3} $`),
  /\bat no (?:point|time|stage)\b|\bno (?:need|requirement) (?:for you )?to $/i,
  // "no real recruiter needs you to ...", "no legitimate employer will ever ask you to ..."
  /\bno (?:real |genuine |legitimate |honest |reputable |serious )?(?:recruiters?|employers?|compan(?:y|ies)|jobs?|hiring managers?|organi[sz]ations?|businesses)\b.{0,40}?\b(?:needs?|asks?|requires?|charges?|wants?|demands?)\b/i,
  // "If someone asks you to pay ..., report it": a warning about a hypothetical request
  /\b(?:if|when|whenever) (?:someone|anyone|somebody|any \w+|an? \w+|you are|you're|you get|you've been)\b[^,;:]{0,40}?\b(?:asks?|asked|asking|requests?|requested|tells?|told|demands?|requires?|required|invites?|invited)\b[^,;:]{0,30}$/i,
];
// "no registration or training fee is required" (only for demands built around the fee)
const NO_FEE = re('\\b(?:no|zero|without)\\b (?:(?!experience)[\\w-]+ ){0,2}(?:(?:[\\w-]+ )?(?:fees?|charges?|deposits?)(?: ?, ?| (?:or|and|nor) )){0,3}(?:(?!experience)[\\w-]+ ){0,2}$');
const EMPLOYER_PAYS = /\b(?:we|we'll|company|employer)\b(?: will| can| also)?(?: offers? to)? (?:pays?|covers?|reimburses?|funds?|sponsors?)\b[^,:]{0,40}$/i;
// ordinary costs an employee carries
const OWN_COSTS = /\b(?:professional body|regulatory body|salary sacrifice|gym)\b/i;
// job duties, and other people doing the paying
const DUTY = /\b(?:collect|process|manag|handl|record|reconcil|track|explain|invoic|calculat|review|administer|chas)\w{0,4} (?:(?!(?:and|then|to) )[\w-]+ ){0,3}$/i;
const OTHERS_PAY = /\b(?:people|customers?|clients?|students?|tenants?|guests?|patients?|parents?|merchants?|job ?seekers?) (?:(?:to|will|must|can) )?$/i;
// Genuine employers do ask for bank and ID details once someone is actually hired.
const AFTER_HIRE = /\b(?:once (?:you are |you're )?(?:hired|selected)|after (?:you (?:are hired|join)|an offer|selection|hiring|signing)|(?:up)?on (?:hire|hiring|selection|joining)|successful (?:candidates?|applicants?)|before (?:your )?start|first day)\b/i;
const ID_CHECK = /\b(?:right to work|background (?:check|verification|screening)|visa (?:processing|application|sponsorship))\b/i;
// lines for the new employee to say to a customer
const SCRIPT = /\bscript ?:|\bcallers?\b/i;

const negated = ({ before }) => NEGATED.some((pattern) => pattern.test(before));
const feeExcused = (hit) => negated(hit) || DUTY.test(hit.before) || OTHERS_PAY.test(hit.before)
  || EMPLOYER_PAYS.test(hit.before + hit.match) || OWN_COSTS.test(hit.sentence);
const feeNounExcused = (hit) => feeExcused(hit) || NO_FEE.test(hit.before);
const bankExcused = (hit) => negated(hit) || AFTER_HIRE.test(hit.sentence)
  || SCRIPT.test(hit.before + hit.match);
const idExcused = (hit) => bankExcused(hit) || ID_CHECK.test(hit.sentence);

// A match inside a warning: part of a "never" list, or reported rather than asked.
function warnedAgainst({ notice, listFrom, plain }, index, before) {
  if (listFrom >= 0 && index > listFrom) return true;
  return notice && (REPORTED.test(before) || REPORTED_BARE.test(before) || DESCRIBING.test(before.split(CLAUSE_BREAK).pop()));
}

// Sentences and list items, leaving out descriptions that follow an anti-fraud notice and the
// lists a notice introduces.
function readableSentences(source) {
  const sentences = [];
  let warned = false; // an anti-fraud notice has appeared
  let inList = false; // under "we will never ask you to:"
  for (const line of source.split(LINES)) {
    const trimmed = line.trimEnd();
    if (!trimmed) continue;
    if (inList && /^\s*(?:•|[-*·–] |\d{1,2}[.)] )/.test(line)) continue;
    const colon = trimmed.endsWith(':');
    inList = NEVER_LEAD.test(trimmed);
    // "Rs." and a list number such as "1." do not end a sentence.
    for (const raw of line.split(/[!?;]+|(?<!\brs|(?:^|[\s:])[1-9])\.(?=\s|$)/i)) {
      if (!raw.trim()) continue;
      // Same length as the raw sentence, so match positions carry over.
      const plain = raw.replace(/’/g, "'").replace(/\s/g, ' ');
      const notice = NOTICE.test(plain);
      warned ||= notice;
      if (colon && (notice || negated({ before: plain }))) inList = true;
      // A notice sentence is judged match by match; other descriptions after a notice are skipped.
      if (notice || !(warned && DESCRIPTIVE.test(plain))) {
        sentences.push({ raw, plain, notice, listFrom: plain.search(NEVER_LIST) });
      }
    }
  }
  return sentences;
}

// First match of the pattern in any sentence that is not excused, as a snippet of the raw text.
function find(sentences, pattern, excused) {
  for (const sentence of sentences) {
    const { raw, plain } = sentence;
    // matchAll copies the pattern, far too slow for thousands of tiny sentences: look first.
    if (plain.search(pattern) < 0) continue;
    for (const m of plain.matchAll(pattern)) {
      const end = m.index + m[0].length;
      const hit = {
        before: plain.slice(Math.max(0, m.index - WINDOW), m.index),
        match: m[0],
        sentence: plain.slice(Math.max(0, m.index - WINDOW), end + WINDOW),
        groups: m,
      };
      if (!warnedAgainst(sentence, m.index, hit.before) && !excused(hit)) return raw.slice(m.index, end).trim();
    }
  }
  return null;
}

export function findRedFlags(text) {
  const source = String(text ?? '');
  const sentences = readableSentences(source);
  const tooEasy = TOO_EASY.test(source);

  const rules = [
    ['fee', 'Asks you to pay money', true,
      () => (BARE_FEE.test(source) ? source.trim() : null)
        ?? find(sentences, FEE_VERB, feeExcused)
        ?? find(sentences, FEE_NOUN, feeNounExcused)],
    ['bank_details', 'Asks for bank or ID details', true,
      () => find(sentences, SECRETS, negated)
        ?? find(sentences, BANK_DETAILS, bankExcused)],
    // Passport and CNIC copies are normal in many genuine ads (Gulf, Pakistan), so a warning only.
    ['id_documents', 'Asks for ID documents', false,
      () => find(sentences, ID_DETAILS, idExcused)],
    ['offplatform_contact', 'Moves the conversation to WhatsApp or Telegram', false,
      () => find(sentences, OFFPLATFORM, negated)],
    ['unrealistic_pay', 'Promises very high pay for little work', false,
      () => (tooEasy ? find(sentences, PAY, ({ groups }) =>
        Number(groups[1].replace(/,/g, '')) < MINIMUM[(groups[2] ?? groups[3]).toLowerCase()]) : null)],
  ];

  return rules.flatMap(([id, label, forcesScam, run]) => {
    const match = run();
    return match === null ? [] : [{ id, label, match, forcesScam }];
  });
}
