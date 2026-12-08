// Scores a job posting exactly like the Python model (src/predict.py).
// Plain ES module with no platform APIs: used by the extension, the MCP server and the Worker.

// A URL runs until whitespace as Python defines it. JavaScript's \S differs: Python also counts
// U+001C-U+001F and U+0085 as whitespace, and does not count U+FEFF.
const NOT_SPACE = '[^\t-\r\x1c-\x20\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]';
const URL_PATTERN = new RegExp(`http${NOT_SPACE}+|www\\.${NOT_SPACE}+`, 'g');
const TOP_WORDS = 6;

export function cleanText(text) {
  return text
    .toLowerCase()
    .replace(URL_PATTERN, ' ')
    .replace(/[^a-z0-9]+/g, ' ') // Python's two steps (symbols, then whitespace runs) in one
    .trim();
}

export function createModel({ vocabulary, idf, coef, intercept, stop_words, threshold }) {
  const terms = new Map(Object.entries(vocabulary)); // a Map, so "constructor" is just a word
  const stopWords = new Set(stop_words);

  // vocabulary index -> { term, count } for the known words and word pairs of a text
  function countTerms(text) {
    const tokens = cleanText(text).split(' ').filter((t) => t.length >= 2 && !stopWords.has(t));
    const found = new Map();
    const add = (term) => {
      const index = terms.get(term);
      if (index === undefined) return;
      const entry = found.get(index);
      if (entry) entry.count += 1;
      else found.set(index, { term, count: 1 });
    };
    tokens.forEach((token, i) => {
      add(token);
      if (i > 0) add(`${tokens[i - 1]} ${token}`);
    });
    return found;
  }

  function score(text) {
    // Index order matches scikit-learn, so sums round the same way.
    const features = [...countTerms(text)]
      .sort(([a], [b]) => a - b)
      .map(([index, { term, count }]) => ({ index, term, value: count * idf[index] }));
    if (features.length === 0) {
      return { label: 'Unclear', fraudProbability: 0, confidence: 0, raised: [], lowered: [] };
    }

    const norm = Math.sqrt(features.reduce((sum, f) => sum + f.value * f.value, 0));
    let z = 0;
    for (const f of features) {
      f.push = (f.value / norm) * coef[f.index];
      z += f.push;
    }
    const fraudProbability = 1 / (1 + Math.exp(-(z + intercept)));
    const fraud = fraudProbability > threshold;

    // Strongest first; equal pushes by vocabulary index.
    const words = (sign) => features
      .filter((f) => f.push * sign > 0)
      .sort((a, b) => (b.push - a.push) * sign || a.index - b.index)
      .slice(0, TOP_WORDS)
      .map((f) => f.term);

    return {
      label: fraud ? 'Fraudulent' : 'Real',
      fraudProbability,
      confidence: fraud ? fraudProbability : 1 - fraudProbability,
      raised: words(1),
      lowered: words(-1),
    };
  }

  return { score };
}
