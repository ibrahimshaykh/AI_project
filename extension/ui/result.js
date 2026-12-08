// Draws a check() result. Shared by the popup and the page script, so it uses only the container's
// own document, and every string goes in as text (never as HTML).

function percent(probability) {
  const value = Math.round(probability * 100);
  if (value < 1) return 'under 1%';
  return value > 99 ? 'over 99%' : `${value}%`;
}

// Why the verdict is what it is. A confidence of 0 means the model did not score the text, so there
// is no percentage to show: "0%" would read as "certainly genuine".
function explain({ verdict, decidedBy, fraudProbability, confidence }) {
  const scored = confidence > 0;
  const noScore = 'There was not enough readable English text';
  if (decidedBy === 'red_flags') {
    return `Decided by red flags: the text makes a demand that scams make. ${scored
      ? `The model's own fraud estimate: ${percent(fraudProbability)}.`
      : `${noScore} for the model to give its own estimate.`}`;
  }
  if (verdict === 'Unclear' || decidedBy === 'none' || !scored) return `${noScore} to judge this.`;
  return `Model's fraud estimate: ${percent(fraudProbability)}.`;
}

const TONES = { 'Likely scam': 'scam', 'Looks real': 'real' };

export function renderResult(container, result) {
  const doc = container.ownerDocument;
  const make = (tag, className, text) => {
    const element = doc.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };

  const root = make('div', `ss-result ss-${TONES[result.verdict] ?? 'unclear'}`);
  root.append(make('h2', 'ss-verdict', result.verdict), make('p', 'ss-why', explain(result)));

  if (result.redFlags.length) {
    const list = make('ul', 'ss-flags');
    for (const { label, match, forcesScam } of result.redFlags) {
      const item = make('li', forcesScam ? 'ss-strong' : '');
      item.append(make('strong', '', label), make('q', '', match));
      list.append(item);
    }
    root.append(make('h3', '', 'Red flags'), list);
  }

  for (const [kind, title, words] of [
    ['raised', 'Words that raised the score', result.raised],
    ['lowered', 'Words that lowered the score', result.lowered],
  ]) {
    if (!words.length) continue;
    const list = make('ul', `ss-chips ss-${kind}`);
    list.append(...words.map((word) => make('li', '', word)));
    root.append(make('h3', '', title), list);
  }

  root.append(make('p', 'ss-note',
    'This is a guide, not proof. Check the employer yourself before sharing money or documents.'));
  container.replaceChildren(root);
}
