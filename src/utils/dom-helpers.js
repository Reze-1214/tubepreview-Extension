/**
 * TubePreview — Resilient YouTube DOM Query Selectors
 * Uses structural/semantic selectors only. Never use obfuscated CSS class names.
 */

/**
 * Returns the first visible video card element based on current page context.
 * @returns {Element|null}
 */
export function getFirstVideoCard() {
  const selectors = [
    'ytd-rich-item-renderer',      // Homepage grid
    'ytd-video-renderer',           // Search results
    'ytd-compact-video-renderer',   // Sidebar / watch page
  ];

  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (el) return el;
  }
  return null;
}

/**
 * Returns all visible video cards on the current page.
 * @returns {Element[]}
 */
export function getAllVideoCards() {
  const selectors = [
    'ytd-rich-item-renderer',
    'ytd-video-renderer',
    'ytd-compact-video-renderer',
  ];

  for (const sel of selectors) {
    const els = [...document.querySelectorAll(sel)];
    if (els.length > 0) return els;
  }
  return [];
}

/**
 * Extracts the thumbnail <img> from a video card element.
 * @param {Element} card
 * @returns {HTMLImageElement|null}
 */
export function getThumbnailImg(card) {
  return (
    card.querySelector('a#thumbnail img') ||
    card.querySelector('yt-image img') ||
    card.querySelector('img') ||
    null
  );
}

/**
 * Extracts the title element from a video card.
 * @param {Element} card
 * @returns {Element|null}
 */
export function getTitleEl(card) {
  return (
    card.querySelector('yt-formatted-string#video-title') ||
    card.querySelector('#video-title') ||
    card.querySelector('a#video-title-link') ||
    null
  );
}

/**
 * Waits for a selector to appear in the DOM.
 * @param {string} selector
 * @param {number} timeoutMs
 * @returns {Promise<Element>}
 */
export function waitForElement(selector, timeoutMs = 1500) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(selector);
    if (existing) return resolve(existing);

    const observer = new MutationObserver(() => {
      const el = document.querySelector(selector);
      if (el) {
        observer.disconnect();
        resolve(el);
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });

    setTimeout(() => {
      observer.disconnect();
      reject(new Error(`[TubePreview] waitForElement timeout: "${selector}"`));
    }, timeoutMs);
  });
}
