// His picks of 10 Dec 2026 from the usage review: yesterday's catch-up, Today on one screen (chips while the box is in use,
// the planner's notes and the every-day packing folded, the session name once, the themes line where it belongs), the week
// ahead, the Sunday sweep with This week, usage counters, and the second meditation from the planner.
// Made-up data. Run: node tests/test_dec10b.js        (exit code 0 = all checks passed). SHOT_DIR=/path saves screenshots.
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const http = require('http');

const DIR = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const CFG = { owner: 'someone', repo: 'overblik-data', branch: 'main', token: 'github_pat_TEST', tbRepo: 'tankebaenken-data' };
const ALL = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const TEMPLATE = { version: 1, anchor_a_monday: '2026-01-05', planning: { budgets: { upkeep: 2.5, fremtid: 1 } }, events: [
  { name: 'Meditation', kind: 'body', source: 'Hjem', days: ALL, start: '06:45', end: '06:55' },
  { name: 'Work', kind: 'work', source: 'office', days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '08:00', end: '16:00' },
  { name: 'Praktisk', kind: 'block', block: 'praktisk', source: 'Arbejde', days: ['sun'], start: '10:00', end: '11:00' },
  { name: 'Læsning', kind: 'quiet', source: 'Læsning', days: ALL, start: '21:00', end: '21:30' } ] };
const ev = (start, end, name, kind, extra) => ({ start, end, name, kind, source: 'Hjem', ...(extra || {}) });
// Sunday 11 Jan 2026 (W02) as the calendar had it, for Monday's catch-up
const YESTERDAY = { date: '2026-01-11', week: 'A', generated: '2026-01-12T04:17:00+01:00', info: [], conflicts: [], options: [], events: [
  ev('07:30', '07:40', 'Meditation', 'body'), ev('10:00', '10:45', 'Gym', 'body', { source: 'Transport · 45 min' }),
  ev('13:00', '16:00', 'Visit', 'quiet', { source: 'Transport · 180 min' }), ev('21:00', '21:30', 'Læsning', 'quiet', { source: 'Læsning · 30 min' }) ] };
const TODAY = { date: '2026-01-12', week: 'B', generated: '2026-01-12T04:17:00+01:00', info: ['Call the landlord'], conflicts: [], options: [], events: [
  ev('06:45', '06:55', 'Meditation', 'body'), ev('08:00', '16:00', 'Work', 'work', { source: 'office' }),
  ev('16:15', '16:25', 'Meditation, home', 'quiet', { source: '10 min · home from Work about 16:15' }),
  ev('17:00', '17:45', 'Træning Upper · vertical', 'body', { source: 'Transport · 45 min', session: 'Upper · vertical · Hip thrust 75×6 opens' }),
  ev('21:00', '21:30', 'Læsning', 'quiet') ] };
const TOMORROW = { date: '2026-01-13', week: 'B', generated: '2026-01-12T18:17:00+01:00', plan_id: 'p', info: [], options: [ { start: '18:30', end: '21:00', name: 'Beach maybe' } ],
  conflicts: [], adjustments: ['Work ends 15:30 instead of 16:00: Squash'], load: { heavy: true, why: 'Squash 15:30, Gym 17:45', from: '15:30', after_late: '22:15' },
  away: [ { from: '07:45', to: '18:30', for: ['Work', 'Squash'] } ], proposals: [], changes: [], notes: [],
  pack: [ { for: 'Squash 15:30', items: ['racket', 'shoes'] }, { for: 'Every day', items: ['keys', 'phone', 'water bottle'] } ],
  events: [ ev('08:00', '15:30', 'Work', 'work'), ev('15:30', '17:45', 'Squash', 'sport', { source: 'Transport · 135 min' }) ] };
const AHEAD = { generated: '2026-01-12T04:17:00+01:00', from: '2026-01-12', days: ['12', '13', '14', '15', '16', '17', '18'].map((d, i) => ({
  date: `2026-01-${d}`, week: 'B', heavy: i === 1, why: i === 1 ? 'Squash 15:30, Gym 17:45' : '', info: [], conflicts: [],
  options: i === 4 ? [{ start: '18:30', end: '21:30', name: 'Beach maybe' }] : [],
  windows: i >= 5 ? [{ start: '09:00', end: '21:00', minutes: 720 }] : [],
  events: [ ev('06:45', '06:55', 'Meditation', 'body'), ...(i < 5 ? [ev('08:00', '16:00', 'Work', 'work')] : []),
    ...(i === 1 ? [ev('15:30', '17:45', 'Squash', 'sport')] : []), ev('16:15', '16:25', 'Meditation, home', 'quiet'), ev('21:00', '21:30', 'Læsning', 'quiet') ] })) };
const old = (id, text, created, extra) => ({ id, text, block: 'praktisk', created, updated: '2026-01-01T10:00:00Z', done: null, ...(extra || {}) });
const INBOX = { version: 1, items: [
  old('o1', 'Fix the bike light', '2025-12-01'), old('o2', 'Sort the receipts', '2025-12-02'), old('o3', 'Return the drill', '2025-12-03'),
  old('o4', 'Old maybe thing', '2025-12-04'), old('o5', 'Clean the oven', '2025-12-05'), old('o6', 'Sixth oldest', '2025-12-06'),
  old('w1', 'Picked one', '2025-12-20', { week: '2026-W03' }), old('w2', 'Picked two', '2025-12-21', { week: '2026-W03' }), old('w3', 'Picked three', '2026-01-10', { week: '2026-W03' }),
  old('d1', 'Buy a gift', '2026-01-10', { by: '2026-01-14' }) ] };
const EVENTS = { updated: '2026-01-10T10:00:00Z', items: [ { id: 'e1', title: 'Dinner out', calendar: 'Transport', date: '2026-01-15', start: '19:00', end: '22:00', created: '2026-01-10T10:00:00.000Z', updated: '2026-01-10T10:00:00.000Z' } ] };
const LOG = { version: 1, days: { '2026-01-11': { '13:00|Visit': { name: 'Visit', start: '13:00', end: '16:00', status: 'done', at: '2026-01-11T19:00:00.000Z' } } } };
const STATE = { version: 1, appVersion: '1.1.1', stones: [], quarry: [], settings: {}, backup: {}, counters: { stone: 0, quarry: 0, book: 6, reading: 1, journal: 0 },
  books: [ { id: 'b-0006', title: 'A Novel', author: 'Someone', kind: 'easy', status: 'reading', earnedBy: null, addedAt: '2026-01-01T10:00:00.000Z', updatedAt: '2026-01-01T10:00:00.000Z' } ],
  readingLog: [ { id: 'r-0001', date: '2026-01-08', bookId: 'b-0006', minutes: 25, updatedAt: '2026-01-08T20:30:00.000Z' } ] };

(async () => {
  const results = []; let failed = 0;
  const check = async (name, fn) => {
    try { await fn(); results.push('ok    ' + name); }
    catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n').slice(0, 6).join(' ')); }
  };
  const server = http.createServer((req, res) => {
    const f = path.join(DIR, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/$/, '/index.html'));
    if (!f.startsWith(DIR) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const APP = `http://127.0.0.1:${server.address().port}/`;
  const repos = { 'overblik-data': { 'template.json': JSON.stringify(TEMPLATE), 'inbox.json': JSON.stringify(INBOX), 'events.json': JSON.stringify(EVENTS), 'log.json': JSON.stringify(LOG) },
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
  const ctx = await browser.newContext({ viewport: { width: 390, height: 900 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB' });
  await ctx.clock.install({ time: new Date('2026-01-11T18:00:00+01:00') });   // Sunday evening
  await ctx.route('https://api.github.com/**', handler);
  await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(APP);
  await page.evaluate(cfg => { localStorage.setItem('overblik.cfg', JSON.stringify(cfg)); localStorage.removeItem('overblik.page'); }, CFG);
  const idle = async () => { await page.waitForTimeout(400); await page.waitForFunction(() => !tbBusy && !syncing && /^synced/.test(document.getElementById('status').textContent), null, { timeout: 5000 }); };
  await page.reload(); await idle();
  const hub = f => JSON.parse(repos['overblik-data'][f]);
  const item = id => hub('inbox.json').items.find(i => i.id === id);
  const shot = async name => { if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, name), fullPage: true }); };

  // ---------- Sunday evening: the sweep on the Week page (the review push opens #week)
  await check('on Sunday evening the Week page starts with the sweep: the five oldest open to-dos, for next week (since R5 step 2 of Plan the week)', async () => {
    await page.click('#tabs [data-tab="week"]');
    assert.ok(!(await page.$eval('#pw-sec', e => e.hidden)) && await page.$eval('#sw-sec', e => e.hidden), 'inside Plan the week, not on its own');
    assert.deepStrictEqual(await page.$$eval('#pw-sw .sw-t', els => els.map(e => e.firstChild.textContent)), ['Fix the bike light', 'Sort the receipts', 'Return the drill', 'Old maybe thing', 'Clean the oven']);
    assert.strictEqual(await page.textContent('#sw-count'), '3 of 5 for next week');
    assert.strictEqual(await page.textContent('#pw-sw li:first-child [data-v="week"]'), 'Next week');
  });
  await check('Next week, In 4 weeks, Drop and Keep in one tap each; five open for a week at most; a second tap takes it back', async () => {
    const tap = (id, v) => page.click(`#pw-sw [data-sweep="${id}"][data-v="${v}"]`);
    await tap('o1', 'week'); await idle(); await tap('o2', 'week'); await idle();
    assert.strictEqual(item('o1').week, '2026-W03'); assert.strictEqual(await page.textContent('#sw-count'), '5 of 5 for next week');
    assert.ok(await page.$eval('#pw-sw [data-sweep="o3"][data-v="week"]', b => b.disabled), 'the sixth is refused');
    await tap('o3', 'later'); await idle(); await tap('o4', 'drop'); await idle(); await tap('o5', 'keep'); await idle();
    assert.deepStrictEqual([item('o3').due, item('o3').later, !!item('o4').done, item('o4').dropped, item('o5').swept], ['2026-02-08', true, true, true, '2026-01-11']);
    await tap('o2', 'week'); await idle();
    assert.strictEqual(item('o2').week, undefined, 'taken back');
    assert.ok(!(await page.$eval('#pw-sw [data-sweep="o3"][data-v="week"]', b => b.disabled)), 'room again');
    await tap('o2', 'week'); await idle();
    assert.deepStrictEqual(await page.$$eval('#pw-sw [aria-pressed="true"]', els => els.map(e => e.dataset.sweep + ':' + e.dataset.v)), ['o1:week', 'o2:week', 'o3:later', 'o4:drop', 'o5:keep']);
  });
  await shot('dec10b-sweep.png');
  await check('Done closes the sweep for that week (the step\'s Done since R5)', async () => {
    await page.click('[data-pw="sweep"][data-v="done"]'); await page.waitForTimeout(100);
    assert.ok(await page.$eval('#sw-sec', e => e.hidden) && !(await page.$('#pw-sw')), 'folded');
    assert.strictEqual(await page.evaluate(() => localStorage.getItem('overblik.swept')), '"2026-W03"');
  });

  // ---------- Monday morning
  Object.assign(repos['overblik-data'], { 'yesterday.json': JSON.stringify(YESTERDAY), 'today.json': JSON.stringify(TODAY), 'tomorrow.json': JSON.stringify(TOMORROW), 'week_ahead.json': JSON.stringify(AHEAD) });
  await page.clock.setSystemTime(new Date('2026-01-12T09:00:00+01:00')); await page.reload(); await idle();
  await page.click('#tabs [data-tab="today"]');

  await check('Monday morning: yesterday\'s rows not logged are on Today, one tap each; the evening reading is one tap', async () => {
    assert.ok(!(await page.$eval('#t-yday', e => e.hidden)));
    assert.strictEqual(await page.textContent('#t-yday .yd-h span'), 'Yesterday · 3 not logged');
    assert.deepStrictEqual(await page.$$eval('#t-yday .yd-n', els => els.map(e => e.textContent)), ['07:30Meditation', '10:00Gym', '21:00Læsning'], 'Visit was logged');
    assert.match(await page.textContent('#t-yday li:nth-child(2)'), /Log it in the training app, or/);
    assert.strictEqual(await page.textContent('#t-yday [data-curead]'), 'Read 25 min of A Novel');
    await page.click('#t-yday [data-curead]'); await idle();
    const l = hub('log.json').days['2026-01-11']['21:00|Læsning'];
    assert.deepStrictEqual([l.status, l.from, l.note], ['done', 'reading', '25 min read']);
    const r = JSON.parse(repos['tankebaenken-data']['state.json']).readingLog.find(x => x.date === '2026-01-11');
    assert.ok(r && r.minutes === 25 && new Date(r.at).toISOString() === new Date('2026-01-11T21:00:00+01:00').toISOString(), 'logged at the row\'s time');
    await page.click('#t-yday [data-log$="07:30|Meditation"][data-st="skipped"]'); await idle();
    assert.strictEqual(hub('log.json').days['2026-01-11']['07:30|Meditation'].status, 'skipped');
    assert.deepStrictEqual(await page.$$eval('#t-yday [data-why$="07:30|Meditation"]', bs => bs.map(b => b.textContent)), ['Forgot', 'Tired', 'Sick', 'Other plans'], 'the row stays to give a reason');
    assert.strictEqual(await page.textContent('#t-yday .yd-h span'), 'Yesterday · 1 not logged');
  });
  await shot('dec10b-catchup.png');
  await check('Leave them closes it for that day; after noon it is gone anyway', async () => {
    await page.click('#cu-leave'); await page.waitForTimeout(100);
    assert.ok(await page.$eval('#t-yday', e => e.hidden));
  });

  await check('This week on Today: what the sweep picked, with tick boxes; it goes first in its block after what is due', async () => {
    assert.match(await page.textContent('#t-week .tw-h'), /^This week · 0 of 5 done$/);
    assert.deepStrictEqual(await page.$$eval('#t-week .txt', els => els.map(e => e.textContent)), ['Fix the bike light', 'Sort the receipts', 'Picked one', 'Picked two', 'Picked three']);
    const order = await page.evaluate(() => items.filter(i => i.block === 'praktisk' && isDue(i)).sort(byImportance).map(i => i.id));
    assert.deepStrictEqual(order.slice(0, 7), ['d1', 'o1', 'o2', 'w1', 'w2', 'w3', 'o5']);
    await page.click('#t-week [data-id="w3"]'); await idle();
    assert.match(await page.textContent('#t-week .tw-h'), /1 of 5 done/);
  });

  await check('the label shows while the box is in use, the choices behind it, and both fold away after (R2)', async () => {
    await page.evaluate(() => document.getElementById('cap').blur()); await page.waitForTimeout(450);
    assert.ok(!(await page.isVisible('#cap-kind')), 'idle: the box alone');
    await page.focus('#cap'); await page.waitForTimeout(50);
    assert.ok(await page.isVisible('#cap-kind'));
    assert.ok(!(await page.isVisible('.capture .chip.hus')), 'the choices wait behind the label');
    await page.click('#cap-kind'); await page.waitForTimeout(450);
    assert.ok(await page.isVisible('.capture .chip.hus'), 'a tap on the label opens them');
    await page.click('.capture .chip.hus'); await page.waitForTimeout(450);
    assert.strictEqual(await page.textContent('#cap-kind-l'), 'To-do · Hus');
    assert.ok(!(await page.isVisible('.capture .chip.hus')), 'the choices close after a pick');
    assert.ok(await page.isVisible('#cap-kind'), 'a picked kind keeps the label open');
    await page.fill('#cap', 'Oil the hinges'); await page.press('#cap', 'Enter'); await idle();
    await page.evaluate(() => document.getElementById('cap').blur()); await page.waitForTimeout(1700);   // a tap holds them 1.5 s (iOS blurs on a tap)
    assert.ok(!(await page.isVisible('#cap-kind')));
    assert.strictEqual(item(hub('inbox.json').items.find(i => i.text === 'Oil the hinges').id).block, 'hus');
  });
  await check('a workout row says the session once; the second meditation is an ordinary row', async () => {
    assert.strictEqual(await page.textContent('#tl li:has(.name:has-text("Træning Upper")) .name .mono'), 'Hip thrust 75×6 opens');
    assert.match(await page.textContent('#tl li:has(.name:text-is("Meditation, home")) .meta'), /home from Work about 16:15/);
  });
  await check('the themes line waits on Today until something counts; the To-dos page always has it, and Start opens Today', async () => {
    assert.strictEqual((await page.textContent('#t-themes')).trim(), '');
    await page.click('#tabs [data-tab="todos"]');
    assert.strictEqual(await page.textContent('#td-themes .th'), 'Upkeep 0.0 of 2.5 h · Fremtid 0.0 of 1 h');
    await page.click('#td-themes [data-sstart="upkeep"]'); await idle();
    assert.strictEqual(await page.evaluate(() => page), 'today');
    assert.ok(await page.isVisible('#t-themes .sess'));
    await page.click('#s-stop'); await idle();   // started by mistake: gone again
  });

  // ---------- Tomorrow: notes and packing folded
  await check('Tomorrow: the planner\'s notes fold into one line; the option stays in view', async () => {
    await page.click('#tabs [data-tab="tomorrow"]');
    assert.strictEqual(await page.textContent('#tm-why'), 'Why the day looks like this (4)');
    assert.ok(!(await page.isVisible('#tm-notes li.load')) && await page.isVisible('#tm-notes .optl'));
    await page.click('#tm-why .link');
    assert.ok(await page.isVisible('#tm-notes li.load'));
    assert.strictEqual(await page.textContent('#tm-why'), 'Hide the notes');
    await page.click('#tm-why .link');
  });
  await check('the every-day packing list is one line; show opens it', async () => {
    assert.match(await page.textContent('#tm-pack .pk-daily .pk-sum'), /^3 things you take every day · show$/);
    assert.ok(!(await page.isVisible('#tm-pack .pk-daily .tick')) && await page.isVisible('#tm-pack .tick:text-is("racket")'));
    await page.click('#tm-pack [data-pkdaily]');
    assert.ok(await page.isVisible('#tm-pack .pk-daily .tick'));
    await page.click('#tm-pack .pk-daily .tick:text-is("keys")');
    assert.match(await page.textContent('#tm-pack .pk-daily .pk-sum'), /3 things you take every day, 1 packed · hide/);
    await page.click('#tm-pack [data-pkdaily]');
  });
  await shot('dec10b-tomorrow.png');

  // ---------- the week ahead
  await check('the week ahead: seven days, without the daily routine, with what is due, options and his own events', async () => {
    await page.click('#tabs [data-tab="week"]');
    assert.ok(await page.$eval('#sw-sec', e => e.hidden), 'swept for this week: no sweep on Monday');
    const days = await page.$$eval('#wa > li', els => els.map(e => e.textContent));
    assert.strictEqual(days.length, 7);
    assert.match(days[0], /^Today08:00 Work to 16:00$/);
    assert.ok(!days.join(' ').includes('Meditation') && !days.join(' ').includes('Læsning'), 'routine rows are left out');
    assert.match(days[1], /^Tomorrowheavy day08:00 Work to 16:00 · 15:30 Squash$/);
    assert.match(days[2], /Due Buy a gift$/);
    assert.match(days[3], /19:00 Dinner out/, 'an event he captured, before it is in the calendar');
    assert.match(days[4], /Option Beach maybe 18:30/);
    assert.match(days[5], /Free at home 09:00 to 21:00/);
    assert.ok(await page.$eval('#wa > li:nth-child(2)', e => e.classList.contains('heavy')));
  });
  await shot('dec10b-week.png');

  // ---------- usage
  await check('usage: counts per day on the device, written once a day to usage.json, counts only', async () => {
    const u = JSON.parse(repos['overblik-data']['usage.json'] || '{}');
    const dev = Object.values(u.devices || {})[0];
    assert.ok(dev && dev.name === 'browser', 'one device entry');
    const sun = dev.days['2026-01-11'];
    assert.ok(sun.opens >= 1 && sun.pages.week >= 1 && sun.taps.sweep >= 7, JSON.stringify(sun));
    assert.ok(!dev.days['2026-01-12'], 'today is written tomorrow');
    assert.ok(!JSON.stringify(u).includes('bike'), 'no text');
    const writes = repos['overblik-data']['_vusage.json'];
    await page.evaluate(() => sync('test')); await idle();
    assert.strictEqual(repos['overblik-data']['_vusage.json'], writes, 'once a day');
    const today = await page.evaluate(() => usage.days['2026-01-12']);
    assert.ok(today.taps.catchup >= 2 && today.taps.notes >= 2 && today.pages.week >= 1, JSON.stringify(today));
  });

  await check('no page errors', async () => { assert.deepStrictEqual(errs, []); });
  await browser.close(); server.close();
  console.log(results.join('\n'));
  console.log(`\n${results.length - failed} of ${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})();
