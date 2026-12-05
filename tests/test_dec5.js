// The wishes of 3 to 5 Dec 2026: move or drop a row later today, and (when built) theme sessions with a weekly budget.
// Made-up data. Run: node tests/test_dec5.js        (exit code 0 = all checks passed). SHOT_DIR=/path saves screenshots.
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
const CFG = { owner: 'someone', repo: 'overblik-data', branch: 'main', token: 'github_pat_TEST', tbRepo: 'tankebaenken-data' };
const TEMPLATE = { version: 1, anchor_a_monday: '2026-01-05', planning: { max_items: 3, budgets: { upkeep: 2.5, fremtid: 1 } }, events: [
  { name: 'Praktisk', kind: 'block', block: 'praktisk', source: 'Arbejde', days: ['thu'], start: '16:30', end: '17:30' },
  { name: 'Læsning', kind: 'quiet', source: 'Læsning', days: ['tue'], start: '21:00', end: '21:30' } ] };
// Tuesday 6 Jan 2026, 12:00: a training event Overblik created at 16:00, a squash game of his own at 18:00, the reading
const TODAY = { date: '2026-01-06', week: 'A', generated: '2026-01-06T04:17:00+01:00', info: [], conflicts: [], options: [],
  events: [
    { start: '08:00', end: '16:00', name: 'Work', kind: 'work', source: 'office' },
    { start: '16:00', end: '16:45', name: 'Træning Upper', kind: 'body', source: 'Transport · 45 min', uid: 'overblik-training-2026-01-06@overblik', calendar: 'Transport', recurring: false, at: { start: '16:00', end: '16:45' } },
    { start: '18:00', end: '19:00', name: 'Squash', kind: 'sport', source: 'Transport · 60 min', uid: 'his-squash', calendar: 'Transport', recurring: false, at: { start: '18:00', end: '19:00' } },
    { start: '21:00', end: '21:30', name: 'Læsning', kind: 'quiet', source: 'Læsning · 30 min', uid: 'laes', calendar: 'Læsning', recurring: true, at: { start: '21:00', end: '21:30' } } ] };
const INBOX = { version: 1, items: [
  { id: 'p1', text: 'Call the bank (20m)', block: 'praktisk', created: '2026-01-01', updated: '2026-01-01T10:00:00Z', done: null },
  { id: 'p2', text: 'Renew insurance (30m)', block: 'praktisk', created: '2026-01-02', updated: '2026-01-02T10:00:00Z', done: null },
  { id: 'h1', text: 'Fix the lamp (15m)', block: 'hus', created: '2026-01-03', updated: '2026-01-03T10:00:00Z', done: null },
  { id: 'h2', text: 'Clean the oven (40m)', block: 'hus', created: '2026-01-04', updated: '2026-01-04T10:00:00Z', done: null },
  { id: 'f1', text: 'Think about the summer', block: 'fremtid', created: '2026-01-04', updated: '2026-01-04T10:00:00Z', done: null } ] };
// last Thursday's Praktisk block, logged 2 of 3 done: 1 h x 2/3 counts for Upkeep this week
const LOG = { version: 1, days: { '2026-01-05': { '16:30|Praktisk': { name: 'Praktisk', start: '16:30', end: '17:30', kind: 'block', status: 'partly', items: { done: 2, planned: 3 }, at: '2026-01-05T17:30:00Z' } } } };

(async () => {
  const results = []; let failed = 0;
  const check = async (name, fn) => {
    try { await fn(); results.push('ok    ' + name); }
    catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n').slice(0, 8).join(' ')); }
  };
  const TODAY_W = { ...TODAY, windows: [ { start: '19:00', end: '21:00', minutes: 120 } ], gaps: [ { start: '19:10', end: '20:50', id: 'h1', text: 'Fix the lamp', minutes: 15 } ] };
  const repos = { 'overblik-data': { 'template.json': JSON.stringify(TEMPLATE), 'today.json': JSON.stringify(TODAY_W), 'inbox.json': JSON.stringify(INBOX), 'log.json': JSON.stringify(LOG) },
    'tankebaenken-data': {} };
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
  const row = name => `#tl li:has(.name:text-is("${name}"))`;

  await check('a row later today offers Move; Overblik\'s own training event also offers Drop', async () => {
    assert.strictEqual(await page.textContent(`${row('Træning Upper')} [data-mv]`), 'Move or drop');
    assert.strictEqual(await page.textContent(`${row('Squash')} [data-mv]`), 'Move');
    assert.ok(!(await page.$(`${row('Work')} [data-mv]`)), 'the work day is not moved from here');
    await page.click(`${row('Træning Upper')} [data-mv]`);
    const slots = await page.$$eval(`${row('Træning Upper')} [data-mvto]`, els => els.map(e => e.textContent));
    assert.deepStrictEqual(slots, ['16:45', '19:00'], 'free slots of the same length later today: right after where it is, then the next gap');
    assert.ok(await page.$(`${row('Træning Upper')} [data-mvdrop]`));
    assert.ok(!(await page.$(`${row('Squash')} [data-mvto]`)), 'one row open at a time');
  });
  if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, 'dec5-move.png'), fullPage: true });
  await check('a slot tap asks the calendar writer to move it, Undo takes it back', async () => {
    await page.click(`${row('Træning Upper')} [data-mvto]:has-text("19:00")`); await idle();
    const a = hub('accepts.json').items;
    assert.strictEqual(a.length, 1);
    assert.deepStrictEqual({ ...a[0], at: 'x' }, { id: 'today|2026-01-06|overblik-training-2026-01-06@overblik|16:00', plan_id: 'today', calendar: 'Transport',
      uid: 'overblik-training-2026-01-06@overblik', title: 'Træning Upper', date: '2026-01-06', from: { start: '16:00', end: '16:45' },
      at: 'x', to: { date: '2026-01-06', start: '19:00', end: '19:45' } });
    assert.match(await page.textContent(`${row('Træning Upper')} .mv`), /Moving to 19:00/);
    await page.click(`${row('Træning Upper')} [data-mvundo]`); await idle();
    assert.deepStrictEqual(hub('accepts.json').items, []);
  });
  await check('Drop writes a drop for the writer, which deletes only Overblik\'s own training event', async () => {
    await page.click(`${row('Træning Upper')} [data-mv]`);
    await page.click(`${row('Træning Upper')} [data-mvdrop]`); await idle();
    const a = hub('accepts.json').items[0];
    assert.ok(a.drop === true && a.to === null && a.uid === 'overblik-training-2026-01-06@overblik');
    assert.match(await page.textContent(`${row('Træning Upper')} .mv`), /Dropped/);
  });
  // ---------- themes with a weekly budget (his choice A, 5 Dec)
  await check('Today says where each theme stands this week and offers Start', async () => {
    assert.strictEqual(await page.textContent('#t-themes .th'), 'Upkeep 0.7 of 2.5 h · Fremtid 0.0 of 1 h', 'a logged block counts by the share of items done');
    assert.deepStrictEqual(await page.$$eval('#t-themes [data-sstart]', els => els.map(e => e.textContent)), ['Start Upkeep', 'Start Fremtid']);
  });
  if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, 'dec5-today.png'), clip: { x: 0, y: 0, width: 400, height: 900 } });
  await check('a good window from the planner shows for the theme furthest behind, instead of the quick gap', async () => {
    const win = await page.textContent('#tl li.win');
    assert.match(win, /^19:0021:00Good window: Fremtidfree at home · 1 thing, about 10 min/, 'Fremtid is at 0 of 1 h, Upkeep at 0.7 of 2.5');
    assert.ok(!(await page.$('#tl li.gap:not(.win)')), 'the overlapping quick gap is not shown');
  });
  await check('Start opens a session with the top three; ticks are time-stamped; Stop ends it', async () => {
    await page.click('#t-themes [data-sstart="upkeep"]'); await idle();
    const s0 = hub('sessions.json').items; assert.strictEqual(s0.length, 1); assert.ok(s0[0].theme === 'upkeep' && s0[0].end === null && s0[0].start.startsWith('2026-01-06T11:00'));
    assert.deepStrictEqual(await page.$$eval('#t-themes .sess .txt', els => els.map(e => e.textContent)), ['Call the bank', 'Renew insurance', 'Fix the lamp'], 'oldest first at equal importance');
    assert.ok(!(await page.$('#tl li.win')), 'no window while a session runs');
    await page.clock.runFor(18 * 60000);
    await page.click('#t-themes .sess [data-id="p1"]'); await idle();
    await page.clock.runFor(25 * 60000);
    await page.click('#t-themes .sess [data-id="h1"]'); await idle();
    assert.match(await page.textContent('#t-themes .sess'), /took 18 m.*took 25 m/s, 'the time between ticks is what the item took');
    if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, 'dec5-session.png'), clip: { x: 0, y: 0, width: 400, height: 700 } });
    assert.strictEqual(hub('inbox.json').items.find(i => i.id === 'p1').done !== null, true, 'a tick marks the to-do done as anywhere else');
    await page.click('#s-stop'); await idle();
    const s1 = hub('sessions.json').items[0];
    assert.deepStrictEqual(s1.ticks.map(t => t.id), ['p1', 'h1']); assert.ok(s1.end && s1.end.startsWith('2026-01-06T11:43'));
    assert.strictEqual(await page.textContent('#t-themes .th'), 'Upkeep 1.4 of 2.5 h · Fremtid 0.0 of 1 h');
  });
  await check('a session ends by itself 45 minutes after the last tick, at that tick', async () => {
    await page.click('#t-themes [data-sstart="upkeep"]'); await idle();
    await page.clock.runFor(10 * 60000); await page.click('#t-themes .sess [data-id="p2"]'); await idle();
    await page.clock.runFor(46 * 60000); await page.evaluate(() => render()); await idle();
    const s2 = hub('sessions.json').items.find(x => x.ticks.some(t => t.id === 'p2'));
    assert.ok(s2.auto && s2.end === s2.ticks[0].at, 'ended at the last tick');
    assert.ok(await page.$('#t-themes [data-sstart]'), 'Start is offered again');
  });
  await check('Log a session afterwards counts what he ticked in that time', async () => {
    await page.click('#s-logo');
    await page.selectOption('#s-theme', 'upkeep'); await page.fill('#s-from', '13:00'); await page.fill('#s-to', '14:00');
    await page.click('#s-log button[type="submit"]'); await idle();
    const m = hub('sessions.json').items.find(x => x.manual);
    assert.ok(m && m.start.startsWith('2026-01-06T12:00') && m.end.startsWith('2026-01-06T13:00') && m.ticks.length === 0, 'times are local; nothing ticked then');
  });
  await page.click('#tabs [data-tab="week"]');
  await check('the Week page shows each theme against its budget and the 4-week average', async () => {
    const rows = await page.$$eval('#wk-th tbody tr', els => els.map(e => [...e.children].map(c => c.textContent).join(' ')));
    assert.deepStrictEqual(rows, ['Upkeep 2.6 2.5 0.0', 'Fremtid 0.0 1.0 0.0'], 'block 0.7 + sessions of 43, 10 and 60 min');
  });
  if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, 'dec5-week.png'), fullPage: true });
  await check('no page errors', async () => { assert.deepStrictEqual(errs, []); });

  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${results.length - failed} of ${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})();
