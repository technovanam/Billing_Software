// PDF rendering: real headless Chrome. Untrusted HTML must not run scripts or
// reach other hosts (internal services, cloud metadata), but still renders.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const { createPdfRenderer } = require('../../pdf/renderer');

test('only the website origin and public asset hosts are allowed', () => {
  const r = createPdfRenderer({ allowedOrigins: ['https://app.example.com/'] });
  assert.equal(r.requestAllowed('https://app.example.com/assets/index.css'), true);
  assert.equal(r.requestAllowed('https://firebasestorage.googleapis.com/v0/b/x/o/logo.png'), true);
  assert.equal(r.requestAllowed('data:image/png;base64,AAAA'), true);
  for (const url of ['http://169.254.169.254/computeMetadata/v1/', 'http://localhost:5000/api', 'http://127.0.0.1/', 'file:///etc/passwd',
    'http://firebasestorage.googleapis.com/x', 'https://app.example.com.evil.test/', 'https://evil.test/']) {
    assert.equal(r.requestAllowed(url), false, url);
  }
});

test('per-user limit: 30 PDFs a minute', () => {
  const r = createPdfRenderer();
  const now = 1_000_000;
  for (let i = 0; i < 30; i++) assert.equal(r.userAllowed('u1', now), true);
  assert.equal(r.userAllowed('u1', now), false);
  assert.equal(r.userAllowed('u2', now), true);
  assert.equal(r.userAllowed('u1', now + 61000), true);
});

test('renders a PDF; scripts do not run and outside requests are blocked', { timeout: 90000 }, async () => {
  const hits = [];
  const server = http.createServer((req, res) => { hits.push(req.url); res.end('secret'); });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const internal = `http://127.0.0.1:${server.address().port}`;
  const renderer = createPdfRenderer({ allowedOrigins: ['https://app.example.com'] });
  const blocked = [];
  try {
    const html = `
      <h1>Invoice 008/2026-27</h1>
      <img src="${internal}/img">
      <link rel="stylesheet" href="${internal}/css">
      <iframe src="${internal}/frame"></iframe>
      <script>fetch('${internal}/script')</script>`;
    const pdf = await renderer.render({ html, baseUrl: `${internal}/` }, { onBlocked: (u) => blocked.push(u) });
    assert.ok(Buffer.isBuffer(pdf));
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    assert.ok(pdf.length > 500);
    assert.deepEqual(hits, [], `internal server was reached: ${hits.join(', ')}`);
    assert.ok(blocked.length >= 2, 'outside requests were attempted and blocked');
  } finally {
    await renderer.close();
    server.close();
  }
});
