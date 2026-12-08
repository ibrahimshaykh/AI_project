// Loads the model packaged with the extension (no network) and checks text, keeping only the
// last result.
import { createChecker } from './core/check.js';

let loading;
function load() {
  loading ??= fetch(chrome.runtime.getURL('core/model.json'))
    .then((response) => response.json())
    .then(createChecker)
    .catch((error) => {
      loading = undefined; // try again next time
      throw error;
    });
  return loading;
}

export async function checkAndSave(text) {
  const { check } = await load();
  const result = check(text);
  await chrome.storage.local.set({ lastResult: { text, result } });
  return result;
}
