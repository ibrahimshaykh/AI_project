// Service worker: the right-click "Check with ScamShield" item.
import { NAME } from './core/brand.js';
import { checkAndSave } from './checker.js';

const MENU_ID = 'scamshield-check';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU_ID, title: `Check with ${NAME}`, contexts: ['selection'] });
  });
});

async function handleMenuClick(info) {
  if (info.menuItemId !== MENU_ID || !info.selectionText) return;
  try {
    await checkAndSave(info.selectionText);
  } catch (error) {
    console.error(error);
    // Say so in the popup, rather than leaving an older result there.
    await chrome.storage.local.set({ lastResult: { text: info.selectionText, failed: true } })
      .catch(() => chrome.storage.local.remove('lastResult'));
  }
  try {
    await chrome.action.openPopup();
  } catch {
    // Not allowed here (or an older Chrome): mark the toolbar icon instead.
    await chrome.action.setBadgeBackgroundColor({ color: '#2a46ff' });
    await chrome.action.setBadgeText({ text: '!' });
  }
}

chrome.contextMenus.onClicked.addListener(handleMenuClick);
globalThis.handleMenuClick = handleMenuClick; // a module's functions are otherwise out of a test's reach
