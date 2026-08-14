#!/usr/bin/env node
/**
 * TubePreview — Chrome Web Store Packaging Script
 *
 * Creates a production-ready zip file for Chrome Web Store submission.
 * Run from the project root: node scripts/package.js
 *
 * Output: dist/tubepreview-v{version}.zip
 *
 * Requires: Node.js >= 18 (uses built-in fs/path/child_process, no npm deps)
 */

const fs   = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// ── Config ─────────────────────────────────────────────────────────────────
const ROOT    = path.resolve(__dirname, '..');
const DIST    = path.join(ROOT, 'dist');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
const VERSION = MANIFEST.version;
const ZIP_NAME = `tubepreview-v${VERSION}.zip`;
const ZIP_PATH = path.join(DIST, ZIP_NAME);

// Files and folders to INCLUDE in the zip (relative to ROOT)
const INCLUDE = [
  'manifest.json',
  'src/background/background.js',
  'src/content/content.js',
  'src/content/content.css',
  'src/popup/popup.html',
  'src/popup/popup.js',
  'src/popup/popup.css',
  'src/utils/storage.js',
  'src/utils/dom-helpers.js',
  'src/utils/paywall.js',
  'src/utils/export.js',
  'src/assets/icons/icon16.png',
  'src/assets/icons/icon48.png',
  'src/assets/icons/icon128.png',
];

// ── Helpers ────────────────────────────────────────────────────────────────
function log(msg)  { console.log(`  \x1b[32m✓\x1b[0m ${msg}`); }
function warn(msg) { console.warn(`  \x1b[33m⚠\x1b[0m ${msg}`); }
function err(msg)  { console.error(`  \x1b[31m✗\x1b[0m ${msg}`); }

function fileSize(filePath) {
  try {
    const bytes = fs.statSync(filePath).size;
    return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
  } catch { return '—'; }
}

// ── Pre-flight checks ──────────────────────────────────────────────────────
console.log('\n\x1b[1m▶ TubePreview — Package Builder\x1b[0m');
console.log(`  Version : ${VERSION}`);
console.log(`  Output  : dist/${ZIP_NAME}\n`);

let hasErrors = false;

for (const rel of INCLUDE) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) {
    if (rel.includes('icon')) {
      warn(`Missing (non-fatal): ${rel}  ← run scripts/generate-icons.html first`);
    } else {
      err(`Missing required file: ${rel}`);
      hasErrors = true;
    }
  } else {
    log(`Found: ${rel} (${fileSize(abs)})`);
  }
}

if (hasErrors) {
  console.error('\n\x1b[31mPackaging aborted — fix missing files above.\x1b[0m\n');
  process.exit(1);
}

// ── Validate manifest.json ─────────────────────────────────────────────────
console.log('\n  Validating manifest.json…');
const required = ['manifest_version', 'name', 'version', 'action', 'content_scripts', 'background'];
for (const key of required) {
  if (!MANIFEST[key]) { err(`manifest.json missing field: "${key}"`); hasErrors = true; }
  else log(`manifest.${key} OK`);
}
if (MANIFEST.manifest_version !== 3) {
  err(`manifest_version must be 3, got ${MANIFEST.manifest_version}`);
  hasErrors = true;
}
if (hasErrors) {
  console.error('\n\x1b[31mManifest validation failed.\x1b[0m\n');
  process.exit(1);
}

// ── Build total size estimate ──────────────────────────────────────────────
let totalBytes = 0;
for (const rel of INCLUDE) {
  const abs = path.join(ROOT, rel);
  try { totalBytes += fs.statSync(abs).size; } catch {}
}
console.log(`\n  Estimated uncompressed size: ${(totalBytes / 1024).toFixed(1)} KB`);
if (totalBytes > 100 * 1024) {
  warn('Bundle is over 100 KB — consider optimizing before submission.');
}

// ── Create dist directory ──────────────────────────────────────────────────
fs.mkdirSync(DIST, { recursive: true });

// Remove old zip if exists
if (fs.existsSync(ZIP_PATH)) {
  fs.unlinkSync(ZIP_PATH);
  log(`Removed old: ${ZIP_NAME}`);
}

// ── Build zip using system zip command ────────────────────────────────────
// Uses relative paths inside the zip to match Chrome Web Store expectations
console.log('\n  Creating zip…');

const files = INCLUDE
  .filter(rel => fs.existsSync(path.join(ROOT, rel)))
  .map(rel => `"${rel}"`)
  .join(' ');

try {
  execSync(`zip -r "${ZIP_PATH}" ${files}`, {
    cwd: ROOT,
    stdio: 'pipe',
  });
  log(`Created: dist/${ZIP_NAME} (${fileSize(ZIP_PATH)})`);
} catch (e) {
  // Fallback message if zip is not available (Windows)
  err('zip command failed. On Windows, use 7-Zip or WSL:');
  err(`  cd "${ROOT}" && zip -r dist/${ZIP_NAME} ${files}`);
  process.exit(1);
}

// ── Done ───────────────────────────────────────────────────────────────────
console.log(`
\x1b[32m\x1b[1m  ✓ Package complete!\x1b[0m

  File    : dist/${ZIP_NAME}
  Size    : ${fileSize(ZIP_PATH)}
  Version : ${VERSION}

  Next steps:
  1. Go to https://chrome.google.com/webstore/devconsole
  2. Click "New Item" or update existing listing
  3. Upload dist/${ZIP_NAME}
  4. Fill in store listing: title, description, screenshots (1280×800)
  5. Submit for review
`);
