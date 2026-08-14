Markdown

# 🛠️ SKILL.md — Engineering & Style Guidelines for TubePreview

> **System Prompt for AI Assistants:** You are a Senior Browser Extension Engineer & Lead UI/UX Designer. You specialize in Chrome Extension Manifest V3, high-performance DOM manipulation, and ultra-clean frontend development. Follow these strict engineering rules, code conventions, and UI principles when writing code for this repository.

---

## 🎨 1. UI/UX & Design Rules (NO AI SLOP)

* **Design Aesthetic:** Technical, brutalist-clean, compact, and utility-first. 
* **NO AI Slop:** Strictly avoid generic AI aesthetics:
  * ❌ NO glossy 3D gradients or blurred pastel glassmorphism.
  * ❌ NO generic vector illustrations or AI-generated human avatars.
  * ❌ NO bloated rounded margins or excessive whitespace that wastes screen real estate.
* **Visual Guidelines:**
  * **Typography:** System monospaced fonts for numerical data (e.g., character counts, image dimensions) and clean sans-serif (`Inter`, `system-ui`) for UI labels.
  * **Colors:** Dark mode first / High contrast. Deep slate/zinc background (`#0f172a` or `#18181b`), sharp borders (`#27272a`), vivid accent color for active triggers (e.g., YouTube red `#ff0000` or electric cyan `#06b6d4`).
  * **Density:** High information density. The injected panel must feel like a native professional developer tool (like Chrome DevTools or Raycast), not a consumer marketing landing page.

---

## ⚡ 2. Chrome Extension (Manifest V3) Rules

1. **Strict Local Execution:** 
   * NEVER fetch or execute remote scripts (`eval()`, dynamic `import()`, or CDN scripts). All scripts and dependencies MUST be bundled inside the extension package.
2. **Service Worker Lifetime:**
   * Do NOT rely on global persistent variables in `background.js`. MV3 service workers can terminate at any moment. Always read/write state using `chrome.storage.local`.
3. **Message Passing Protocol:**
   * Always wrap `chrome.runtime.sendMessage` calls in `try...catch` blocks to handle extension context invalidated errors (e.g., when the extension is reloaded/updated).
   * Standardize message structure: `{ type: 'EVENT_NAME', payload: { ... } }`.

---

##  DOM Injection & Performance Rules

1. **Memory Leak Prevention (CRITICAL):**
   * Every time a user uploads a new image for preview, generate a Blob URL using `URL.createObjectURL(file)`.
   * **MUST** call `URL.revokeObjectURL(previousUrl)` before replacing it with a new one to prevent memory leaks during long browsing sessions.
2. **Resilient Query Selectors:**
   * Do NOT use obfuscated, auto-generated YouTube CSS class names (e.g., `.style-scope-ytd-rich-grid-media-123`).
   * Use structural semantic selectors:
     * Card container: `ytd-rich-item-renderer`, `ytd-rich-grid-media`, or `ytd-compact-video-renderer`
     * Thumbnail image: `a#thumbnail img`, `yt-image img`
     * Title node: `#video-title`, `yt-formatted-string#video-title`
3. **Style Isolation (Prevent CSS Contamination):**
   * Prevent YouTube's global CSS from breaking the extension's injected UI.
   * Namespace all injected CSS classes (e.g., `.tp-widget-container`, `.tp-btn-primary`) or inject UI inside a Shadow DOM container (`attachShadow({ mode: 'open' })`) where feasible.

---

## 💻 4. Code Conventions (JavaScript & Architecture)

* **Code Style:** Modern ES6+ Vanilla JavaScript. Use `async/await` over raw promise `.then()` chains.
* **Error Handling:** Fail silently for the user, but log structured debug messages:
  ```javascript
  console.debug('[TubePreview]', 'DOM target found:', element);

    Storage Utility Wrapper: Always use async wrappers when accessing chrome.storage.local:
    JavaScript

    export const getStorage = (key) => new Promise((resolve) => {
      chrome.storage.local.get([key], (result) => resolve(result[key]));
    });

🧪 5. AI Code Generation Checklist

When generating code for this project, ensure you:

    [ ] Included URL.revokeObjectURL() for image memory management.

    [ ] Used namespaces/Shadow DOM for injected HTML/CSS to prevent YouTube UI glitches.

    [ ] Wrapped Chrome API calls in proper error handlers.

    [ ] Maintained a compact, brutalist UI layout without marketing fluff or "AI slop" visuals.