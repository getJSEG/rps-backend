/**
 * Customers see a small flat JPG of their artwork, never the print file (often an editable SVG).
 * API responses carry a preview link whose token is the encrypted file URL, so the original cannot be read
 * from the page or the network tab. Admin endpoints keep returning the original URL.
 */
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const sharp = require('sharp');

const PREVIEW_PATH = '/api/artwork-preview';
const PREVIEW_MAX_PX = 1000;
const PREVIEW_JPEG_QUALITY = 85;
/** Large-format print files exceed sharp's default pixel limit; the output is always small. */
const MAX_INPUT_PIXELS = 1_000_000_000;
const MAX_CACHED_PREVIEWS = 200;
/** Print files can be 50MB; only a few are decoded at once. */
const MAX_PARALLEL_RENDERS = 2;

const IV_BYTES = 12;
const TAG_BYTES = 16;
const UPLOADS_DIR = path.resolve(__dirname, '../../uploads');

let keys = null;
function getKeys() {
  if (!keys) {
    const secret = Buffer.from(process.env.PII_ENCRYPTION_KEY || '', 'base64');
    if (secret.length !== 32) throw new Error('PII_ENCRYPTION_KEY must be set to 32 random bytes in base64');
    const derive = (label) => Buffer.from(crypto.hkdfSync('sha256', secret, '', label, 32));
    keys = { encrypt: derive('artwork-preview:encrypt'), iv: derive('artwork-preview:iv') };
  }
  return keys;
}

/** The IV comes from the URL itself, so a file always gets the same link and browsers can cache it. */
function createPreviewToken(url) {
  const { encrypt, iv: ivKey } = getKeys();
  const iv = crypto.createHmac('sha256', ivKey).update(url).digest().subarray(0, IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', encrypt, iv);
  const body = Buffer.concat([cipher.update(url, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url');
}

/** @returns {string|null} the original file URL, or null when the token was not issued by this server */
function readPreviewToken(token) {
  try {
    const raw = Buffer.from(String(token || ''), 'base64url');
    if (raw.length <= IV_BYTES + TAG_BYTES) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', getKeys().encrypt, raw.subarray(0, IV_BYTES), {
      authTagLength: TAG_BYTES,
    });
    decipher.setAuthTag(raw.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return Buffer.concat([decipher.update(raw.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

function toPreviewUrl(req, url) {
  const source = String(url || '').trim();
  if (!source) return url;
  return `${req.protocol}://${req.get('host')}${PREVIEW_PATH}/${createPreviewToken(source)}.jpg`;
}

function withPreviewItem(req, item) {
  if (!item?.customer_artwork_url) return item;
  return { ...item, customer_artwork_url: toPreviewUrl(req, item.customer_artwork_url) };
}

/** Order as sent to its buyer. */
function withPreviewOrder(req, order) {
  if (!Array.isArray(order?.items)) return order;
  return { ...order, items: order.items.map((item) => withPreviewItem(req, item)) };
}

/** Cart line as sent to the shopper: a flattened item, or a raw row holding it in `item_data`. */
function withPreviewCartItem(req, item) {
  if (!item) return item;
  const out = { ...item };
  if (Array.isArray(item.jobs)) {
    out.jobs = item.jobs.map((job) => (job?.designUrl ? { ...job, designUrl: toPreviewUrl(req, job.designUrl) } : job));
  }
  if (item.item_data && typeof item.item_data === 'object') {
    out.item_data = withPreviewCartItem(req, item.item_data);
  }
  return out;
}

async function readOriginal(url) {
  if (url.startsWith('/uploads/')) {
    const fullPath = path.resolve(UPLOADS_DIR, url.slice('/uploads/'.length));
    if (!fullPath.startsWith(UPLOADS_DIR + path.sep)) throw new Error('Invalid artwork path');
    return fs.readFile(fullPath);
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Artwork file unavailable (${res.status})`);
  return Buffer.from(await res.arrayBuffer());
}

async function renderPdfFirstPage(buffer) {
  // Loaded on first use: only PDF artwork needs them.
  const { createCanvas } = require('@napi-rs/canvas');
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const pdfjsDir = path.dirname(require.resolve('pdfjs-dist/package.json'));
  const assetDir = (name) => `${path.join(pdfjsDir, name).replace(/\\/g, '/')}/`;
  const task = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    standardFontDataUrl: assetDir('standard_fonts'),
    cMapUrl: assetDir('cmaps'),
    cMapPacked: true,
  });
  try {
    const page = await (await task.promise).getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: PREVIEW_MAX_PX / Math.max(base.width, base.height) });
    const canvas = createCanvas(Math.max(1, Math.round(viewport.width)), Math.max(1, Math.round(viewport.height)));
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    return canvas.toBuffer('image/png');
  } finally {
    await task.destroy();
  }
}

/** Small SVGs are drawn at a higher density so the preview is sharp; 72 is sharp's default. */
async function svgDensity(input, options) {
  const { format, width, height } = await sharp(input, options).metadata();
  if (format !== 'svg' || !width || !height) return undefined;
  return Math.min(100000, Math.max(72, (72 * PREVIEW_MAX_PX) / Math.max(width, height)));
}

async function renderPreview(url) {
  const original = await readOriginal(url);
  const isPdf = original.subarray(0, 1024).includes('%PDF-');
  const input = isPdf ? await renderPdfFirstPage(original) : original;
  // `unlimited`: editor designs embed photos, which makes SVGs larger than the parser's default limit.
  const options = { unlimited: true, limitInputPixels: MAX_INPUT_PIXELS };
  const density = await svgDensity(input, options);
  return sharp(input, density ? { ...options, density } : options)
    .rotate()
    .resize({ width: PREVIEW_MAX_PX, height: PREVIEW_MAX_PX, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: PREVIEW_JPEG_QUALITY })
    .toBuffer();
}

let activeRenders = 0;
const waiting = [];
async function withRenderSlot(fn) {
  if (activeRenders >= MAX_PARALLEL_RENDERS) await new Promise((resolve) => waiting.push(resolve));
  else activeRenders += 1;
  try {
    return await fn();
  } finally {
    const next = waiting.shift();
    if (next) next(); // hands this slot over
    else activeRenders -= 1;
  }
}

/** url -> Promise<Buffer>; also makes simultaneous requests for one file share a render. */
const cache = new Map();

/** @returns {Promise<Buffer>} JPG preview of the artwork file */
function getPreview(url) {
  let preview = cache.get(url);
  if (preview) {
    cache.delete(url); // re-added below as most recently used
  } else {
    preview = withRenderSlot(() => renderPreview(url));
    preview.catch(() => cache.delete(url));
  }
  cache.set(url, preview);
  if (cache.size > MAX_CACHED_PREVIEWS) cache.delete(cache.keys().next().value);
  return preview;
}

module.exports = {
  PREVIEW_PATH,
  toPreviewUrl,
  readPreviewToken,
  withPreviewItem,
  withPreviewOrder,
  withPreviewCartItem,
  getPreview,
};
