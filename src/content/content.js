/**
 * TubePreview — Content Script (Free)
 * Shadow DOM floating widget — 100% free, no paywall.
 */

(function () {
  'use strict';

  // ─── Constants ──────────────────────────────────────────────────────────
  const WIDGET_ID = 'tubepreview-root';
  const MOBILE_MODAL_ID = 'tubepreview-mobile-modal';
  const FALLBACK_MODAL_ID = 'tubepreview-fallback-modal';
  const TITLE_CHAR_RECOMMENDED = 60;
  const TITLE_CHAR_HARD_LIMIT = 100;
  const DOM_WAIT_TIMEOUT = 1500; // ms before fallback modal triggers

  // ─── State ──────────────────────────────────────────────────────────────
  let currentBlobUrl = null;
  let previewWidgetBlobUrl = null;   // blob URL shown inside widget dropzone preview
  let originalThumbnailSrc = null;
  let originalTitleText = null;
  let activeCard = null;
  let currentView = 'desktop'; // 'desktop' | 'mobile'
  let isDarkTheme = true;      // theme toggle state

  // Draggable listener refs — stored so we can remove them on cleanup
  let _dragMoveHandler = null;
  let _dragUpHandler = null;


  // ─── YouTube DOM Selectors ───────────────────────────────────────────────
  const CARD_SELECTORS = [
    'ytd-rich-item-renderer',
    'ytd-video-renderer',
    'ytd-compact-video-renderer',
  ];

  function getFirstVideoCard() {
    for (const sel of CARD_SELECTORS) {
      const el = document.querySelector(sel);
      if (el) return el;
    }
    return null;
  }

  function getThumbnailImg(card) {
    return (
      card.querySelector('a#thumbnail img') ||
      card.querySelector('yt-image img') ||
      card.querySelector('img') ||
      null
    );
  }

  function getTitleEl(card) {
    return (
      card.querySelector('yt-formatted-string#video-title') ||
      card.querySelector('#video-title') ||
      card.querySelector('a#video-title-link') ||
      null
    );
  }

  // Wait for a selector with timeout — used for fallback detection
  function waitForElement(selector, timeoutMs = DOM_WAIT_TIMEOUT) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector(selector);
      if (existing) return resolve(existing);
      // Guard: body may not exist on very early injection
      const observeTarget = document.body || document.documentElement;
      const observer = new MutationObserver(() => {
        const el = document.querySelector(selector);
        if (el) { observer.disconnect(); resolve(el); }
      });
      observer.observe(observeTarget, { childList: true, subtree: true });
      setTimeout(() => { observer.disconnect(); reject(new Error('timeout')); }, timeoutMs);
    });
  }


  // ─── Widget HTML ─────────────────────────────────────────────────────────
  function buildWidgetHTML() {
    return `
      <div class="tp-widget" id="tp-widget">
        <!-- Header -->
        <div class="tp-header" id="tp-header">
          <span class="tp-logo">▶ TubePreview</span>
          <div class="tp-header-actions">
            <button class="tp-btn-icon" id="tp-theme-btn" title="Toggle theme">◐</button>
            <button class="tp-btn-icon" id="tp-minimize-btn" title="Minimize">—</button>
          </div>
        </div>

        <!-- View Tabs -->
        <div class="tp-tabs" id="tp-tabs">
          <button class="tp-tab active" id="tp-tab-desktop" data-view="desktop">Desktop</button>
          <button class="tp-tab" id="tp-tab-mobile" data-view="mobile">Mobile</button>
        </div>

        <!-- Body -->
        <div class="tp-body" id="tp-body">
          <!-- Thumbnail Upload -->
          <div class="tp-section">
            <label class="tp-label">THUMBNAIL</label>
            <div class="tp-dropzone" id="tp-dropzone">
              <input type="file" id="tp-file-input" accept="image/*" style="display:none;" />
              <div class="tp-drop-inner" id="tp-drop-trigger">
                <span class="tp-drop-icon">⬆</span>
                <span class="tp-drop-text">Drop image or <u>browse</u></span>
              </div>
              <div class="tp-preview-wrap" id="tp-preview-wrap" style="display:none;">
                <img id="tp-preview-img" class="tp-preview-img" src="" alt="preview" />
                <button class="tp-btn-icon tp-clear-btn" id="tp-clear-img" title="Remove">✕</button>
              </div>
            </div>
          </div>

          <!-- Title Input -->
          <div class="tp-section">
            <label class="tp-label">
              TITLE
              <span class="tp-char-count" id="tp-char-count">0 / ${TITLE_CHAR_RECOMMENDED}</span>
            </label>
            <textarea id="tp-title-input" class="tp-textarea"
              placeholder="Enter video title..."
              maxlength="${TITLE_CHAR_HARD_LIMIT}" rows="2"></textarea>
            <div class="tp-char-bar-wrap">
              <div class="tp-char-bar" id="tp-char-bar"></div>
            </div>
          </div>

          <!-- Actions -->
          <div class="tp-actions">
            <button class="tp-btn tp-btn-primary" id="tp-apply-btn">Apply Preview</button>
            <button class="tp-btn tp-btn-ghost" id="tp-reset-btn">Reset</button>
          </div>
          <!-- Export -->
          <button class="tp-btn tp-btn-export" id="tp-export-btn" title="Export side-by-side comparison PNG">
            ⬇ Export Comparison
          </button>

          <!-- Status -->
          <div class="tp-status" id="tp-status"></div>
        </div>
      </div>
    `;
  }


  // ─── Widget CSS ──────────────────────────────────────────────────────────
  function buildWidgetCSS() {
    return `
      :host {
        all: initial;
        position: fixed;
        bottom: 24px;
        right: 24px;
        z-index: 2147483647;
        font-family: 'Inter', system-ui, -apple-system, sans-serif;
      }
      * { box-sizing: border-box; margin: 0; padding: 0; }

      /* ── Theme variables ── */
      .tp-widget {
        --tp-bg:       #0f172a;
        --tp-bg2:      #18181b;
        --tp-border:   #27272a;
        --tp-border2:  #3f3f46;
        --tp-text:     #e4e4e7;
        --tp-muted:    #71717a;
        --tp-subtle:   #52525b;
        --tp-accent:   #06b6d4;
        --tp-red:      #ff0000;
        --tp-ok:       #22c55e;
        --tp-warn:     #f59e0b;
        --tp-err:      #ef4444;
      }
      .tp-widget.light {
        --tp-bg:       #f8fafc;
        --tp-bg2:      #f1f5f9;
        --tp-border:   #e2e8f0;
        --tp-border2:  #cbd5e1;
        --tp-text:     #0f172a;
        --tp-muted:    #64748b;
        --tp-subtle:   #94a3b8;
      }

      .tp-widget {
        width: 280px;
        background: var(--tp-bg);
        border: 1px solid var(--tp-border);
        border-radius: 8px;
        box-shadow: 0 8px 32px rgba(0,0,0,0.55);
        overflow: hidden;
        color: var(--tp-text);
        font-size: 12px;
        line-height: 1.4;
        user-select: none;
        transition: background 0.2s, color 0.2s, border-color 0.2s;
      }

      /* ── Header ── */
      .tp-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 10px 12px;
        background: var(--tp-bg2);
        border-bottom: 1px solid var(--tp-border);
        cursor: move;
      }
      .tp-logo {
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.08em;
        color: var(--tp-red);
        text-transform: uppercase;
      }
      .tp-header-actions { display: flex; align-items: center; gap: 6px; }
      .tp-btn-icon {
        background: transparent;
        border: none;
        color: var(--tp-muted);
        cursor: pointer;
        font-size: 13px;
        padding: 2px 4px;
        border-radius: 3px;
        line-height: 1;
        transition: color 0.15s;
      }
      .tp-btn-icon:hover { color: var(--tp-text); }

      /* ── Tabs ── */
      .tp-tabs {
        display: flex;
        background: var(--tp-bg2);
        border-bottom: 1px solid var(--tp-border);
      }
      .tp-tab {
        flex: 1;
        padding: 7px 0;
        border: none;
        background: transparent;
        color: var(--tp-muted);
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        cursor: pointer;
        border-bottom: 2px solid transparent;
        transition: color 0.15s, border-color 0.15s;
        font-family: inherit;
      }
      .tp-tab:hover { color: var(--tp-text); }
      .tp-tab.active {
        color: var(--tp-accent);
        border-bottom-color: var(--tp-accent);
      }

      /* ── Body ── */
      .tp-body {
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .tp-body.collapsed { display: none; }

      /* ── Section ── */
      .tp-section { display: flex; flex-direction: column; gap: 6px; }
      .tp-label {
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.1em;
        color: var(--tp-muted);
        text-transform: uppercase;
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .tp-char-count {
        font-family: 'SF Mono', 'Fira Code', monospace;
        font-size: 10px;
        font-weight: 400;
        color: var(--tp-subtle);
        letter-spacing: 0;
      }
      .tp-char-count.warn { color: var(--tp-warn); }
      .tp-char-count.over { color: var(--tp-err); }

      /* ── Dropzone ── */
      .tp-dropzone {
        border: 1px dashed var(--tp-border2);
        border-radius: 6px;
        min-height: 72px;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: border-color 0.15s, background 0.15s;
        overflow: hidden;
        position: relative;
      }
      .tp-dropzone:hover, .tp-dropzone.drag-over {
        border-color: var(--tp-accent);
        background: rgba(6,182,212,0.05);
      }
      .tp-drop-inner {
        display: flex; flex-direction: column;
        align-items: center; gap: 4px; padding: 16px;
      }
      .tp-drop-icon { font-size: 18px; color: var(--tp-subtle); }
      .tp-drop-text { font-size: 11px; color: var(--tp-muted); }
      .tp-drop-text u { color: var(--tp-accent); }
      .tp-preview-wrap { width: 100%; position: relative; }
      .tp-preview-img { width: 100%; height: 80px; object-fit: cover; display: block; }
      .tp-clear-btn {
        position: absolute; top: 4px; right: 4px;
        background: rgba(0,0,0,0.7) !important;
        color: #e4e4e7 !important;
        border-radius: 50% !important;
        width: 20px; height: 20px;
        display: flex; align-items: center; justify-content: center;
        font-size: 10px !important;
      }

      /* ── Textarea ── */
      .tp-textarea {
        width: 100%;
        background: var(--tp-bg2);
        border: 1px solid var(--tp-border2);
        border-radius: 6px;
        color: var(--tp-text);
        font-family: inherit;
        font-size: 12px;
        padding: 8px 10px;
        resize: none;
        outline: none;
        transition: border-color 0.15s;
        user-select: text;
      }
      .tp-textarea:focus { border-color: var(--tp-accent); }
      .tp-textarea::placeholder { color: var(--tp-subtle); }

      /* ── Char Bar ── */
      .tp-char-bar-wrap {
        height: 2px; background: var(--tp-border); border-radius: 1px; overflow: hidden;
      }
      .tp-char-bar {
        height: 100%; width: 0%; background: var(--tp-accent);
        border-radius: 1px; transition: width 0.1s, background 0.1s;
      }
      .tp-char-bar.warn { background: var(--tp-warn); }
      .tp-char-bar.over { background: var(--tp-err); }

      /* ── Buttons ── */
      .tp-actions { display: flex; gap: 8px; }
      .tp-btn {
        flex: 1; padding: 8px 0; border: none; border-radius: 6px;
        font-size: 11px; font-weight: 700; letter-spacing: 0.05em;
        text-transform: uppercase; cursor: pointer; transition: opacity 0.15s;
        font-family: inherit;
      }
      .tp-btn:hover { opacity: 0.85; }
      .tp-btn:active { opacity: 0.7; }
      .tp-btn-primary { background: var(--tp-red); color: #fff; }
      .tp-btn-ghost { background: var(--tp-border); color: var(--tp-muted); }

      /* ── Status / Upsell ── */
      .tp-status { font-size: 11px; color: var(--tp-subtle); min-height: 14px; text-align: center; }
      .tp-status.ok  { color: var(--tp-ok); }
      .tp-status.err { color: var(--tp-err); }

      /* ── Export button ── */
      .tp-btn-export {
        width: 100%;
        padding: 7px 0;
        border: 1px dashed var(--tp-border2);
        border-radius: 6px;
        background: transparent;
        color: var(--tp-muted);
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        cursor: pointer;
        transition: border-color 0.15s, color 0.15s, background 0.15s;
        font-family: inherit;
      }
      .tp-btn-export:hover {
        border-color: var(--tp-accent);
        color: var(--tp-accent);
        background: rgba(6,182,212,0.05);
      }
      .tp-btn-export:active { opacity: 0.7; }
      .tp-btn-export.loading { opacity: 0.5; cursor: wait; }
    `;
  }


  // ─── Mobile Phone-Frame Modal CSS ────────────────────────────────────────
  function buildMobileModalCSS() {
    return `
      :host {
        all: initial;
        position: fixed;
        inset: 0;
        z-index: 2147483646;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0,0,0,0.75);
        font-family: 'Inter', system-ui, sans-serif;
        backdrop-filter: blur(4px);
      }
      * { box-sizing: border-box; margin: 0; padding: 0; }

      .mm-container {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 16px;
        padding: 24px;
      }

      .mm-label {
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.12em;
        color: #71717a;
        text-transform: uppercase;
      }

      /* Phone frame */
      .mm-phone {
        width: 240px;
        background: #111;
        border-radius: 36px;
        border: 3px solid #3f3f46;
        box-shadow: 0 0 0 6px #18181b, 0 24px 48px rgba(0,0,0,0.8);
        overflow: hidden;
        position: relative;
      }

      /* Notch */
      .mm-notch {
        width: 80px;
        height: 20px;
        background: #111;
        border-radius: 0 0 14px 14px;
        margin: 0 auto;
        position: relative;
        z-index: 1;
        border: 3px solid #3f3f46;
        border-top: none;
      }

      /* Phone screen */
      .mm-screen {
        background: #0f0f0f;
        padding: 0;
        min-height: 360px;
        overflow-y: auto;
        scrollbar-width: none;
      }
      .mm-screen::-webkit-scrollbar { display: none; }

      /* YT-like header bar */
      .mm-yt-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 12px;
        background: #0f0f0f;
        position: sticky;
        top: 0;
        z-index: 2;
      }
      .mm-yt-logo {
        font-size: 13px;
        font-weight: 900;
        color: #ff0000;
        letter-spacing: -0.03em;
      }
      .mm-yt-icons { display: flex; gap: 8px; }
      .mm-yt-icon { width: 16px; height: 16px; background: #3f3f46; border-radius: 50%; }

      /* Video card inside phone */
      .mm-card {
        display: flex;
        flex-direction: column;
        background: #0f0f0f;
        padding: 8px;
        gap: 6px;
        border-bottom: 1px solid #1f1f1f;
      }
      .mm-thumb-wrap {
        width: 100%;
        aspect-ratio: 16/9;
        border-radius: 6px;
        overflow: hidden;
        background: #1f1f1f;
        position: relative;
      }
      .mm-thumb {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
      .mm-thumb-placeholder {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #52525b;
        font-size: 28px;
      }
      .mm-duration {
        position: absolute;
        bottom: 4px;
        right: 4px;
        background: rgba(0,0,0,0.8);
        color: #fff;
        font-size: 9px;
        font-weight: 700;
        padding: 1px 4px;
        border-radius: 3px;
        font-family: 'SF Mono', monospace;
      }
      .mm-meta { display: flex; gap: 8px; padding: 0 2px; }
      .mm-avatar {
        width: 28px;
        height: 28px;
        border-radius: 50%;
        background: #3f3f46;
        flex-shrink: 0;
        margin-top: 2px;
      }
      .mm-info { flex: 1; display: flex; flex-direction: column; gap: 3px; }
      .mm-title {
        font-size: 11px;
        font-weight: 600;
        color: #e4e4e7;
        line-height: 1.3;
        display: -webkit-box;
        -webkit-line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
        word-break: break-word;
      }
      .mm-channel { font-size: 10px; color: #71717a; }
      .mm-views   { font-size: 10px; color: #71717a; }

      /* Readability indicator */
      .mm-readability {
        width: 100%;
        padding: 8px 12px;
        background: #18181b;
        border-radius: 6px;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .mm-read-label {
        font-size: 9px;
        font-weight: 700;
        letter-spacing: 0.1em;
        color: #71717a;
        text-transform: uppercase;
      }
      .mm-read-val {
        font-size: 12px;
        font-weight: 700;
        color: #22c55e;
      }
      .mm-read-val.warn { color: #f59e0b; }
      .mm-read-val.bad  { color: #ef4444; }

      /* Close button */
      .mm-close {
        background: #27272a;
        border: none;
        color: #a1a1aa;
        padding: 8px 24px;
        border-radius: 6px;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        cursor: pointer;
        font-family: inherit;
        transition: background 0.15s;
      }
      .mm-close:hover { background: #3f3f46; color: #e4e4e7; }

      /* Bottom phone bar */
      .mm-home-bar {
        height: 4px;
        width: 60px;
        background: #3f3f46;
        border-radius: 2px;
        margin: 6px auto;
      }
    `;
  }


  // ─── Mobile Modal: mount / update / destroy ──────────────────────────────
  function openMobileModal(imgSrc, titleText) {
    // Remove existing if any
    const existing = document.getElementById(MOBILE_MODAL_ID);
    if (existing) existing.remove();

    const titleLen = (titleText || '').length;
    let readClass = '', readLabel = 'Good';
    if (titleLen > TITLE_CHAR_HARD_LIMIT) { readClass = 'bad'; readLabel = 'Too long — likely truncated'; }
    else if (titleLen > TITLE_CHAR_RECOMMENDED) { readClass = 'warn'; readLabel = 'May be truncated on mobile'; }
    else if (titleLen === 0) { readLabel = 'No title entered'; readClass = 'warn'; }

    const host = document.createElement('div');
    host.id = MOBILE_MODAL_ID;
    document.documentElement.appendChild(host);

    const shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = buildMobileModalCSS();
    shadow.appendChild(style);

    const thumbHTML = imgSrc
      ? `<img class="mm-thumb" src="${imgSrc}" alt="thumbnail" />`
      : `<div class="mm-thumb-placeholder">▶</div>`;

    const container = document.createElement('div');
    container.innerHTML = `
      <div class="mm-container">
        <span class="mm-label">Mobile Preview</span>

        <div class="mm-phone">
          <div class="mm-notch"></div>
          <div class="mm-screen">
            <!-- Fake YT bar -->
            <div class="mm-yt-bar">
              <span class="mm-yt-logo">YouTube</span>
              <div class="mm-yt-icons">
                <div class="mm-yt-icon"></div>
                <div class="mm-yt-icon"></div>
              </div>
            </div>

            <!-- Video card -->
            <div class="mm-card">
              <div class="mm-thumb-wrap">
                ${thumbHTML}
                <span class="mm-duration">12:34</span>
              </div>
              <div class="mm-meta">
                <div class="mm-avatar"></div>
                <div class="mm-info">
                  <div class="mm-title">${titleText || 'Your video title will appear here'}</div>
                  <div class="mm-channel">Your Channel</div>
                  <div class="mm-views">123K views · 2 days ago</div>
                </div>
              </div>
            </div>

            <!-- Second card (context) -->
            <div class="mm-card" style="opacity:0.35;">
              <div class="mm-thumb-wrap">
                <div class="mm-thumb-placeholder">▶</div>
                <span class="mm-duration">8:20</span>
              </div>
              <div class="mm-meta">
                <div class="mm-avatar"></div>
                <div class="mm-info">
                  <div class="mm-title">Another video in the feed</div>
                  <div class="mm-channel">Some Channel</div>
                  <div class="mm-views">45K views · 1 week ago</div>
                </div>
              </div>
            </div>
          </div>
          <div class="mm-home-bar"></div>
        </div>

        <!-- Readability indicator -->
        <div class="mm-readability">
          <div class="mm-read-label">Title readability</div>
          <div class="mm-read-val ${readClass}">${readLabel} (${titleLen} chars)</div>
        </div>

        <button class="mm-close" id="mm-close-btn">Close</button>
      </div>
    `;
    shadow.appendChild(container);

    // Close on button click or backdrop click
    shadow.getElementById('mm-close-btn').addEventListener('click', closeMobileModal);
    shadow.host.addEventListener('click', (e) => {
      if (e.target === shadow.host) closeMobileModal();
    });

    console.debug('[TubePreview]', 'Mobile modal opened.');
  }

  function closeMobileModal() {
    const el = document.getElementById(MOBILE_MODAL_ID);
    if (el) el.remove();
  }


  // ─── Fallback Overlay Modal ───────────────────────────────────────────────
  // Shown when YouTube DOM cards are not found after DOM_WAIT_TIMEOUT
  function buildFallbackModalCSS() {
    return `
      :host {
        all: initial;
        position: fixed;
        inset: 0;
        z-index: 2147483645;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0,0,0,0.65);
        font-family: 'Inter', system-ui, sans-serif;
      }
      * { box-sizing: border-box; margin: 0; padding: 0; }

      .fb-box {
        background: #0f172a;
        border: 1px solid #3f3f46;
        border-radius: 10px;
        padding: 24px 28px;
        max-width: 340px;
        width: 90vw;
        display: flex;
        flex-direction: column;
        gap: 14px;
        box-shadow: 0 12px 40px rgba(0,0,0,0.7);
      }
      .fb-icon { font-size: 28px; text-align: center; }
      .fb-title {
        font-size: 13px;
        font-weight: 700;
        color: #e4e4e7;
        text-align: center;
      }
      .fb-desc {
        font-size: 11px;
        color: #71717a;
        line-height: 1.6;
        text-align: center;
      }
      .fb-desc code {
        background: #18181b;
        color: #06b6d4;
        padding: 1px 5px;
        border-radius: 3px;
        font-family: 'SF Mono', monospace;
        font-size: 10px;
      }
      .fb-thumb-wrap {
        width: 100%;
        aspect-ratio: 16/9;
        border-radius: 8px;
        overflow: hidden;
        background: #18181b;
        border: 1px solid #27272a;
        position: relative;
      }
      .fb-thumb {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
      .fb-thumb-empty {
        width: 100%;
        height: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        color: #3f3f46;
        font-size: 32px;
      }
      .fb-title-preview {
        font-size: 12px;
        font-weight: 600;
        color: #e4e4e7;
        line-height: 1.4;
        padding: 8px 10px;
        background: #18181b;
        border-radius: 6px;
        border: 1px solid #27272a;
        min-height: 36px;
        word-break: break-word;
      }
      .fb-title-preview.empty { color: #52525b; font-style: italic; }
      .fb-actions {
        display: flex; gap: 8px;
      }
      .fb-btn {
        flex: 1;
        padding: 9px 0;
        border: none;
        border-radius: 6px;
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        cursor: pointer;
        font-family: inherit;
        transition: opacity 0.15s;
      }
      .fb-btn:hover { opacity: 0.85; }
      .fb-btn-primary { background: #ff0000; color: #fff; }
      .fb-btn-ghost { background: #27272a; color: #a1a1aa; }
      .fb-note {
        font-size: 9px;
        color: #52525b;
        text-align: center;
        letter-spacing: 0.04em;
      }
    `;
  }

  function openFallbackModal(imgSrc, titleText) {
    const existing = document.getElementById(FALLBACK_MODAL_ID);
    if (existing) { updateFallbackModal(existing, imgSrc, titleText); return; }

    const host = document.createElement('div');
    host.id = FALLBACK_MODAL_ID;
    document.documentElement.appendChild(host);

    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = buildFallbackModalCSS();
    shadow.appendChild(style);

    renderFallbackContent(shadow, imgSrc, titleText);
    console.debug('[TubePreview]', 'Fallback overlay modal opened (DOM injection failed).');
  }

  function renderFallbackContent(shadow, imgSrc, titleText) {
    const thumbHTML = imgSrc
      ? `<img class="fb-thumb" src="${imgSrc}" alt="thumbnail" />`
      : `<div class="fb-thumb-empty">🖼</div>`;

    const titleClass = titleText ? '' : 'empty';
    const titleDisplay = titleText || 'Your title will appear here';

    const box = document.createElement('div');
    box.innerHTML = `
      <div class="fb-box">
        <div class="fb-icon">⚠️</div>
        <div class="fb-title">YouTube DOM Not Found</div>
        <div class="fb-desc">
          Could not inject into YouTube's video cards.<br/>
          Showing standalone preview instead.<br/>
          Try navigating to <code>youtube.com</code> homepage.
        </div>
        <div class="fb-thumb-wrap">${thumbHTML}</div>
        <div class="fb-title-preview ${titleClass}">${titleDisplay}</div>
        <div class="fb-actions">
          <button class="fb-btn fb-btn-primary" id="fb-mobile-btn">Mobile View</button>
          <button class="fb-btn fb-btn-ghost" id="fb-close-btn">Close</button>
        </div>
        <div class="fb-note">TUBEPREVIEW — FALLBACK MODE</div>
      </div>
    `;
    shadow.appendChild(box);

    shadow.getElementById('fb-close-btn').addEventListener('click', closeFallbackModal);
    shadow.getElementById('fb-mobile-btn').addEventListener('click', () => {
      closeFallbackModal();
      openMobileModal(imgSrc, titleText);
    });
  }

  function updateFallbackModal(host, imgSrc, titleText) {
    const shadow = host.shadowRoot;
    const existing = shadow.querySelector('.fb-box')?.parentElement;
    if (existing) existing.remove();
    renderFallbackContent(shadow, imgSrc, titleText);
  }

  function closeFallbackModal() {
    const el = document.getElementById(FALLBACK_MODAL_ID);
    if (el) el.remove();
  }


  // ─── Status helper ───────────────────────────────────────────────────────
  function setStatus(shadow, msg, type = '') {
    const el = shadow.getElementById('tp-status');
    if (!el) return;
    el.textContent = msg;
    el.className = `tp-status ${type}`;
    if (msg) setTimeout(() => {
      if (el.textContent === msg) { el.textContent = ''; el.className = 'tp-status'; }
    }, 3000);
  }

  // ─── Core: Apply replacement ─────────────────────────────────────────────
  async function applyPreview(shadow) {
    const fileInput = shadow.getElementById('tp-file-input');
    const titleInput = shadow.getElementById('tp-title-input');
    const newTitle = titleInput.value.trim();
    const hasImage = fileInput?.files?.length > 0;

    if (!hasImage && !newTitle) {
      setStatus(shadow, 'Add an image or title to preview.', 'err');
      return;
    }

    if (currentView === 'mobile') {
      if (currentBlobUrl) { URL.revokeObjectURL(currentBlobUrl); currentBlobUrl = null; }
      if (hasImage) currentBlobUrl = URL.createObjectURL(fileInput.files[0]);
      openMobileModal(currentBlobUrl, newTitle);
      setStatus(shadow, 'Mobile preview opened ✓', 'ok');
      return;
    }

    // Desktop: inject into YouTube DOM
    activeCard = activeCard || getFirstVideoCard();

    if (!activeCard) {
      if (currentBlobUrl) { URL.revokeObjectURL(currentBlobUrl); currentBlobUrl = null; }
      if (hasImage) currentBlobUrl = URL.createObjectURL(fileInput.files[0]);
      openFallbackModal(currentBlobUrl, newTitle);
      setStatus(shadow, 'Fallback mode — DOM not found.', 'err');
      return;
    }

    const thumbImg = getThumbnailImg(activeCard);
    const titleEl = getTitleEl(activeCard);

    if (hasImage && thumbImg) {
      if (!originalThumbnailSrc) originalThumbnailSrc = thumbImg.src;
      if (currentBlobUrl) { URL.revokeObjectURL(currentBlobUrl); currentBlobUrl = null; }
      currentBlobUrl = URL.createObjectURL(fileInput.files[0]);
      thumbImg.src = currentBlobUrl;
      thumbImg.style.objectFit = 'cover';
    }

    if (newTitle && titleEl) {
      if (!originalTitleText) originalTitleText = titleEl.textContent;
      titleEl.textContent = newTitle;
    }

    setStatus(shadow, 'Preview applied ✓', 'ok');
  }

  // ─── Core: Reset ─────────────────────────────────────────────────────────
  function resetPreview(shadow) {
    closeMobileModal();
    closeFallbackModal();

    if (activeCard) {
      const thumbImg = getThumbnailImg(activeCard);
      const titleEl = getTitleEl(activeCard);
      if (thumbImg && originalThumbnailSrc) { thumbImg.src = originalThumbnailSrc; }
      if (titleEl && originalTitleText) { titleEl.textContent = originalTitleText; }
    }

    originalThumbnailSrc = null;
    originalTitleText = null;

    if (currentBlobUrl) {
      URL.revokeObjectURL(currentBlobUrl);
      currentBlobUrl = null;
      console.debug('[TubePreview]', 'Blob URL revoked on reset.');
    }
    if (previewWidgetBlobUrl) {
      URL.revokeObjectURL(previewWidgetBlobUrl);
      previewWidgetBlobUrl = null;
    }

    // Clear widget inputs
    shadow.getElementById('tp-file-input').value = '';
    shadow.getElementById('tp-title-input').value = '';
    shadow.getElementById('tp-preview-wrap').style.display = 'none';
    shadow.getElementById('tp-drop-trigger').style.display = 'flex';
    shadow.getElementById('tp-char-count').textContent = `0 / ${TITLE_CHAR_RECOMMENDED}`;
    shadow.getElementById('tp-char-bar').style.width = '0%';

    setStatus(shadow, 'Reset to original ✓', 'ok');
  }


  // ─── Canvas Export (inlined — no ES module import allowed in content scripts) ──

  function _loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('load-fail'));
      img.src = src;
    });
  }

  function _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function _wrapText(ctx, text, maxWidth) {
    const words = text.split(' ');
    const lines = [];
    let cur = '';
    for (const word of words) {
      const test = cur ? `${cur} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && cur) { lines.push(cur); cur = word; }
      else cur = test;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  async function exportComparison({ originalSrc, newSrc, title }) {
    const TW = 480, TH = 270;
    const PAD = 24, DIV = 2, LBL = 28, TITLE_H = 64;
    const CW = PAD + TW + PAD + DIV + PAD + TW + PAD;
    const CH = PAD + LBL + TH + TITLE_H + PAD;

    const canvas = document.createElement('canvas');
    canvas.width = CW; canvas.height = CH;
    const ctx = canvas.getContext('2d');

    // Background
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, CW, CH);

    // Load images (best-effort)
    let origImg = null, newImg = null;
    if (originalSrc) { try { origImg = await _loadImage(originalSrc); } catch (_) {} }
    if (newSrc)      { try { newImg  = await _loadImage(newSrc); }      catch (_) {} }

    function drawPanel(img, label, titleText, x) {
      const y = PAD;
      // Label
      ctx.font = '700 10px "SF Mono","Fira Code",monospace';
      ctx.fillStyle = '#52525b';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(label.toUpperCase(), x, y + LBL / 2);

      const ty = y + LBL;
      // Clip thumbnail
      ctx.save();
      _roundRect(ctx, x, ty, TW, TH, 8);
      ctx.clip();
      if (img) {
        const sr = img.width / img.height, dr = TW / TH;
        let sw, sh, sx, sy;
        if (sr > dr) { sh = img.height; sw = sh * dr; sx = (img.width - sw) / 2; sy = 0; }
        else         { sw = img.width;  sh = sw / dr; sx = 0; sy = (img.height - sh) / 2; }
        ctx.drawImage(img, sx, sy, sw, sh, x, ty, TW, TH);
      } else {
        ctx.fillStyle = '#18181b';
        ctx.fillRect(x, ty, TW, TH);
        ctx.font = '48px sans-serif';
        ctx.fillStyle = '#3f3f46';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('▶', x + TW / 2, ty + TH / 2);
      }
      ctx.restore();
      // Border
      ctx.strokeStyle = '#27272a'; ctx.lineWidth = 1;
      _roundRect(ctx, x, ty, TW, TH, 8); ctx.stroke();

      // Title text
      const ttY = ty + TH + 10;
      if (titleText) {
        ctx.font = '600 13px "Inter",system-ui,sans-serif';
        ctx.fillStyle = '#e4e4e7';
        ctx.textBaseline = 'top'; ctx.textAlign = 'left';
        _wrapText(ctx, titleText, TW).slice(0, 2).forEach((ln, i) => ctx.fillText(ln, x, ttY + i * 18));
      } else {
        ctx.font = 'italic 12px "Inter",system-ui,sans-serif';
        ctx.fillStyle = '#3f3f46';
        ctx.textBaseline = 'top'; ctx.textAlign = 'left';
        ctx.fillText('(no title)', x, ttY);
      }
    }

    // Left panel — original
    drawPanel(origImg, 'Original', null, PAD);

    // Divider
    const divX = PAD + TW + PAD;
    ctx.fillStyle = '#27272a';
    ctx.fillRect(divX, PAD, DIV, CH - PAD * 2);
    ctx.font = '700 10px "Inter",system-ui,sans-serif';
    ctx.fillStyle = '#3f3f46';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('VS', divX + DIV / 2, PAD + LBL + TH / 2);

    // Right panel — new preview
    drawPanel(newImg, 'Preview', title || '', divX + DIV + PAD);

    // Download
    canvas.toBlob((blob) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tubepreview-${Date.now()}.png`;
      document.documentElement.appendChild(a);
      a.click();
      document.documentElement.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      console.debug('[TubePreview]', 'Export PNG downloaded.');
    }, 'image/png');
  }

  // ─── Mount widget ────────────────────────────────────────────────────────
  function mountWidget() {
    if (document.getElementById(WIDGET_ID)) return;

    const host = document.createElement('div');
    host.id = WIDGET_ID;
    document.documentElement.appendChild(host);

    const shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = buildWidgetCSS();
    shadow.appendChild(style);

    const wrapper = document.createElement('div');
    wrapper.innerHTML = buildWidgetHTML();
    shadow.appendChild(wrapper);

    // ── File input / dropzone ──
    const dropzone   = shadow.getElementById('tp-dropzone');
    const fileInput  = shadow.getElementById('tp-file-input');
    const dropTrigger = shadow.getElementById('tp-drop-trigger');
    const previewWrap = shadow.getElementById('tp-preview-wrap');
    const previewImg  = shadow.getElementById('tp-preview-img');

    dropTrigger.addEventListener('click', () => fileInput.click());

    fileInput.addEventListener('change', () => {
      const file = fileInput.files[0];
      if (!file) return;
      // Revoke previous widget-preview blob to prevent memory leak
      if (previewWidgetBlobUrl) {
        URL.revokeObjectURL(previewWidgetBlobUrl);
        previewWidgetBlobUrl = null;
      }
      previewWidgetBlobUrl = URL.createObjectURL(file);
      previewImg.src = previewWidgetBlobUrl;
      previewWrap.style.display = 'block';
      dropTrigger.style.display = 'none';
    });

    dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('drag-over'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag-over'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('drag-over');
      const file = e.dataTransfer?.files[0];
      if (!file || !file.type.startsWith('image/')) return;
      const dt = new DataTransfer();
      dt.items.add(file);
      fileInput.files = dt.files;
      fileInput.dispatchEvent(new Event('change'));
    });

    shadow.getElementById('tp-clear-img').addEventListener('click', (e) => {
      e.stopPropagation();
      fileInput.value = '';
      if (previewWidgetBlobUrl) {
        URL.revokeObjectURL(previewWidgetBlobUrl);
        previewWidgetBlobUrl = null;
      }
      previewWrap.style.display = 'none';
      dropTrigger.style.display = 'flex';
    });

    // ── Title char counter ──
    const titleInput = shadow.getElementById('tp-title-input');
    const charCount  = shadow.getElementById('tp-char-count');
    const charBar    = shadow.getElementById('tp-char-bar');

    titleInput.addEventListener('input', () => {
      const len = titleInput.value.length;
      const pct = Math.min((len / TITLE_CHAR_HARD_LIMIT) * 100, 100);
      charCount.textContent = `${len} / ${TITLE_CHAR_RECOMMENDED}`;
      charBar.style.width = `${pct}%`;
      const state = len > TITLE_CHAR_HARD_LIMIT ? 'over' : len > TITLE_CHAR_RECOMMENDED ? 'warn' : '';
      charCount.className = `tp-char-count ${state}`;
      charBar.className = `tp-char-bar ${state}`;
    });

    // ── View tabs ──
    shadow.getElementById('tp-tab-desktop').addEventListener('click', () => {
      currentView = 'desktop';
      shadow.getElementById('tp-tab-desktop').classList.add('active');
      shadow.getElementById('tp-tab-mobile').classList.remove('active');
      shadow.getElementById('tp-apply-btn').textContent = 'Apply Preview';
    });

    shadow.getElementById('tp-tab-mobile').addEventListener('click', () => {
      currentView = 'mobile';
      shadow.getElementById('tp-tab-mobile').classList.add('active');
      shadow.getElementById('tp-tab-desktop').classList.remove('active');
      shadow.getElementById('tp-apply-btn').textContent = 'Open Mobile Preview';
    });

    // ── Apply / Reset ──
    shadow.getElementById('tp-apply-btn').addEventListener('click', () => applyPreview(shadow));
    shadow.getElementById('tp-reset-btn').addEventListener('click', () => resetPreview(shadow));

    // ── Export comparison PNG ──
    const exportBtn = shadow.getElementById('tp-export-btn');
    exportBtn.addEventListener('click', async () => {
      const fileInput = shadow.getElementById('tp-file-input');
      const titleInput = shadow.getElementById('tp-title-input');
      const hasImage = fileInput?.files?.length > 0;

      if (!hasImage && !titleInput.value.trim()) {
        setStatus(shadow, 'Add an image or title before exporting.', 'err');
        return;
      }

      exportBtn.textContent = '⏳ Generating…';
      exportBtn.classList.add('loading');
      exportBtn.disabled = true;

      try {
        let newSrc = null;
        if (hasImage) newSrc = URL.createObjectURL(fileInput.files[0]);

        await exportComparison({
          originalSrc: originalThumbnailSrc,
          newSrc,
          title: titleInput.value.trim(),
        });

        if (newSrc) setTimeout(() => URL.revokeObjectURL(newSrc), 3000);
        setStatus(shadow, 'Export downloaded ✓', 'ok');
      } catch (err) {
        console.debug('[TubePreview]', 'Export error:', err.message);
        setStatus(shadow, 'Export failed. See console.', 'err');
      } finally {
        exportBtn.textContent = '⬇ Export Comparison';
        exportBtn.classList.remove('loading');
        exportBtn.disabled = false;
      }
    });

    // ── Minimize ──
    const minimizeBtn = shadow.getElementById('tp-minimize-btn');
    const body = shadow.getElementById('tp-body');
    const tabs = shadow.getElementById('tp-tabs');
    minimizeBtn.addEventListener('click', () => {
      const collapsed = body.classList.toggle('collapsed');
      tabs.style.display = collapsed ? 'none' : 'flex';
      minimizeBtn.textContent = collapsed ? '+' : '—';
    });

    // ── Theme toggle ──
    const widget = shadow.getElementById('tp-widget');
    shadow.getElementById('tp-theme-btn').addEventListener('click', () => {
      isDarkTheme = !isDarkTheme;
      widget.classList.toggle('light', !isDarkTheme);
      shadow.getElementById('tp-theme-btn').textContent = isDarkTheme ? '◐' : '◑';
    });

    // ── Draggable ──
    makeDraggable(host, shadow.querySelector('.tp-header'));

    // ── DOM readiness check — trigger fallback if no cards found ──
    waitForElement(CARD_SELECTORS[0])
      .then(() => console.debug('[TubePreview]', 'YouTube cards found in DOM.'))
      .catch(() => console.debug('[TubePreview]', 'No video cards found within timeout — fallback ready on Apply.'));

    console.debug('[TubePreview]', 'Widget mounted.');
  }


  // ─── Draggable widget ────────────────────────────────────────────────────
  function makeDraggable(host, handle) {
    let startX, startY, startLeft, startBottom;
    let dragging = false;

    handle.addEventListener('mousedown', (e) => {
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      const rect = host.getBoundingClientRect();
      startLeft = rect.left;
      startBottom = window.innerHeight - rect.bottom;
      e.preventDefault();
    });

    // Remove previous listeners if widget was remounted after SPA navigation
    if (_dragMoveHandler) document.removeEventListener('mousemove', _dragMoveHandler);
    if (_dragUpHandler)   document.removeEventListener('mouseup',   _dragUpHandler);

    _dragMoveHandler = (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      host.style.left = `${startLeft + dx}px`;
      host.style.bottom = `${startBottom - dy}px`;
      host.style.right = 'auto';
    };
    _dragUpHandler = () => { dragging = false; };

    document.addEventListener('mousemove', _dragMoveHandler);
    document.addEventListener('mouseup',   _dragUpHandler);
  }

  // ─── SPA navigation handler ──────────────────────────────────────────────
  function onNavigation() {
    // Reset injection state — YouTube SPA rebuilds the DOM
    activeCard = null;
    originalThumbnailSrc = null;
    originalTitleText = null;

    if (currentBlobUrl) {
      URL.revokeObjectURL(currentBlobUrl);
      currentBlobUrl = null;
    }
    if (previewWidgetBlobUrl) {
      URL.revokeObjectURL(previewWidgetBlobUrl);
      previewWidgetBlobUrl = null;
    }

    closeMobileModal();
    closeFallbackModal();

    // Remove stale widget — YouTube SPA may have wiped the host element
    const stale = document.getElementById(WIDGET_ID);
    if (stale) stale.remove();

    // Wait for YouTube to finish rendering cards before remounting
    // Fallback to a fixed delay if cards don't appear (e.g. channel page with no feed)
    const remountTimeout = setTimeout(mountWidget, 2000);
    waitForElement(CARD_SELECTORS[0], 1800)
      .then(() => { clearTimeout(remountTimeout); mountWidget(); })
      .catch(() => { /* timeout fires remount via setTimeout fallback */ });
  }

  window.addEventListener('yt-navigate-finish', onNavigation);

  // ─── Init ────────────────────────────────────────────────────────────────
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountWidget);
  } else {
    mountWidget();
  }

})();
