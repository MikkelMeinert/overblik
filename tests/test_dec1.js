// The wishes and proposals of 1 Dec 2026: deadlines on to-dos, a thing to bring on one date, reading that marks the
// evening row, one journal line at the end of the day, sport logged only in the training app, options as one line, and
// out of office for the work calendar. Made-up data. Run: node tests/test_dec1.js        (exit code 0 = all checks passed)
const { chromium } = require('playwright');
const assert = require('assert');
const pick = require('./_pick');   // R2: the chips sit behind the label
const path = require('path');

const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
const CFG = { owner: 'someone', repo: 'overblik-data', branch: 'main', token: 'github_pat_TEST', tbRepo: 'tankebaenken-data' };
const TEMPLATE = { version: 1, anchor_a_monday: '2026-01-05', events: [
  { name: 'Praktisk', kind: 'block', block: 'praktisk', source: 'Arbejde', days: ['thu'], start: '16:30', end: '17:30' },
  { name: 'Læsning', kind: 'quiet', source: 'Læsning', days: ['tue'], start: '21:00', end: '21:30' } ] };
// Tuesday 6 Jan 2026: a padel game in the morning (not logged in the training app), the evening reading, an option
const TODAY = { date: '2026-01-06', week: 'A', generated: '2026-01-06T04:47:00+01:00', info: [],
  events: [ { start: '07:00', end: '08:30', name: 'Padel med P', kind: 'sport', source: 'Transport · 90 min' },
            { start: '08:30', end: '16:00', name: 'Work', kind: 'work', source: 'office' },
            { start: '21:00', end: '21:30', name: 'Læsning', kind: 'quiet', source: 'Læsning · 30 min' } ],
  options: [ { start: '18:00', end: '20:00', name: 'Fredagsbeach', source: 'Info' } ], conflicts: [] };
const TOMORROW = { date: '2026-01-07', week: 'A', generated: '2026-01-06T18:30:00+01:00', plan_id: '2026-01-07@p', info: [],
  events: [ { start: '09:00', end: '10:30', name: 'Tandlæge', kind: 'sport', source: 'Transport' } ],
  proposals: [], changes: [], away: [ { from: '08:45', to: '10:30', for: ['Tandlæge'] } ], pack: [ { for: 'Every day', items: ['keys'] } ],
  ooo: [ { date: '2026-01-07', start: '09:00', end: '10:30', for: ['Tandlæge'] } ] };
const STATE = { version: 1, appVersion: '1.1.1', stones: [], quarry: [],
  books: [ { id: 'b-0006', title: 'Kongens fald', author: 'J. V. Jensen', kind: 'easy', status: 'reading', earnedBy: null, addedAt: '2026-01-01T10:00:00.000Z', updatedAt: '2026-01-01T10:00:00.000Z' } ],
  readingLog: [], counters: { stone: 0, quarry: 0, book: 6, reading: 0, journal: 0 }, settings: {}, backup: {} };
const INBOX = { version: 1, items: [
  { id: 'a1', text: 'Old important thing', block: 'praktisk', created: '2026-01-01', updated: '2026-01-01T10:00:00Z', done: null },
  { id: 'a2', text: 'Find hat til fredag', block: 'praktisk', created: '2026-01-05', updated: '2026-01-05T10:00:00Z', done: null },
  { id: 'a3', text: 'Gaver inden jul', block: 'praktisk', created: '2026-01-04', updated: '2026-01-04T10:00:00Z', done: null } ] };

(async () => {
  const results = []; let failed = 0;
  const check = async (name, fn) => {
    try { await fn(); results.push('ok    ' + name); }
    catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n').slice(0, 8).join(' ')); }
  };
  const repos = { 'overblik-data': { 'template.json': JSON.stringify(TEMPLATE), 'today.json': JSON.stringify(TODAY), 'tomorrow.json': JSON.stringify(TOMORROW),
      'inbox.json': JSON.stringify(INBOX),
      'triage.json': JSON.stringify({ generated: '2026-01-05T17:43:00+01:00', items: { a1: { text: 'Old important thing', minutes: 10, importance: 3 } } }) },
    'tankebaenken-data': { 'state.json': JSON.stringify(STATE) } };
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
  const ctx = await browser.newContext({ viewport: { width: 400, height: 900 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB' });
  await ctx.clock.install({ time: new Date('2026-01-06T19:30:00+01:00') });
  await ctx.route('https://api.github.com/**', handler);
  await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(APP);
  await page.evaluate(cfg => { localStorage.setItem('overblik.cfg', JSON.stringify(cfg)); localStorage.removeItem('overblik.page'); }, CFG);
  const idle = async () => { await page.waitForTimeout(400); await page.waitForFunction(() => !tbBusy && !syncing && /^synced/.test(document.getElementById('status').textContent), null, { timeout: 5000 }); };
  await page.reload(); await idle();
  const hub = f => JSON.parse(repos['overblik-data'][f]);
  const rowOfName = name => page.$$eval('#tl li', (lis, name) => { const l = lis.find(x => x.querySelector('.name') && x.querySelector('.name').textContent.startsWith(name)); return l ? { lg: (l.querySelector('.lg') || {}).textContent || '', logs: [...l.querySelectorAll('[data-log]')].map(b => b.dataset.st) } : null; }, name);

  // ---------- deadlines
  await check('a deadline is read from his words once and written to the item', async () => {
    const it = id => hub('inbox.json').items.find(i => i.id === id);
    assert.strictEqual(it('a2').by, '2026-01-09', '"til fredag" written Monday 5 Jan is Friday 9 Jan');
    assert.strictEqual(it('a3').by, '2026-12-24', '"inden jul" is Christmas Eve');
    assert.strictEqual(it('a1').by, undefined);
  });
  await check('the words he uses for a date', async () => {
    const got = await page.evaluate(() => [
      parseBy('Find hat til fredag d. 4. december', '2026-11-25'), parseBy('book 4/12', '2026-11-25'), parseBy('call before Monday', '2026-01-06'),
      parseBy('aflever senest 3. jan', '2026-12-20'), parseBy('fredagsbar med holdet', '2026-01-06'), parseBy('møde kl 18.30', '2026-01-06'),
      parseBy('Fix gave til C og L jul', '2026-11-24'), parseBy('julefrokost planlægning', '2026-11-24'), parseBy('31/2', '2026-01-06') ]);
    assert.deepStrictEqual(got, ['2026-12-04', '2026-12-04', '2026-01-12', '2027-01-03', null, null, '2026-12-24', null, null]);
  });
  await page.click('#tabs [data-tab="todos"]');
  await check('a to-do due within a week goes first and says by when', async () => {
    const order = await page.$$eval('#groups .group.praktisk .item .txt', els => els.map(e => e.firstChild.textContent));
    assert.deepStrictEqual(order, ['Find hat til fredag', 'Old important thing', 'Gaver inden jul'], 'due Friday beats importance 3; Christmas waits its turn');
    assert.match(await page.textContent('#groups .item:has-text("Find hat") .min'), /by Fri 9 Jan/);
    assert.ok(await page.$('#groups .item:has-text("Find hat") .rep.by.soon'));
  });
  await check('the edit form sets or clears the date, and a cleared date stays cleared', async () => {
    await page.click('#groups .txt[data-edit="a2"]');
    assert.strictEqual(await page.inputValue('#e-by'), '2026-01-09');
    await page.fill('#e-by', ''); await page.click('#e-save'); await idle();
    const it = hub('inbox.json').items.find(i => i.id === 'a2');
    assert.ok(!it.by && it.noby === true, 'cleared: noby, so the words are not read again');
    await page.evaluate(() => sync('test')); await idle();
    assert.ok(!hub('inbox.json').items.find(i => i.id === 'a2').by);
  });
  await page.fill('#cap', 'Bestil bord inden torsdag'); await page.press('#cap', 'Enter'); await idle();
  await check('a capture with a date gets it at once', async () => {
    assert.strictEqual(hub('inbox.json').items.find(i => i.text === 'Bestil bord inden torsdag').by, '2026-01-08');
  });

  // ---------- Today: sport from the training app, the option line, the end of the day
  await page.click('#tabs [data-tab="today"]');
  await check('a game is logged in the training app: no Done or Partly here, Skipped stays', async () => {
    const r = await rowOfName('Padel');
    assert.deepStrictEqual(r.logs, ['skipped']); assert.match(r.lg, /Log it in the training app/);
    const w = await rowOfName('Work');
    assert.deepStrictEqual(w.logs, ['done', 'partly', 'skipped'], 'other rows keep all three');
  });
  await check('an option not picked is one line under the day, not a row', async () => {
    assert.ok(!(await rowOfName('Fredagsbeach')));
    assert.match(await page.textContent('#t-notes .optl'), /^Option Fredagsbeach 18:00 I'm going$/);
  });
  await check('the day\'s question replaces the 19:00 line (R3): not yet with nothing logged, from 21:00 anyway; the answer goes to the journal with it', async () => {
    assert.ok(await page.$eval('#t-unrec', el => el.hidden), 'at 19:30 with no row logged there is no question yet');
    await page.clock.setSystemTime(new Date('2026-01-06T21:05:00+01:00')); await page.reload(); await idle();
    const q = await page.textContent('#t-unrec .q');
    await page.fill('#eod', 'Padel og en rolig aften'); await page.press('#eod', 'Enter'); await idle();
    const md = repos['tankebaenken-data']['journal/2026-01.md'] || '';
    assert.ok(md.includes(`## 2026-01-06 21:05 · j-0001\n\n*End of day · ${q}*\n\nPadel og en rolig aften`), md);
    assert.match(await page.textContent('#t-unrec .eod-list'), /Padel og en rolig aften/);
    assert.strictEqual(await page.getAttribute('#eod', 'placeholder'), 'Another line');
  });

  if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, 'today.png'), fullPage: true });
  // ---------- reading marks the evening row
  await page.clock.setSystemTime(new Date('2026-01-06T21:20:00+01:00')); await page.reload(); await idle();
  await check('a book logged in the evening marks the Læsning row done; the paper does not', async () => {
    await page.evaluate(() => { tbLogReading(tbNewsId(), 10); render(); }); await idle();
    const day = repos['overblik-data']['log.json'] ? (hub('log.json').days['2026-01-06'] || {}) : {};
    assert.ok(!day['21:00|Læsning'], 'news alone does not count');
    await page.evaluate(() => { tbLogReading('b-0006', 25); render(); tbSync(); }); await page.waitForTimeout(300); await idle();
    const e = hub('log.json').days['2026-01-06']['21:00|Læsning'];
    assert.deepStrictEqual([e.status, e.from, e.note], ['done', 'reading', '25 min read']);
  });

  // ---------- packing for one date, and out of office, on Tomorrow
  await page.click('#tabs [data-tab="tomorrow"]');
  await check('a thing to bring tomorrow, added on the spot', async () => {
    await page.fill('#tm-pack input.pka', 'paraply'); await page.press('#tm-pack input.pka', 'Enter'); await idle();
    const r = hub('packing.json').rules.find(x => x.item === 'paraply');
    assert.deepStrictEqual([r.for, r.date], ['Extra', '2026-01-07']);
    assert.deepStrictEqual(await page.$$eval('#tm-pack .pk-h', els => els.map(e => e.textContent)), ['Every day', 'Extra']);
    assert.match(await page.textContent('#tm-pack'), /paraply/);
    assert.ok(!(await page.textContent('#t-pack')).includes('paraply'), 'not on today\'s list');
  });
  await check('the planner\'s out of office: one tap writes ooo.json, a second takes it back', async () => {
    assert.match(await page.textContent('#tm-props .prop.ooo'), /Out of office 09:00 to 10:30.*Tandlæge in office hours/s);
    await page.click('#tm-props [data-ooo]'); await idle();
    let o = hub('ooo.json').items;
    assert.deepStrictEqual(o.map(x => [x.date, x.start, x.end, x.why, !!x.cancelled]), [['2026-01-07', '09:00', '10:30', 'Tandlæge', false]]);
    assert.match(await page.textContent('#tm-props [data-ooo]'), /^Set/);
    await page.click('#tm-props [data-ooo]'); await idle();
    o = hub('ooo.json').items; assert.strictEqual(o.length, 1); assert.ok(o[0].cancelled, 'kept as cancelled, so the task can remove one it has set');
  });
  await check('out of office for any day, from the capture box', async () => {
    // the chips show while the box is in use (10 Dec)
    await pick(page, 'event'); await page.fill('#cap', 'fredag 8.30-11 tandlæge'); await page.selectOption('#ev-cal', 'OOO');
    await page.press('#cap', 'Enter'); await idle();
    const o = hub('ooo.json').items.filter(x => !x.cancelled);
    assert.deepStrictEqual(o.map(x => [x.date, x.start, x.end]), [['2026-01-09', '08:30', '11:00']]);
    assert.ok(!repos['overblik-data']['events.json'], 'not an event for his own calendars');
    assert.match(await page.textContent('#ev-list'), /out of office · work calendar/);
  });
  await check('no page errors', async () => assert.deepStrictEqual(errs, []));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });
  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${results.length - failed} of ${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
