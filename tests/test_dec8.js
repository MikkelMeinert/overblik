// The wishes of 6 to 8 Dec 2026: the push opens the page it names, Tomorrow all day (the morning's draft) with what to
// decide first and Move on its rows, reading logged back in time, packing rules as an item and an occurrence.
// Made-up data. Run: node tests/test_dec8.js        (exit code 0 = all checks passed). SHOT_DIR=/path saves screenshots.
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');
const vm = require('vm');
const fs = require('fs');

const http = require('http');
const DIR = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const CFG = { owner: 'someone', repo: 'overblik-data', branch: 'main', token: 'github_pat_TEST', tbRepo: 'tankebaenken-data' };
const TEMPLATE = { version: 1, anchor_a_monday: '2026-01-05', packing: { Beach: ['shorts'], Work: ['laptop'] }, events: [
  { name: 'Læsning', kind: 'quiet', source: 'Læsning', days: ['tue', 'wed'], start: '21:00', end: '21:30' } ] };
// Tuesday 6 Jan 2026, 12:00. Today: work and the evening reading.
const TODAY = { date: '2026-01-06', week: 'A', generated: '2026-01-06T04:17:00+01:00', info: [], conflicts: [], options: [],
  events: [
    { start: '08:00', end: '16:00', name: 'Work', kind: 'work', source: 'office' },
    { start: '21:00', end: '21:30', name: 'Læsning', kind: 'quiet', source: 'Læsning · 30 min', uid: 'laes', calendar: 'Læsning', recurring: true, at: { start: '21:00', end: '21:30' } } ] };
// The morning's draft of Wednesday: a padel game, a sauna, a beach game, and one proposal that may not be answered yet.
const PREVIEW = { date: '2026-01-07', week: 'A', generated: '2026-01-06T04:17:00+01:00', draft: true, info: [], conflicts: [], options: [], adjustments: [],
  away: [ { from: '13:30', to: '20:00', for: ['Padel', 'Sauna', 'Beach'] } ], pack: [ { for: 'Beach', items: ['shorts'] } ], plan_id: 'draft-1',
  events: [
    { start: '08:00', end: '13:30', name: 'Work', kind: 'work', source: 'office' },
    { start: '13:30', end: '16:00', name: 'Padel', kind: 'sport', source: 'Transport', uid: 'padel-1', calendar: 'Transport', recurring: false, at: { start: '13:30', end: '16:00' } },
    { start: '16:30', end: '18:00', name: 'Sauna', kind: 'quiet', source: 'Hjem', uid: 'sauna-1', calendar: 'Hjem', recurring: false, at: { start: '16:30', end: '18:00' } },
    { start: '18:30', end: '20:00', name: 'Beachvolley airdome', kind: 'sport', source: 'Transport', uid: 'overblik-event-x@overblik', calendar: 'Transport', recurring: false, at: { start: '18:30', end: '20:00' } } ],
  proposals: [ { action: 'move', what: 'Sauna', date: '2026-01-07', calendar: 'Hjem', uid: 'sauna-1', from: { start: '16:30', end: '18:00' }, why: 'clashes with Padel',
    slots: [ { date: '2026-01-07', start: '20:00', end: '21:30', label: 'Wed 20:00' } ] } ] };
const STATE = { version: 1, appVersion: '1.1.1', stones: [], quarry: [],
  books: [ { id: 'b-0006', title: 'Kongens fald', author: 'J. V. Jensen', kind: 'easy', status: 'reading', earnedBy: null, addedAt: '2026-01-01T10:00:00.000Z', updatedAt: '2026-01-01T10:00:00.000Z' } ],
  readingLog: [], counters: { stone: 0, quarry: 0, book: 6, reading: 0, journal: 0 }, settings: {}, backup: {} };
const PACKING = { updated: '2026-01-01T10:00:00Z', rules: [
  { id: 'r1', item: 'Every workday I want to bring a tupper ware box if I have room in the bag', for: 'Work', created: '2026-01-01T10:00:00Z', updated: '2026-01-01T10:00:00Z' } ] };

(async () => {
  const results = []; let failed = 0;
  const check = async (name, fn) => {
    try { await fn(); results.push('ok    ' + name); }
    catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n').slice(0, 6).join(' ')); }
  };

  // ---------- the service worker's click, in node: the page is left in the cache, an open window is told
  await check('a tap on the push leaves the page in the cache and tells an open window; with none open it opens the address', async () => {
    const src = fs.readFileSync(path.resolve(__dirname, '..', 'sw.js'), 'utf8');
    const run = async clients => {
      const store = {}, calls = [], handlers = {};
      const self = { addEventListener: (t, f) => { handlers[t] = f; }, registration: { scope: 'https://x.github.io/overblik/' },
        clients: { matchAll: async () => clients, openWindow: async u => { calls.push(['open', u]); } } };
      const ctx = { self, URL, JSON, Date, Promise, Request: class { constructor(u) { this.url = new URL(u, self.registration.scope).href; } },
        Response: class { constructor(b) { this.body = b; } },
        caches: { open: async name => ({ put: async (req, res) => { store[name + ' ' + req.url] = JSON.parse(res.body); } }) } };
      vm.runInNewContext(src, ctx);
      let wait; handlers.notificationclick({ notification: { close() {}, data: { url: './#tomorrow' } }, waitUntil: p => { wait = p; } });
      await wait; return { store, calls };
    };
    const told = [];
    const open = { url: 'https://x.github.io/overblik/#todos', postMessage: m => told.push(m), focus: async function () { return this; } };
    let r = await run([open]);
    assert.strictEqual(JSON.stringify(told), JSON.stringify([{ type: 'open-page', page: 'tomorrow' }]));
    assert.strictEqual(r.store['overblik-nav https://x.github.io/overblik/__nav'].page, 'tomorrow');
    assert.strictEqual(r.calls.length, 0, 'no second window');
    r = await run([]);
    assert.strictEqual(JSON.stringify(r.calls), JSON.stringify([['open', 'https://x.github.io/overblik/#tomorrow']]));
  });

  // the app over http, so cache storage works as on the phone (it refuses file://)
  const server = http.createServer((req, res) => {
    const f = path.join(DIR, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/$/, '/index.html'));
    if (!f.startsWith(DIR) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const APP = `http://127.0.0.1:${server.address().port}/`;
  const repos = { 'overblik-data': { 'template.json': JSON.stringify(TEMPLATE), 'today.json': JSON.stringify(TODAY), 'preview.json': JSON.stringify(PREVIEW),
    'packing.json': JSON.stringify(PACKING) }, 'tankebaenken-data': { 'state.json': JSON.stringify(STATE) } };
  const handler = async route => {
    const req = route.request(); const u = new URL(req.url()); const repo = u.pathname.split('/')[3]; const p = decodeURIComponent(u.pathname.split('/contents/')[1]);
    const store = repos[repo] || {}; const sha = k => 'sha-' + k + '-' + (store['_v' + k] || 0);
    if (req.method() === 'GET') {
      if (store[p] === undefined) return route.fulfill({ status: 404, body: '{}' });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: sha(p), content: Buffer.from(store[p]).toString('base64') }) });
    }
    const body = JSON.parse(req.postData());
    if (store[p] !== undefined && body.sha !== sha(p)) return route.fulfill({ status: 409, body: '{}' });
    store[p] = Buffer.from(body.content, 'base64').toString('utf8'); store['_v' + p] = (store['_v' + p] || 0) + 1;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: { sha: sha(p) } }) });
  };
  const errs = [];
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 400, height: 1100 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB' });
  await ctx.clock.install({ time: new Date('2026-01-06T12:00:00+01:00') });
  await ctx.route('https://api.github.com/**', handler);
  await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(APP);
  await page.evaluate(cfg => { localStorage.setItem('overblik.cfg', JSON.stringify(cfg)); localStorage.removeItem('overblik.page'); }, CFG);
  const idle = async () => { await page.waitForTimeout(400); await page.waitForFunction(() => !tbBusy && !syncing && /^synced/.test(document.getElementById('status').textContent), null, { timeout: 5000 }); };
  await page.reload(); await idle();
  const hub = f => JSON.parse(repos['overblik-data'][f]);
  const shot = async name => { if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, name), fullPage: true }); };

  // ---------- the page a push asks for
  await check('a message from the service worker opens the page it names', async () => {
    assert.strictEqual(await page.evaluate(() => page), 'today');
    await page.evaluate(() => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'open-page', page: 'week' } })));
    assert.strictEqual(await page.evaluate(() => page), 'week');
    assert.strictEqual(await page.evaluate(() => location.hash), '#week');
  });
  await check('a page left in the cache is taken when the app comes to the front, once; an old one is dropped', async () => {
    const put = (pg, ago) => page.evaluate(([pg, ago]) => caches.open('overblik-nav').then(c => c.put('./__nav', new Response(JSON.stringify({ page: pg, at: Date.now() - ago })))), [pg, ago]);
    await put('todos', 1000); await page.evaluate(() => takePendingPage()); await page.waitForTimeout(100);
    assert.strictEqual(await page.evaluate(() => page), 'todos');
    await page.click('#tabs [data-tab="today"]'); await page.evaluate(() => takePendingPage()); await page.waitForTimeout(100);
    assert.strictEqual(await page.evaluate(() => page), 'today', 'taken once');
    await put('week', 20 * 60000); await page.evaluate(() => takePendingPage()); await page.waitForTimeout(100);
    assert.strictEqual(await page.evaluate(() => page), 'today', 'a tap from 20 minutes ago moves nothing');
  });

  // ---------- Tomorrow all day: the morning's draft
  await check('before the evening plan the Tomorrow tab shows the morning draft; its proposals wait for the plan', async () => {
    assert.ok(!(await page.$eval('#tabs [data-tab="tomorrow"]', b => b.hidden)), 'the tab is there at noon');
    await page.click('#tabs [data-tab="tomorrow"]');
    assert.match(await page.textContent('#tm-props .draft'), /^Draft from this morning\. The plan comes at about 17:17/);
    assert.ok(!(await page.$('#tm-props button[data-acc]')), 'no Accept on a draft');
    assert.ok(!(await page.$('#acc-all')));
    assert.match(await page.textContent('#tm-src'), /^draft 04:17/);
    assert.strictEqual(await page.textContent('#tab-tm-n'), '', 'no badge for a draft');
    const order = await page.$eval('#tm-sec', s => [...s.children].map(c => c.id).filter(Boolean));
    assert.ok(order.indexOf('tm-props') < order.indexOf('tm-tl'), 'what to decide comes before the day: ' + order.join(' '));
  });
  await shot('dec8-draft.png');
  await check('a row of tomorrow can be moved to a free slot that day', async () => {
    const row = '#tm-tl li:has(.name:text-is("Sauna"))';
    assert.strictEqual(await page.textContent(`${row} [data-mv]`), 'Move');
    assert.ok(!(await page.$('#tm-tl li:has(.name:text-is("Work")) [data-mv]')), 'not the work day');
    await page.click(`${row} [data-mv]`);
    const slots = await page.$$eval(`${row} [data-mvto]`, els => els.map(e => e.textContent));
    assert.deepStrictEqual(slots, ['06:00', '16:00', '20:00'], 'from 06:00, free slots of the same length that day');
    await page.click(`${row} [data-mvto]:has-text("20:00")`); await idle();
    const a = hub('accepts.json').items[0];
    assert.deepStrictEqual([a.id, a.date, a.uid, a.from.start, a.to.date, a.to.start, a.to.end], ['today|2026-01-07|sauna-1|16:30', '2026-01-07', 'sauna-1', '16:30', '2026-01-07', '20:00', '21:30']);
    assert.match(await page.textContent(`${row} .mv .st`), /^Moving to 20:00/);
  });
  await check('the evening plan wins over the draft; with nothing open it says so', async () => {
    const plan = { ...PREVIEW, draft: undefined, plan_id: 'p-1', generated: '2026-01-06T18:17:00+01:00', proposals: [] };
    repos['overblik-data']['tomorrow.json'] = JSON.stringify(plan);
    await page.reload(); await idle();
    assert.ok(!(await page.$('#tm-props .draft')));
    assert.strictEqual((await page.textContent('#tm-props')).trim(), 'Nothing to decide. If tomorrow will go differently, tap Move on a row.');
    assert.match(await page.textContent('#tm-src'), /^planned 18:17/);
    delete repos['overblik-data']['tomorrow.json'];
  });

  // ---------- reading back in time
  await page.reload(); await idle();
  await check('reading is logged earlier today from a given time; the list and the line say when', async () => {
    await page.click('#tabs [data-tab="tb"]'); await page.click('.tb-tabs [data-tb="read"]');
    await page.selectOption('#tb-r-book', 'b-0006');
    assert.ok(await page.$eval('#tb-r-at', e => e.hidden), 'no time field for "Just now"');
    await page.selectOption('#tb-r-when', 'today');
    assert.ok(!(await page.$eval('#tb-r-at', e => e.hidden)));
    await page.fill('#tb-r-at', '09:30');
    await page.click('#tb-r-log'); await page.waitForTimeout(300); await idle();
    const r = JSON.parse(repos['tankebaenken-data']['state.json']).readingLog.find(x => x.bookId === 'b-0006');
    assert.strictEqual(r.date, '2026-01-06');
    assert.strictEqual(new Date(r.at).toISOString(), new Date('2026-01-06T09:30:00+01:00').toISOString());
    assert.match(await page.textContent('#tb-r-done'), /Logged30 min of Kongens fald today from 09:30/);
    assert.match(await page.textContent('#tb-r-list li'), /^Today 09:30/);
    assert.strictEqual(await page.inputValue('#tb-r-when'), 'now', 'back to "Just now" after a log');
  });
  await check('yesterday from a given time is filed on yesterday', async () => {
    await page.selectOption('#tb-r-when', 'yesterday');
    assert.strictEqual(await page.inputValue('#tb-r-at'), '21:00', 'suggested: the evening reading');
    await page.click('#tb-r-log'); assert.match(await page.textContent('#tb-r-done'), /^Already logged/, 'the same book within 15 minutes asks again');
    await page.click('#tb-r-log'); await page.waitForTimeout(300); await idle();
    const logs = JSON.parse(repos['tankebaenken-data']['state.json']).readingLog;
    assert.ok(logs.some(x => x.date === '2026-01-05' && x.at), JSON.stringify(logs));
  });
  await check('reading earlier in the day ticks the evening Læsning row once it has started', async () => {
    await page.clock.setSystemTime(new Date('2026-01-06T21:05:00+01:00')); await page.reload(); await idle();
    const e = hub('log.json').days['2026-01-06']['21:00|Læsning'];
    assert.deepStrictEqual([e.status, e.from, e.note], ['done', 'reading', '30 min read']);
  });

  // ---------- packing rules: an item and an occurrence, editable
  await check('a rule is edited in place: tap its item, change it, save', async () => {
    await page.click('#tabs [data-tab="todos"]');
    if (await page.$eval('#pk', e => e.hidden)) await page.click('#pk-toggle');
    await page.click('#pk-list [data-pkedit="r1"]');
    assert.strictEqual(await page.textContent('#pk-save'), 'Save rule');
    assert.strictEqual(await page.inputValue('#pk-for'), 'Work');
    await page.fill('#pk-item', 'Tupperware box (if room)'); await page.click('#pk-save'); await idle();
    const rules = hub('packing.json').rules;
    assert.strictEqual(rules.length, 1, 'no second rule');
    assert.deepStrictEqual([rules[0].id, rules[0].item, rules[0].for], ['r1', 'Tupperware box (if room)', 'Work']);
    assert.strictEqual(await page.textContent('#pk-save'), 'Add rule');
  });
  await check('a sentence becomes an item, a list and how often', async () => {
    const keys = ['Every day', 'Work', 'Beach'];
    const s = await page.evaluate(k => [
      packSuggest('Every other week I need to add beach/sand socks to the packing list for beachvolley on mondays.', k),
      packSuggest('Bring madkasse every workday', k)], keys);
    assert.deepStrictEqual(s[0], { item: 'Beach/sand socks', for: 'Beach', when: '14', on: 'mon' });
    assert.deepStrictEqual(s[1], { item: 'Madkasse', for: 'Work', when: '', on: null });
  });

  await check('no page errors', async () => { assert.deepStrictEqual(errs, []); });
  await browser.close(); server.close();
  console.log(results.join('\n'));
  console.log(`\n${results.length - failed} of ${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})();
