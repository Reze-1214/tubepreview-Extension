/**
 * TubePreview — Canvas Export Utility
 * Generates a side-by-side PNG: Original thumbnail vs. New preview.
 * Adds a subtle watermark for Free users.
 * Pro users get watermark-free exports.
 */

/**
 * Load an image URL into an HTMLImageElement.
 * @param {string} src
 * @returns {Promise<HTMLImageElement>}
 */
function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`[TubePreview] Failed to load image: ${src}`));
    img.src = src;
  });
}

/**
 * Draw rounded rectangle path helper.
 */
function roundRect(ctx, x, y, w, h, r) {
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

/**
 * Wrap text to fit within maxWidth. Returns array of lines.
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} maxWidth
 * @returns {string[]}
 */
function wrapText(ctx, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Main export function.
 * @param {object} opts
 * @param {string|null} opts.originalSrc  - Original YouTube thumbnail URL
 * @param {string|null} opts.newSrc       - New blob URL from user upload
 * @param {string}      opts.title        - New title text
 * @param {boolean}     opts.isPro        - Whether to suppress watermark
 * @returns {Promise<void>}               - Triggers download automatically
 */
export async function exportComparison({ originalSrc, newSrc, title, isPro }) {
  // ── Canvas dimensions ──────────────────────────────────────────────────
  const THUMB_W = 480;
  const THUMB_H = 270;  // 16:9
  const PADDING = 24;
  const DIVIDER = 2;
  const LABEL_H = 28;
  const TITLE_AREA_H = 64;
  const FOOTER_H = isPro ? 0 : 30;

  const CANVAS_W = PADDING + THUMB_W + PADDING + DIVIDER + PADDING + THUMB_W + PADDING;
  const CANVAS_H = PADDING + LABEL_H + THUMB_H + TITLE_AREA_H + PADDING + FOOTER_H;

  const canvas = document.createElement('canvas');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');

  // ── Background ─────────────────────────────────────────────────────────
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // ── Load images ────────────────────────────────────────────────────────
  let origImg = null;
  let newImg = null;

  if (originalSrc) {
    try { origImg = await loadImage(originalSrc); } catch (e) {
      console.debug('[TubePreview]', 'Could not load original thumbnail:', e.message);
    }
  }
  if (newSrc) {
    try { newImg = await loadImage(newSrc); } catch (e) {
      console.debug('[TubePreview]', 'Could not load new thumbnail:', e.message);
    }
  }

  // ── Helper: draw one panel ─────────────────────────────────────────────
  function drawPanel(img, label, titleText, x) {
    const y = PADDING;

    // Label
    ctx.font = '700 10px "SF Mono", "Fira Code", monospace';
    ctx.letterSpacing = '1px';
    ctx.fillStyle = '#52525b';
    ctx.textBaseline = 'middle';
    ctx.fillText(label.toUpperCase(), x, y + LABEL_H / 2);

    // Thumbnail frame
    const thumbY = y + LABEL_H;
    ctx.save();
    roundRect(ctx, x, thumbY, THUMB_W, THUMB_H, 8);
    ctx.clip();

    if (img) {
      // Cover-fit the image
      const srcRatio = img.width / img.height;
      const dstRatio = THUMB_W / THUMB_H;
      let sw, sh, sx, sy;
      if (srcRatio > dstRatio) {
        sh = img.height;
        sw = sh * dstRatio;
        sx = (img.width - sw) / 2;
        sy = 0;
      } else {
        sw = img.width;
        sh = sw / dstRatio;
        sx = 0;
        sy = (img.height - sh) / 2;
      }
      ctx.drawImage(img, sx, sy, sw, sh, x, thumbY, THUMB_W, THUMB_H);
    } else {
      // Placeholder
      ctx.fillStyle = '#18181b';
      ctx.fillRect(x, thumbY, THUMB_W, THUMB_H);
      ctx.font = '48px sans-serif';
      ctx.fillStyle = '#3f3f46';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('▶', x + THUMB_W / 2, thumbY + THUMB_H / 2);
      ctx.textAlign = 'left';
    }
    ctx.restore();

    // Thin border around thumbnail
    ctx.strokeStyle = '#27272a';
    ctx.lineWidth = 1;
    roundRect(ctx, x, thumbY, THUMB_W, THUMB_H, 8);
    ctx.stroke();

    // Title text below thumbnail
    const titleY = thumbY + THUMB_H + 10;
    if (titleText) {
      ctx.font = '600 13px "Inter", system-ui, sans-serif';
      ctx.fillStyle = '#e4e4e7';
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      const lines = wrapText(ctx, titleText, THUMB_W);
      lines.slice(0, 2).forEach((line, i) => {
        ctx.fillText(line, x, titleY + i * 18);
      });
    } else {
      ctx.font = 'italic 12px "Inter", system-ui, sans-serif';
      ctx.fillStyle = '#3f3f46';
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText('(no title)', x, titleY);
    }
  }

  // ── Draw original panel ────────────────────────────────────────────────
  const leftX = PADDING;
  drawPanel(origImg, 'Original', null, leftX);

  // ── Divider ────────────────────────────────────────────────────────────
  const divX = PADDING + THUMB_W + PADDING;
  ctx.fillStyle = '#27272a';
  ctx.fillRect(divX, PADDING, DIVIDER, CANVAS_H - PADDING * 2 - FOOTER_H);

  // "VS" label on divider
  ctx.save();
  ctx.font = '700 10px "Inter", system-ui, sans-serif';
  ctx.fillStyle = '#3f3f46';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('VS', divX + DIVIDER / 2, PADDING + LABEL_H + THUMB_H / 2);
  ctx.restore();

  // ── Draw new panel ─────────────────────────────────────────────────────
  const rightX = divX + DIVIDER + PADDING;
  drawPanel(newImg, 'Preview', title || '', rightX);

  // ── Watermark (Free users) ─────────────────────────────────────────────
  if (!isPro) {
    const wY = CANVAS_H - FOOTER_H;
    ctx.fillStyle = '#18181b';
    ctx.fillRect(0, wY, CANVAS_W, FOOTER_H);

    ctx.font = '700 10px "SF Mono", "Fira Code", monospace';
    ctx.fillStyle = '#3f3f46';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText('PREVIEWED WITH TUBEPREVIEW — tubepreview.app', CANVAS_W / 2, wY + FOOTER_H / 2);
  }

  // ── Trigger download ───────────────────────────────────────────────────
  canvas.toBlob((blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tubepreview-comparison-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    // Revoke after short delay to allow browser to initiate download
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    console.debug('[TubePreview]', 'Export PNG downloaded.');
  }, 'image/png');
}
