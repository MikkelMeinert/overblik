// Reminders he can trust (18 Dec 2026): the bell on a to-do, its guess and his override, what the calendar writer confirmed
// (reminders.json) and what it did not, "Must be done" on Today, repeats, events with an alert, and the extra window for a
// deadline now that the blocks have fixed days. Playwright against a mocked GitHub API, made-up items.
// Run: node tests/test_dec18.js   (SHOT_DIR=/path saves screenshots)
const { chromium } = require('playwright');
const assert = require('assert'), path = require('path');
const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
const CFG = { owner: 'someone', repo: 'overblik-data', branch: 'main', token: 'github_pat_TEST' };
const ALL = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const TEMPLATE = { version: 1, anchor_a_monday: '2026-01-05', events: [
  { name: 'Desk', kind: 'work', source: 'office', days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '09:00', end: '16:00' },
  { name: 'Praktisk', kind: 'block', block: 'praktisk', source: 'Cal', days: ['sun'], start: '10:00', end: '11:00', until: '2026-01-07' },
  { name: 'Praktisk', kind: 'block', block: 'praktisk', source: 'Cal', days: ['thu'], start: '17:00', end: '18:00', from: '2026-01-08' },
  { name: 'Læsning', kind: 'quiet', source: 'Læsning', days: ALL, start: '21:00', end: '21:30' }] };
const it = (id, text, x = {}) => ({ id, text, block: 'praktisk', created: '2026-01-02', updated: '2026-01-02T08:00:00Z', done: null, ...x });
const INBOX = { version: 1, items: [it('a', 'Call the bank'), it('d', 'Answer the board (10m)', { by: '2026-01-07' }),
  it('p', 'Water plants', { repeat: 7, due: '2026-01-06', on: ['tue'], remind: { date: '2026-01-06', time: '09:00', at: '2026-01-05T08:00:00.000Z' } })] };
const AHEAD = { from: '2026-01-06', days: [['2026-01-06', '17:00'], ['2026-01-07', '17:00'], ['2026-01-08', '19:00']].map(([date, remind_at]) => ({ date, remind_at, events: [], windows: [], conflicts: [], info: [], options: [] })) };
const TODAY = { date: '2026-01-06', generated: '2026-01-06T04:17:00+01:00', events: [{ start: '09:00', end: '16:00', name: 'Desk', kind: 'work' }], info: [], next: [], conflicts: [], adjustments: [], options: [], windows: [{ start: '18:00', end: '21:00', minutes: 180 }], gaps: [] };

(async () => {
  const results = []; let failed = 0;
  const check = async (name, fn) => { try { await fn(); results.push('ok    ' + name); } catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n').slice(0, 3).join(' | ')); } };
  const repo = {}; let n = 0; const put = (p, o) => { repo[p] = { sha: 's' + (++n), text: JSON.stringify(o) }; };
  put('template.json', TEMPLATE); put('inbox.json', INBOX); put('week_ahead.json', AHEAD); put('today.json', TODAY);
  put('reminders.json', { items: { p: { for: { date: '2026-01-06', time: '09:00', at: '2026-01-05T08:00:00.000Z' }, date: '2026-01-06', time: '09:00' } } });
  const handler = async route => {
    const req = route.request(), p = decodeURIComponent(new URL(req.url()).pathname.split('/contents/')[1] || '');
    if (req.method() === 'GET') return repo[p] ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: repo[p].sha, content: Buffer.from(repo[p].text).toString('base64') }) }) : route.fulfill({ status: 404, body: '{}' });
    const b = JSON.parse(req.postData()); if (repo[p] && b.sha !== repo[p].sha) return route.fulfill({ status: 409, body: '{}' });
    repo[p] = { sha: 's' + (++n), text: Buffer.from(b.content, 'base64').toString('utf8') };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: { sha: repo[p].sha } }) });
  };
  const errs = [], shots = process.env.SHOT_DIR, browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB' });
  await ctx.clock.install({ time: new Date('2026-01-06T12:00:00+01:00') });   // a Tuesday, noon
  await ctx.route('https://api.github.com/**', handler);
  await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(c => localStorage.setItem('overblik.cfg', JSON.stringify(c)), CFG);
  await page.goto(APP); const synced = () => page.waitForFunction(() => !syncing && !syncAgain && !meta.dirty, null, { timeout: 8000 }); await page.waitForTimeout(400); await synced();
  const hub = p => JSON.parse(repo[p].text), item = t => hub('inbox.json').items.find(i => i.text.startsWith(t));
  const type = async t => { await page.fill('#cap', ''); await page.fill('#cap', t); };
  const bell = () => page.getAttribute('#cap-bell', 'aria-pressed').then(v => v === 'true');
  const form = () => page.evaluate(() => [document.getElementById('rm-date').value, document.getElementById('rm-time').value]);
  const add = async () => { await page.click('#cap-go'); await page.waitForTimeout(150); await synced(); };
  const shot = async name => { if (shots) await page.screenshot({ path: path.join(shots, name + '.png') }); };

  await check('the bell turns itself on for words that ask and for a thing to do at a clock time', async () => {
    for (const t of ['Husk at købe mælk', 'Remind me to pay rent', 'Pay the rent!', 'Ring til farmor i morgen kl 19', 'Vigtigt: send kontrakten', 'glem ikke pas']) { await type(t); assert.ok(await bell(), t); assert.ok(await page.isVisible('#rm-form'), t); }
    for (const t of ['Køb gavepapir', 'Tag stilling til Agnes inden på fredag', 'i morgen 10-21 forældre', 'fredag kl 14 tandlæge', 'I think the most important thing about being together with other people is that nobody keeps count of anything at all', 'The app should remind me!', 'huskeliste til ferien'])
      { await type(t); assert.ok(!(await bell()), t); }
  });
  await check('day and time come from the words, else the usual time of that day, after sport', async () => {
    await type('Ring til farmor i morgen kl 19'); assert.deepStrictEqual(await form(), ['2026-01-07', '19:00']);
    await type('Husk at aflevere nøglen torsdag'); assert.deepStrictEqual(await form(), ['2026-01-08', '19:00']); assert.match(await page.textContent('#ev-prev'), /after sport/);
    await type('Husk mælk'); assert.deepStrictEqual(await form(), ['2026-01-06', '17:00']);
    await type('Remind me to move the bike tomorrow morning'); assert.deepStrictEqual(await form(), ['2026-01-07', '07:30']);
    await type('Husk inden på fredag at svare'); assert.deepStrictEqual(await form(), ['2026-01-09', '17:00']);
  });
  await check('he overrules the guess both ways, also from a note', async () => {
    await type('Husk mælk'); await page.click('#cap-bell'); assert.ok(!(await bell())); await page.locator('#cap').press('End'); await page.locator('#cap').pressSequentially(' og brød'); assert.ok(!(await bell()), 'it stays off');
    await type('Skattens svar på sagen'); assert.strictEqual(await page.getAttribute('#cap-kind', 'data-k'), 'note');
    await page.click('#cap-bell'); assert.ok(await bell()); assert.strictEqual(await page.getAttribute('#cap-kind', 'data-k'), 'praktisk'); assert.ok(await page.isVisible('#rm-form')); await shot('bell');
    await page.fill('#rm-date', '2026-01-09'); await page.fill('#rm-time', '08:15'); await add();
    const s = item('Skattens'); assert.strictEqual(s.block, 'praktisk'); assert.deepStrictEqual([s.remind.date, s.remind.time], ['2026-01-09', '08:15']); assert.ok(s.remind.at); assert.ok(!(await bell()), 'off again');
  });
  await check('"tomorrow" goes into the field, not into the text that shows tomorrow', async () => {
    await type('Move e bike tomorrow morning kl 8'); assert.ok(await bell()); await add(); const m = item('Move'); assert.strictEqual(m.text, 'Move e bike'); assert.deepStrictEqual([m.remind.date, m.remind.time], ['2026-01-07', '08:00']);
    await type('Husk at svare på mail'); await add(); assert.strictEqual(item('Husk at').text, 'Husk at svare på mail'); assert.strictEqual(item('Husk at').remind.time, null, 'no time: the day decides');
  });
  await check('a time that has passed is refused with the text kept', async () => {
    await type('Husk pillen'); await page.fill('#rm-date', '2026-01-06'); await page.fill('#rm-time', '09:00'); await page.click('#cap-go'); assert.match(await page.textContent('#ev-prev'), /has passed/); assert.strictEqual(await page.inputValue('#cap'), 'Husk pillen'); await page.fill('#cap', '');
  });
  await check('"Set" only once the calendar has it; not confirmed is said loudly', async () => {
    const txt = () => page.textContent('#t-rem'); assert.match(await txt(), /in your calendar by 12:35/);
    await page.clock.setFixedTime(new Date('2026-01-06T13:30:00+01:00')); await page.evaluate(() => render()); assert.match(await txt(), /NOT confirmed/);
    const s = item('Husk at'); const r = hub('reminders.json'); r.items[s.id] = { for: { date: s.remind.date, time: null, at: s.remind.at }, date: '2026-01-06', time: '17:00' }; put('reminders.json', r);
    await page.evaluate(() => sync('t')); await page.waitForTimeout(200); await synced(); assert.match(await page.textContent(`#t-rem li:has([data-id="${s.id}"])`), /Set · today 17:00/); await page.evaluate(() => document.activeElement.blur()); await shot('today');
  });
  await check('one that went off stays first on Today until ticked; a repeat takes its reminder along, and back with an undo', async () => {
    const row = '#t-rem li:has([data-id="p"])'; await page.clock.setFixedTime(new Date('2026-01-06T13:30:10+01:00')); assert.match(await page.textContent(row), /Went off today 09:00 · again tomorrow/);
    await page.click(row + ' .box'); await page.waitForTimeout(150); await synced(); let p = hub('inbox.json').items.find(i => i.id === 'p'); assert.deepStrictEqual([p.due, p.remind.date, p.remind.time], ['2026-01-13', '2026-01-13', '09:00']);
    await page.clock.setFixedTime(new Date('2026-01-06T13:30:30+01:00')); await page.evaluate(() => { showPage('todos'); backlogOpen = true; render(); }); await page.click('#backlog [data-id="p"], #groups [data-id="p"]'); await page.waitForTimeout(150); await synced(); p = hub('inbox.json').items.find(i => i.id === 'p'); assert.strictEqual(p.remind.date, '2026-01-06'); assert.ok(!p.prevRemind);
  });
  await check('a to-do with a date is offered a reminder in one tap; No is kept', async () => {
    const b = page.locator('[data-rmset="d"]').first(); assert.match(await b.textContent(), /Remind me tomorrow 17:00/); await shot('todos'); await b.click(); await page.waitForTimeout(150); await synced();
    const d = hub('inbox.json').items.find(i => i.id === 'd'); assert.deepStrictEqual([d.remind.date, d.remind.time], ['2026-01-07', null]); assert.strictEqual(await page.locator('[data-rmset="d"]').count(), 0);
  });
  await check('the edit form sets, changes and clears it; Tomorrow puts it off', async () => {
    await page.evaluate(() => { editing = 'a'; editWhere = 'list'; render(); }); await page.fill('#e-rd', '2026-01-06'); await page.fill('#e-rt', '20:00'); await page.click('#e-save'); await page.waitForTimeout(150); await synced();
    assert.deepStrictEqual([item('Call').remind.date, item('Call').remind.time], ['2026-01-06', '20:00']);
    await page.click('#tabs [data-tab="today"]'); const was = item('Call').remind.at; await page.clock.setFixedTime(new Date('2026-01-06T13:31:00+01:00')); await page.click('[data-rmto="a"]'); await page.waitForTimeout(150); await synced(); assert.strictEqual(item('Call').remind.date, '2026-01-07'); assert.notStrictEqual(item('Call').remind.at, was);
    await page.clock.setFixedTime(new Date('2026-01-06T13:32:00+01:00')); await page.evaluate(() => { showPage('todos'); editing = 'a'; render(); }); await page.fill('#e-rd', ''); await page.click('#e-save'); await page.waitForTimeout(150); await synced(); assert.ok(!item('Call').remind && item('Call').noremind);
  });
  await check('an event with the bell gets an alert at its start', async () => {
    await type('fredag kl 14 tandlæge'); await page.click('#cap-bell'); assert.strictEqual(await page.getAttribute('#cap-kind', 'data-k'), 'event'); assert.match(await page.textContent('#ev-prev'), /alert at the start/); await add();
    assert.strictEqual(hub('events.json').items[0].alert, true); await type('lørdag kl 14 frokost'); await add(); assert.ok(!('alert' in hub('events.json').items[1]));
  });
  await check('fixed days: extra time only for a date that comes before the block; a rule starts and ends on its date', async () => {
    await page.click('#tabs [data-tab="today"]'); assert.match(await page.textContent('#tl'), /Good window: Upkeepbefore its date: Answer the board/);
    await page.evaluate(() => { const d = items.find(i => i.id === 'd'); d.by = '2026-01-09'; render(); }); assert.doesNotMatch(await page.textContent('#tl'), /Good window/, 'Thursday comes first');
    assert.deepStrictEqual(await page.evaluate(() => ['2026-01-04', '2026-01-11', '2026-01-08', '2026-01-01'].map(d => rulesFor(new Date(d + 'T12:00')).some(r => r.name === 'Praktisk'))), [true, false, true, false]);
  });
  await check('nothing runs off a 390 px screen, and no script error', async () => {
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); assert.deepStrictEqual(errs, []);
  });
  await browser.close(); results.forEach(r => console.log(r)); console.log(failed ? `\n${failed} failed` : `\nall ${results.length} passed`); process.exit(failed ? 1 : 0);
})();
