// The honest backlog and three things a block (30 Nov). Playwright against a mocked GitHub Contents API, made-up data.
// Run: node tests/test_backlog.js        (exit code 0 = all checks passed)
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
const CFG = { owner: 'someone', repo: 'overblik-data', branch: 'main', token: 'github_pat_TEST' };
const TEMPLATE = { version: 1, anchor_a_monday: '2026-01-05', planning: { max_items: 3 }, events: [
  { name: 'Praktisk', kind: 'block', block: 'praktisk', source: 'Cal', days: ['thu'], start: '16:30', end: '17:30' },
  { name: 'Praktisk', kind: 'block', block: 'praktisk', source: 'Cal', days: ['sun'], start: '10:00', end: '11:00' },
  { name: 'Hus', kind: 'block', block: 'hus', source: 'Cal', days: ['sun'], start: '11:00', end: '12:30' },
  { name: 'Tankebænken', kind: 'block', block: 'fremtid', source: 'Cal', days: ['sat'], start: '10:00', end: '11:20' },
] };
const item = (id, text, created, extra) => ({ id, text, block: 'praktisk', created, updated: created + 'T08:00:00Z', done: null, ...extra });
const INBOX = { version: 1, items: [
  item('a', 'Call the bank (5m)', '2026-01-01'), item('b', 'Pay the bill (5m)', '2026-01-02'), item('c', 'Book a table (5m)', '2026-01-03'),
  item('d', 'Sort the papers (5m)', '2026-01-04'), item('e', 'Old idle thing (10m)', '2026-01-02'),
  item('f', 'Done this week (10m)', '2026-01-15', { done: '2026-01-16T10:00:00Z' }), item('g', 'New today (10m)', '2026-01-20'),
] };
const TRIAGE = { generated: '2026-01-19T17:43:00+01:00', items: {
  a: { text: 'Call the bank (5m)', importance: 3 }, b: { text: 'Pay the bill (5m)', importance: 2 }, c: { text: 'Book a table (5m)', importance: 2 },
  d: { text: 'Sort the papers (5m)', importance: 2 }, e: { text: 'Old idle thing (10m)', importance: 1 }, g: { text: 'New today (10m)', importance: 1 } } };

(async () => {
  const results = []; let failed = 0;
  const check = async (name, fn) => {
    try { await fn(); results.push('ok    ' + name); }
    catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n')[0]); }
  };
  const repo = {}; let n = 0;
  const put = (p, o) => { repo[p] = { sha: 's' + (++n), text: JSON.stringify(o) }; };
  put('template.json', TEMPLATE); put('inbox.json', INBOX); put('triage.json', TRIAGE);
  const handler = async route => {
    const req = route.request(); const p = new URL(req.url()).pathname.split('/contents/')[1];
    if (req.method() === 'GET') {
      if (!repo[p]) return route.fulfill({ status: 404, body: '{}' });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: repo[p].sha, content: Buffer.from(repo[p].text).toString('base64') }) });
    }
    const body = JSON.parse(req.postData());
    if (repo[p] && body.sha !== repo[p].sha) return route.fulfill({ status: 409, body: '{}' });
    repo[p] = { sha: 's' + (++n), text: Buffer.from(body.content, 'base64').toString('utf8') };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: { sha: repo[p].sha } }) });
  };
  const errs = [];
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 400, height: 1400 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB' });
  await require('./_all_pages')(ctx);
  await ctx.clock.install({ time: new Date('2026-01-20T12:00:00+01:00') });   // a Tuesday
  await ctx.route('https://api.github.com/**', handler);
  await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(APP);
  await page.evaluate(cfg => localStorage.setItem('overblik.cfg', JSON.stringify(cfg)), CFG);
  const synced = () => page.waitForFunction(() => /^synced/.test(document.getElementById('status').textContent), null, { timeout: 5000 });
  const settle = async () => { await page.waitForTimeout(300); await page.waitForFunction(() => !/syncing/.test(document.getElementById('status').textContent), null, { timeout: 5000 }); };
  await page.reload(); await synced();
  const inbox = () => JSON.parse(repo['inbox.json'].text).items;
  const nextUp = () => page.$$eval('#groups .group.praktisk .items .txt', els => els.map(e => e.childNodes[0].textContent));

  await check('a block holds three things, the longest wait first', async () => {
    assert.deepStrictEqual(await nextUp(), ['Call the bank', 'Pay the bill', 'Old idle thing'], 'more would fit an hour; all have waited two weeks, so the longest wait decides (27 Dec), not importance');
  });
  await check('the honest line: open, its hours, the last week in and done, what the blocks clear', async () => {
    assert.strictEqual(await page.textContent('#i-honest'), '6 open, about 40 min · last 7 days 2 in, 1 done · the blocks clear about 12 a week · 5 waiting 2+ weeks: sweep the oldest');   // 10 Dec: every to-do open two weeks, not only the low-importance ones
  });
  await check('a low-importance item open two weeks offers Drop or In 4 weeks; a new one does not', async () => {
    const txt = await page.$$eval('li.tri', els => els.map(e => e.textContent));
    assert.ok(txt.some(t => /open 3 weeks, low importance/.test(t)), txt.join(' | '));
    assert.ok(await page.$('button[data-tri="e"][data-v="later"]') && await page.$('button[data-tri="e"][data-v="drop"]'));
    assert.ok(!(await page.$('button[data-tri="g"][data-v="later"]')), 'two weeks first');
  });
  await check('the honest line offers the sweep of the oldest (10 Dec: it replaced the stale-item link)', async () => {
    assert.match(await page.textContent('#i-honest'), /· 5 waiting 2\+ weeks: sweep the oldest$/);
    assert.ok(!(await page.$('#i-stale')));
    await page.click('#b-toggle');   // the backlog, where the stale item's own Drop and In 4 weeks still are
    assert.strictEqual(await page.$eval('#backlog', e => e.hidden), false);
  });
  await page.click('button[data-tri="e"][data-v="later"]'); await settle();
  await check('In 4 weeks puts it out of sight until then, listed under Not due yet', async () => {
    const e = inbox().find(i => i.id === 'e');
    assert.strictEqual(e.due, '2026-02-17'); assert.strictEqual(e.later, true); assert.strictEqual(e.done, null);
    const later = await page.$eval('#backlog .group.later', el => el.innerHTML);
    assert.ok(/Old idle thing/.test(later) && /from Tue 17 Feb/.test(later), 'listed with its date');
    assert.strictEqual(await page.textContent('#i-honest'), '5 open, about 30 min · last 7 days 2 in, 1 done · the blocks clear about 12 a week · 4 waiting 2+ weeks: sweep the oldest');
  });
  put('inbox.json', { version: 1, items: inbox().map(i => i.id === 'e' ? { ...i, due: null, later: false } : i) });
  await page.reload(); await synced();
  await page.click('button[data-tri="e"][data-v="drop"]'); await settle();
  await check('Drop closes it as dropped, not as done work', async () => {
    const e = inbox().find(i => i.id === 'e');
    assert.ok(e.done); assert.strictEqual(e.dropped, true);
    assert.match(await page.textContent('#i-honest'), /last 7 days 2 in, 1 done/, 'a drop is not counted as done');
    assert.ok(!(await page.$('#groups .item.done button[data-id="e"]')), 'and not shown as done today');
    assert.match(await page.textContent('#i-count'), /0 done today/);
  });
  await check('no page errors', async () => assert.deepStrictEqual(errs, []));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, clip: { x: 0, y: 0, width: 400, height: 900 } });
  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${results.length - failed} of ${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
