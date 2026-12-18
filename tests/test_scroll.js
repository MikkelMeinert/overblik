// The page must not move by itself while he types (wishes of 26 and 28 Nov): no fixed height on html and body, no
// scrolling on a keyboard resize or a keystroke, and a redraw while a text field has focus keeps the page's height and
// scroll position. The iPhone keyboard itself cannot be simulated here; these checks pin what the app does.
// Made-up week. Run: node tests/test_scroll.js        (exit code 0 = all checks passed)
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
const ALL = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const TEMPLATE = { version: 1, anchor_a_monday: '2026-01-05', events: [
  { name: 'Praktisk', kind: 'block', block: 'praktisk', source: 'Arbejde', days: ALL, start: '16:30', end: '17:30' },
  { name: 'Tankebænken', kind: 'quiet', source: 'Læsning', days: ALL, start: '20:40', end: '21:30' } ] };
const CFG = { owner: 'someone', repo: 'overblik-data', branch: 'main', token: 'github_pat_TEST' };

(async () => {
  const results = []; let failed = 0;
  const check = async (name, fn) => {
    try { await fn(); results.push('ok    ' + name); }
    catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n')[0]); }
  };
  const repo = { 'template.json': JSON.stringify(TEMPLATE), 'inbox.json': JSON.stringify({ version: 1, items: [] }) };
  const handler = async route => {
    const req = route.request(); const p = decodeURIComponent(new URL(req.url()).pathname.split('/contents/')[1]);
    if (req.method() === 'GET') {
      if (!repo[p]) return route.fulfill({ status: 404, body: '{}' });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: 'x', content: Buffer.from(repo[p]).toString('base64') }) });
    }
    repo[p] = Buffer.from(JSON.parse(req.postData()).content, 'base64').toString('utf8');
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: { sha: 'x' } }) });
  };
  const errs = [];
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 600 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB' });
  await require('./_all_pages')(ctx);
  await ctx.clock.install({ time: new Date('2026-01-06T12:00:00+01:00') });
  await ctx.route('https://api.github.com/**', handler);
  await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(APP);
  await page.evaluate(cfg => localStorage.setItem('overblik.cfg', JSON.stringify(cfg)), CFG);
  await page.reload();
  await page.waitForFunction(() => /^synced/.test(document.getElementById('status').textContent), null, { timeout: 5000 });
  // A tall block that the next redraw takes away, so the page would get shorter under him.
  const tall = () => page.evaluate(() => { document.getElementById('fyi').innerHTML = '<div style="height:3000px">tall</div>'; });
  const y = () => page.evaluate(() => Math.round(window.scrollY));

  await check('html and body have no fixed height (an iOS cause of the page jumping on focus)', async () => {
    const h = await page.evaluate(() => [getComputedStyle(document.documentElement).height, getComputedStyle(document.body).height, innerHeight]);
    assert.notStrictEqual(h[0], h[2] + 'px'); assert.notStrictEqual(h[1], h[2] + 'px');
  });
  await check('a keyboard resize or a keystroke in the capture box does not scroll the page', async () => {
    // the box's top edge just under the top of the screen, the caret still in view: the old code scrolled it back
    await tall(); const top = await page.evaluate(() => Math.round(document.getElementById('cap').getBoundingClientRect().top + scrollY) + 12);
    await page.evaluate(t => window.scrollTo(0, t), top);
    await page.evaluate(() => document.getElementById('cap').focus({ preventScroll: true }));
    await page.evaluate(() => { if (window.visualViewport) visualViewport.dispatchEvent(new Event('resize')); });
    await page.keyboard.type('ring til banken'); await page.waitForTimeout(500);
    assert.strictEqual(await y(), top);
  });
  await check('a redraw while he types keeps the page height and the scroll position', async () => {
    await page.evaluate(() => window.scrollTo(0, 2500)); const before = await y();
    await page.evaluate(() => render());
    assert.strictEqual(await page.textContent('#fyi'), '', 'the redraw ran: the tall block is gone');
    assert.strictEqual(await y(), before);
    assert.ok(parseFloat(await page.evaluate(() => document.body.style.minHeight)) > 3000, 'the height is held');
  });
  await check('the held height is let go when the field loses focus', async () => {
    await page.evaluate(() => document.getElementById('cap').blur()); await page.waitForTimeout(50);
    assert.strictEqual(await page.evaluate(() => document.body.style.minHeight), '');
  });
  await check('a capture still redraws the lists while the box keeps focus (the freeze of 26 Nov)', async () => {
    await page.evaluate(() => window.scrollTo(0, 0)); await page.click('#cap'); await page.fill('#cap', 'køb skruer'); await page.press('#cap', 'Enter');
    await page.waitForTimeout(300);
    assert.ok((await page.textContent('#groups') + await page.textContent('#backlog')).includes('køb skruer'));
    assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'cap');
  });
  await check('without a text field in focus a redraw lets the page shrink as before', async () => {
    await page.evaluate(() => document.getElementById('cap').blur()); await tall(); await page.evaluate(() => window.scrollTo(0, 2500));
    await page.evaluate(() => render()); assert.ok(await y() < 2500);
  });
  await check('no page errors', async () => assert.deepStrictEqual(errs, []));
  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${results.length - failed} of ${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
