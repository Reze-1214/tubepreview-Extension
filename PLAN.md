Markdown

# 📋 PLAN.md — TubePreview (YouTube Thumbnail & Title Live Tester)

> **Context for AI Assistants:** You are building a lightweight, highly efficient Chrome Extension (Manifest V3) named **TubePreview**. The extension allows YouTube creators to test custom thumbnails and video titles directly inside the live `youtube.com` DOM in real-time. Follow the architecture, tech stack constraints, and day-by-day checklist strictly.

---

## 🎯 Executive Summary
* **Product Name:** TubePreview
* **Type:** Chrome Extension (Manifest V3)
* **Target Audience:** YouTube Creators, Video Editors, Content Strategists (Global Market)
* **Core Value Prop:** Instant visual & spatial testing of thumbnails/titles on YouTube's real homepage/search feed before publishing.
* **Monetization Model:** Freemium ($0 Free / $12 One-Time Lifetime Pass via ExtensionPay/LemonSqueezy)
* **Infrastructure Cost:** $0/month (100% Client-Side execution inside the user's browser)

---

## 🏗️ Technical Architecture & Stack

### Stack Choice
* **Manifest Specification:** Chrome Extension Manifest V3
* **UI Layer:** Vanilla JavaScript (ES6+) + Tailwind CSS (Compiled via CLI to keep bundled asset size < 100KB)
* **DOM Strategy:** Native Query Selectors + `MutationObserver` (to handle YouTube SPA dynamic page navigations)
* **State Management:** `chrome.storage.local`
* **Payment Logic:** `ExtensionPay` JS SDK or `LemonSqueezy` License API (No custom backend)

### File & Folder Structure
```text
tubepreview/
├── manifest.json
├── tailwind.config.js
├── input.css
├── src/
│   ├── assets/
│   │   ├── icons/           # 16x16, 48x48, 128x128 icons
│   │   └── watermark.png
│   ├── background/
│   │   └── background.js    # MV3 Service Worker (Handles installs & paywall state)
│   ├── content/
│   │   ├── content.js       # Core DOM injection & Youtube element listener
│   │   └── content.css      # Compiled Tailwind CSS for injected UI
│   ├── popup/
│   │   ├── popup.html       # Popup extension window
│   │   ├── popup.js         # Popup handlers & Pro unlock input
│   │   └── popup.css
│   └── utils/
│       ├── storage.js       # Chrome storage wrapper
│       ├── dom-helpers.js   # Resilient Youtube DOM query selectors
│       └── paywall.js       # License verification logic
└── PLAN.md

⚡ DOM Handling & Resiliency Strategy

YouTube uses Polymer/Shadow DOM and custom elements (ytd-rich-item-renderer, ytd-compact-video-renderer). To prevent breakage when YouTube updates its CSS classes:

    Do NOT rely on obfuscated/random CSS classes (e.g., .style-scope-123).

    Use structural/semantic attributes:

        Target container: ytd-rich-grid-media, ytd-rich-item-renderer, or ytd-compact-video-renderer

        Target image: a#thumbnail img or yt-image img

        Target title: #video-title or yt-formatted-string#video-title

    Fallback Mechanism: If DOM injection fails or target nodes are not found within 1.5 seconds, display an elegant floating Overlay Modal Preview instead of crashing or throwing silent errors.

📅 Execution Roadmap
Phase 1: Foundation & Core DOM Injector (Day 1)

    [ ] Initialize git repository and create folder structure.

    [ ] Configure manifest.json (V3) with explicit permissions:
    JSON

    {
      "manifest_version": 3,
      "name": "TubePreview — YouTube Thumbnail & Title Tester",
      "version": "1.0.0",
      "permissions": ["storage"],
      "host_permissions": ["[https://www.youtube.com/](https://www.youtube.com/)*"],
      "action": { "default_popup": "src/popup/popup.html" },
      "content_scripts": [
        {
          "matches": ["[https://www.youtube.com/](https://www.youtube.com/)*"],
          "js": ["src/content/content.js"],
          "css": ["src/content/content.css"]
        }
      ],
      "background": { "service_worker": "src/background/background.js" }
    }

    [ ] Build PoC for DOM swap in src/content/content.js:

        Target the first visible video card on https://www.youtube.com/.

        Replace the original img.src with a local blob URL (URL.createObjectURL(file)).

        Replace text content of #video-title with input text.

Phase 2: Injected UI Panel & Controls (Day 2)

    [ ] Inject floating widget onto youtube.com (fixed position, non-intrusive bottom-right panel).

    [ ] Add File Picker & Drag-and-Drop zone for image uploads.

    [ ] Add Title Input field with live character limit indicator (Recommended: 60 chars / Hard limit: 100 chars).

    [ ] Implement "Reset to Original" button to restore YouTube's native DOM state.

    [ ] Ensure proper memory cleanup: Call URL.revokeObjectURL() on previous image preview URLs to avoid memory leaks.

Phase 3: Simulator Modes & Fallback Overlay (Day 3)

    [ ] Build Desktop View preview mode (Standard grid card layout).

    [ ] Build Mobile View simulator mode (Renders a floating phone-frame preview to check text readability at scale).

    [ ] Add Dark/Light Theme Toggle check (forces container contrast check).

    [ ] Implement DOM fallback overlay modal in case YouTube updates DOM structure.

Phase 4: Shareable Export & Paywall Integration (Day 4)

    [ ] Implement "Export Comparison Screenshot":

        Generate a side-by-side PNG (Original vs. New Preview) using native <canvas>.

        Add a subtle watermark: "Previewed with TubePreview".

    [ ] Integrate Paywall Gatekeeper (src/utils/paywall.js):

        Free Tier: 1 replacement per browser session.

        Pro Tier ($12 One-Time): Unlimited replacements, Mobile View, Search Page preview, Watermark-free exports.

        Connect ExtensionPay / LemonSqueezy License Key check against chrome.storage.local.

Phase 5: QA, Polish & Store Packaging (Day 5)

    [ ] Test SPA navigation fixes (listening to yt-navigate-finish events).

    [ ] Audit performance: Guarantee 0ms impact on native YouTube scroll performance.

    [ ] Build production assets:

        App icons: 16.png, 48.png, 128.png.

        Store promo screenshots (1280x800 px).

        Store listing copy focused on keywords: YouTube thumbnail preview, CTR testing, YouTube creator tool.

    [ ] Zip build artifacts and submit to Chrome Web Store Developer Console.

🚫 Hard Constraints (What NOT to Build)

    ❌ NO custom backend server or database (Keep infra costs $0).

    ❌ NO AI image generation or automatic scoring features in V1.

    ❌ NO mandatory user login or OAuth flow.

    ❌ NO analytics scripts that breach Chrome Web Store privacy guidelines.

🧪 Testing Protocol

    Local Unpacked Installation: Load unpacked extension via chrome://extensions in Chrome Developer Mode.

    DOM Target Test: Verify image/title replacement works across:

        YouTube Homepage (/)

        YouTube Watch Page sidebar (/watch?v=...)

        YouTube Search Results (/results?search_query=...)

    Memory Test: Monitor DevTools Memory tab during 20+ consecutive image uploads. Ensure heap memory remains flat.

📊 Post-Launch Success Metrics

    30-Day Target: 200+ Active Weekly Users via organic Chrome Web Store search.

    60-Day Target: >2.5% conversion rate to $12 Pro License.