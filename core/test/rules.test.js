import test from 'node:test';
import assert from 'node:assert/strict';
import { findRedFlags } from '../rules.js';

const ids = (text) => findRedFlags(text).map((f) => f.id);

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
  bank_details: {
    forcesScam: true,
    yes: [
      'send your bank account details',
      'share your CNIC and passport copy',
      'provide your card number',
      'Email us a copy of your passport.',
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
  });
  test(`${id}: does not match`, () => {
    assert.deepEqual(no.filter((text) => ids(text).includes(id)), []);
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
