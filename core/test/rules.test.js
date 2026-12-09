import test from 'node:test';
import assert from 'node:assert/strict';
import { findRedFlags } from '../rules.js';

const ids = (text) => findRedFlags(text).map((f) => f.id);
const forcing = (text) => findRedFlags(text).filter((f) => f.forcesScam).map((f) => f.id);

// Chrome's right-click selection and reflowed MCP input turn line breaks into spaces.
const flatten = (text) => text.replace(/\s*\n\s*/g, ' ');
const withFlat = (list) => [...new Set(list.flatMap((text) => [text, flatten(text)]))];
// A demand must force as written, flattened, and under a notice heading in both forms.
// (A bare "training fee" counts only when it is the whole text. Wording about third parties,
// such as "Candidates must ...", is read as part of the warning once a notice has appeared.)
const HEADINGS = ['Beware of fraudsters', 'Fraud alert', 'Beware of scams'];
const THIRD_PARTY = /(?:^|\. )(?:Anyone|Candidates|Applicants)\b|\bare asked\b/;
const demandForms = (text) => withFlat([text, ...(text === 'training fee' || THIRD_PARTY.test(text) ? []
  : HEADINGS.map((heading) => `${heading}\n${text[0].toUpperCase()}${text.slice(1)}`))]);
const assertForces = (list, expected) => {
  const missed = list.flatMap(demandForms).filter((text) => (expected
    ? String(forcing(text)) !== String(expected) : !forcing(text).length));
  assert.deepEqual(missed, []);
};
const assertQuiet = (list) => assert.deepEqual(withFlat(list).filter((t) => forcing(t).length), []);

const CASES = {
  fee: {
    forcesScam: true,
    yes: [
      'pay a registration fee of $50',
      'a refundable deposit is required',
      'buy the starter kit to begin',
      'training fee',
      'No experience needed, just pay a registration fee.',
      'We do not require experience, pay a small fee to start.',
      "Don't miss out! Send the processing fee today.",
      'You must pay $30 as a security deposit.',
      'A processing fee of $20 is required.',
      'We never reply late. To process your application, pay a fee of $10.',
      'This is not a scam. Pay the joining fee now.',
      'PAY A REGISTRATION FEE',
      'A fee of $50 is required to secure your slot.',
      'A fee of $50 is required to secure your slot.',
    ],
    no: [
      'no fees, ever',
      'we pay your fee for certification',
      'no registration fee is required',
      'There is no registration or training fee.',
      'No application fee, training fee or deposit.',
      'we will never ask you to pay a fee or share bank details',
      'We will never, under any circumstances, ask you to pay a fee.',
      'Never pay a fee to get a job.',
      'You do not need to pay any training fee.',
      'We don’t charge a registration fee.',
      'Beware of anyone asking you to pay a registration fee.',
      'If someone asks for a training fee, it is a scam.',
      'The registration fee is not required.',
      'Training fees are covered by the company.',
      'The company will reimburse your training fee.',
      'Benefits: training fee reimbursement.',
      'manage security deposits for tenants',
      'Collect registration fees from students.',
      'Process application fees and issue receipts.',
      'Ensure tenants pay the security deposit on time.',
      'Help customers make a deposit.',
      'our training is free',
      'We offer low payment processing fees to merchants.',
      'We will send you a starter kit on day one.',
      'A business model where jobseekers pay a monthly fee to use the site.',
      'At no point will you be asked to pay a fee.',
      'Our fees: training fee for external clients.',
      'We offer a $500 training fee allowance.',
      'You will not be required to pay a deposit.',
      'At no point will you be asked to pay a fee.',
      'Our fees: training fee for external clients.',
      'We offer a $500 training fee allowance.',
      'Ask about our rent scheme: pay the rent deposit assistance back monthly.',
    ],
  },
  id_documents: {
    forcesScam: false,
    yes: [
      'share your CNIC and passport copy',
      'Email us a copy of your passport.',
      'Send your CV and passport copy.',
    ],
    no: [
      'We will not ask you to send your CNIC.',
      'Send your passport-size photo.',
      'candidates must have a valid passport',
    ],
  },
  bank_details: {
    forcesScam: true,
    yes: [
      'send your bank account details',
      'provide your card number',
      'Send me your credit card details and CVV.',
      'WhatsApp your bank details to receive your salary.',
      "Don't wait, send your bank details now.",
    ],
    no: [
      'Join our bank as a teller',
      'bank holidays off',
      'experience in banking',
      'we will never ask you to pay a fee or share bank details',
      'Never share your bank details with anyone.',
      'We will not ask you to send your CNIC.',
      'candidates must have a valid passport',
      'process customer card payments',
      'collect bank account details from clients',
      'Verify card details and update account numbers.',
      'Bring your passport on your first day.',
      'You will provide your passport for right to work checks.',
      'Once hired, submit your bank details to HR.',
      'Send your passport-size photo.',
      'Enter your bank details in our payroll system after you join.',
      'Enter your bank details in our payroll system after you join.',
      'Share your credit card industry experience.',
    ],
  },
  offplatform_contact: {
    forcesScam: false,
    yes: [
      'contact us on WhatsApp only',
      'message me on Telegram',
      'WhatsApp me for details.',
      'Send your CV via WhatsApp.',
      'WhatsApp: +92 300 1234567',
    ],
    no: [
      'we use Slack and Teams',
      'Experience with WhatsApp Business marketing.',
      'Reply to customer messages on WhatsApp and Telegram.',
      'We never contact candidates on WhatsApp.',
    ],
  },
  unrealistic_pay: {
    forcesScam: false,
    yes: [
      'earn $500 a day, no experience needed',
      'Earn $5000 weekly from home. No experience needed.',
      'Make £300 per day. Easy money!',
    ],
    no: [
      'salary $120,000 per year, 5 years experience',
      'Contract rate $800 per day, 10 years experience required.',
      'Earn $15 an hour, no experience needed.',
      'No experience needed. $90 per day.',
    ],
  },
};

for (const [id, { forcesScam, yes, no }] of Object.entries(CASES)) {
  test(`${id}: matches`, () => {
    for (const text of yes) {
      const flag = findRedFlags(text).find((f) => f.id === id);
      assert.ok(flag, `expected ${id}: ${text}`);
      assert.equal(flag.forcesScam, forcesScam);
      assert.ok(flag.label);
      assert.ok(flag.match && text.includes(flag.match), `snippet from raw text: ${flag.match}`);
    }
    if (forcesScam) assertForces(yes);
  });
  test(`${id}: does not match`, () => {
    assert.deepEqual(withFlat(no).filter((text) => ids(text).includes(id)), []);
  });
}

test('a warning does not hide a later demand', () => {
  assert.deepEqual(ids('There is no application fee. Pay a training fee of $40 after selection.'), ['fee']);
});

test('50,000 characters stay fast', () => {
  const pieces = ['pay ', 'send your ', 'no fee ', 'never ask ', 'contact us ', 'earn $500 ', 'a ',
    'training fee reimbursed ', 'no ', 'whatsapp ', '1,', ' '];
  const start = performance.now();
  for (const piece of pieces) findRedFlags(piece.repeat(Math.ceil(50000 / piece.length)));
  const ms = performance.now() - start;
  assert.ok(ms < 3000, `took ${ms} ms`);
});

test('review C1: anti-fraud notices are not flagged', () => {
  const notices = [
    'We will never ask you to:\n- pay a registration fee\n- send your bank details',
    'We will never ask you to:\n• pay a registration fee\n• send your bank details',
    'We will never ask you to:\n\n• pay a registration fee\n• send your bank details',
    'Beware of scams! They ask you to send your bank details.',
    'Beware of recruitment fraud. Fraudulent recruiters may contact you. They may ask you to pay a processing fee of $100.',
    'Please ignore messages asking you to pay a registration fee.',
    'Please report any recruiter requesting a refundable deposit.',
    'Any request for a registration fee is fraudulent.',
    'We never, ever (under any circumstances whatsoever, at any stage of hiring) ask you to pay a registration fee.',
  ];
  assertQuiet(notices);
});

test('review C1: a direct demand after a notice still flags', () => {
  assertForces([
    'Beware of scams. Pay a registration fee of $20 to start.',
    'We will never ask you to:\n- pay a registration fee\n\nTo apply, pay a registration fee of $20.',
    'Beware of recruitment fraud.\n\nPlease send your bank details to us.',
    'Requirements:\n- pay a registration fee\n- send your bank details',
  ]);
});

test('review C2: a fee noun without a demand is not flagged', () => {
  const ordinary = [
    'Benefits include paid training fees.',
    'Tuition and training fees paid.',
    'Benefits: 401k, dental, training fees, gym membership.',
    'Benefits:\n- Training fees\n- Gym membership',
    'Training fee: none.',
    'Training fee: $0',
    'Registration fee: Nil',
    'As a recruitment consultant you will negotiate placement fees with clients.',
    '20% commission on every placement fee.',
    'Knowledge of joining fees and direct debits.',
    'Update the training fee spreadsheet.',
    'Return the refundable deposit to guests at check-out.',
    'Offer a refundable deposit option to guests...',
    'Submit the fee report to finance.',
    'Send the deposit confirmation to the customer.',
    'Purchase the training kit for the classroom...',
    'You will order the welcome pack for new starters.',
    'Help people pay a deposit on their first home.',
  ];
  assertQuiet(ordinary);
});

test('review I2: after-hire, script and login wording is not flagged', () => {
  const ordinary = [
    'Successful candidates must provide your bank details for salary payment.',
    'Upon selection, provide your bank account details for payroll.',
    'Before your start date, provide your bank details to HR.',
    'You will greet callers and say: please provide your account number.',
    'Script: "Can you please confirm your account number?"',
    'Click Apply and upload your CV. Enter your OTP to verify your portal login.',
  ];
  assertQuiet(ordinary);
  assert.deepEqual(forcing('Share your OTP with our agent.'), ['bank_details']);
});

test('review minors: excuses do not hide real demands', () => {
  assertForces([
    'Anyone can apply, we ask a registration fee.',
    'Be careful to fill the form and pay the registration fee.',
    'For users interested pay a registration fee.',
    'Review the offer and pay the training fee.',
    'Without delay pay the training fee.',
    'No need to wait pay a training fee today.',
    'If you are asked to confirm, send your bank details.',
    'Pay Rs 2000 registration charges',
    'Pay Rs. 2000 registration charges',
    'Registration fee: Rs. 2000',
    'You must purchase the training kit.',
  ]);
});

test('genuine costs are not flagged, an online payment demand is', () => {
  assertQuiet([
    'You can pay your gym membership fees through salary sacrifice.',
    'We offer to pay your registration fees.',
    'You must pay the annual registration fee to your professional body.',
  ]);
  assert.deepEqual(forcing('Pay your registration fee online.'), ['fee']);
});

test('round 2: descriptive wording after a fraud notice does not force', () => {
  const notices = [
    'Beware of fraudulent offers. Typically, you will be asked to pay a training fee.',
    'Beware of fraudulent job offers. These often request payment. You may be asked to send your bank details.',
    'Beware of recruitment scams. We have seen fake offers. Candidates are then asked to pay a processing fee.',
    'Recruitment Fraud Warning\n\nIndividuals posing as our recruiters may ask you to pay a processing fee.',
    'Fraud alert\n• Fake recruiters are using our name.\n• You may be asked to pay a registration fee.',
    'We will never ask you to\n- pay a registration fee',
    'We will never:\n- ask you to pay a registration fee',
    'Scam notice\n\nOur team is growing.\n\nYou might be told to send your bank details.',
  ];
  assertQuiet(notices);
});

test('round 2: a plain demand after a notice still forces', () => {
  assertForces([
    'Beware of fraudulent offers. Pay a $50 registration fee.',
    'Fraud alert\n\nSend your bank details.',
    'We will never ask you to\n- pay a registration fee\nSend your bank details.',
    'To avoid scams, pay the registration fee only to our official account.',
  ]);
});

test('round 2: no excuse covers OTP, PIN, CVV or password requests', () => {
  assertForces([
    'Send us your OTP for payroll.',
    'Share your card PIN and CVV for payroll.',
    'Send us your OTP after selection.',
    'To be added to payroll, send us your bank details and card PIN.',
    'Once hired, share your bank password.',
    'Script: send us your CVV.',
    'Upon joining, send your password to us.',
    'Send your bank details now for payroll.',
    'We say: send your bank details now',
    'Can you please confirm your CNIC and send your bank details',
  ], ['bank_details']);
  assert.deepEqual(forcing('Enter your password to log in to the portal.'), []);
});

test('round 3: an unrelated "we never" does not hide a demand', () => {
  assertForces([
    'We never stop growing. Candidates must pay a $50 registration fee.',
    'We never stop growing. Applicants must send us your bank details.',
    'We never stop growing, so pay a $50 registration fee.',
    'We never fail to deliver, so send us your OTP.',
    'We never close: send your bank details and card PIN.',
    'send us your password',
    'send the password to us',
  ]);
});

test('round 3: "will never:" lists and password duties do not force', () => {
  assertQuiet([
    'Acme will never:\n- ask you to pay a registration fee',
    'Genuine recruiters will never:\n1. Ask you to pay a registration fee',
    'Duties: send the password to new starters.',
    'Share the password with your team only via the vault.',
    'give the password to users.',
  ]);
});

test('a password reset link or request is not a demand for the password', () => {
  assertQuiet([
    'Send us the password reset link if you are locked out.',
    'Users will email us the password reset requests.',
  ]);
  assert.deepEqual(forcing('Send us the password.'), ['bank_details']);
});

test('asking for the password to your own account still forces', () => {
  assert.deepEqual(forcing('Send me the password to your email account'), ['bank_details']);
});

// Runs in a browser tab and in a Worker, so many tiny lines must not be slow.
test('50,000 characters of tiny lines or bullets are checked quickly, demands still found', () => {
  const demand = 'Pay a registration fee of $50.';
  for (const unit of ['a\n', '•']) {
    const text = unit.repeat(50_000 / unit.length);
    const best = Math.min(...[1, 2, 3].map(() => {
      const start = performance.now();
      assert.deepEqual(findRedFlags(text), []);
      return performance.now() - start;
    }));
    assert.ok(best < 150, `${JSON.stringify(unit)} took ${best.toFixed(0)} ms`);
    assert.deepEqual(ids(`${text.slice(demand.length + 2)}\n${demand}\n`), ['fee']);
  }
});

test('final review: a notice word in the same sentence does not hide a demand', () => {
  assertForces([
    'Ignore other recruiters and pay a registration fee of $50 to start today',
    'Beware of fake agents, kindly send your bank account details to our HR',
    'Scammers are everywhere, so pay the registration fee of $50 only to our official account',
    'Scammers are common and we would like you to pay a registration fee of $50',
  ]);
});

test('final review: a demand on the line after a notice or never-list survives flattening', () => {
  assertForces(['Beware of fraudsters\nSend your bank account details to start'], ['bank_details']);
  for (const text of [
    'We will never ask you to:\n- pay a registration fee\nPlease send your bank details to us.',
    'We will never ask you to:\n• pay a registration fee\nTo apply, pay a registration fee of $20.',
    'We will never ask you to\n- pay a registration fee\nRegistration fee: Rs. 2000',
    'Beware of scams. They may ask you for money\nPay a registration fee of $20 to start.',
  ]) assert.ok(forcing(text).length && forcing(flatten(text)).length, text);
});

test('final review: notices in other wordings stay quiet, flattened too', () => {
  assertQuiet([
    'Beware of fraudsters who ask you to pay a registration fee.',
    'Beware of job offers where you have to pay a registration fee.',
    'Beware of anyone asking you to register and pay a registration fee.',
    'Requests to pay a registration fee are a scam.',
    'Fraud warning: criminals instruct applicants to send your bank details.',
    'Genuine recruiters will never:\n1. Ask you to pay a registration fee\n2. Ask you to send your bank details',
    'We will never ask you to:\n- attend an interview in a hotel room or any other private place\n'
      + '- hand over original certificates to a person you have not met in our office\n'
      + '- pay a registration fee\n- send your bank details',
    'Our recruiters will never ask you to Pay a registration fee.',
    'We Will Never Ask You To Pay A Registration Fee',
  ]);
});

test('ID documents alone only warn; with a bank demand the verdict is still forced', () => {
  assert.deepEqual(forcing('Send your CV and passport copy.'), []);
  assert.deepEqual(forcing('We never stop growing. Candidates must send your CNIC.'), []);
  assert.deepEqual(forcing('Can you please confirm your CNIC and send your bank details'), ['bank_details']);
});

test('R19: genuine warnings about fee demands do not force Likely scam', () => {
  assertQuiet([
    'If someone asks you to pay a registration fee, please report it to us.',
    'Fraud warning. The scammer will offer you a job, then request you pay a registration fee.',
    "Don't fall for scams: no real recruiter needs you to pay a registration fee.",
    'Beware of emails inviting you to pay a registration fee.',
    'No legitimate employer will ever ask you to pay a registration fee.',
  ]);
});

test('R19: direct demands still force, even beside a warning or an "if"', () => {
  assertForces([
    'Please pay a registration fee.',
    'If you are selected, pay a registration fee of $50.',
    'We request you pay a registration fee.',
    'Beware of scams. We require you to pay a registration fee.',
  ]);
});
