// R7 of the roadmap (12 Dec 2026): horizons. Projects (projects.json) and Focus at the top of the To-dos page, each active
// project with its next step, its count and its date or "No next step"; an event with prep as a project of its own kind;
// Someday and Done folded; + Step; + Project and the sixth asking which goes to Someday; edit, Someday, Done, Drop; a project
// offered from Claude's triage and from his words; the project in the edit form; the next step first within its importance;
// the quarter review prompt and its outcome in tuning/; search; the desk at 1280 px. Made-up data, clock Tue 6 Jan 2026.
// Run: node tests/test_r7.js   (exit code 0 = all passed; SHOT_DIR=/path saves screenshots)
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');
const { mockRepos, CFG } = require('./_r4_data');
const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
const SHOT_DIR = process.env.SHOT_DIR;
const T = d => d + 'T09:00:00.000Z';

const PROJECTS = { version: 1, updated: 'x', items: [
  { id: 'pa', name: 'Jul 2026', outcome: 'Gifts and the julehygge sorted', by: '2026-01-24', status: 'active', created: '2025-12-01', updated: T('2025-12-01') },
  { id: 'pb', name: 'Lejligheden', outcome: 'Door sills in, lamps up', status: 'active', created: '2025-12-02', updated: T('2025-12-02') },
  { id: 'pc', name: 'Cyklerne', outcome: 'Both bikes ready for spring', status: 'someday', created: '2025-12-03', updated: T('2025-12-03') },
  { id: 'pd', name: 'Old thing', outcome: 'Done long ago', status: 'done', doneAt: '2025-12-20T10:00:00.000Z', created: '2025-11-01', updated: T('2025-12-20') } ] };
const EXTRA = [
  { id: 'j1', text: 'Fix gave til C', block: 'praktisk', created: '2025-12-10', updated: T('2025-12-10'), done: null, project: 'pa' },
  { id: 'j2', text: 'Køb gavepapir', block: 'praktisk', created: '2025-12-05', updated: T('2025-12-05'), done: null, project: 'pa' },
  { id: 'j3', text: 'Old Jul thing', block: 'praktisk', created: '2025-12-01', updated: T('2025-12-20'), done: '2025-12-20T10:00:00.000Z', project: 'pa' },
  { id: 'x1', text: 'Køb gløgg', block: 'hus', created: '2026-01-05', updated: T('2026-01-05'), done: null, prep: { id: 'e1', title: 'Jule hygge · Frederiksberg', date: '2026-01-10' }, by: '2026-01-09' },
  { id: 'd1', text: 'Smid juletræet ud', block: 'hus', created: '2025-10-20', updated: T('2025-11-15'), done: '2025-11-15T10:00:00.000Z', dropped: true } ];
const TRIAGE = { generated: '2026-01-05T17:43:00+01:00', items: { o5: { text: 'Book tandlæge', minutes: 10, importance: 2, kind: 'todo', block: 'praktisk', project: 'pb' } } };
const WEEKLY = [
  { week: '2025-W50', from: '2025-12-08', to: '2025-12-14', groups: { Work: { planned: 40, done: 40 }, Sport: { planned: 10, done: 12 } }, themes: { upkeep: { budget: 2.5, hours: 1.3 }, fremtid: { budget: 1, hours: 0 } }, inbox: { captured: 9, done: 6 }, logged: { rows: 20, done: 15, partly: 2, skipped: 3 } },
  { week: '2025-W51', from: '2025-12-15', to: '2025-12-21', groups: { Work: { planned: 40, done: 38 }, Sport: { planned: 10, done: 8 } }, themes: { upkeep: { budget: 2.5, hours: 2.6 } }, inbox: { captured: 5, done: 7 } } ];

function data(withProjects){
  const m = mockRepos(), hub = m.repos['overblik-data'];
  const inbox = JSON.parse(hub['inbox.json']); inbox.items = inbox.items.concat(EXTRA); hub['inbox.json'] = JSON.stringify(inbox);
  hub['triage.json'] = JSON.stringify(TRIAGE);
  hub['weekly_log.jsonl'] = WEEKLY.map(w => JSON.stringify(w)).join('\n') + '\n';
  if (withProjects) hub['projects.json'] = JSON.stringify(PROJECTS);
  return m;
}
async function open(browser, { width = 390, withProjects = true, time = '2026-01-06T18:00:00+01:00' } = {}){
  const m = data(withProjects), errs = [];
  const ctx = await browser.newContext({ viewport: { width, height: width > 900 ? 900 : 844 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB' });
  await ctx.clock.install({ time: new Date(time) });
  await ctx.route('https://api.github.com/**', m.handler);
  await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(APP);
  await page.evaluate(cfg => localStorage.setItem('overblik.cfg', JSON.stringify(cfg)), CFG);
  await page.reload();
  await page.waitForTimeout(400);
  await idle(page);
  await page.evaluate(() => { window.__opened = []; window.open = u => { window.__opened.push(u); return null; }; });
  if (width < 900) { await page.click('#tabs [data-tab="todos"]'); await page.waitForTimeout(80); }
  return { ctx, page, errs, repos: m.repos };
}
const idle = page => page.waitForFunction(() => !syncing && !tbBusy && !/syncing/.test(document.getElementById('status').textContent), null, { timeout: 8000 });
const settle = async page => { await page.waitForTimeout(150); await idle(page); };
const hubJSON = (repos, f) => JSON.parse(repos['overblik-data'][f]);
const item = (repos, id) => hubJSON(repos, 'inbox.json').items.find(i => i.id === id);
const proj = (repos, id) => hubJSON(repos, 'projects.json').items.find(p => p.id === id);
const shot = async (page, name) => { if (SHOT_DIR) await page.screenshot({ path: path.join(SHOT_DIR, name + '.png'), fullPage: true }); };

(async () => {
  const results = []; let failed = 0;
  const check = async (name, fn) => {
    try { await fn(); results.push('ok    ' + name); }
    catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n').slice(0, 6).join(' ')); }
  };
  const browser = await chromium.launch();
  const errs = [];

  // ---- no projects yet
  { const o = await open(browser, { withProjects: false }); const page = o.page;
    await check('Focus sits at the top of the To-dos page; with no project it says what a project is, offers + Project, and shows the event with prep', async () => {
      const order = await page.$$eval('.page[data-page="todos"] > section', s => s.map(x => x.id || x.getAttribute('aria-label')));
      assert.strictEqual(order[0], 'fc-sec', order.join());
      assert.ok(await page.isVisible('#fc-sec') && await page.isVisible('#pj-new') && await page.isVisible('#pj-quarter'));
      assert.ok(/No projects yet/.test(await page.textContent('#fc')));
      assert.strictEqual(await page.textContent('#fc-count'), '0/5 active');
      const ev = await page.textContent('#fc li.fc-ev');
      assert.ok(/Jule hygge/.test(ev) && /Køb gløgg/.test(ev) && /event · 1 open/.test(ev), ev);
      assert.ok(!('projects.json' in o.repos['overblik-data']), 'nothing written: the event is read, not copied');
    });
    await shot(page, 'r7-empty');
    errs.push(...o.errs); await o.ctx.close(); }

  // ---- his projects
  { const o = await open(browser); const page = o.page, repos = o.repos;
    await shot(page, 'r7-focus');
    await check('each active project shows its next step (the oldest of the same importance), its count and its date; one with nothing open says No next step', async () => {
      const ps = await page.$$eval('#fc li.fc-p:not(.fc-ev)', l => l.map(li => li.innerText.replace(/\s+/g, ' ')));
      assert.strictEqual(ps.length, 2, ps.join(' | '));
      assert.ok(/^Jul 2026/.test(ps[0]) && /by Sat 24 Jan · 2 open/.test(ps[0]) && /Køb gavepapir/.test(ps[0]) && /Next step · Praktisk/.test(ps[0]) && /Gifts and the julehygge sorted/.test(ps[0]), ps[0]);
      assert.ok(/^Lejligheden/.test(ps[1]) && /0 open/.test(ps[1]) && /No next step/.test(ps[1]), ps[1]);
      assert.ok(await page.$eval('#fc li.fc-p.none', li => /Lejligheden/.test(li.textContent)), 'the one with no next step is marked');
      assert.strictEqual(await page.textContent('#fc-count'), '2/5 active');
    });
    await check('Someday and Done are folded under Focus', async () => {
      assert.ok(/Someday \(1\)/.test(await page.textContent('#fc-more')) && /Done \(1\)/.test(await page.textContent('#fc-more')));
      assert.ok(!(await page.isVisible('[data-pact="pc"]')));
      await page.click('.fc-some.some summary'); assert.ok(await page.isVisible('[data-pact="pc"]'));
    });
    await check('the next step goes first within its importance in Next up too, and its row names the project', async () => {
      const prak = await page.$$eval('#groups section.group.praktisk li.item .txt', l => l.map(x => x.innerText.split('\n')[0]));
      assert.deepStrictEqual(prak.slice(0, 3), ['Sortér kvitteringer', 'Book tandlæge', 'Køb gavepapir'], prak.join(' | '));   // 27 Dec: the two that waited two weeks first, then the next step
      assert.ok(/· Jul 2026 \(next\)/.test(await page.$eval('#groups [data-edit="j2"]', b => b.textContent)));
    });
    await check('ticking the next step marks it done and the next one takes its place', async () => {
      await page.click('#fc li.fc-p .fc-n .box'); await settle(page);
      assert.ok(item(repos, 'j2').done, 'done in the hub');
      assert.ok(/Fix gave til C/.test(await page.textContent('#fc li.fc-p:first-child')) && /1 open/.test(await page.textContent('#fc li.fc-p:first-child')));
    });
    await check('+ Step: what he types next is a to-do of that project; Done ends it', async () => {
      await page.click('[data-pstep="pb"]');
      assert.ok(/Step for Lejligheden/.test(await page.textContent('#prep-bar')));
      assert.match(await page.textContent('#cap-kind'), /To-do/);
      await page.fill('#cap', 'Mål dørtrin op'); await page.press('#cap', 'Enter'); await settle(page);
      const it = hubJSON(repos, 'inbox.json').items.find(i => i.text === 'Mål dørtrin op');
      assert.ok(it && it.project === 'pb' && it.block !== 'note', JSON.stringify(it));
      assert.ok(/Mål dørtrin op/.test(await page.$eval('[data-pedit="pb"]', b => b.closest('li').textContent)), 'Lejligheden has a next step now');
      await page.click('#step-done'); assert.ok(!(await page.isVisible('#prep-bar')));
      await page.fill('#cap', 'Ring til mor i morgen'); await page.press('#cap', 'Enter'); await settle(page);
      assert.ok(!hubJSON(repos, 'inbox.json').items.find(i => i.text === 'Ring til mor i morgen').project, 'after Done no project');
    });
    await check('Claude\'s triage offers a project with one tap; Not part of it is kept and not offered again', async () => {
      await page.click('#b-toggle').catch(() => {});
      const line = await page.$eval('[data-projsug="o5"]', b => b.closest('li').textContent);
      assert.ok(/Claude: part of Lejligheden\?/.test(line), line);
      await page.click('[data-projsug="o5"][data-v="pb"]'); await settle(page);
      assert.strictEqual(item(repos, 'o5').project, 'pb');
      assert.strictEqual(await page.$$eval('[data-projsug="o5"]', l => l.length), 0);
    });
    await check('a new to-do whose words match a project is offered it at once (his answer 4), Not part of it sets noproject', async () => {
      await page.fill('#cap', 'Køb julepapir'); await page.press('#cap', 'Enter'); await settle(page);
      const it = hubJSON(repos, 'inbox.json').items.find(i => i.text === 'Køb julepapir');
      const line = await page.$eval(`[data-projsug="${it.id}"]`, b => b.closest('li').textContent);
      assert.ok(/^Part of Jul 2026\?/.test(line.trim()), line);
      await page.click(`[data-projsug="${it.id}"][data-v="no"]`); await settle(page);
      assert.strictEqual(item(repos, it.id).noproject, true);
      assert.strictEqual(await page.$$eval(`[data-projsug="${it.id}"]`, l => l.length), 0);
      assert.strictEqual(await page.$$eval('[data-projsug="o4"], [data-projsug="o1"], [data-projsug="o2"]', l => l.length), 0, 'nothing offered where the words do not match');
    });
    await check('the edit form has the project: set one, clear it (noproject)', async () => {
      await page.click('[data-edit="o4"]');
      assert.ok(await page.isVisible('#e-project'));
      assert.deepStrictEqual(await page.$$eval('#e-project option', l => l.map(o => o.textContent)), ['No project', 'Jul 2026', 'Lejligheden', 'Cyklerne (someday)']);
      await page.selectOption('#e-project', 'pc'); await page.click('#e-save'); await settle(page);
      assert.strictEqual(item(repos, 'o4').project, 'pc');
      await page.click('[data-edit="o4"]'); await page.selectOption('#e-project', ''); await page.click('#e-save'); await settle(page);
      const o4 = item(repos, 'o4'); assert.ok(!o4.project && o4.noproject === true, JSON.stringify(o4));
    });
    await check('+ Project with name, outcome and date; a sixth active one asks which goes to Someday', async () => {
      const add = async (name, out) => { await page.click('#pj-new'); await page.fill('#pj-name', name); await page.fill('#pj-out', out); await page.click('#pj-save'); await settle(page); };
      await add('Far', 'Agree what we do with him');
      await page.click('#pj-new'); await page.fill('#pj-name', '2027 focus'); await page.fill('#pj-out', 'Know what I put my time into'); await page.fill('#pj-by', '2026-01-31'); await page.click('#pj-save'); await settle(page);
      await add('Brødredag', 'A day booked');
      const p = hubJSON(repos, 'projects.json').items.find(x => x.name === '2027 focus');
      assert.ok(p && p.status === 'active' && p.by === '2026-01-31' && p.outcome === 'Know what I put my time into' && /^p-/.test(p.id) && p.moves.length === 1, JSON.stringify(p));
      assert.strictEqual(await page.textContent('#fc-count'), '5/5 active');
      await add('Svømning', 'Swim twice a week');
      const ask = await page.textContent('#fc .fc-ask');
      assert.ok(/Five is the most\. Which goes to Someday for “Svømning”\?/.test(ask), ask);
      assert.strictEqual(hubJSON(repos, 'projects.json').items.find(x => x.name === 'Svømning').status, 'someday', 'it waits in Someday until he picks');
      await page.click('[data-pswap="pb"]'); await settle(page);
      assert.strictEqual(proj(repos, 'pb').status, 'someday'); assert.strictEqual(hubJSON(repos, 'projects.json').items.find(x => x.name === 'Svømning').status, 'active');
      assert.deepStrictEqual(proj(repos, 'pb').moves.map(m => m.to), ['someday']);
      await page.click('.fc-some.some summary').catch(() => {}); if (!(await page.isVisible('[data-pact="pc"]'))) await page.click('.fc-some.some summary');
      await page.click('[data-pact="pc"]'); await settle(page);
      await page.click('[data-pswap=""]'); await settle(page);
      assert.strictEqual(proj(repos, 'pc').status, 'someday', 'Keep in Someday');
      assert.strictEqual(await page.textContent('#fc-count'), '5/5 active');
    });
    await check('editing a project: rename, Someday, Done (folded under Done), Drop (gone, kept as a flag in the file)', async () => {
      await page.click('[data-pedit="pa"]'); await page.fill('#pj-name', 'Jul'); await page.click('#pj-save'); await settle(page);
      assert.strictEqual(proj(repos, 'pa').name, 'Jul');
      await page.click('[data-pedit="pa"]'); await page.click('[data-pst="done"]'); await settle(page);
      assert.ok(proj(repos, 'pa').status === 'done' && proj(repos, 'pa').doneAt);
      assert.ok(/Done \(2\)/.test(await page.textContent('#fc-more')));
      const far = hubJSON(repos, 'projects.json').items.find(x => x.name === 'Far');
      await page.click(`[data-pedit="${far.id}"]`); await page.click('[data-pst="drop"]'); await settle(page);
      assert.strictEqual(hubJSON(repos, 'projects.json').items.find(x => x.id === far.id).dropped, true);
      assert.strictEqual(await page.$$eval(`[data-pedit="${far.id}"]`, l => l.length), 0);
      assert.ok(!/Jul \(next\)/.test(await page.textContent('#groups')), 'a done project gives no next step');
    });
    await check('search finds a project, and a to-do by its project\'s name', async () => {
      await page.evaluate(() => document.activeElement && document.activeElement.blur());
      await page.keyboard.press('Meta+k'); await page.fill('#q', 'lejligheden');
      const gs = await page.$$eval('#q-res .q-g', l => l.map(g => g.dataset.qg + ': ' + g.textContent));
      assert.ok(gs.some(g => /^project: .*Lejligheden/.test(g)) && gs.some(g => /^todo: .*(Book tandlæge|Mål dørtrin op)/.test(g)), gs.join(' | '));
      await page.keyboard.press('Escape');
    });
    await check('the quarter review: in the first three weeks of January it is 2025-Q4; the prompt holds the weeks, the to-dos and the projects; the outcome goes to tuning/, appended', async () => {
      await page.click('#pj-quarter');
      const url = await page.evaluate(() => window.__opened[0]); assert.ok(url && url.startsWith('https://claude.ai/new?q='));
      const q = decodeURIComponent(url.split('?q=')[1]);
      for (const want of ['2025-Q4 (2025-10-01 to 2025-12-31)', 'Weeks logged: 2', '2025-W50: Work 40 h, Sport 12 h; themes upkeep 1.3 of 2.5 h', 'Average per week (2 weeks): Work 39 h, Sport 10 h',
        'Smid juletræet ud', 'Projects active now:', 'Projects started:', 'at most six short lines'])
        assert.ok(q.includes(want), want + ' in ' + q);
      assert.ok(/Moved to someday: none\. Someday now: Lejligheden, Cyklerne\./.test(q) && /To-dos: \d+ in, \d+ done, 2 dropped, \d+ open now\./.test(q), q.split('\n').slice(-6).join(' / '));
      await page.fill('#pq-text', 'Kept the weeks.\nPark the bikes.'); await page.click('#pq-save'); await settle(page);
      const md = o.repos['overblik-data']['tuning/2025-Q4-review.md'];
      assert.ok(md && md.startsWith('# Quarter review 2025-Q4') && /## 2026-01-06\n\nKept the weeks\.\nPark the bikes\.\n$/.test(md), md);
      assert.ok(/2025-Q4 review saved 2026-01-06/.test(await page.textContent('#fc-foot')));
      await page.click('#pj-quarter'); await page.fill('#pq-text', 'Second thought.'); await page.click('#pq-save'); await settle(page);
      const md2 = o.repos['overblik-data']['tuning/2025-Q4-review.md'];
      assert.ok(md2.includes('Park the bikes.') && /Second thought\.\n$/.test(md2) && md2.split('## 2026-01-06').length === 3, md2);
    });
    await shot(page, 'r7-after');
    errs.push(...o.errs); await o.ctx.close(); }

  // ---- a quarter review written offline waits on the device
  { const o = await open(browser); const page = o.page;
    await check('a quarter review saved offline waits on the device and goes with the next sync', async () => {
      const down = r => r.abort(); await o.ctx.route('https://api.github.com/**', down);   // the network is gone
      await page.click('#pj-quarter'); await page.fill('#pq-text', 'Offline outcome.'); await page.click('#pq-save'); await page.waitForTimeout(400);
      assert.ok(/waiting to sync/.test(await page.textContent('#fc-foot')));
      assert.ok(!o.repos['overblik-data']['tuning/2025-Q4-review.md']);
      await o.ctx.unroute('https://api.github.com/**', down); await page.evaluate(() => sync('retry')); await settle(page);
      assert.ok(/Offline outcome\./.test(o.repos['overblik-data']['tuning/2025-Q4-review.md'] || ''));
    });
    errs.push(...o.errs); await o.ctx.close(); }

  // ---- in a quarter's own weeks
  { const o = await open(browser, { time: '2026-02-10T18:00:00+01:00' }); const page = o.page;
    await check('from the fourth week of a quarter the review is of that quarter', async () => {
      await page.click('#pj-quarter'); const q = decodeURIComponent((await page.evaluate(() => window.__opened[0])).split('?q=')[1]);
      assert.ok(q.includes('2026-Q1 (2026-01-01 to 2026-03-31)') && q.includes('Weeks logged: 0'), q.slice(0, 200));
    });
    errs.push(...o.errs); await o.ctx.close(); }

  // ---- the desk
  { const o = await open(browser, { width: 1280 }); const page = o.page;
    await shot(page, 'r7-desk');
    await check('at 1280 px Focus is at the top of the To-dos column on the desk, and + Step works there', async () => {
      assert.ok(await page.isVisible('#desk'));
      assert.strictEqual(await page.$eval('#fc-sec', el => el.closest('.col').id), 'col-plan');
      const first = await page.$eval('#col-plan', c => c.querySelector('section:not([hidden])').id); assert.strictEqual(first, 'fc-sec');
      await page.click('[data-pstep="pa"]'); await page.keyboard.type('Pak gaver ind'); await page.keyboard.press('Enter'); await settle(page);
      assert.strictEqual(hubJSON(o.repos, 'inbox.json').items.find(i => i.text === 'Pak gaver ind').project, 'pa');
    });
    errs.push(...o.errs); await o.ctx.close(); }

  await check('no page errors', async () => { assert.deepStrictEqual(errs, []); });
  await browser.close();
  console.log(results.join('\n')); console.log(`\n${results.length - failed} of ${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})();
