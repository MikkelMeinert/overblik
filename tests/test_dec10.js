// The wishes of 1 to 8 Dec 2026 built on 10 Dec: events captured reliably (his words read, Day/From/To fields, what is
// missing said, a sent event that does not linger), prep to-dos for an event and the Coming up list, illness from the
// training app, what happened added after the fact, a log that follows a moved row, Ill as a reason, app feedback guessed
// as an App idea and an idea moved to App ideas.
// Made-up data. Run: node tests/test_dec10.js        (exit code 0 = all checks passed). SHOT_DIR=/path saves screenshots.
const { chromium } = require('playwright');
const assert = require('assert');
const pick = require('./_pick');   // R2: the chips sit behind the label
const path = require('path');
const fs = require('fs');
const http = require('http');

const DIR = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const CFG = { owner: 'someone', repo: 'overblik-data', branch: 'main', token: 'github_pat_TEST', tbRepo: 'tankebaenken-data' };
const TEMPLATE = { version: 1, anchor_a_monday: '2026-01-05', events: [
  { name: 'Meditation', kind: 'quiet', source: 'Hjem', days: ['tue'], start: '05:50', end: '06:00' } ] };
// Tuesday 6 Jan 2026, 12:00. The morning card has Meditation at 06:00 (the template says 05:50), a workout, work, reading.
const TODAY = { date: '2026-01-06', week: 'A', generated: '2026-01-06T04:17:00+01:00', info: [], conflicts: [], options: [],
  events: [
    { start: '06:00', end: '06:10', name: 'Meditation', kind: 'quiet', source: 'Hjem' },
    { start: '07:00', end: '07:45', name: 'Træning Upper', kind: 'body', source: 'Transport' },
    { start: '08:00', end: '16:00', name: 'Work', kind: 'work', source: 'office' },
    { start: '21:00', end: '21:30', name: 'Læsning', kind: 'quiet', source: 'Læsning' } ] };
// logged at 05:52 from the template's 05:50, before the morning card had loaded
const LOG = { version: 1, days: { '2026-01-06': { '05:50|Meditation': { name: 'Meditation', start: '05:50', end: '06:00', kind: 'quiet', status: 'done', at: '2026-01-06T04:52:00.000Z' } } } };
const INBOX = { version: 1, items: [ { id: 'x1', text: 'Ring til tandlægen', block: 'praktisk', created: '2026-01-05', updated: '2026-01-05T10:00:00Z', done: null } ] };
const TB = { version: 1, appVersion: '1.1.1', stones: [], books: [], readingLog: [], settings: {}, backup: {},
  counters: { stone: 0, quarry: 2, book: 0, reading: 0, journal: 0 },
  quarry: [
    { id: 'q-0001', createdAt: '2026-01-02T17:01:00.000Z', updatedAt: '2026-01-02T17:01:00.000Z', text: 'I tried to add an event for Friday, but the text stayed in the add field after I clicked Add.', source: 'Captured in Overblik', parentStoneId: null, status: 'open', benchedAsStoneId: null },
    { id: 'q-0002', createdAt: '2026-01-03T10:00:00.000Z', updatedAt: '2026-01-03T10:00:00.000Z', text: 'Habits stick when they ask for nothing new.', source: '', parentStoneId: null, status: 'open', benchedAsStoneId: null } ] };
// the training app: ill today (its off-period log), nothing trained
const TRAIN = { sessions: {}, logs: {}, acts: [], off: [ { from: '2026-01-05', to: '2026-01-06', kind: 'ill', ts: 1767600000000 } ] };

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
  const repos = { 'overblik-data': { 'template.json': JSON.stringify(TEMPLATE), 'today.json': JSON.stringify(TODAY), 'log.json': JSON.stringify(LOG), 'inbox.json': JSON.stringify(INBOX) },
    'tankebaenken-data': { 'state.json': JSON.stringify(TB) }, 'training-data': { 'state.json': JSON.stringify(TRAIN) } };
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
  await page.reload(); await idle(); await page.evaluate(() => sync('test')); await idle();
  const hub = f => JSON.parse(repos['overblik-data'][f]);
  const dayLog = d => hub('log.json').days[d] || {};
  const shot = async name => { if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, name), fullPage: true }); };
  const pressed = () => page.$eval('.chip[aria-pressed="true"]', e => e.dataset.block);

  // ---------- the log follows a moved row (8 Dec: Meditation logged twice)
  await check('a row logged under the template time keeps its log when the card moves it; no second row to log', async () => {
    const d = dayLog('2026-01-06');
    assert.strictEqual(d['06:00|Meditation'].status, 'done', 'the entry now sits under the card time');
    assert.ok(d['05:50|Meditation'].cleared, 'the old key is cleared, so the review counts one');
    assert.strictEqual(await page.$$eval('#tl li .name', els => els.filter(e => e.textContent === 'Meditation').length), 1);
    assert.strictEqual(await page.getAttribute('#tl li:has(.name:text-is("Meditation")) [data-st="done"]', 'aria-pressed'), 'true');
  });

  // ---------- ill in the training app
  await check('ill in the training app: the workout is skipped with Ill, and Today offers to skip the rest', async () => {
    const w = dayLog('2026-01-06')['07:00|Træning Upper'];
    assert.deepStrictEqual([w.status, w.why, w.from], ['skipped', 'ill', 'off']);
    assert.match(await page.textContent('#t-off'), /^Ill today, from the training app \(since Mon 5 Jan\)\. Workouts are skipped\./);
    assert.strictEqual(await page.textContent('#off-skip'), 'Skip the rest of today (2)');
    assert.deepStrictEqual(await page.$$eval('#tl li:has(.name:text-is("Træning Upper")) [data-why]', bs => bs.map(b => b.textContent)), ['Sick'], 'only the reason given shows');
  });
  await shot('dec10-ill.png');
  await check('one tap skips what is not logged, with Ill; Undo puts it back', async () => {
    await page.click('#off-skip'); await idle();
    let d = dayLog('2026-01-06');
    assert.deepStrictEqual([d['08:00|Work'].status, d['08:00|Work'].why, d['21:00|Læsning'].status, d['21:00|Læsning'].why], ['skipped', 'ill', 'skipped', 'ill']);
    assert.strictEqual(d['06:00|Meditation'].status, 'done', 'a row he logged is left alone');
    assert.match(await page.textContent('#t-off'), /^Skipped 2 rows not logged: ill/);
    await page.click('#off-undo'); await idle();
    d = dayLog('2026-01-06');
    assert.strictEqual(d['08:00|Work'].status, null); assert.strictEqual(d['21:00|Læsning'].status, null);
    assert.match(await page.textContent('#t-off'), /Skip the rest of today \(2\)/);
  });
  await check('Ill is a reason on any skipped row', async () => {
    await page.click('#tl li:has(.name:text-is("Work")) [data-st="skipped"]'); await idle();
    assert.deepStrictEqual(await page.$$eval('#tl li:has(.name:text-is("Work")) [data-why]', bs => bs.map(b => b.textContent)), ['Forgot', 'Tired', 'Sick', 'Other plans']);
    await page.click('#tl li:has(.name:text-is("Work")) [data-w="ill"]'); await idle();
    assert.strictEqual(dayLog('2026-01-06')['08:00|Work'].why, 'ill');
    await page.click('#tl li:has(.name:text-is("Work")) [data-st="skipped"]'); await idle();   // and back
  });

  // ---------- what happened, after the fact
  await check('what happened is added after the fact, today or yesterday, and can be removed', async () => {
    await page.click('#what-open');
    await page.fill('#w-what', 'Visit'); await page.fill('#w-from', '10:00'); await page.fill('#w-to', '11:45'); await page.selectOption('#w-group', 'People');
    await page.click('#what-f button[type="submit"]'); await idle();
    const r = dayLog('2026-01-06')['10:00|Visit'];
    assert.deepStrictEqual([r.start, r.end, r.group, r.status, r.added, r.kind], ['10:00', '11:45', 'People', 'done', true, 'added']);
    assert.match(await page.textContent('#tl li.added'), /Visit.*added afterwards · People/s);
    assert.strictEqual(await page.inputValue('#w-from'), '11:45', 'the next one starts where this one ended');
    await page.fill('#w-what', 'Errand'); await page.fill('#w-to', '15:30'); await page.selectOption('#w-day', '-1');
    await page.click('#what-f button[type="submit"]'); await idle();
    assert.strictEqual(dayLog('2026-01-05')['11:45|Errand'].group, 'People', 'yesterday');
    assert.ok(!(await page.$('#tl li.added:has(.name:text-is("Errand"))')), 'yesterday is not on Today');
    await page.fill('#w-what', ''); await page.click('#what-f button[type="submit"]');
    assert.match(await page.textContent('#what-f .msg'), /^Say what it was\./);
    await page.click('#tl li.added [data-whatrm]'); await idle();
    assert.ok(dayLog('2026-01-06')['10:00|Visit'].cleared);
    assert.ok(!(await page.$('#tl li.added')));
    await page.click('#what-cancel');
  });

  // ---------- events: his words, the fields, what is missing
  await check('an event written like his of 8 Dec is read: day, a start with "klokken" and a comma, the place at the end of the title', async () => {
    const p = await page.evaluate(() => [
      parseEvent('14. Marts fra klokken 15, på Nørrebro, fødselsdag.'), parseEvent('fra 14. marts kl 15 fødselsdag'),
      parseEvent('den 14. mar kl. 15.30 fødselsdag'), parseEvent('5 dec 10-12 julefrokost'), parseEvent('i aften kl 19 middag'),
      parseEvent('Køb gave til 14. marts'), parseEvent('fredag fra 14 tandlæge') ].map(e => e && [e.date, e.start, e.end, e.title]));
    assert.deepStrictEqual(p, [['2026-03-14', '15:00', '16:00', 'Fødselsdag · Nørrebro'], ['2026-03-14', '15:00', '16:00', 'Fødselsdag'],
      ['2026-03-14', '15:30', '16:30', 'Fødselsdag'], ['2026-12-05', '10:00', '12:00', 'Julefrokost'], ['2026-01-06', '19:00', '20:00', 'Middag'],
      null, ['2026-01-09', '14:00', '15:00', 'Tandlæge']]);
  });
  await check('the Event chip shows Day, From and To filled from his words; a field he changes keeps his value', async () => {
    await page.fill('#cap', ''); await page.type('#cap', '14. Marts fra klokken 15, på Nørrebro, fødselsdag.');
    assert.strictEqual(await pressed(), 'event');
    assert.ok(!(await page.$eval('#ev-form', e => e.hidden)));
    assert.deepStrictEqual(await page.$$eval('#ev-form input', els => els.map(e => e.value)), ['2026-03-14', '15:00', '16:00', '']);   // the last is Last day (26 Dec)
    assert.strictEqual(await page.textContent('#ev-prev'), 'Sat 14 Mar · 15:00 to 16:00 · Fødselsdag · Nørrebro');
    await page.fill('#ev-end', '18:00');
    await page.type('#cap', ' ');   // typing on does not undo his end time
    assert.strictEqual(await page.inputValue('#ev-end'), '18:00');
    assert.strictEqual(await page.textContent('#ev-prev'), 'Sat 14 Mar · 15:00 to 18:00 · Fødselsdag · Nørrebro');
  });
  await shot('dec10-event-form.png');
  await check('Add sends it, clears the box, and says it is on its way, with Prep and Cancel', async () => {
    await page.press('#cap', 'Enter'); await idle();
    const ev = hub('events.json').items;
    assert.deepStrictEqual(ev.map(e => [e.title, e.calendar, e.date, e.start, e.end]), [['Fødselsdag · Nørrebro', 'Transport', '2026-03-14', '15:00', '18:00']]);
    assert.strictEqual(await page.inputValue('#cap'), '');
    assert.ok(await page.$eval('#ev-form', e => e.hidden), 'the fields go with the chip');
    assert.match(await page.textContent('#ev-list'), /^Sent: Sat 14 Mar 15:00 to 18:00 Fødselsdag · Nørrebro · Transport, in your calendar by 12:35/);
    assert.ok(await page.$('#ev-list [data-prep]') && await page.$('#ev-list [data-evcancel]'));
  });
  await check('a missing time is said in amber, Add puts the cursor there and keeps the text', async () => {
    await pick(page, 'event'); await page.fill('#cap', 'lørdag julefrokost'); await page.dispatchEvent('#cap', 'input');
    assert.match(await page.textContent('#ev-prev'), /^Add a time/);
    assert.ok(await page.$eval('#ev-prev', e => e.classList.contains('miss')) && await page.$eval('#ev-start', e => e.classList.contains('miss')));
    await page.press('#cap', 'Enter'); await page.waitForTimeout(200);
    assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'ev-start');
    assert.strictEqual(await page.inputValue('#cap'), 'lørdag julefrokost');
    assert.strictEqual(hub('events.json').items.length, 1);
    await page.fill('#ev-start', '18:00');
    assert.strictEqual(await page.textContent('#ev-prev'), 'Sat 10 Jan · 18:00 to 19:00 · Julefrokost');
    await page.click('#cap-go'); await idle();
    assert.deepStrictEqual(hub('events.json').items.map(e => e.title), ['Fødselsdag · Nørrebro', 'Julefrokost']);
  });
  await check('a sent event leaves the box once the calendar writer has run (5 minutes at most)', async () => {
    await page.clock.fastForward('06:00'); await page.evaluate(() => render());
    assert.strictEqual((await page.textContent('#ev-list')).trim(), '');
  });

  // ---------- prep to-dos and Coming up
  await check('Coming up lists his events; + Prep files the next to-dos for that event, due the day before', async () => {
    await page.click('#tabs [data-tab="todos"]');
    assert.deepStrictEqual(await page.$$eval('#cu .cu-h b', els => els.map(e => e.textContent)), ['Julefrokost', 'Fødselsdag · Nørrebro']);
    await page.click('#cu li:has(b:text-is("Fødselsdag · Nørrebro")) [data-prep]');
    assert.match(await page.textContent('#prep-bar'), /^Prep for Fødselsdag · Nørrebro · Sat 14 Mar: what you add now is due Fri 13 Mar/);
    await page.fill('#cap', 'Køb kage'); await page.press('#cap', 'Enter'); await idle();
    await page.fill('#cap', 'Bestil blomster til fredag'); await page.press('#cap', 'Enter'); await idle();
    const it = hub('inbox.json').items.filter(i => i.prep);
    assert.deepStrictEqual(it.map(i => [i.text, i.by, i.prep.title, i.prep.date]), [['Køb kage', '2026-03-13', 'Fødselsdag · Nørrebro', '2026-03-14'],
      ['Bestil blomster til fredag', '2026-01-09', 'Fødselsdag · Nørrebro', '2026-03-14']], 'a date in his words wins');
    assert.deepStrictEqual(await page.$$eval('#cu li:has(b:text-is("Fødselsdag · Nørrebro")) .items .txt', els => els.map(e => e.textContent)), ['Køb kage', 'Bestil blomster til fredag']);
    assert.match(await page.textContent('#groups'), /for Fødselsdag · Nørrebro/);
    await page.click('#prep-done');
    assert.ok(await page.$eval('#prep-bar', e => e.hidden));
    await page.fill('#cap', 'Ring til banken'); await page.press('#cap', 'Enter'); await idle();
    assert.ok(!hub('inbox.json').items.find(i => i.text === 'Ring til banken').prep, 'after Done, a to-do is a plain to-do');
  });
  await shot('dec10-coming-up.png');

  // ---------- app feedback
  await check('app feedback is guessed as an App idea; to-dos and thoughts are not', async () => {
    const g = await page.evaluate(() => [
      'I tried to add an event for Friday, but the text stayed in the add field.',
      'I would like to be able to change the plan for the day afterwards so I log what really happened.',
      'The “not in the calendar” has no deselect option. I can’t remove it.',
      'The app keeps saying the last event I logged',
      'Køb gavepapir', 'Put up a shelf before Friday', 'Every workday I want to bring a lunch box', 'Habits stick when they ask for nothing new',
      'Plan the day trip with my brother' ].map(guessBlock));
    assert.deepStrictEqual(g, ['app', 'app', 'app', 'app', 'praktisk', 'hus', 'praktisk', 'praktisk', 'praktisk']);
    assert.strictEqual(await page.textContent('.capture .chip.app'), 'App idea');
  });
  await check('an idea that is app feedback moves to App ideas in one tap; a real idea has no such button', async () => {
    await page.click('#tabs [data-tab="tb"]'); await page.click('.tb-tabs [data-tb="ideas"]');
    assert.strictEqual((await page.$$('#tb-i-list [data-tbtoapp]')).length, 1);
    await page.click('#tb-i-list [data-tbtoapp]'); await idle();
    const app = hub('inbox.json').items.filter(i => i.block === 'app');
    assert.deepStrictEqual(app.map(i => [i.text.slice(0, 22), i.created, i.from_idea]), [['I tried to add an even', '2026-01-02', 'q-0001']]);
    const q = JSON.parse(repos['tankebaenken-data']['state.json']).quarry.find(x => x.id === 'q-0001');
    assert.strictEqual(q.status, 'moved');
    assert.ok(!(await page.textContent('#tb-i-list')).includes('I tried to add'), 'it leaves the ideas list');
    assert.ok((await page.textContent('#tb-i-list')).includes('Habits stick'));
  });

  await check('no page errors', async () => { assert.deepStrictEqual(errs, []); });
  await browser.close(); server.close();
  console.log(results.join('\n'));
  console.log(`\n${results.length - failed} of ${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})();
