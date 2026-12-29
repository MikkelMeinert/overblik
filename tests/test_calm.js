// The calm view and the packing lists (26 Dec 2026), at 390 px and on the desk, on the made-up data of _r4_data.js.
// Run: node tests/test_calm.js   (without _full.js: the calm view is the default)
const { chromium } = require('playwright'), assert = require('assert'), path = require('path');
const { mockRepos, CFG } = require('./_r4_data');
const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
let ok = 0, bad = 0;
const check = async (name, fn) => { try { await fn(); ok++; console.log('ok    ' + name); } catch (e) { bad++; console.log('FAIL  ' + name + '\n      ' + String(e.message).split('\n').slice(0, 8).join(' ')); } };
async function open(browser, time, change, width){
  const m = mockRepos(), hub = m.repos['overblik-data'], errs = [];
  const t = JSON.parse(hub['template.json']); t.habits = ['Meditation', 'Læsning']; t.planning = { max_items: 2 };
  t.events.push({ name: 'Praktisk', kind: 'block', block: 'praktisk', source: 'x', days: ['thu'], start: '17:00', end: '18:00' }, { name: 'Hus', kind: 'block', block: 'hus', source: 'x', days: ['sun'], start: '11:00', end: '12:00' });
  t.trip_base = { core: { Clothes: [['Underwear', 'n+1'], ['T-shirts', 'n'], ['Jacket', '1']], Bag: [['Keys']] }, modules: { Padel: [['Racket']], Winter: [['Gloves']] } };
  hub['template.json'] = JSON.stringify(t); if (change) change(hub);
  const ctx = await browser.newContext({ viewport: { width: width || 390, height: 844 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB' });
  await ctx.clock.install({ time: new Date(time) });
  await ctx.route('https://api.github.com/**', m.handler); await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(APP); await page.evaluate(c => localStorage.setItem('overblik.cfg', JSON.stringify(c)), CFG); await page.reload();
  const idle = async () => { await page.waitForTimeout(250); await page.waitForFunction(() => !tbBusy && !syncing && /synced/.test(document.getElementById('status').textContent), null, { timeout: 8000 }); await page.waitForTimeout(100); };
  await idle(); return { ctx, page, errs, hub, idle, json: f => JSON.parse(hub[f]) };
}
const go = (p, t) => p.evaluate(t => showPage(t), t), text = (p, s) => p.$eval(s, e => e.innerText);
(async () => {
  const browser = await chromium.launch();
  let o = await open(browser, '2026-01-06T21:10:00+01:00'), { page } = o;   // a Tuesday evening
  await check('five tabs, all within 390 px; Tomorrow is a switch on Today; nothing runs off the side on any page', async () => {
    const tabs = await page.$$eval('#tabs button', l => l.filter(b => b.getClientRects().length).map(b => b.innerText.trim()));
    assert.deepStrictEqual(tabs, ['Today', 'To-dos', 'Journal', 'Week']);
    for (const p of ['today', 'todos', 'tb', 'week']) { await go(page, p); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390), p); }
  });
  await check('only habits ask; work and other rows are a time and a name until tapped', async () => {
    await go(page, 'today');
    const rows = await page.$$eval('#tl > li', l => l.map(x => [x.querySelector('.name').textContent.trim(), [...x.querySelectorAll('[data-log]')].map(b => b.textContent).join('/')]));
    assert.deepStrictEqual(rows, [['Meditation', 'Did it/Not today'], ['Work', ''], ['Call home', ''], ['Læsning', 'Not today']]);
    await page.click('#tl [data-calm$="|Work"]'); assert.match(await text(page, '#tl > li:nth-child(2)'), /Done[\s\S]*Skipped/); await page.click('#tl [data-calm$="|Work"]');
    await page.click('#tl [data-log$="|Meditation"][data-st="skipped"]'); await o.idle();
    assert.strictEqual(o.json('log.json').days['2026-01-06']['07:00|Meditation'].status, 'skipped');
  });
  await check('one line about the day goes to log.json and can be taken back', async () => {
    await page.fill('#cl-in', 'Made-up line about the day'); await page.press('#cl-in', 'Enter'); await o.idle();
    const e = Object.entries(o.json('log.json').days['2026-01-06']).find(([k]) => k.startsWith('_n|')); assert.strictEqual(e[1].text, 'Made-up line about the day');
    await page.click('[data-clrm]'); await o.idle(); assert.ok(o.json('log.json').days['2026-01-06'][e[0]].cleared);
  });
  await check('every open to-do has the date of its block, two a block here, nothing in a backlog', async () => {
    await go(page, 'todos'); assert.match(await text(page, '.share'), /2 hours a week, about 2%/);
    await page.click('#lt-t').catch(() => {});
    const g = await page.$$eval('#tq .group', l => l.map(s => [s.querySelector('.name').textContent, s.querySelectorAll('.item').length]));
    assert.deepStrictEqual(g.slice(0, 3), [['Thu 17:00', 2], ['Sun 11:00', 2], ['Thu 15 Jan 17:00', 1]]);
    assert.ok(!(await page.isVisible('#backlog')) && !(await page.isVisible('#groups')) && !(await page.isVisible('#tab-td-n')));
  });
  await check('a new to-do says at once when it will be done', async () => {
    await page.fill('#cap', 'Ring til tandlægen'); await page.dispatchEvent('#cap', 'input'); await page.press('#cap', 'Enter'); await o.idle();
    assert.match(await text(page, '#cap-said'), /^Placed: Thu 15 Jan 17:00, Praktisk/);
  });
  await check('an event over several days is read from his words and sent with its last day', async () => {
    const p = await page.evaluate(() => ['Skovtur med klubben fra 3. maj til 9 maj 2028', 'skovtur 3-9 maj 2028', 'Sommerhus 28. december til 2. januar', 'Fjeldtur 5/2 til 12/2', '14 marts kl 15 til 18 fødselsdag', '5 dec 10-12 julefrokost', 'køb 2-3 roser', 'fredag 18.30-20 beach']
      .map(t => { const e = parseEvent(t); return e && [e.date, e.until || null, e.title]; }));
    assert.deepStrictEqual(p, [['2028-05-03', '2028-05-09', 'Skovtur med klubben'], ['2028-05-03', '2028-05-09', 'Skovtur'], ['2026-12-28', '2027-01-02', 'Sommerhus'], ['2026-02-05', '2026-02-12', 'Fjeldtur'],
      ['2026-03-14', null, 'Fødselsdag'], ['2026-12-05', null, 'Julefrokost'], ...p.slice(6)]);
    assert.ok(!p[6] || !p[6][1]); assert.strictEqual(p[7][1], null);
    await page.fill('#cap', 'Skovtur 3-9 maj 2028'); await page.dispatchEvent('#cap', 'input'); assert.match(await text(page, '#ev-prev'), /to Tue 9 May, all day · Skovtur/);
    await page.press('#cap', 'Enter'); await o.idle(); const e = o.json('events.json').items.find(x => x.title === 'Skovtur');
    assert.deepStrictEqual([e.date, e.until, e.start, e.end], ['2028-05-03', '2028-05-09', '00:00', '23:59']);
  });
  await check('Journal holds what he wrote, whole, over months; the day record of blocks is not on it', async () => {
    await go(page, 'tb'); assert.ok(!(await page.isVisible('#days-sec'))); assert.ok(await page.isVisible('#tb-read'), 'reading first');
    await page.click('.tb-tabs [data-tb="journal"]'); const t = await text(page, '#tb-j-list');
    assert.match(t, /A quiet Sunday with long walks by the lakes[\s\S]*The first snow, and the bakery was closed/); assert.ok(!/Work|Skift pærer/.test(t));
  });
  await check('Week shows the habits by name; the charts and people wait behind one link', async () => {
    await go(page, 'week'); assert.match(await text(page, '#hb'), /Meditation\s+2 of 3/); assert.ok(!(await page.isVisible('#pp-sec')));
    await page.click('#more-t'); assert.ok(await page.isVisible('#pp-sec')); assert.ok(!(await page.isVisible('#pw-sec')));
  });
  await check('a packing list from the base: clothes counted from the nights, the modules he picks', async () => {
    await go(page, 'todos'); await page.click('#tp-new'); await page.fill('#tp-name', 'Bjergby'); await page.fill('#tp-from', '2026-01-08'); await page.fill('#tp-to', '2026-01-11');
    await page.check('.tp-m input[value="Padel"]'); await page.click('#tp-f [type=submit]'); await o.idle();
    const t = o.json('trips.json').trips[0]; assert.deepStrictEqual(Object.values(t.items).map(i => [i.g, i.n || '', i.t]), [['Clothes', '4', 'Underwear'], ['Clothes', '3', 'T-shirts'], ['Clothes', '1', 'Jacket'], ['Bag', '', 'Keys'], ['Padel', '', 'Racket']]);
  });
  await check('on Today it opens to rows in groups; a packed group folds; the same list starts over for the way home', async () => {
    await go(page, 'today'); await page.click('#t-trip [data-titem$="i4"]'); await o.idle();
    assert.strictEqual(await page.$$eval('#t-trip .pg-h', l => l.map(b => b.textContent + b.getAttribute('aria-expanded')).pop()), 'Bagpackedfalse', 'last and shut');
    await page.fill('#t-trip [data-tadd] input', '2 bøger'); await page.selectOption('#t-trip [data-tadd] select', 'Bag'); await page.press('#t-trip [data-tadd] input', 'Enter'); await o.idle();
    assert.ok(Object.values(o.json('trips.json').trips[0].items).some(i => i.t === 'bøger' && i.n === '2' && i.g === 'Bag'));
    assert.match(await text(page, '#t-trip .tr-hd'), /1 of 6/);
    for (const k of ['i1', 'i2', 'i3', 'i5']) await page.click(`#t-trip [data-titem$="|${k}"]`);
    if (await page.$('#t-trip .pg-h[aria-expanded="false"]:has-text("1 of 2")')) await page.click('#t-trip .pg-h:has-text("Bag")');
    await page.click('#t-trip .pr:not(.on) button'); await o.idle(); await page.click('[data-thome]'); await o.idle();
    assert.match(await text(page, '#t-trip .tr-hd'), /Pack for home: Bjergby[\s\S]*0 of 6/);
    await page.click('[data-tdone]'); await o.idle(); assert.ok(!(await page.isVisible('#t-trip')) && o.json('trips.json').trips[0].done);
  });
  await check('a trip that is over leaves Today and can be put away with one tap; three days later it is gone', async () => {
    const at = (to) => page.evaluate(to => { trips.trips = [{ id: 'old', name: 'Fjordby', from: '2026-01-02', to, updated: '1', home: true, items: { a: { g: 'Bag', t: 'Keys', o: 1 } } }]; tripOpen = null; render(); return [!document.getElementById('t-trip').hidden, /Fjordby/.test(document.getElementById('tp').textContent), document.querySelectorAll('[data-tdone="old"]').length]; }, to);
    assert.deepStrictEqual(await at('2026-01-06'), [true, false, 1], 'the last day: on Today, with the button'); assert.deepStrictEqual(await at('2026-01-05'), [false, true, 1], 'the day after: on To-dos only'); assert.deepStrictEqual(await at('2026-01-02'), [false, false, 0]);
    await page.evaluate(() => { trips.trips = []; render(); });
  });
  await check('a to-do picked for next week goes first in next week\'s block, not in this one', async () => {
    const r = await page.evaluate(() => { const n = now(), keep = items.slice(), it = (id, created, x) => ({ id, text: id, block: 'praktisk', created, updated: 'x', done: null, ...x }); items = [it('a', '2026-01-04'), it('b', '2026-01-05'), it('c', '2026-01-05', { week: '2026-W03' }), it('d', '2026-01-05'), it('e', '2026-01-06'), it('w', '2026-01-06', { week: '2026-W02' })];
      const s = slotPlan(n).slots.filter(s => s.block === 'praktisk').slice(0, 2).map(s => s.items.map(i => i.id)); items = keep; return [s, orderWeek]; });
    assert.deepStrictEqual(r, [[['w', 'a'], ['c', 'b']], null]);
  });
  await check('ticks from two devices meet per thing', async () => {
    const r = await page.evaluate(() => MERGE.trips()([{ id: 't', updated: '1', items: { a: { on: true, at: '5' }, b: { on: false, at: '1' } } }], [{ id: 't', updated: '2', name: 'N', items: { a: { on: false, at: '1' }, b: { on: true, at: '4' }, c: { at: '3' } } }]));
    assert.deepStrictEqual(r, [{ id: 't', updated: '2', name: 'N', items: { a: { on: true, at: '5' }, b: { on: true, at: '4' }, c: { at: '3' } } }]);
  });
  await check('no page errors', async () => assert.deepStrictEqual(o.errs, []));
  await o.ctx.close();
  o = await open(browser, '2026-01-06T21:10:00+01:00', hub => {   // the habits he named on 26 Dec
    const t = JSON.parse(hub['template.json']); t.habits = ['Meditation', 'Praktisk', 'Hus', 'Træning', 'Gym']; hub['template.json'] = JSON.stringify(t);
    hub['today.json'] = JSON.stringify({ date: '2026-01-06', events: [{ start: '07:00', end: '07:45', name: 'Træning A', kind: 'body' }, { start: '17:00', end: '18:00', name: 'Praktisk', kind: 'block', block: 'praktisk' },
      { start: '19:00', end: '19:10', name: 'Husk nøgler', kind: 'quiet' }, { start: '21:00', end: '22:00', name: 'Hus', kind: 'block', block: 'hus' }] });
    const row = (name, kind, status) => ({ start: '07:00', end: '07:45', name, kind, planned: true, ...(status ? { status } : {}) });
    hub['days/2026-01.json'] = JSON.stringify({ version: 2, month: '2026-01', days: { '2026-01-02': { date: '2026-01-02', rows: [row('Træning B', 'body')], counts: {} },
      '2026-01-03': { date: '2026-01-03', rows: [row('Gym', 'body'), row('Træning A', 'body', 'done')], counts: {} }, '2026-01-04': { date: '2026-01-04', rows: [row('Praktisk', 'block', 'partly')], counts: {} },
      '2026-01-05': { date: '2026-01-05', rows: [], training: { workout: { session: 'A', start: '07:00', end: '07:40' } }, counts: {} } } }); });
  page = o.page;
  await check('training never asks, an ended block with nothing ticked does, a running one waits, and Husk is not Hus', async () => {
    const asks = () => page.$$eval('#tl > li', l => l.map(x => [x.querySelector('.name').textContent.trim(), [...x.querySelectorAll('[data-log]')].map(b => b.textContent).join('/')]));
    assert.deepStrictEqual(await asks(), [['Træning A', ''], ['Praktisk', 'Did it/Not today'], ['Husk nøgler', ''], ['Hus', '']]);
    await page.click('#tl .items [data-id]'); await o.idle(); assert.deepStrictEqual((await asks())[1], ['Praktisk', ''], 'a tick answers it');
  });
  await check('Week counts training from the training app, one a day, and a block once something in it was done', async () => {
    await go(page, 'week'); const t = await text(page, '#hb'); assert.match(t, /Training\s+2 of 3/); assert.match(t, /Praktisk\s+2 of 2/); assert.deepStrictEqual(o.errs, []);
  });
  await o.ctx.close();
  o = await open(browser, '2026-01-07T09:00:00+01:00', hub => {
    hub['triage.json'] = JSON.stringify({ generated: 'x', items: { o1: { text: 'Ring til banken (20m)', minutes: 20, importance: 2, kind: 'todo', block: 'hus' }, o5: { text: 'Book tandlæge', minutes: 10, importance: 2, kind: 'todo', block: 'fremtid' } } });
    const b = JSON.parse(hub['inbox.json']); b.items.find(i => i.id === 'o5').hand = true; hub['inbox.json'] = JSON.stringify(b);
    hub['yesterday.json'] = JSON.stringify({ date: '2026-01-06', events: [{ start: '08:00', end: '16:00', name: 'Work', kind: 'work' }, { start: '16:15', end: '16:25', name: 'Meditation, home', kind: 'quiet' }] }); });
  page = o.page;
  await check('Claude moves a to-do to its block by itself, and says so; one he placed by hand stays', async () => {
    await o.idle(); const i = o.json('inbox.json').items; assert.strictEqual(i.find(x => x.id === 'o1').block, 'hus'); assert.strictEqual(i.find(x => x.id === 'o5').block, 'praktisk');
    await go(page, 'todos'); if (await page.$('#lt-t[aria-expanded=false]')) await page.click('#lt-t'); assert.match(await text(page, '#tq'), /Ring til banken\s+Claude moved it here from Praktisk/);
    await page.click('#tq [data-edit="o1"]'); await page.selectOption('#e-block', 'praktisk'); await page.click('#e-save'); await o.idle(); await page.evaluate(() => sync('x')); await o.idle();
    assert.strictEqual(o.json('inbox.json').items.find(x => x.id === 'o1').block, 'praktisk', 'his own choice is not moved again');
  });
  await check('an app idea and a search hit open their edit form where he can see it', async () => {
    await page.evaluate(() => { appsOpen = true; render(); }); await page.click('#apps [data-edit="a1"]'); assert.ok(await page.isVisible('#apps #e-text')); await page.click('#e-cancel');
    await page.evaluate(() => { laterOpen = false; render(); openHit({ kind: 'todo', id: 'o3', open: true }); }); await page.waitForTimeout(150); assert.ok(await page.isVisible('#tq #e-text'));
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390), 'the open form fits the phone'); await page.focus('#e-text'); await go(page, 'week'); await page.waitForTimeout(100); assert.ok(await page.isVisible('#wa'), 'a tab works while a field is open');
    await go(page, 'todos'); await page.click('#e-cancel');
  });
  await check('yesterday asks about the habit only', async () => { await go(page, 'today'); assert.match(await text(page, '#t-yday'), /Meditation, home/); assert.ok(!/Work/.test(await text(page, '#t-yday'))); });
  await check('no page errors, second visit', async () => assert.deepStrictEqual(o.errs, []));
  await o.ctx.close();
  // ---- the promise (27 Dec): Sunday's Hus had nothing ticked; it is Tuesday morning
  const promise = hub => { const ev = (start, end, name, kind) => ({ start, end, name, kind }), work = ev('08:00', '16:00', 'Work', 'work');
    hub['days/2026-01.json'] = JSON.stringify({ version: 2, month: '2026-01', days: { '2026-01-04': { date: '2026-01-04', rows: [{ start: '07:00', end: '07:10', name: 'Meditation', kind: 'quiet', planned: true }, { start: '11:00', end: '12:00', name: 'Hus', kind: 'block', planned: true }], counts: {} }, '2026-01-05': { date: '2026-01-05', rows: [], counts: {} } } });
    hub['week_ahead.json'] = JSON.stringify({ generated: 'x', from: '2026-01-06', days: [{ date: '2026-01-06', events: [work, ev('17:00', '19:00', 'Volley', 'sport')] }, { date: '2026-01-07', events: [work, ev('16:15', '18:00', 'Dentist', 'sport')], heavy: true },
      { date: '2026-01-08', events: [work, ev('17:00', '18:00', 'Praktisk', 'block')] }, { date: '2026-01-09', events: [work, ev('16:00', '20:15', 'Dinner', 'quiet')] }, { date: '2026-01-10', events: [ev('10:00', '10:30', 'Call home', 'quiet')] }, { date: '2026-01-11', events: [ev('11:00', '12:00', 'Hus', 'block')] }] });
    const b = JSON.parse(hub['inbox.json']); b.items.push({ id: 'w1', text: 'Støv hylderne af', block: 'hus', created: '2025-12-30', updated: '2025-12-30T09:00:00.000Z', done: null, repeat: 7, due: '2026-01-10' }); hub['inbox.json'] = JSON.stringify(b); };
  o = await open(browser, '2026-01-06T09:00:00+01:00', promise); page = o.page;
  await check('a missed session offers half an hour on up to three days: not a heavy day, not in what is planned, before its next turn', async () => {
    assert.match(await text(page, '.missed'), /Hus on Sunday did not happen/);
    assert.deepStrictEqual(await page.$$eval('.missed [data-book]', l => l.map(b => b.dataset.book)), ['2026-01-06|upkeep|19:15|19:45', '2026-01-08|upkeep|16:30|17:00', '2026-01-10|upkeep|10:30|11:00']);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390));
  });
  await check('a tap books it: an event for the calendar writer, a row with its list, and the offer is gone; it can be taken out again', async () => {
    await page.click('.missed [data-book^="2026-01-06"]'); await o.idle(); const e = o.json('events.json').items.find(x => x.theme);
    assert.deepStrictEqual([e.theme, e.calendar, e.date, e.start, e.end], ['upkeep', 'Arbejde', '2026-01-06', '19:15', '19:45']); assert.ok(!(await page.$('.missed')));
    assert.match(await text(page, '#tl > li:has(.items)'), /Upkeep[\s\S]*Rens tagrender/);
    await page.click('#tl [data-calm$="|Upkeep"]'); await page.click('#tl [data-unbook]'); await o.idle(); assert.ok(o.json('events.json').items.find(x => x.theme).cancelled); assert.ok(await page.isVisible('.missed'));
  });
  await check('Not this time is remembered, and a to-do of that kind done anywhere answers it too', async () => {
    assert.ok(await page.evaluate(() => { const i = items.find(x => x.id === 'o2'), t = i.done; i.done = new Date().toISOString(); const m = missedBlock(now()); i.done = t; return !m && !!missedBlock(now()); }));
    await page.click('[data-miss]'); await o.idle(); assert.ok(!(await page.$('.missed'))); assert.strictEqual(o.json('week_plan.json').weeks['2026-W01']['miss|2026-01-04|hus'].st, 'no');
  });
  await check('what has waited two weeks goes first, longest wait first; a repeating one takes no place', async () => {
    assert.deepStrictEqual(await page.evaluate(() => items.filter(i => i.block === 'hus' && !i.done).sort(byImportance).map(i => i.id)), ['w1', 'o3', 'o2']);
    assert.deepStrictEqual(await page.evaluate(() => slotPlan(now()).slots.find(s => s.block === 'hus').items.map(i => i.id)), ['w1', 'o3', 'o2'], 'two places and the repeating one');
  });
  await check('one at a time is asked whether it still matters; Keep it starts its wait again', async () => {
    await go(page, 'todos'); assert.strictEqual(await page.$$eval('#tq .still', l => l.length), 1); assert.match(await text(page, '#tq .still'), /Has waited 5 weeks/);
    assert.strictEqual(await page.evaluate(() => { const i = items.find(x => x.id === 'o3'); i.by = '2026-01-20'; const a = askId(); delete i.by; return a; }), 'o4', 'one with a date is not asked about');
    await page.click('[data-keepit="o3"]'); await o.idle(); assert.strictEqual(o.json('inbox.json').items.find(x => x.id === 'o3').kept, '2026-01-06');
    assert.strictEqual(await page.$eval('#tq [data-keepit]', b => b.dataset.keepit), 'o4', 'then the next one');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390));
  });
  await check('a rough week asks for nothing extra and does not count against a habit; it can be taken back', async () => {
    await go(page, 'today'); await page.click('[data-rough]'); await o.idle(); assert.strictEqual(o.json('week_plan.json').weeks['2026-W02'].rough.st, 'yes');
    assert.match(await text(page, '.rough'), /Nothing extra is asked until Monday/); await go(page, 'todos'); assert.ok(!(await page.$('#tq .still')));
    assert.ok(await page.evaluate(() => !missedBlock(now()) && !Object.values(habitStats(now())).flat().some(x => x.d >= '2026-01-05')));
    await go(page, 'today'); await page.click('[data-rough]'); await o.idle(); assert.ok(o.json('week_plan.json').weeks['2026-W02'].rough.cleared); assert.deepStrictEqual(o.errs, []);
  });
  await o.ctx.close();
  o = await open(browser, '2026-01-07T09:00:00+01:00', null, 1280); page = o.page;
  await check('on the desk: today, the to-dos and the journal side by side, without the day record; the full app is one tap away', async () => {
    assert.ok(await page.isVisible('#tl') && await page.isVisible('#tq') && await page.isVisible('#tb-j-text') && !(await page.isVisible('#wr-rec')) && !(await page.isVisible('#seg')));
    assert.ok(await page.evaluate(() => [...document.querySelectorAll('.desk .col')].every(c => c.scrollWidth <= c.clientWidth + 1)), 'no column runs off its side');
    await page.click('#f-setup'); await page.click('#view-t'); await page.waitForTimeout(500); assert.ok(await page.isVisible('#groups') && !(await page.isVisible('#tq')));
    assert.deepStrictEqual(o.errs, []);
  });
  // ---- a date is kept (29 Dec): what no block reaches in time gets a block of its own, or the day without a clock time
  const W = { start: '08:00', end: '16:00', name: 'Work', kind: 'work' }, ahead = days => hub => { const t = JSON.parse(hub['template.json']); t.planning = { max_items: 3 }; hub['template.json'] = JSON.stringify(t);
    hub['week_ahead.json'] = JSON.stringify({ generated: '2026-01-06T04:17:00+01:00', days: Object.entries(days).map(([date, events]) => ({ date, events })) }); };
  const PR = { start: '17:00', end: '18:00', name: 'Praktisk', kind: 'block' }, OUT = { start: '16:15', end: '21:00', name: 'Cinema', kind: 'quiet' };
  const add = async (o, t) => { await o.page.fill('#cap', t); await o.page.dispatchEvent('#cap', 'input'); await o.page.press('#cap', 'Enter'); await o.idle(); };
  const due = o => o.json('events.json').items.filter(x => x.due), inSlot = (o, t) => o.page.evaluate(t => { const s = slotOf(items.find(i => i.text === t).id); return [s.date, s.start, !!s.extra, !!s.any]; }, t);
  await o.ctx.close(); o = await open(browser, '2026-01-06T10:00:00+01:00', ahead({ '2026-01-06': [W], '2026-01-07': [W], '2026-01-08': [W, PR] })); page = o.page;
  await check('a to-do for a day before its block gets one block that day, which grows while he types on; none lands too late', async () => {
    await add(o, 'Send pakken (30m) 7. januar'); assert.match(await text(page, '#cap-said'), /Placed: Tomorrow 16:30, a new block made for it/);
    await add(o, 'Byt skoene (30m) 7. januar'); await add(o, 'Aflever nøglen (20m) 7. januar'); const l = due(o);
    assert.deepStrictEqual(l.map(b => [b.id, b.title, b.calendar, b.date, b.start, b.end, Object.values(b.due).join()]), [['due-2026-01-07-upkeep', 'Upkeep', 'Arbejde', '2026-01-07', '16:30', '18:00', '2026-01-07,2026-01-07,2026-01-07']]);
    await go(page, 'todos'); const g = await text(page, '#tq'); assert.match(g, /^[\s\S]*Tomorrow 16:30\s+Upkeep, an extra block\s+[\s\S]*Aflever nøglen[\s\S]*Thu 17:00/); assert.ok(!/wanted by/.test(g));
  });
  await check('"i dag" and "i morgen" are dates; a new date takes a to-do out; an emptied block leaves the calendar', async () => {
    await add(o, 'Ring til Bo i dag'); assert.deepStrictEqual(await inSlot(o, 'Ring til Bo i dag'), ['2026-01-06', '16:30', true, false]);
    assert.deepStrictEqual(await page.evaluate(() => ['Ring i morgen', 'Call tomorrow', 'Køb brød i overmorgen', 'Ring til Ida'].map(t => dueWords(t, '2026-01-06'))), ['2026-01-07', '2026-01-07', '2026-01-08', null]);
    await page.evaluate(() => { items.forEach(i => { if (i.by === '2026-01-07') { i.by = '2026-01-20'; i.updated = new Date().toISOString(); } }); meta.dirty = true; sync('edit'); }); await o.idle();
    const b = due(o).find(x => x.date === '2026-01-07'); assert.ok(b.cancelled && b.emptied); assert.ok(o.json('accepts.json').items.some(a => a.id === 'unbook|' + b.id && a.drop)); assert.ok(!(await inSlot(o, 'Byt skoene (30m) 7. januar'))[2]);
  });
  await check('a block he takes out stays out: the to-do has the day without a clock time', async () => {
    await go(page, 'today'); await page.click('#tl [data-calm$="|Upkeep"]'); await page.click('#tl [data-unbook]'); await o.idle(); await page.evaluate(() => sync('x')); await o.idle();
    assert.strictEqual(due(o).filter(b => !b.cancelled).length, 0); assert.match(await text(page, '#tl > li:first-child'), /To do today[\s\S]*Ring til Bo i dag/); assert.deepStrictEqual(o.errs, []);
  });
  await o.ctx.close(); o = await open(browser, '2026-01-06T10:00:00+01:00', ahead({ '2026-01-06': [W, OUT], '2026-01-07': [W, OUT], '2026-01-08': [W, PR] })); page = o.page;
  await check('with no free time it stands first on Today, not in a later block; a date its block can keep makes no new block', async () => {
    await add(o, 'Send pakken 6. januar'); assert.match(await text(page, '#cap-said'), /Kept for Today, without a clock time/); await add(o, 'Send brevet senest 8. januar');
    assert.deepStrictEqual([due(o).length, await inSlot(o, 'Send pakken 6. januar'), await inSlot(o, 'Send brevet senest 8. januar')], [0, ['2026-01-06', '', false, true], ['2026-01-08', '17:00', false, false]]);
    await go(page, 'today'); assert.match(await text(page, '#tl > li:first-child'), /To do today[\s\S]*Send pakken/); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390));
    await page.click('#tl > li:first-child .box'); await o.idle(); assert.ok(o.json('inbox.json').items.find(i => /^Send pakken/.test(i.text)).done); assert.deepStrictEqual(o.errs, []);
  });
  await browser.close(); console.log(`\n${ok} of ${ok + bad} checks passed`); process.exit(bad ? 1 : 0);
})();
