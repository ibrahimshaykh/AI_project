// The public entry point: model score plus red-flag rules.
// Plain ES module with no platform APIs.
import { createModel } from './model.js';
import { findRedFlags } from './rules.js';

const VERDICTS = { Fraudulent: 'Likely scam', Real: 'Looks real', Unclear: 'Unclear' };

// The model only learned English; it calls other languages "Real", so those get no verdict.
const ENGLISH = new Set('the and to of in is are for you your we our with be this that will on as an or have'.split(' '));
const FOREIGN = new Set(('de la el los las en que para con una del y se busca buen sueldo '
  + 'le les des pour avec une nous vous est et dans '
  + 'und der das wir mit für ein eine einen ist zu '
  + 'em um uma os não com il di che gli '
  + 'wij zoeken een voor ons je bent nieuwe '
  + 'dan yang untuk dengan kami dicari kantor syarat '
  + 'hai aur ke ki ko ka').split(' '));

// Particles that also start place names ("El Paso", "Des Moines").
const PLACE = new Set('de del la las el los le les des'.split(' '));

// Foreign words must be varied and frequent, so place names and tech terms do not count.
function isEnglish(text) {
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0;
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  if (latin * 3 < letters) return false; // mostly another script
  const words = [...text.matchAll(/\p{L}+/gu)];
  const shouting = /(?<!\p{Lu})(?:\p{Lu}{2,} +){3}/u.test(text); // a whole line in capitals
  const distinct = new Set();
  let english = 0;
  let foreign = 0;
  words.forEach((found, i) => {
    const word = found[0];
    const lower = word.toLowerCase();
    if (!shouting && word.length > 1 && word === word.toUpperCase()) return; // "DE", "LA", "DI"
    const next = words[i + 1];
    if (PLACE.has(lower) && /^\p{Lu}/u.test(word) && next && /^\p{Lu}/u.test(next[0])
      && next.index === found.index + word.length + 1) return;
    if (ENGLISH.has(lower)) english += 1;
    else if (FOREIGN.has(lower)) {
      foreign += 1;
      distinct.add(lower);
    }
  });
  return !(distinct.size >= 3 && foreign > english && foreign >= words.length * 0.15);
}

export function createChecker(modelJson) {
  const model = createModel(modelJson);

  function check(input) {
    const text = String(input ?? '');
    const redFlags = findRedFlags(text);
    const { label, fraudProbability, confidence, raised, lowered } = isEnglish(text)
      ? model.score(text)
      : { label: 'Unclear', fraudProbability: 0, confidence: 0, raised: [], lowered: [] };
    const forced = redFlags.some((flag) => flag.forcesScam);
    return {
      verdict: forced ? 'Likely scam' : VERDICTS[label],
      decidedBy: forced ? 'red_flags' : label === 'Unclear' ? 'none' : 'model',
      fraudProbability,
      confidence,
      raised,
      lowered,
      redFlags,
    };
  }

  return { check };
}
