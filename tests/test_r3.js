// R3 of the roadmap (12 Dec 2026): the day record. Days at the top of the Journal page (the tab was Tankebænken), newest
// first, from days/YYYY-MM.json (the Action writes it) with this device's log taps on top, today built here, journal
// entries and reading from tankebaenken-data, "A month ago" and "A year ago" under today, earlier months on demand.
// Under Today, the day's question replaces the 19:00 line: from 17:00 once every started row is logged or 3 minutes after
// the last row tap, from 21:00 regardless; the answer goes to the journal with the question and counts in practice.json.
// Mocked repos, made-up days. Run: node tests/test_r3.js   (exit code 0 = all passed; SHOT_DIR=/path saves screenshots)
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
const CFG = { owner: 'someone', repo: 'overblik-data', branch: 'main', token: 'github_pat_TEST', tbRepo: 'tankebaenken-data', trRepo: 'training-data' };
const ALL = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const TEMPLATE = { version: 1, anchor_a_monday: '2026-01-05', events: [
  { name: 'Meditation', kind: 'quiet', source: 'Hjem', days: ALL, start: '07:00', end: '07:10' },
  { name: 'Work', kind: 'work', source: 'Arbejde', days: ALL, start: '08:00', end: '16:00' },
  { name: 'Call home', kind: 'quiet', source: 'Hjem', days: ALL, start: '17:00', end: '17:30' },
  { name: 'Læsning', kind: 'quiet', source: 'Læsning · 30 min', days: ALL, start: '21:00', end: '21:30' } ] };
const STATE = { version: 1, appVersion: '1.1.1', stones: [], quarry: [],
  books: [{ id: 'b-0001', title: 'Made-up Book', author: 'A. Writer', kind: 'thinking', status: 'reading', owned: true, createdAt: '2026-01-01T09:00:00.000Z', updatedAt: '2026-01-01T09:00:00.000Z' }],
  readingLog: [{ id: 'r-0001', bookId: 'b-0001', date: '2026-01-05', minutes: 25, createdAt: '2026-01-05T20:30:00.000Z', updatedAt: '2026-01-05T20:30:00.000Z' }],
  counters: { stone: 0, quarry: 0, book: 1, reading: 1, journal: 2 }, settings: {}, backup: {} };
const JOURNAL = '# January 2026\n\n## 2026-01-04 21:10 · j-0002\n\nA quiet Sunday with long walks.\n';
const row = (start, end, name, kind, extra) => ({ start, end, name, kind, planned: true, ...(extra || {}) });
const DAYS_JAN = { version: 1, month: '2026-01', generated: '2026-01-06T04:17:00+01:00', days: {
  '2026-01-04': { date: '2026-01-04', weekday: 'Sun', rows: [row('07:00', '07:10', 'Meditation', 'quiet', { status: 'done' })], counts: {} },
  '2026-01-05': { date: '2026-01-05', weekday: 'Mon', rows: [row('07:00', '07:10', 'Meditation', 'quiet', { status: 'done' }), row('08:00', '16:00', 'Work', 'work', { status: 'done' }),
      row('17:00', '17:30', 'Call home', 'quiet', { status: null })],
    todos: { done: [{ id: 'x1', text: 'Ring til banken (20m)', block: 'praktisk' }], captured: [{ id: 'x2', text: 'A stray thought', kind: 'note' }] },
    training: { workout: { session: 'Upper · vertical', start: '06:00', end: '06:40' }, sport: [{ kind: 'Padel', minutes: 90 }] }, heavy: 'gym and padel', counts: {} } } };
const DAYS_DEC = { version: 1, month: '2025-12', generated: 'x', days: { '2025-12-06': { date: '2025-12-06', rows: [row('08:00', '16:00', 'Work', 'work', { status: 'done' })] } } };
const DAYS_YEAR = { version: 1, month: '2025-01', generated: 'x', days: { '2025-01-06': { date: '2025-01-06', rows: [row('09:00', '10:00', 'Long walk', 'quiet', { status: 'done' })] } } };
const JOURNAL_DEC = '# December 2025\n\n## 2025-12-06 20:00 · j-0001\n\nThe first snow.\n';
const LOG = { version: 1, updated: 'x', days: { '2026-01-05': { '17:00|Call home': { name: 'Call home', start: '17:00', end: '17:30', kind: 'quiet', status: 'skipped', why: 'tired', at: '2026-01-06T08:00:00.000Z' } } } };
const ITEMS = [
  { id: 'd1', text: 'Køb pærer', block: 'praktisk', created: '2026-01-02', updated: '2026-01-06T09:00:00.000Z', done: '2026-01-06T09:00:00.000Z' },
  { id: 'd2', text: 'Snow on the roofs', block: 'note', created: '2026-01-06', updated: '2026-01-06T07:30:00.000Z', done: null } ];

(async () => {
  const results = []; let failed = 0;
  const check = async (name, fn) => {
    try { await fn(); results.push('ok    ' + name); }
    catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n').slice(0, 6).join(' ')); }
  };
  const repos = { 'overblik-data': { 'template.json': JSON.stringify(TEMPLATE), 'inbox.json': JSON.stringify({ version: 1, updated: 'x', items: ITEMS }),
      'log.json': JSON.stringify(LOG), 'days/2026-01.json': JSON.stringify(DAYS_JAN), 'days/2025-12.json': JSON.stringify(DAYS_DEC), 'days/2025-01.json': JSON.stringify(DAYS_YEAR) },
    'tankebaenken-data': { 'state.json': JSON.stringify(STATE), 'journal/2026-01.md': JOURNAL, 'journal/2025-12.md': JOURNAL_DEC } };
  const gets = [];
  const handler = async route => {
    const req = route.request(); const u = new URL(req.url()); const repo = u.pathname.split('/')[3]; const p = decodeURIComponent(u.pathname.split('/contents/')[1] || '');
    const store = repos[repo] || {}; const sha = k => 'sha-' + repo + '-' + k + '-' + (store['_v' + k] || 0);
    if (req.method() === 'GET') {
      gets.push(repo + '/' + p);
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
  const ctx = await browser.newContext({ viewport: { width: 400, height: 1400 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB' });
  await require('./_all_pages')(ctx);
  await ctx.clock.install({ time: new Date('2026-01-06T16:30:00+01:00') });
  await ctx.route('https://api.github.com/**', handler);
  await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(APP);
  await page.evaluate(cfg => localStorage.setItem('overblik.cfg', JSON.stringify(cfg)), CFG);
  const idle = async () => { await page.waitForTimeout(500); await page.waitForFunction(() => !tbBusy && !/syncing/.test(document.getElementById('status').textContent), null, { timeout: 8000 }); await page.waitForTimeout(200); };
  await page.reload(); await idle();
  const hub = f => JSON.parse(repos['overblik-data'][f]);
  const at = async (iso) => { await page.clock.setSystemTime(new Date(iso)); await page.evaluate(() => render()); };
  const days = () => page.$$eval('#days > li.day', els => els.map(e => e.querySelector('.dh b').textContent));
  const dayText = async label => page.$eval(`#days > li.day:has(.dh b:text-is("${label}"))`, el => el.textContent);
  const shot = async name => { if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, name + '.png'), fullPage: true }); };

  await check('the tab is Journal; on its page Notes, then Days, then Write, Read and Ideas', async () => {
    assert.strictEqual(await page.textContent('#tabs [data-tab="tb"]'), 'Journal');
    await page.click('#tabs [data-tab="tb"]');
    const order = await page.$$eval('.page[data-page="tb"] > section', els => els.map(e => e.id));
    assert.deepStrictEqual(order, ['notes-sec', 'days-sec', 'tb-sec']);
    assert.deepStrictEqual(await page.$$eval('.tb-tabs .chip', els => els.map(e => e.textContent)), ['Write', 'Read', 'Ideas']);
  });
  await check('the months it needs are read: this one, the one before, a year ago; the journal of an earlier month too', async () => {
    for (const f of ['overblik-data/days/2026-01.json', 'overblik-data/days/2025-12.json', 'overblik-data/days/2025-01.json', 'tankebaenken-data/journal/2025-12.md'])
      assert.ok(gets.includes(f), f);
    assert.ok(!gets.includes('overblik-data/days/2025-11.json'), 'not an older month until he asks');
  });
  await check('Days newest first: today built here, then the record, with the journal and the reading of each date', async () => {
    assert.deepStrictEqual(await days(), ['Today', 'Mon 5 Jan', 'Sun 4 Jan']);
    const sun = await dayText('Sun 4 Jan');
    assert.match(sun, /A quiet Sunday with long walks\./, 'the journal entry from tankebaenken-data');
    const mon = await dayText('Mon 5 Jan');
    assert.match(mon, /Upper · vertical · Padel 1 h 30 min · 1 to-do · read 25 min · heavy day/);
    assert.match(mon, /Read 25 min of Made-up Book/);
    assert.match(mon, /Ring til banken/); assert.match(mon, /A stray thought/);
  });
  await check('this device\'s log lies over the file: a catch-up tap shows at once, with its why', async () => {
    const mon = await dayText('Mon 5 Jan');
    assert.match(mon, /2 of 3 done, 1 skipped/, 'the file had Call home unlogged; log.json has it skipped');
    assert.match(mon, /Call home skipped, tired/);
  });
  await check('today from this device: the to-do done and the note captured today', async () => {
    const t = await dayText('Today');
    assert.match(t, /1 to-do/); assert.match(t, /Køb pærer/); assert.match(t, /Snow on the roofs/);
  });
  await check('a month ago and a year ago at the foot of today, with that day\'s journal', async () => {
    const t = await dayText('Today');
    assert.match(t, /A month ago, Sat 6 Dec: 1 of 1 done\. The first snow\./);
    assert.match(t, /A year ago, Mon 6 Jan: 1 of 1 done/);
  });
  await check('Earlier: an older month on demand', async () => {
    assert.strictEqual(await page.textContent('#days-earlier'), 'Earlier: December');
    await page.click('#days-earlier'); await idle();
    assert.ok((await days()).includes('Sat 6 Dec'), await days());
    assert.ok(gets.includes('overblik-data/days/2025-11.json'), 'the next older month is asked for');
  });
  await shot('r3-days');

  // ---------- the question under Today
  await page.click('#tabs [data-tab="today"]');
  await check('no question before 17:00, nor at 17:10 with rows not logged and no tap', async () => {
    assert.ok(await page.$eval('#t-unrec', el => el.hidden), '16:30');
    await at('2026-01-06T17:10:00+01:00');
    assert.ok(await page.$eval('#t-unrec', el => el.hidden), '17:10, nothing logged');
  });
  await check('three minutes after his last row tap the question comes, made from the day (a skip and its why)', async () => {
    await page.click('button[data-log="2026-01-06/07:00|Meditation"][data-st="done"]');
    await page.click('button[data-log="2026-01-06/17:00|Call home"][data-st="skipped"]');
    await page.click('button[data-why="2026-01-06/17:00|Call home"][data-w="plans"]'); await idle();
    assert.ok(await page.$eval('#t-unrec', el => el.hidden), 'not straight after the tap: Work is not logged yet');
    await at('2026-01-06T17:14:00+01:00');
    assert.strictEqual(await page.textContent('#t-unrec .q'), 'Call home skipped, other plans. The right call, or what got in the way?');
  });
  await check('the answer goes to the journal with the question, and practice.json counts it for the weekly line', async () => {
    await page.fill('#eod', 'Dinner ran long, fine.'); await page.press('#eod', 'Enter'); await idle();
    const md = repos['tankebaenken-data']['journal/2026-01.md'];
    assert.ok(md.includes('## 2026-01-06 17:14 · j-0003\n\n*End of day · Call home skipped, other plans. The right call, or what got in the way?*\n\nDinner ran long, fine.'), md);
    assert.strictEqual(hub('practice.json').days['2026-01-06'].journal, 1);
    assert.match(await page.textContent('#t-unrec .eod-list'), /Dinner ran long, fine\./);
    assert.strictEqual(await page.getAttribute('#eod', 'placeholder'), 'Another line');
    await page.click('#tabs [data-tab="tb"]');
    assert.match(await dayText('Today'), /Dinner ran long, fine\./, 'and it is in today\'s entry');
    await page.click('#tabs [data-tab="today"]');
  });
  await check('the rules in order: a first, a skip, a move, a heavy day, everything done, else what stood out', async () => {
    const q = await page.evaluate(() => {
      const keep = JSON.stringify(logBook), keepAcc = JSON.stringify(accepts), d = '2026-01-06', out = {};
      const day = { date: d, events: [{ start: '07:00', end: '07:10', name: 'Meditation', kind: 'quiet' }, { start: '08:00', end: '16:00', name: 'Work', kind: 'work' }, { start: '17:00', end: '17:30', name: 'Call home', kind: 'quiet' }] };
      const set = (k, v) => { logBook.days[d] = logBook.days[d] || {}; logBook.days[d][k] = { name: k.split('|')[1], start: k.split('|')[0], status: v, at: 'x' }; };
      logBook.days = {}; accepts.items = [];
      out.plain = dayQuestion(day, d).text;
      ['07:00|Meditation', '08:00|Work', '17:00|Call home'].forEach(k => set(k, 'done')); out.alldone = dayQuestion(day, d).text;
      out.heavy = dayQuestion({ ...day, load: { heavy: true, why: 'gym and padel' } }, d).text;
      accepts.items = [{ plan_id: 'today', date: d, title: 'Call home', to: { date: d, start: '18:30', end: '19:00' } }]; out.moved = dayQuestion(day, d).text;
      logBook.days[d]['17:00|Call home'].status = 'skipped'; logBook.days[d]['17:00|Call home'].why = 'tired'; out.skipped = dayQuestion(day, d).text;
      for (let i = 1; i <= 20; i++) { const x = addDays(d, -i); logBook.days[x] = { '08:00|Work': { name: 'Work', start: '08:00', status: 'done', at: 'x' } }; }
      set('19:00|Teologi revy', 'done'); out.first = dayQuestion(day, d).text;
      logBook.days[addDays(d, -10)]['19:00|Teologi revy'] = { name: 'Teologi revy', status: 'done', at: 'x' }; out.notFirst = dayQuestion(day, d).text;
      logBook = JSON.parse(keep); accepts = JSON.parse(keepAcc); return out;
    });
    assert.strictEqual(q.plain, 'What stood out today?');
    assert.strictEqual(q.alldone, 'Everything on the day done. What made it work?');
    assert.strictEqual(q.heavy, 'A heavy day: gym and padel. How did you hold up?');
    assert.strictEqual(q.moved, 'You moved Call home to 18:30. Did the new time work?');
    assert.strictEqual(q.skipped, 'Call home skipped, tired. The right call, or what got in the way?');
    assert.strictEqual(q.first, 'The first Teologi revy in four weeks. What was it like?');
    assert.strictEqual(q.notFirst, 'Call home skipped, tired. The right call, or what got in the way?', 'done ten days ago: not a first');
  });
  await check('every started row logged: the question is there from 17:00 without waiting; from 21:00 anyway', async () => {
    const r = await page.evaluate(() => {
      const keep = JSON.stringify(logBook), d = '2026-01-06';
      const day = { events: [{ start: '07:00', end: '07:10', name: 'Meditation', kind: 'quiet' }, { start: '20:00', end: '20:30', name: 'Late', kind: 'quiet' }] };
      logBook.days[d] = { '07:00|Meditation': { name: 'Meditation', start: '07:00', status: 'done', at: '2026-01-06T06:10:00.000Z' } };
      const a = questionDue(day, d, new Date('2026-01-06T17:00:00+01:00')), b = questionDue(day, d, new Date('2026-01-06T16:59:00+01:00'));
      logBook.days[d] = {}; const c = questionDue(day, d, new Date('2026-01-06T20:59:00+01:00')), e = questionDue(day, d, new Date('2026-01-06T21:00:00+01:00'));
      logBook = JSON.parse(keep); return [a, b, c, e];
    });
    assert.deepStrictEqual(r, [true, false, false, true]);
  });
  await shot('r3-question');
  await check('no page errors', async () => { assert.deepStrictEqual(errs, []); });

  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${results.length - failed} of ${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})();
