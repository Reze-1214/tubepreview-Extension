/**
 * TubePreview — Background Service Worker (MV3)
 * Extension is 100% free. No license validation needed.
 */

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === 'install') {
    await chrome.storage.local.set({ sessionReplacementCount: 0 });
    console.debug('[TubePreview]', 'Extension installed.');
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const { type } = message ?? {};

  if (type === 'GET_SESSION_COUNT') {
    chrome.storage.local.get(['sessionReplacementCount'], (result) => {
      sendResponse({ count: result.sessionReplacementCount ?? 0 });
    });
    return true;
  }
});
