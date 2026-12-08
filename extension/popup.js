import { NAME } from './core/brand.js';
import { checkAndSave } from './checker.js';
import { renderResult } from './ui/result.js';

const form = document.getElementById('form');
const input = document.getElementById('text');
const output = document.getElementById('result');

function say(message) {
  const line = document.createElement('p');
  line.className = 'message';
  line.textContent = message;
  output.replaceChildren(line);
}

document.getElementById('name').textContent = NAME;
document.title = NAME;

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!input.value.trim()) {
    say('Paste a job posting first.');
    return;
  }
  try {
    renderResult(output, await checkAndSave(input.value));
  } catch (error) {
    console.error(error);
    say('Something went wrong. Close this window and try again.');
  }
});

// Show the last check, including one started from the right-click menu.
chrome.action.setBadgeText({ text: '' });
const { lastResult } = await chrome.storage.local.get('lastResult');
if (lastResult && !input.value) {
  input.value = lastResult.text;
  if (lastResult.failed) say('The check failed. Press Check to try again.');
  else renderResult(output, lastResult.result);
}
