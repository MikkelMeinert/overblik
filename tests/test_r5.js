// R5 of the roadmap (12 Dec 2026): Plan the week, with bookable theme sessions. Sunday evening on the Week page: five steps on
// one scroll, done or skipped with one tap, resumed on a second device; Book Upkeep or Fremtid in a good window becomes an
// events.json item for the calendar writer (Arbejde, theme), Unbook cancels it and asks the writer to delete it; on Today a
// booked session is a row with Start when its time comes; Friday evening's plan carries the week's line; Monday noon ends it.
// Made-up data. Run: node tests/test_r5.js   (exit code 0 = all checks passed). SHOT_DIR=/path saves screenshots.
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const http = require('http');

const DIR = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const CFG = { owner: 'someone', repo: 'overblik-data', branch: 'main', token: 'github_pat_TEST', tbRepo: 'tankebaenken-data' };
const ALL = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const TEMPLATE = { version: 1, anchor_a_monday: '2026-01-05', planning: { budgets: { upkeep: 2.5, fremtid: 1 }, max_items: 3 }, events: [
  { name: 'Meditation', kind: 'body', source: 'Hjem', days: ALL, start: '06:45', end: '06:55' },
  { name: 'Work', kind: 'work', source: 'office', days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '08:00', end: '16:00' },
  { name: 'Praktisk', kind: 'block', block: 'praktisk', source: 'Arbejde', days: ['sun'], start: '10:00', end: '11:00' },
  { name: 'Læsning', kind: 'quiet', source: 'Læsning', days: ALL, start: '21:00', end: '21:30' } ] };
const ev = (start, end, name, kind, extra) => ({ start, end, name, kind, source: 'Hjem', ...(extra || {}) });
// The week ahead as the morning run of Sunday 11 Jan 2026 wrote it: Sunday to Saturday; the planned week is W03 (12 to 18 Jan)
const AHEAD = { generated: '2026-01-11T04:17:00+01:00', from: '2026-01-11', days: ['11', '12', '13', '14', '15', '16', '17'].map((d, i) => ({
  date: `2026-01-${d}`, week: 'A', heavy: d === '14', why: d === '14' ? 'Squash 15:30, Gym 17:45' : '', info: [],
  conflicts: d === '15' ? ['Hus 18:00 to 19:30 overlaps Dinner out (19:00 to 22:00)'] : [],
  options: d === '16' ? [{ start: '18:30', end: '21:30', name: 'Beach maybe' }] : [],
  windows: d === '13' ? [{ start: '18:30', end: '21:00', minutes: 150 }] : d === '17' || d === '11' ? [{ start: '09:00', end: '21:00', minutes: 720 }] : [],
  events: [ev('06:45', '06:55', 'Meditation', 'body'), ...(i >= 1 && i <= 5 ? [ev('08:00', '16:00', 'Work', 'work')] : []),
    ...(d === '15' ? [ev('19:00', '22:00', 'Dinner out', 'default', { source: 'Transport' })] : []),
    ...(d === '14' ? [ev('15:30', '17:45', 'Squash', 'sport')] : []), ev('21:00', '21:30', 'Læsning', 'quiet')] })) };
const it = (id, text, block, created, extra) => ({ id, text, block, created, updated: '2026-01-01T10:00:00Z', done: null, ...(extra || {}) });
const INBOX = { version: 1, items: [
  it('o1', 'Fix the bike light', 'praktisk', '2025-12-01'), it('o2', 'Sort the receipts', 'praktisk', '2025-12-02'), it('h1', 'Clean the gutter (30m)', 'hus', '2025-12-03'),
  it('f1', 'Plan the summer', 'fremtid', '2025-12-04'), it('w1', 'Picked one', 'praktisk', '2025-12-20', { week: '2026-W03' }) ] };
const EVENTS = { updated: '2026-01-10T10:00:00Z', items: [{ id: 'e1', title: 'Dinner out', calendar: 'Transport', date: '2026-01-15', start: '19:00', end: '22:00', created: '2026-01-10T10:00:00.000Z', updated: '2026-01-10T10:00:00.000Z' }] };
const STATE = { version: 1, appVersion: '1.1.1', stones: [], quarry: [], settings: {}, backup: {}, counters: { stone: 0, quarry: 0, book: 0, reading: 0, journal: 0 }, books: [], readingLog: [] };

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
  const repos = { 'overblik-data': { 'template.json': JSON.stringify(TEMPLATE), 'inbox.json': JSON.stringify(INBOX), 'events.json': JSON.stringify(EVENTS), 'week_ahead.json': JSON.stringify(AHEAD) },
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
  const device = async (time, width) => {
    const ctx = await browser.newContext({ viewport: { width: width || 390, height: 900 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB' });
    await ctx.clock.install({ time: new Date(time) });
    await ctx.route('https://api.github.com/**', handler);
    await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
    await page.goto(APP);
    await page.evaluate(cfg => { localStorage.setItem('overblik.cfg', JSON.stringify(cfg)); localStorage.removeItem('overblik.page'); }, CFG);
    const idle = async () => { await page.waitForTimeout(400); await page.waitForFunction(() => !tbBusy && !syncing && /^synced/.test(document.getElementById('status').textContent), null, { timeout: 5000 }); };
    await page.reload(); await idle();
    return { ctx, page, idle };
  };
  const hub = f => JSON.parse(repos['overblik-data'][f]);
  const { ctx, page, idle } = await device('2026-01-11T18:00:00+01:00');   // Sunday evening, as the review push opens it
  const shot = async (p, name) => { if (process.env.SHOT_DIR) await p.screenshot({ path: path.join(process.env.SHOT_DIR, name), fullPage: true }); };
  const step = s => `.pw-step:has([data-pw="${s}"])`;   // an open step

  await check('Sunday evening: the Week page opens on Plan next week, five steps on one scroll, the sweep inside it', async () => {
    await page.click('#tabs [data-tab="week"]');
    assert.ok(!(await page.$eval('#pw-sec', e => e.hidden)));
    assert.strictEqual(await page.textContent('#pw-h'), 'Plan next week');
    assert.strictEqual(await page.textContent('#pw-count'), '0 of 5');
    assert.deepStrictEqual(await page.$$eval('.pw-sh b', l => l.map(e => e.textContent)), ['The week ahead', 'Sweep the oldest', 'This week', 'Options', 'Prep']);
    assert.ok(await page.$eval('#sw-sec', e => e.hidden) && (await page.$$('#pw-sw [data-sweep]')).length > 0, 'the sweep is step 2');
    const pw = await page.$eval('#pw-sec', e => e.getBoundingClientRect().top), wa = await page.$eval('#wa-sec', e => e.getBoundingClientRect().top);
    assert.ok(pw < wa, 'first on the page');
  });
  await check('step 1: only the days of next week, the heavy day, the evening out, the conflict, and Book in each good window', async () => {
    const days = await page.$$eval('.pw-days > li .wa-h b', l => l.map(e => e.textContent));
    assert.strictEqual(days.length, 6, days.join(','));   // Monday 12 to Saturday 17; Sunday 11 is this week
    assert.ok(days[0] === 'Tomorrow');
    const text = await page.textContent('.pw-days');
    assert.match(text, /heavy day · Squash 15:30, Gym 17:45/); assert.match(text, /out from 19:00 \(Dinner out\)/); assert.match(text, /1 conflict: Hus/);
    assert.deepStrictEqual(await page.$$eval('.pw-days [data-book]', l => l.map(b => b.dataset.book)),
      ['2026-01-13|upkeep|18:30|19:30', '2026-01-13|fremtid|18:30|19:30', '2026-01-17|upkeep|09:00|10:00', '2026-01-17|fremtid|09:00|10:00']);
    assert.match(await page.textContent('#pw .pw-b .meta'), /^Upkeep 2.5 h a week: nothing booked · Fremtid 1 h a week: nothing booked$/);
  });
  await shot(page, 'r5-sunday.png');
  let bookingId;
  await check('Book Upkeep: an events.json item in Arbejde with its theme, at once on the page and in the week ahead; not a captured event', async () => {
    await page.click('.pw-days [data-book="2026-01-13|upkeep|18:30|19:30"]'); await idle();
    const b = hub('events.json').items.find(e => e.theme);
    bookingId = b.id;
    assert.deepStrictEqual({ ...b, id: 'x', created: 'x', updated: 'x' }, { id: 'x', title: 'Upkeep', theme: 'upkeep', calendar: 'Arbejde', date: '2026-01-13', start: '18:30', end: '19:30', created: 'x', updated: 'x' });
    assert.match(await page.textContent('.pw-days .bk-row'), /Upkeep 18:30 to 19:30 · booked: in your calendar within half an hour/);
    assert.deepStrictEqual(await page.$$eval('.pw-days [data-book^="2026-01-13"]', l => l.map(b => b.dataset.book)), ['2026-01-13|upkeep|19:30|20:30', '2026-01-13|fremtid|19:30|20:30'], 'what is left of the window');
    assert.match(await page.textContent('#pw .pw-b .meta'), /Upkeep 2.5 h a week: 1 booked, 1.0 h/);
    assert.match(await page.textContent('#wa'), /Upkeep 18:30 to 19:30/);
    assert.ok((await page.$$('#wa [data-book]')).length > 0, 'the week ahead offers Book too');
    assert.strictEqual(await page.textContent('#ev-list'), '', 'no Sent line under the box');
    await page.click('#tabs [data-tab="todos"]');
    assert.doesNotMatch(await page.textContent('#cu-sec'), /Upkeep/, 'not in Coming up');
    await page.click('#tabs [data-tab="week"]');
  });
  await check('a step is done or skipped with one tap, folds to a line, opens again, and a second tap takes it back', async () => {
    await page.click('[data-pw="ahead"][data-v="done"]'); await idle();
    assert.strictEqual(hub('week_plan.json').weeks['2026-W03'].ahead.st, 'done');
    assert.strictEqual(await page.textContent('#pw-count'), '1 of 5');
    assert.ok(!(await page.$('.pw-days')), 'folded');
    await page.click('[data-pwopen="ahead"]');
    assert.ok(await page.$('.pw-days'), 'open again');
    await page.click('[data-pw="ahead"][data-v="done"]'); await idle();
    assert.ok(hub('week_plan.json').weeks['2026-W03'].ahead.cleared, 'taken back');
    await page.click('[data-pw="ahead"][data-v="done"]'); await idle();
    await page.click('[data-pw="options"][data-v="skipped"]'); await idle();
    assert.strictEqual(hub('week_plan.json').weeks['2026-W03'].options.st, 'skipped');
  });
  await check('left on the phone, resumed on the Mac: the steps come from week_plan.json (1280 px, Week full width)', async () => {
    const mac = await device('2026-01-11T20:00:00+01:00', 1280);
    await mac.page.keyboard.press('5'); await mac.page.waitForTimeout(150);
    assert.ok(await mac.page.isVisible('#pw-sec'));
    assert.strictEqual(await mac.page.textContent('#pw-count'), '2 of 5');
    assert.deepStrictEqual(await mac.page.$$eval('.pw-step', l => l.map(e => e.className)), ['pw-step done', 'pw-step', 'pw-step', 'pw-step skipped', 'pw-step']);
    await shot(mac.page, 'r5-mac.png');
    await mac.page.keyboard.press('Escape'); await mac.page.waitForTimeout(150);
    assert.ok(await mac.page.isVisible('#desk'), 'the desk of R4 is back');
    await mac.ctx.close();
  });
  await check('This week: what is picked with Take off, the most important of the rest with Add, five at most', async () => {
    assert.deepStrictEqual(await page.$$eval(step('week') + ' .pw-list li span:first-child', l => l.map(e => e.childNodes[0].textContent)),
      ['Picked one', 'Fix the bike light', 'Sort the receipts', 'Clean the gutter', 'Plan the summer']);   // importance is triage's; then oldest
    await page.click(step('week') + ' [data-sweep="h1"][data-v="week"]'); await idle();
    assert.strictEqual(hub('inbox.json').items.find(i => i.id === 'h1').week, '2026-W03');
    assert.match(await page.textContent(step('week') + ' .meta'), /^2 of 5 for next week/);
  });
  await check('options: Going makes it a choice, Not going is kept for the week and takes a Going back', async () => {
    await page.click('[data-pwopen="options"]');
    await page.click('[data-opt="2026-01-16|Beach maybe"]'); await idle();
    assert.strictEqual(hub('choices.json').options['2026-01-16|Beach maybe'], 'yes');
    await page.click('[data-pwno="2026-01-16|Beach maybe"]'); await idle();
    assert.strictEqual(hub('choices.json').options['2026-01-16|Beach maybe'], undefined);
    assert.strictEqual(hub('week_plan.json').weeks['2026-W03']['no|2026-01-16|Beach maybe'].st, 'no');
  });
  await check('prep: the events he captured next week with + Prep, which leads into the box', async () => {
    assert.match(await page.textContent(step('prep')), /Dinner out\s+Thu 15 Jan 19:00/);
    await page.click(step('prep') + ' [data-prep="e1"]');
    assert.match(await page.textContent('#prep-bar'), /Prep for Dinner out/);
    await page.click('#prep-done');
  });
  await check('all five answered: one line says the week he agreed, the sweep closed for the week', async () => {
    for (const s of ['sweep', 'week', 'prep']) { await page.click(`[data-pw="${s}"][data-v="done"]`); await idle(); }
    await page.click('[data-pwopen="options"]'); await page.click('[data-pw="options"][data-v="done"]'); await idle();   // skipped before, done now
    assert.strictEqual(await page.textContent('#pw-count'), '5 of 5');
    assert.match(await page.textContent('.pw-sum'), /^Agreed\. 2 to-dos for the week · booked: Upkeep Tue 13 Jan 18:30$/);
    assert.strictEqual(await page.evaluate(() => localStorage.getItem('overblik.swept')), '"2026-W03"');
  });
  await shot(page, 'r5-agreed.png');
  await check('Unbook: the item is cancelled and the writer is asked to delete its own event where it sits, nothing else', async () => {
    await page.click('[data-pwopen="ahead"]');
    await page.click(`[data-unbook="${bookingId}"]`); await idle();
    assert.ok(hub('events.json').items.find(e => e.id === bookingId).cancelled);
    const a = hub('accepts.json').items.find(x => x.id === 'unbook|' + bookingId);
    assert.deepStrictEqual({ ...a, at: 'x' }, { id: 'unbook|' + bookingId, plan_id: 'unbook', drop: true, calendar: 'Arbejde', uid: `overblik-theme-2026-01-13-upkeep-${bookingId}@overblik`,
      title: 'Upkeep', date: '2026-01-13', from: { start: '18:30', end: '19:30' }, to: null, at: 'x' });
    assert.ok(!(await page.$('.pw-days .bk-row')));
    assert.ok((await page.$$('.pw-days [data-book="2026-01-13|upkeep|18:30|19:30"]')).length === 1, 'the window is free again');
  });
  await check('nothing is booked by itself: a skipped step books nothing (his answer 2)', async () => {
    assert.strictEqual(hub('events.json').items.filter(e => e.theme && !e.cancelled).length, 0);
  });

  // ---------- Tuesday: the booked session's time comes
  const UID = 'overblik-theme-2026-01-13-upkeep-b9@overblik';
  repos['overblik-data']['events.json'] = JSON.stringify({ updated: 'x', items: [{ id: 'b9', title: 'Upkeep', theme: 'upkeep', calendar: 'Arbejde', date: '2026-01-13', start: '18:30', end: '19:30', created: '2026-01-11T17:00:00.000Z', updated: '2026-01-11T17:00:00.000Z' },
    { id: 'b8', title: 'Fremtid', theme: 'fremtid', calendar: 'Arbejde', date: '2026-01-13', start: '20:00', end: '20:45', created: '2026-01-13T15:00:00.000Z', updated: '2026-01-13T15:00:00.000Z' }] });
  repos['overblik-data']['today.json'] = JSON.stringify({ date: '2026-01-13', week: 'B', generated: '2026-01-13T04:17:00+01:00', info: [], conflicts: [], options: [], events: [
    ev('06:45', '06:55', 'Meditation', 'body'), ev('08:00', '16:00', 'Work', 'work'),
    ev('18:30', '19:30', 'Upkeep', 'block', { theme: 'upkeep', booked: true, uid: UID, calendar: 'Arbejde', source: 'Arbejde · 60 min · booked', at: { start: '18:30', end: '19:30' } }),
    ev('21:00', '21:30', 'Læsning', 'quiet')] });
  await page.clock.setSystemTime(new Date('2026-01-13T18:10:00+01:00')); await page.reload(); await idle();
  await check('Today: the booked row, Start 20 minutes before with the theme\'s top three; one booked after the morning run is a row at once', async () => {
    await page.click('#tabs [data-tab="today"]');
    const rows = await page.$$eval('#tl > li .name', l => l.map(e => e.textContent));
    assert.ok(rows.includes('Upkeep') && rows.includes('Fremtid'), rows.join(','));
    assert.match(await page.textContent('#tl'), /Start Upkeep\s*Clean the gutter · Picked one · Fix the bike light/, 'what he picked for the week first');
    assert.match(await page.textContent('#tl'), /booked, in your calendar within half an hour/);
    assert.ok(await page.$('#tl [data-unbook="b8"]'), 'the later one can still be unbooked');
  });
  await check('Start: the session screen of 5 Dec takes over, and the row says the session holds it', async () => {
    await page.click('#tl [data-sstart="upkeep"]'); await idle();
    const s = hub('sessions.json').items[0];
    assert.strictEqual(s.theme, 'upkeep'); assert.strictEqual(s.end, null);
    assert.match(await page.textContent('#t-themes'), /Upkeep since 18:10/);
    assert.match(await page.textContent('#tl'), /Running · session from 18:10/);
  });
  await page.clock.setSystemTime(new Date('2026-01-13T19:40:00+01:00')); await page.reload(); await idle();
  await check('a booked row logged by hand carries its theme, so the week counts it', async () => {
    await page.click('#s-stop').catch(() => {}); await idle();
    await page.click('#tl [data-log="2026-01-13/18:30|Upkeep"][data-st="done"]'); await idle();
    const r = hub('log.json').days['2026-01-13']['18:30|Upkeep'];
    assert.strictEqual(r.theme, 'upkeep'); assert.strictEqual(r.status, 'done');
  });
  await check('Friday evening\'s plan: the week\'s line on Tomorrow', async () => {
    repos['overblik-data']['tomorrow.json'] = JSON.stringify({ date: '2026-01-17', week: 'B', generated: '2026-01-16T18:17:00+01:00', plan_id: 'p', info: [], conflicts: [], options: [], proposals: [], changes: [], notes: [], pack: [], away: [],
      events: [ev('07:30', '07:40', 'Meditation', 'body')], week_line: 'This week 1 of 2 done, sessions booked 2, held 1.' });
    await page.clock.setSystemTime(new Date('2026-01-16T18:30:00+01:00')); await page.reload(); await idle();
    await page.click('#tabs [data-tab="tomorrow"]');
    assert.match(await page.textContent('#tm-fyi'), /The week This week 1 of 2 done, sessions booked 2, held 1\./);
  });
  await check('Monday noon ends the flow; the sweep is back to its link on To-dos', async () => {
    await page.clock.setSystemTime(new Date('2026-01-19T12:05:00+01:00')); await page.reload(); await idle();
    await page.click('#tabs [data-tab="week"]');
    assert.ok(await page.$eval('#pw-sec', e => e.hidden));
    await page.clock.setSystemTime(new Date('2026-01-18T12:05:00+01:00')); await page.reload(); await idle();
    await page.click('#tabs [data-tab="week"]');
    assert.strictEqual(await page.textContent('#pw-h'), 'Plan next week', 'the next Sunday plans W04');
    assert.strictEqual(await page.textContent('#pw-count'), '0 of 5');
  });
  await check('no page errors', async () => { assert.deepStrictEqual(errs, []); });
  await ctx.close(); await browser.close(); server.close();
  console.log(results.join('\n'));
  console.log(`\n${results.length - failed} of ${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})();
