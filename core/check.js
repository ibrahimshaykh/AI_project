// The public entry point: model score plus red-flag rules.
// Plain ES module with no platform APIs.
import { createModel } from './model.js';
import { findRedFlags } from './rules.js';

const VERDICTS = { Fraudulent: 'Likely scam', Real: 'Looks real', Unclear: 'Unclear' };

// The model only learned English; it calls other languages "Real", so those get no verdict.
const ENGLISH = new Set('the and to of in is are for you your we our with be this that will on as an or have'.split(' '));
const FOREIGN = new Set(('de la el los las en que para con una por del y '
  + 'le les des pour avec une nous vous est et dans '
  + 'und der das wir mit für ein eine einen ist zu '
  + 'em um uma os não com il di che per gli '
  + 'hai aur ke ki ko ka').split(' '));

function isEnglish(text) {
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0;
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  if (latin * 3 < letters) return false; // mostly another script
  let english = 0;
  let foreign = 0;
  for (const word of text.toLowerCase().match(/\p{L}+/gu) ?? []) {
    if (ENGLISH.has(word)) english += 1;
    else if (FOREIGN.has(word)) foreign += 1;
  }
  return foreign < 3 || foreign <= english;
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
