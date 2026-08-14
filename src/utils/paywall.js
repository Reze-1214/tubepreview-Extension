/**
 * TubePreview — Paywall / License Gatekeeper
 *
 * Free Tier  : 1 replacement per browser session.
 * Pro Tier   : Unlimited replacements, Mobile View, Export (watermark-free).
 *
 * Validation backend: Gumroad License API
 *   POST https://api.gumroad.com/v2/licenses/verify
 *   Body: product_id=<permalink>&license_key=<key>
 *   Docs: https://app.gumroad.com/api#license-verification
 *
 * NOTE: fetch() harus dijalankan dari background service worker,
 *       bukan content script, untuk menghindari CORS.
 */

import { getStorage, setStorage } from './storage.js';

// ── Gumroad endpoint ───────────────────────────────────────────────────────
// Isi GUMROAD_PRODUCT_ID dengan permalink product Gumroad-mu
// (bukan URL lengkap — hanya bagian setelah gumroad.com/l/)
const GUMROAD_PRODUCT_ID = 'oqowkl';
const GUMROAD_VERIFY_URL = 'https://api.gumroad.com/v2/licenses/verify';

/**
 * Check if the current user has Pro access (reads from storage).
 * @returns {Promise<boolean>}
 */
export async function isProUser() {
  const isPro = await getStorage('isPro');
  return isPro === true;
}

/**
 * Check if the free tier limit has been reached for this session.
 * Free limit: 1 replacement per session (tracked in chrome.storage.session if
 * available, falls back to chrome.storage.local with a reset-on-install guard).
 * @returns {Promise<boolean>} true = still within free limit
 */
export async function checkFreeLimit() {
  const count = (await getStorage('sessionReplacementCount')) ?? 0;
  return count < 1;
}

/**
 * Increment the session replacement counter in storage.
 */
export async function incrementUsage() {
  const count = (await getStorage('sessionReplacementCount')) ?? 0;
  await setStorage('sessionReplacementCount', count + 1);
}

/**
 * Gate check — call before every replacement action.
 * @returns {Promise<{ allowed: boolean, reason?: string }>}
 */
export async function canReplace() {
  if (await isProUser()) return { allowed: true };
  if (await checkFreeLimit()) return { allowed: true };
  return {
    allowed: false,
    reason: 'Free tier limit reached. Upgrade to Pro for unlimited previews.',
  };
}

/**
 * Validate a Gumroad license key against the API.
 * Should be called from the background service worker only.
 *
 * @param {string} licenseKey
 * @returns {Promise<{ valid: boolean, error?: string, meta?: object }>}
 */
export async function validateLicenseKey(licenseKey) {
  if (!licenseKey || licenseKey.trim().length < 8) {
    return { valid: false, error: 'License key too short.' };
  }

  try {
    const body = new URLSearchParams({
      product_id:           GUMROAD_PRODUCT_ID,
      license_key:          licenseKey.trim(),
      increment_uses_count: 'false',
    });

    const res = await fetch(GUMROAD_VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    const data = await res.json();

    if (!data.success) {
      return { valid: false, error: data.message ?? 'Invalid or already used license key.' };
    }

    if (data.purchase?.refunded || data.purchase?.chargebacked) {
      return { valid: false, error: 'This license has been refunded.' };
    }

    return {
      valid: true,
      meta: {
        email:   data.purchase?.email ?? null,
        orderId: data.purchase?.sale_id ?? null,
        product: data.purchase?.product_name ?? null,
      },
    };
  } catch (err) {
    console.debug('[TubePreview]', 'License validation network error:', err.message);
    return { valid: false, error: 'Network error. Check your connection and try again.' };
  }
}
