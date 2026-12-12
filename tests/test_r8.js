// R8 of the roadmap (12 Dec 2026): trends on the Week page, and People. Twelve weeks per group as small multiples on one scale
// with the target dashed, themes against their budget, to-dos in and done, skips by weekday by reason; the build week faint and
// out of the averages; the exact value on tap and on keyboard focus; a sentence instead of a trend under four ordinary weeks;
// legible at 390 and 1280 px, light and dark. People: added in one line, last seen from people_seen.json, the folded "Not seen
// in 4+ weeks" line in Plan the week, lines to bring up under a matching row on Today and Tomorrow, edit and remove.
// Made-up names and data; clock Sun 24 Jan 2027 15:00 (the flow is open).
// Run: node tests/test_r8.js   (exit code 0 = all passed; SHOT_DIR=/path saves screenshots)
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');
const { mockRepos, CFG } = require('./_r4_data');
const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
const SHOT_DIR = process.env.SHOT_DIR;
const NOW = '2027-01-24T15:00:00+01:00';

const KEYS = ['2026-W44', '2026-W45', '2026-W46', '2026-W47', '2026-W48', '2026-W49', '2026-W50', '2026-W51', '2026-W52', '2026-W53', '2027-W01', '2027-W02'];
const FROM = ['2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11'];
const line = (i, extra = {}) => ({ week: KEYS[i], from: FROM[i], to: FROM[i],
  groups: { Work: { planned: 40, done: 36 + i % 5 }, Sport: { planned: 10, done: 8 + i % 4 }, People: { planned: 8, done: 6 + i % 3 + (i === 11 ? 3.5 : 0) },
            Upkeep: { planned: 3, done: 2 + (i % 2) * 0.5 }, Mind: { planned: 5, done: 3 + i % 2 }, Rest: { planned: 6, done: 5 } },
  hours: { Work: 36 }, themes: { upkeep: { budget: 2.5, hours: 1 + (i % 3) * 0.75 }, fremtid: { budget: 1, hours: (i % 2) * 0.5 } },
  inbox: { captured: 6 + i % 4, done: 4 + i % 3 }, ...extra });
// the first three lines have no themes, as the real log before W49
const WEEKLY = KEYS.map((k, i) => { const l = line(i); if (i < 3) delete l.themes; return l; });
// skipped rows on Today, five weeks back: Thursdays tired, Mondays forgot
function logDays(weeks = 5){
  const days = {}; const add = (d, k, r) => { (days[d] = days[d] || {})[k] = { ...r, at: d + 'T20:00:00.000Z' }; };
  ['2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18'].slice(5 - weeks).forEach((mon, w) => {
    add(mon, '07:00|Meditation', { name: 'Meditation', start: '07:00', end: '07:10', status: 'done' });
    add(mon, '17:00|Call home', { name: 'Call home', start: '17:00', end: '17:30', status: 'skipped', why: 'forgot' });
    const thu = mon.slice(0, 8) + String(+mon.slice(8) + 3).padStart(2, '0');
    add(thu, '21:00|Læsning', { name: 'Læsning', start: '21:00', end: '21:30', status: 'skipped', why: w % 2 ? 'tired' : undefined });
  });
  return days;
}
const PEOPLE = { version: 1, updated: 'x', items: [
  { id: 'pp-a', name: 'Hanne', words: ['call home'], bring: [{ id: 'b1', text: 'The trip in May', at: '2027-01-20T10:00:00.000Z' }], created: '2027-01-01', updated: '2027-01-20T10:00:00.000Z' },
  { id: 'pp-b', name: 'Ulrik', words: [], bring: [], created: '2027-01-01', updated: '2027-01-01T10:00:00.000Z' },
  { id: 'pp-c', name: 'Vera', words: ['vera'], bring: [{ id: 'b2', text: 'Her new job', at: '2027-01-20T10:00:00.000Z' }], created: '2027-01-01', updated: '2027-01-01T10:00:00.000Z' } ] };
const SEEN = { version: 1, generated: '2027-01-24T04:17:00+01:00', people: {
  'pp-a': { last: '2027-01-23', seen: ['2027-01-16', '2027-01-23'], count: 2, next: '2027-01-24', since: '2026-01-24', words: ['call home'] },
  'pp-b': { last: '2026-11-30', seen: [], count: 0, next: '2027-02-02', since: '2026-01-24', words: ['ulrik'] },
  'pp-c': { last: '2026-10-01', seen: [], count: 0, next: null, since: '2026-01-24', words: ['vera'] } } };
const TOMORROW = { date: '2027-01-25', generated: '2027-01-24T18:00:00+01:00', plan_id: 'x', events: [
  { start: '07:00', end: '07:10', name: 'Meditation', kind: 'quiet' }, { start: '19:00', end: '21:00', name: 'Middag med Vera', kind: 'quiet', source: 'Transport' } ], proposals: [], pack: [] };

function data({ weeks = WEEKLY, withPeople = true, logWeeks = 5 } = {}){
  const m = mockRepos(), hub = m.repos['overblik-data'];
  hub['weekly_log.jsonl'] = weeks.map(w => JSON.stringify(w)).join('\n') + '\n';
  hub['targets.json'] = JSON.stringify({ updated: 'x', targets: { People: 8 } });
  hub['log.json'] = JSON.stringify({ version: 1, updated: 'x', days: logDays(logWeeks) });
  hub['tomorrow.json'] = JSON.stringify(TOMORROW);
  if (withPeople) { hub['people.json'] = JSON.stringify(PEOPLE); hub['people_seen.json'] = JSON.stringify(SEEN); }
  return m;
}
async function open(browser, { width = 390, dark = false, page: pg = 'week', ...opt } = {}){
  const m = data(opt), errs = [];
  const ctx = await browser.newContext({ viewport: { width, height: width > 900 ? 900 : 844 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB', colorScheme: dark ? 'dark' : 'light' });
  await ctx.clock.install({ time: new Date(opt.time || NOW) });
  await ctx.route('https://api.github.com/**', m.handler);
  await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(APP);
  await page.evaluate(cfg => localStorage.setItem('overblik.cfg', JSON.stringify(cfg)), CFG);
  await page.reload();
  await page.waitForTimeout(400);
  await idle(page);
  if (pg && width < 900) { await page.click(`#tabs [data-tab="${pg}"]`); await page.waitForTimeout(80); }
  if (pg === 'week' && width >= 900) { await page.keyboard.press('5'); await page.waitForTimeout(120); }
  return { ctx, page, errs, repos: m.repos };
}
const idle = page => page.waitForFunction(() => !syncing && !tbBusy && !/syncing/.test(document.getElementById('status').textContent), null, { timeout: 8000 });
const settle = async page => { await page.waitForTimeout(150); await idle(page); };
const hubJSON = (repos, f) => JSON.parse(repos['overblik-data'][f]);
const shot = async (page, name) => { if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, name + '.png'), fullPage: true }); };
// Legibility: nothing wider than the window, every chart inside its card, no two text labels of one chart on top of each other
async function legible(page){
  return page.evaluate(() => {
    const bad = [];
    if (document.scrollingElement.scrollWidth > window.innerWidth + 1) bad.push('page scrolls sideways: ' + document.scrollingElement.scrollWidth);
    document.querySelectorAll('.tr-card').forEach(c => { const cb = c.getBoundingClientRect();
      c.querySelectorAll('svg.trs').forEach(s => { const b = s.getBoundingClientRect(); if (b.right > cb.right + 1 || b.left < cb.left - 1) bad.push(c.id + ' svg outside its card'); if (b.width < 100) bad.push(c.id + ' svg too narrow ' + b.width); });
      c.querySelectorAll('svg.trs').forEach(s => { const t = [...s.querySelectorAll('text')].map(x => x.getBoundingClientRect()).filter(r => r.width);
        for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) { const a = t[i], b = t[j];
          if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) bad.push(c.id + ' labels overlap'); }
        [...s.querySelectorAll('text')].forEach(x => { const r = x.getBoundingClientRect(), sb = s.getBoundingClientRect(); if (r.width && (r.left < sb.left - 2 || r.right > sb.right + 2)) bad.push(c.id + ' label outside: ' + x.textContent); }); }); });
    return bad;
  });
}

(async () => {
  const results = []; let failed = 0;
  const check = async (name, fn) => {
    try { await fn(); results.push('ok    ' + name); }
    catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n').slice(0, 6).join(' ')); }
  };
  const browser = await chromium.launch();
  const errs = [];

  // ---- 390 px, light
  { const o = await open(browser); const page = o.page;
    await check('the trends sit under the groups table on the Week page: four charts, and a table of every number', async () => {
      const order = await page.$$eval('#wk-sec > *', s => s.map(x => x.id).filter(Boolean));
      assert.ok(order.indexOf('wk-g') < order.indexOf('wk-tr') && order.indexOf('wk-tr') < order.indexOf('wk-areas'), order.join());
      assert.deepStrictEqual(await page.$$eval('#wk-tr .tr-card', c => c.map(x => x.id)), ['tr-g', 'tr-t', 'tr-d', 'tr-s']);
      assert.strictEqual(await page.$$eval('#wk-tr .tr-tab tbody tr', r => r.length), 12);
    });
    await check('hours per group: six small multiples of twelve weeks on one scale, units on the axis, the target dashed, W47 faint', async () => {
      const p = await page.$$eval('#tr-g .tr-p', ps => ps.map(x => ({ name: x.querySelector('.tr-pt span').textContent, hits: x.querySelectorAll('.tr-hit').length,
        ticks: [...x.querySelectorAll('text.tk')].slice(0, 3).map(t => t.textContent), ref: x.querySelector('.ref') ? x.querySelector('.rt').textContent : null,
        dim: x.querySelectorAll('.bar.dim').length, bars: x.querySelectorAll('.bar').length })));
      assert.deepStrictEqual(p.map(x => x.name), ['Work', 'Sport', 'People', 'Upkeep', 'Mind', 'Rest']);
      p.forEach(x => { assert.strictEqual(x.hits, 12, x.name); assert.strictEqual(x.bars, 12, x.name); assert.strictEqual(x.dim, 1, x.name + ' W47 faint'); });
      assert.ok(p.every(x => JSON.stringify(x.ticks) === JSON.stringify(p[0].ticks)), 'one scale: ' + JSON.stringify(p.map(x => x.ticks)));
      assert.deepStrictEqual(p[0].ticks, ['0', '20', '40 h']);
      assert.strictEqual(p.find(x => x.name === 'People').ref, 'target 8');
      assert.ok(p.filter(x => x.ref).length === 1, 'a target line only where one is set');
      assert.strictEqual(await page.$$eval('#tr-g .tr-grid', g => getComputedStyle(g[0]).gridTemplateColumns.split(' ').length), 2);
      const hd = await page.textContent('#tr-g .tr-p:nth-child(3) .tr-pt');
      assert.ok(/11\.5 h · avg 7\.4/.test(hd), 'the last week labelled directly, the average without W47: ' + hd);
    });
    await check('the exact value on tap, on keyboard focus and kept through a redraw', async () => {
      assert.strictEqual(await page.textContent('#tr-g .tr-read'), 'Tap a bar for the exact value.');
      await page.click('#tr-g .tr-p:nth-child(3) .tr-hit:last-of-type');
      assert.strictEqual(await page.textContent('#tr-g .tr-read'), 'W02 · People · 11.5 h · target 8 h');
      await page.evaluate(() => render());
      assert.strictEqual(await page.textContent('#tr-g .tr-read'), 'W02 · People · 11.5 h · target 8 h');
      assert.strictEqual(await page.$$eval('#tr-g .tr-hit.on', h => h.length), 1);
      await page.focus('#tr-g .tr-p:nth-child(1) .tr-hit:nth-of-type(4)');
      assert.strictEqual(await page.textContent('#tr-g .tr-read'), 'W47 · Work · 39.0 h · build week, not in averages');
      const usage = await page.evaluate(() => usage.days[ymd(now())].taps.trend);
      assert.ok(usage >= 1, 'counted as a trend tap');
    });
    await check('themes against budget: two panels on one scale with the budget dashed; weeks before themes say not counted', async () => {
      const t = await page.$$eval('#tr-t .tr-p', ps => ps.map(x => ({ name: x.querySelector('.tr-pt span').textContent, ref: x.querySelector('.rt').textContent, top: [...x.querySelectorAll('text.tk')][2].textContent })));
      assert.deepStrictEqual(t.map(x => x.name), ['Upkeep', 'Fremtid']);
      assert.deepStrictEqual(t.map(x => x.ref), ['budget 2.5', 'budget 1.0']);
      assert.strictEqual(t[0].top, t[1].top);
      await page.click('#tr-t .tr-p:nth-child(1) .tr-hit:first-of-type');
      assert.strictEqual(await page.textContent('#tr-t .tr-read'), 'W44 · Upkeep · not counted yet');
    });
    await check('to-dos in and done: two columns a week with a legend, the last week labelled, the value on tap', async () => {
      assert.deepStrictEqual(await page.$$eval('#tr-d .tr-lg span', s => s.map(x => x.textContent)), ['In', 'Done']);
      assert.strictEqual(await page.$$eval('#tr-d .bar', b => b.length), 24);
      assert.strictEqual(await page.textContent('#tr-d text.vl'), '9 / 6');
      await page.click('#tr-d .tr-hit:last-of-type');
      assert.strictEqual(await page.textContent('#tr-d .tr-read'), 'W02 · 9 in, 6 done');
    });
    await check('skips by weekday, stacked by reason with a gap between, a legend of the reasons given, the count on top', async () => {
      assert.deepStrictEqual(await page.$$eval('#tr-s .tr-lg span', s => s.map(x => x.textContent)), ['Tired', 'Forgot', 'No reason']);
      assert.deepStrictEqual(await page.$$eval('#tr-s text.vl', t => t.map(x => x.textContent)), ['5', '5']);
      await page.click('#tr-s .tr-hit:nth-of-type(4)');
      assert.strictEqual(await page.textContent('#tr-s .tr-read'), 'Thu · 5 skipped: tired 2, no reason 3');
      const gap = await page.$$eval('#tr-s .bar', b => { const by = {}; b.map(x => x.getBBox()).forEach(r => (by[Math.round(r.x)] = by[Math.round(r.x)] || []).push(r));
        const r = Object.values(by).find(l => l.length > 1).sort((a, c) => a.y - c.y); return Math.round(r[1].y - (r[0].y + r[0].height)); });
      assert.strictEqual(gap, 2, 'a 2 px surface gap between stacked parts');
    });
    await check('legible at 390 px in light mode: nothing sideways, every label inside its chart, no two labels on top of each other', async () => {
      const bad = await legible(page); assert.deepStrictEqual(bad, []);
      const fill = await page.$eval('#tr-g .bar', b => getComputedStyle(b).fill);
      assert.strictEqual(fill, 'rgb(37, 125, 224)');
      await shot(page, 'r8-390-light');
    });
    await check('People: folded at the foot of the Week page, each with last seen, the count in eight weeks and the next date', async () => {
      assert.ok(!(await page.$eval('#pp-det', d => d.open)));
      assert.strictEqual(await page.textContent('#pp-sum'), '3 people · 2 not seen in 4+ weeks');
      await page.click('#pp-sum');
      const txt = await page.$$eval('#pp .pp-p', p => p.map(x => x.querySelector('.pp-h').textContent));
      assert.ok(/Hanne/.test(txt[0]) && /seen Sat 23 Jan · 2 in 8 weeks · next Today/.test(txt[0]), txt[0]);
      assert.ok(/Ulrik.*seen Mon 30 Nov · 0 in 8 weeks · next Tue/.test(txt[1]), txt[1]);
      assert.ok(/The trip in May/.test(await page.textContent('#pp')));
    });
    await check('add a person in one line, with the words after a colon; a line to bring up; edit the words; remove', async () => {
      await page.fill('#pp-new', 'Ib: ib, ibber'); await page.press('#pp-new', 'Enter'); await settle(page);
      let pp = hubJSON(o.repos, 'people.json').items.find(p => p.name === 'Ib');
      assert.ok(pp && JSON.stringify(pp.words) === '["ib","ibber"]' && /^pp-/.test(pp.id), JSON.stringify(pp));
      assert.ok(/Ib.*seen: after the next morning run/.test(await page.textContent('#pp')));
      await page.fill(`.pp-add[data-ppbring="${pp.id}"] input`, 'His bike'); await page.press(`.pp-add[data-ppbring="${pp.id}"] input`, 'Enter'); await settle(page);
      pp = hubJSON(o.repos, 'people.json').items.find(p => p.name === 'Ib');
      assert.deepStrictEqual(pp.bring.map(b => b.text), ['His bike']);
      await page.click(`[data-ppedit="${pp.id}"]`);
      await page.fill('#pp-words', 'ib'); await page.click('.pp-f button[type="submit"]'); await settle(page);
      assert.deepStrictEqual(hubJSON(o.repos, 'people.json').items.find(p => p.name === 'Ib').words, ['ib']);
      await page.click(`[data-ppedit="${pp.id}"]`); await page.click(`[data-ppremove="${pp.id}"]`); await settle(page);
      assert.ok(hubJSON(o.repos, 'people.json').items.find(p => p.name === 'Ib').removed);
      assert.ok(!/Ib/.test(await page.$$eval('#pp .pp-h', h => h.map(x => x.textContent).join())));
      await page.fill('#pp-new', 'hanne'); await page.press('#pp-new', 'Enter'); await page.waitForTimeout(100);
      const msg = await page.textContent('#pp-sec .src'); assert.ok(/Hanne is already on the list/.test(msg), msg);
    });
    await check('Plan the week (Sunday) has one folded line: not seen in 4+ weeks, with the next date when one is close; no push, no badge', async () => {
      const s = await page.textContent('.pw-people summary');
      assert.strictEqual(s, 'Not seen in 4+ weeks: Ulrik (next Tue 2 Feb), Vera');
      assert.ok(!(await page.$eval('.pw-people', d => d.open)));
      await page.click('.pw-people summary');
      assert.ok(/Vera last Thu 1 Oct/.test(await page.textContent('.pw-people ul')) && /Her new job/.test(await page.textContent('.pw-people ul')));
      assert.ok(!/People|not seen/i.test(await page.textContent('#tabs')), 'no badge on a tab');
    });
    await check('what to bring up shows under a matching row on Today and Tomorrow, and a tick removes it', async () => {
      await page.click('#tabs [data-tab="today"]'); await page.waitForTimeout(80);
      const row = await page.$$eval('#tl li', l => l.map(x => x.textContent).find(t => /Call home/.test(t)));
      assert.ok(/Bring up with Hanne.*The trip in May/.test(row), row);
      await page.click('#tabs [data-tab="tomorrow"]'); await page.waitForTimeout(80);
      const tm = await page.$$eval('#tm-tl li', l => l.map(x => x.textContent).find(t => /Vera/.test(t)));
      assert.ok(/Bring up with Vera.*Her new job/.test(tm), tm);
      await page.click('#tm-tl [data-ppdone="pp-c|b2"]'); await settle(page);
      assert.deepStrictEqual(hubJSON(o.repos, 'people.json').items.find(p => p.id === 'pp-c').bring, []);
      assert.ok(!/Bring up with Vera/.test(await page.textContent('#tm-tl')));
    });
    await check('the bring-up line is gone once its row has ended', async () => {
      await o.ctx.clock.setFixedTime(new Date('2027-01-24T17:45:00+01:00'));
      await page.click('#tabs [data-tab="today"]'); await page.evaluate(() => render());
      assert.ok(!/Bring up with Hanne/.test(await page.textContent('#tl')));
    });
    errs.push(...o.errs); await o.ctx.close(); }

  // ---- 390 px, dark
  { const o = await open(browser, { dark: true }); const page = o.page;
    await check('dark mode at 390 px: the dark steps of the palette, light text, legible', async () => {
      assert.strictEqual(await page.$eval('#tr-g .bar', b => getComputedStyle(b).fill), 'rgb(51, 140, 237)');
      const ink = await page.$eval('#tr-g text.tk', t => getComputedStyle(t).fill);
      assert.notStrictEqual(ink, 'rgb(91, 97, 93)', 'axis text is the dark mode secondary ink');
      assert.deepStrictEqual(await legible(page), []);
      await shot(page, 'r8-390-dark');
    });
    errs.push(...o.errs); await o.ctx.close(); }

  // ---- 1280 px desk, light and dark
  for (const dark of [false, true]) {
    const o = await open(browser, { width: 1280, dark }); const page = o.page;
    await check(`at 1280 px (${dark ? 'dark' : 'light'}) Week opens full width: the six group panels in two rows of three, to-dos and skips side by side, legible`, async () => {
      assert.ok(await page.isVisible('#wk-tr') && !(await page.isVisible('#desk')));
      assert.strictEqual(await page.$eval('#tr-g .tr-grid', g => getComputedStyle(g).gridTemplateColumns.split(' ').length), 3);
      const tops = await page.$$eval('#tr-d, #tr-s', c => c.map(x => Math.round(x.getBoundingClientRect().top)));
      assert.strictEqual(new Set(tops).size, 1, 'side by side: ' + tops);
      await shot(page, `r8-1280-${dark ? 'dark' : 'light'}`);
      assert.deepStrictEqual(await legible(page), []);
      const fs = await page.$eval('#tr-g text.tk', t => parseFloat(getComputedStyle(t).fontSize) * t.getScreenCTM().a);
      assert.ok(fs >= 9.5 && fs <= 12.5, 'axis text at about 10 px on screen: ' + fs);
      await page.click('#tr-g .tr-p:nth-child(3) .tr-hit:last-of-type');
      assert.strictEqual(await page.textContent('#tr-g .tr-read'), 'W02 · People · 11.5 h · target 8 h');
    });
    if (!dark) await check('the desk is back after Escape and the R4 columns still work at 1280 px', async () => {
      await page.keyboard.press('Escape'); await page.waitForTimeout(100);
      assert.ok(await page.isVisible('#desk'));
      assert.strictEqual(await page.$$eval('#desk > .col', c => c.length), 3);
    });
    errs.push(...o.errs); await o.ctx.close(); }

  // ---- three weeks: sentences, not trends
  { const o = await open(browser, { weeks: [line(3), line(4), line(5)].map((l, i) => { if (i < 2) delete l.themes; return l; }), withPeople: false, logWeeks: 3 }); const page = o.page;
    await check('under four ordinary weeks every chart is a sentence with the numbers, W47 named as not counted', async () => {
      assert.strictEqual(await page.$$eval('#wk-tr svg', s => s.length), 0);
      const g = await page.textContent('#tr-g .tr-few');
      assert.ok(/^2 ordinary weeks so far \(W47, the build week, is not counted\); the trend starts at 4\. W49: Work 36\.0 h, Sport 9\.0 h, People 8\.0 h of 8, /.test(g), g);
      assert.ok(/Themes are counted from W49: 1 week so far; the trend starts at 4\. W49: Upkeep 2\.5 of 2\.5 h, Fremtid 0\.5 of 1\.0 h\./.test(await page.textContent('#tr-t .tr-few')));
      assert.ok(/^W47 9 in, 4 done; W48 6 in, 5 done; W49 7 in, 6 done\. The trend starts at 4 ordinary weeks\.$/.test(await page.textContent('#tr-d .tr-few')));
      assert.ok(/^Since Mon 4 Jan: 6 rows skipped \(tired 1, forgot 3, no reason 2\), most on Mon \(3\)\./.test(await page.textContent('#tr-s .tr-few')), await page.textContent('#tr-s .tr-few'));
      assert.ok(await page.isVisible('#pp-sec'));
      assert.strictEqual(await page.textContent('#pp-sum'), 'Add the people you want to keep in touch with');
      assert.ok(!(await page.$('.pw-people')), 'no people, no line');
    });
    errs.push(...o.errs); await o.ctx.close(); }

  // ---- no weekly line at all
  { const o = await open(browser, { weeks: [], withPeople: false }); const page = o.page;
    await check('with no weekly line the trends are empty and the page still says no week is logged', async () => {
      assert.strictEqual(await page.innerHTML('#wk-tr'), '');
      assert.ok(/No week logged yet/.test(await page.textContent('#wk')));
    });
    errs.push(...o.errs); await o.ctx.close(); }

  await check('no page errors', async () => assert.deepStrictEqual(errs, []));
  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${results.length - failed} of ${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})();
