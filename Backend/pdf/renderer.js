// Renders caller-supplied HTML to an A4 PDF in headless Chrome.
// The HTML is treated as hostile: JavaScript is off, and the page may only
// load files from the website's own origin(s) and a few public HTTPS hosts
// (logos, fonts). Nothing else is fetched, so it cannot reach internal
// addresses, localhost services or cloud metadata.
// One browser serves all requests, with at most `maxConcurrent` pages at a
// time and a short queue; beyond that render() returns null ("busy").
const puppeteer = require('puppeteer');

const DEFAULT_HOSTS = ['firebasestorage.googleapis.com', 'storage.googleapis.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

function createPdfRenderer({ allowedOrigins = [], extraHosts = [], maxConcurrent = 2, maxQueue = 10, noSandbox = false, perUserPerMinute = 30, launch = (opts) => puppeteer.launch(opts) } = {}) {
  const origins = allowedOrigins.map((o) => String(o).trim().replace(/\/+$/, '')).filter(Boolean);
  const hosts = new Set([...DEFAULT_HOSTS, ...extraHosts.map((h) => String(h).trim().toLowerCase()).filter(Boolean)]);

  function requestAllowed(rawUrl) {
    if (rawUrl === 'about:blank' || rawUrl.startsWith('data:')) return true;
    let u;
    try { u = new URL(rawUrl); } catch (_) { return false; }
    if (origins.includes(u.origin)) return true;
    return u.protocol === 'https:' && hosts.has(u.hostname.toLowerCase());
  }

  let browserPromise = null;
  function getBrowser() {
    if (!browserPromise) {
      // The Chrome sandbox stays on unless the host cannot support it.
      const args = noSandbox ? ['--no-sandbox', '--disable-setuid-sandbox'] : [];
      browserPromise = launch({ headless: true, args })
        .then((browser) => {
          browser.on('disconnected', () => { browserPromise = null; });
          return browser;
        })
        .catch((err) => { browserPromise = null; throw err; });
    }
    return browserPromise;
  }

  let active = 0;
  const waiters = [];
  const acquire = () => {
    if (active < Math.max(1, maxConcurrent)) { active++; return Promise.resolve(true); }
    if (waiters.length >= maxQueue) return Promise.resolve(false);
    return new Promise((resolve) => waiters.push(resolve));
  };
  const release = () => {
    const next = waiters.shift();
    if (next) next(true); else active--;
  };

  const hits = new Map();
  function userAllowed(uid, now = Date.now()) {
    const hit = hits.get(uid);
    if (!hit || now > hit.reset) {
      if (hits.size > 50000) hits.clear();
      hits.set(uid, { count: 1, reset: now + 60000 });
      return true;
    }
    hit.count += 1;
    return hit.count <= perUserPerMinute;
  }

  // <base> only for the website's own origin (relative stylesheet links).
  function baseTag(baseUrl) {
    if (!baseUrl) return '';
    try {
      const u = new URL(String(baseUrl));
      return origins.includes(u.origin) ? `<base href="${u.origin}/">` : '';
    } catch (_) {
      return '';
    }
  }

  // -> Buffer, or null when the queue is full.
  async function render({ html, css = '', baseUrl = '' }, { onBlocked } = {}) {
    if (!(await acquire())) return null;
    let page;
    try {
      const browser = await getBrowser();
      page = await browser.newPage();
      await page.setJavaScriptEnabled(false);
      await page.setRequestInterception(true);
      page.on('request', (request) => {
        if (requestAllowed(request.url())) request.continue().catch(() => {});
        else {
          if (onBlocked) onBlocked(request.url());
          request.abort('blockedbyclient').catch(() => {});
        }
      });
      const fullHtml = `<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8">
    ${baseTag(baseUrl)}
    <style>body { margin: 0; padding: 0; background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }</style>
    ${css || ''}
  </head>
  <body>${html}</body>
</html>`;
      await page.setContent(fullHtml, { waitUntil: 'networkidle0', timeout: 30000 });
      return Buffer.from(await page.pdf({
        format: 'A4',
        printBackground: true,
        timeout: 30000,
        margin: { top: '15mm', right: '15mm', bottom: '15mm', left: '15mm' },
      }));
    } finally {
      if (page) await page.close().catch(() => {});
      release();
    }
  }

  async function close() {
    if (browserPromise) (await browserPromise).close().catch(() => {});
  }

  return { render, requestAllowed, userAllowed, close };
}

module.exports = { createPdfRenderer };
