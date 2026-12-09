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

const SVG = 'http://www.w3.org/2000/svg';
const ARC = 'M14 112 A96 96 0 0 1 206 112'; // the half circle of the gauge

// A half-circle meter, 0 to 100, like the web scanner's. Only drawn when the model scored the text.
function gauge(doc, probability) {
  const value = Math.round(probability * 100);
  const wrap = doc.createElement('div');
  wrap.className = 'ss-gauge';
  const svg = doc.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 220 124');
  svg.setAttribute('aria-hidden', 'true');
  const arcs = ['ss-track', 'ss-arc'].map((name) => {
    const path = doc.createElementNS(SVG, 'path');
    path.setAttribute('d', ARC);
    path.setAttribute('pathLength', '100');
    path.setAttribute('class', name);
    return path;
  });
  svg.append(...arcs);
  const [, arc] = arcs;
  arc.style.strokeDashoffset = '100';
  const num = doc.createElement('div');
  num.className = 'ss-num';
  const strong = doc.createElement('strong');
  strong.textContent = percent(probability).replace('under ', '<').replace('over ', '>');
  const caption = doc.createElement('span');
  caption.textContent = 'fraud estimate';
  num.append(strong, caption);
  const ends = doc.createElement('div');
  ends.className = 'ss-ends';
  for (const text of ['Real', 'Scam']) {
    const end = doc.createElement('span');
    end.textContent = text;
    ends.append(end);
  }
  wrap.append(svg, num, ends);
  // set after two frames so the arc sweeps in (the CSS skips the sweep for reduced motion)
  const view = doc.defaultView;
  view.requestAnimationFrame(() => view.requestAnimationFrame(() => {
    arc.style.strokeDashoffset = String(100 - Math.max(value, 1));
  }));
  return wrap;
}

export function renderResult(container, result) {
  const doc = container.ownerDocument;
  const make = (tag, className, text) => {
    const element = doc.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  };

  const root = make('div', `ss-result ss-${TONES[result.verdict] ?? 'unclear'}`);
  const scored = result.confidence > 0;

  // the dark dashboard on top: verdict, meter and three small tiles
  const top = make('section', 'ss-top');
  top.append(make('h2', 'ss-verdict', result.verdict));
  if (scored) top.append(gauge(doc, result.fraudProbability));
  const tiles = make('div', 'ss-tiles');
  const strongFlags = result.redFlags.filter((flag) => flag.forcesScam).length;
  for (const [label, value] of [
    ['Decided by', { red_flags: 'Red flags', model: 'The model' }[result.decidedBy] ?? 'Not decided'],
    ['Red flags', String(result.redFlags.length)],
    ['Strong ones', String(strongFlags)],
  ]) {
    const tile = make('div', 'ss-tile');
    tile.append(make('small', '', label), make('b', '', value));
    tiles.append(tile);
  }
  top.append(tiles, make('p', 'ss-why', explain(result)));
  root.append(top);

  const body = make('section', 'ss-body');
  if (result.redFlags.length) {
    const list = make('ul', 'ss-flags');
    for (const { label, match, forcesScam } of result.redFlags) {
      const item = make('li', forcesScam ? 'ss-strong' : '');
      const text = make('div', 'ss-flag-text');
      text.append(make('strong', '', label), make('q', '', match));
      item.append(make('span', 'ss-flag-icon', '⚑'), text);
      list.append(item);
    }
    body.append(make('h3', '', 'Red flags'), list);
  }

  for (const [kind, title, words] of [
    ['raised', 'Words that raised the score', result.raised],
    ['lowered', 'Words that lowered the score', result.lowered],
  ]) {
    if (!words.length) continue;
    const list = make('ul', `ss-chips ss-${kind}`);
    list.append(...words.map((word) => make('li', '', word)));
    body.append(make('h3', '', title), list);
  }

  body.append(make('p', 'ss-note',
    'This is a guide, not proof. Check the employer yourself before sharing money or documents.'));
  root.append(body);
  container.replaceChildren(root);
}
