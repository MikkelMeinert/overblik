// R6 of the roadmap (12 Dec 2026): the idea and reading loop. The mentor card (mentor.json, written by the Friday task) on the
// Saturday Tankebænken row and at the top of Ideas, quoting his own material from the ids it names; an idea's outcome after
// Discuss with Claude; one thing from a reading; the book page; currently reading on the evening Læsning row; and the
// fields R6 adds surviving the old Tankebænken app's merge. Made-up data (tests/_r4_data.js plus a Saturday template).
// Run: node tests/test_r6.js   (exit code 0 = all passed). SHOT_DIR=/path saves screenshots.
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');
const { mockRepos, CFG } = require('./_r4_data');
const oldTb = require('./fixtures/tb_v113_merge');
const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
const SHOT = process.env.SHOT_DIR;

const ALL = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const TEMPLATE = { version: 1, anchor_a_monday: '2026-01-05', events: [
  { name: 'Meditation', kind: 'quiet', source: 'Hjem', days: ALL, start: '07:00', end: '07:10' },
  { name: 'Tankebænken', kind: 'block', source: 'Læsning', days: ['sat'], start: '10:00', end: '11:20' },
  { name: 'Læsning', kind: 'quiet', source: 'Læsning · 30 min', days: ALL, start: '21:00', end: '21:30' } ] };
// Written on Friday 9 Jan 2026 at 19:20. q-0099 does not exist: that reference is left out. The link names an idea and a note.
const MENTOR = { version: 1, generated: '2026-01-09T19:20:00+01:00', week: '2026-W02', from: '2026-01-03', to: '2026-01-09',
  questions: [
    { text: 'What would you stop doing first if attention really ran out at noon?', refs: [{ kind: 'idea', id: 'q-0001' }, { kind: 'idea', id: 'q-0099' }] },
    { text: 'What did the long walks give you that the week did not?', refs: [{ kind: 'journal', id: 'j-0003' }] } ],
  link: { text: 'Both are about what a quiet morning is for.', refs: [{ kind: 'idea', id: 'q-0001' }, { kind: 'note', id: 'n1' }] },
  book: { id: 'b-0002', why: 'a slow novel for a slow week', refs: [] } };

async function open(browser, time, { width = 390, mentor = MENTOR, prep } = {}){
  const { handler, repos } = mockRepos(), errs = [];
  repos['overblik-data']['template.json'] = JSON.stringify(TEMPLATE);
  if (mentor) repos['overblik-data']['mentor.json'] = JSON.stringify(mentor);
  if (prep) prep(repos);
  const ctx = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB' });
  await ctx.clock.install({ time: new Date(time) });
  await ctx.route('https://api.github.com/**', handler);
  await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(APP);
  await page.evaluate(cfg => localStorage.setItem('overblik.cfg', JSON.stringify(cfg)), CFG);
  await page.reload();
  await settle(page);
  return { ctx, page, errs, repos };
}
async function settle(page){
  await page.waitForTimeout(300);
  await page.waitForFunction(() => !tbBusy && !/syncing/.test(document.getElementById('status').textContent), null, { timeout: 8000 });
  await page.waitForTimeout(150);
}
const tbState = repos => JSON.parse(repos['tankebaenken-data']['state.json']);
const ideasPane = async page => { await page.click('#tabs [data-tab="tb"]'); await page.click('.tb-tabs [data-tb="ideas"]'); };
const readPane = async page => { await page.click('#tabs [data-tab="tb"]'); await page.click('.tb-tabs [data-tb="read"]'); };
const shot = async (page, name) => { if (SHOT) await page.screenshot({ path: path.join(SHOT, name), fullPage: true }); };

(async () => {
  const results = []; let failed = 0; const errs = [];
  const check = async (name, fn) => {
    try { await fn(); results.push('ok    ' + name); }
    catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n').slice(0, 8).join(' ')); }
  };
  const browser = await chromium.launch();
  const SAT = '2026-01-10T10:30:00+01:00';

  // ---- the mentor card
  let o = await open(browser, SAT);
  await check('Ideas opens on the mentor card: two questions, the link and the book, his own material quoted from the ids', async () => {
    const page = o.page; await ideasPane(page);
    assert.ok(await page.isVisible('#tb-mentor'));
    const t = await page.innerText('#tb-mentor');
    assert.ok(t.includes('What would you stop doing first'), 'question 1'); assert.ok(t.includes('What did the long walks give you'), 'question 2');
    assert.ok(t.includes('Attention as a budget you spend before noon'), 'the idea quoted from q-0001');
    assert.ok(t.includes('A quiet Sunday with long walks by the lakes.'), 'the journal entry quoted from j-0003');
    assert.ok(t.includes('Snow on the roofs this morning'), 'the note quoted from n1');
    assert.ok(t.includes('The Quiet Orchard') && t.includes('a slow novel'), 'the book from his library');
    assert.strictEqual(await page.$$eval('#tb-mentor [data-mtwrite]', l => l.length), 2);
    const href = await page.getAttribute('#tb-mentor a[data-mtdisc]', 'href');
    const prompt = decodeURIComponent(href.split('?q=')[1]);
    assert.ok(prompt.includes('Attention as a budget') && prompt.includes('Snow on the roofs') && prompt.includes('quiet morning'), 'the link prompt carries both texts and why');
    assert.ok(!t.includes('q-0099'));
    await shot(page, 'r6_ideas_mentor.png');
  });
  await check('on the Saturday Tankebænken row of Today the card shows without the quotes', async () => {
    const page = o.page; await page.click('#tabs [data-tab="today"]');
    const row = page.locator('#tl li', { hasText: 'Tankebænken' });
    const t = await row.innerText();
    assert.ok(t.includes('Mentor') && t.includes('What would you stop doing first') && t.includes('The Quiet Orchard'));
    assert.ok(!t.includes('Attention as a budget'), 'no quotes on the row');
    await shot(page, 'r6_today_row.png');
  });
  await check('Write on a question opens the journal with "Mentor · <question>" as the where-line, and the entry keeps it', async () => {
    const page = o.page;
    await page.locator('#tl li', { hasText: 'Tankebænken' }).locator('[data-mtwrite="1"]').click();
    await page.waitForTimeout(150);
    assert.ok(await page.isVisible('#tb-j-text'));
    assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'tb-j-text');
    assert.strictEqual(await page.inputValue('#tb-j-where'), 'Mentor · What did the long walks give you that the week did not?');
    await page.fill('#tb-j-text', 'Room to think without a list.');
    await page.click('#tb-j-save'); await settle(page);
    const md = o.repos['tankebaenken-data']['journal/2026-01.md'];
    assert.ok(md.includes('*Mentor · What did the long walks give you that the week did not?*\n\nRoom to think without a list.'), md.slice(-200));
  });
  await check('the book on the card opens its page in Read', async () => {
    const page = o.page; await ideasPane(page);
    await page.click('#tb-mentor [data-tbpage="b-0002"]'); await page.waitForTimeout(100);
    assert.ok(await page.isVisible('#tb-book'));
    assert.ok((await page.innerText('#tb-book')).includes('The Quiet Orchard'));
  });
  errs.push(...o.errs); await o.ctx.close();

  await check('no card from a week ago, none from an empty week, none without the file; a link with a missing half is left out', async () => {
    for (const [mentor, time, want] of [[MENTOR, '2026-01-18T10:30:00+01:00', false], [{ ...MENTOR, questions: [], link: null, book: null, empty: true }, SAT, false], [null, SAT, false],
      [{ ...MENTOR, questions: [], book: null, link: { text: 'x', refs: [{ kind: 'idea', id: 'q-0001' }, { kind: 'note', id: 'gone' }] } }, SAT, false]]) {
      const x = await open(browser, time, { mentor });
      await ideasPane(x.page);
      assert.strictEqual(await x.page.isVisible('#tb-mentor'), want, JSON.stringify([time, mentor && mentor.empty]));
      errs.push(...x.errs); await x.ctx.close();
    }
  });

  // ---- an idea's outcome
  o = await open(browser, SAT);
  await check('Discuss with Claude marks the idea discussed, and it offers Paste outcome; the prompt asks for three lines', async () => {
    const page = o.page; await ideasPane(page);
    assert.strictEqual(await page.$$eval('#tb-i-list [data-tbout]', l => l.length), 0, 'nothing to paste before a discussion');
    const a = page.locator('#tb-i-list a[data-tbdisc="q-0001"]');
    const prompt = decodeURIComponent((await a.getAttribute('href')).split('?q=')[1]);
    assert.ok(/three short lines/.test(prompt) && /next question/.test(prompt));
    await page.evaluate(() => document.querySelector('#tb-i-list a[data-tbdisc="q-0001"]').addEventListener('click', e => e.preventDefault(), { once: true }));
    await a.click(); await settle(page);
    const q = tbState(o.repos).quarry.find(x => x.id === 'q-0001');
    assert.ok(q.discussed, 'discussed on the idea in state.json'); assert.strictEqual(q.status, 'open');
    assert.ok(await page.isVisible('#tb-i-list [data-tbout="q-0001"]'));
  });
  await check('a pasted outcome is kept on the idea, shown under it, and the idea is worked; the next prompt starts from it', async () => {
    const page = o.page;
    await page.click('#tb-i-list [data-tbout="q-0001"]'); await page.waitForTimeout(100);
    assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'tb-out-text');
    await page.fill('#tb-out-text', '  Attention is spent, not stored.\n\nKeep it: it explains my afternoons.\n  What do I do before noon that could wait?  ');
    await page.click('[data-tboutsave="q-0001"]'); await settle(page);
    const q = tbState(o.repos).quarry.find(x => x.id === 'q-0001');
    assert.strictEqual(q.outcome, 'Attention is spent, not stored.\nKeep it: it explains my afternoons.\nWhat do I do before noon that could wait?');
    assert.strictEqual(q.status, 'worked'); assert.ok(q.outcomeAt);
    assert.ok((await page.innerText('#tb-i-list')).includes('Attention is spent, not stored.'));
    const prompt = decodeURIComponent((await page.getAttribute('#tb-i-list a[data-tbdisc="q-0001"]', 'href')).split('?q=')[1]);
    assert.ok(prompt.includes('Where we got to last time') && prompt.includes('Attention is spent'));
    assert.ok(await page.isVisible('[data-tbout="q-0001"]') && /Edit outcome/.test(await page.innerText('[data-tbout="q-0001"]')));
    await shot(page, 'r6_outcome.png');
  });

  // ---- reading: one thing, the book page, an idea from a note
  await check('after Log, one thing from the reading is kept on the session, and shows in the list', async () => {
    const page = o.page; await readPane(page);
    await page.selectOption('#tb-r-book', 'b-0001'); await page.click('#tb-r-log'); await settle(page);
    assert.ok(await page.isVisible('#tb-r-done form.tb-one'));
    await page.fill('#tb-r-done input.one', 'Habits die at transitions, not from friction');
    await page.press('#tb-r-done input.one', 'Enter'); await settle(page);
    const r = tbState(o.repos).readingLog.find(x => x.note);
    assert.ok(r && r.note === 'Habits die at transitions, not from friction' && r.bookId === 'b-0001' && r.id === 'r-0002', JSON.stringify(r));
    assert.ok((await page.innerText('#tb-r-done')).includes('Habits die at transitions'));
    assert.ok((await page.innerText('#tb-r-list')).includes('Habits die at transitions'));
  });
  await check('the book page: sessions with their notes, started from the first session, Make it an idea, finished when read', async () => {
    const page = o.page;
    await page.click('#tb-r-list [data-tbpage="b-0001"] >> nth=0'); await page.waitForTimeout(100);
    const t = await page.innerText('#tb-book');
    assert.ok(t.includes('Made-up Book') && t.includes('started Mon 5 Jan') && t.includes('2 sessions, 50 min') && t.includes('Habits die at transitions'), t);
    await page.click('#tb-book [data-rdidea]'); await settle(page);
    const idea = tbState(o.repos).quarry.find(x => x.fromReading);
    assert.ok(idea && idea.text === 'Habits die at transitions, not from friction' && idea.fromReading === 'r-0002' && idea.source === 'Reading · Made-up Book', JSON.stringify(idea));
    assert.ok((await page.innerText('#tb-book')).includes('made an idea'));
    await page.selectOption('#tb-book select[data-tbstatus]', 'done'); await settle(page);
    const b = tbState(o.repos).books.find(x => x.id === 'b-0001');
    assert.strictEqual(b.finished, '2026-01-10'); assert.strictEqual(b.status, 'done');
    assert.ok((await page.innerText('#tb-book')).includes('finished Sat 10 Jan'));
    await shot(page, 'r6_book.png');
    await page.click('#tb-book [data-bkclose]'); await page.waitForTimeout(80);
    assert.ok(!(await page.isVisible('#tb-book')));
  });
  await check('a book on the shelf set to reading gets started today', async () => {
    const page = o.page; await page.fill('#tb-lib-q', 'orchard'); await page.waitForTimeout(80);
    await page.selectOption('#tb-lib select[data-tbstatus="b-0002"]', 'reading'); await settle(page);
    const b = tbState(o.repos).books.find(x => x.id === 'b-0002');
    assert.strictEqual(b.started, '2026-01-10'); assert.ok(!b.finished);
  });
  await check('search finds a reading note and an outcome', async () => {
    const page = o.page;
    await page.keyboard.press('Escape'); await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press('Meta+k'); await page.waitForTimeout(80);
    await page.fill('#q', 'transitions friction'); await page.waitForTimeout(150);
    assert.ok((await page.innerText('#q-res')).includes('Made-up Book'));
    await page.fill('#q', 'afternoons'); await page.waitForTimeout(150);
    assert.ok((await page.innerText('#q-res')).includes('Attention as a budget'));
    await page.keyboard.press('Escape');
  });
  errs.push(...o.errs); await o.ctx.close();

  // ---- the evening Læsning row
  await check('before 21:00 the Læsning row says Log reading; once it has started, Read N min of the book being read, in one tap', async () => {
    let x = await open(browser, '2026-01-10T20:30:00+01:00', { mentor: null });
    let row = x.page.locator('#tl li', { hasText: 'Læsning · 30' });
    assert.ok((await row.innerText()).includes('Log reading')); assert.strictEqual(await row.locator('[data-lsread]').count(), 0);
    errs.push(...x.errs); await x.ctx.close();
    x = await open(browser, '2026-01-10T21:40:00+01:00', { mentor: null }); const page = x.page;
    row = page.locator('#tl li', { hasText: 'Læsning · 30' });
    assert.ok((await row.locator('[data-lsread]').innerText()).includes('Read 25 min of Made-up Book'));
    await row.locator('[data-lsread]').click(); await settle(page);
    const r = tbState(x.repos).readingLog.find(s => s.id === 'r-0002');
    assert.ok(r && r.minutes === 25 && r.bookId === 'b-0001' && r.date === '2026-01-10' && r.at === '2026-01-10T20:00:00.000Z', JSON.stringify(r));
    const log = JSON.parse(x.repos['overblik-data']['log.json']).days['2026-01-10'];
    const e = Object.values(log).find(v => v.name === 'Læsning');
    assert.ok(e && e.status === 'done' && e.from === 'reading', JSON.stringify(log));
    await page.fill('#tl input.one', 'The orchard chapter was slow');
    await page.locator('#tl form.tb-one button').click(); await settle(page);
    assert.strictEqual(tbState(x.repos).readingLog.find(s => s.id === 'r-0002').note, 'The orchard chapter was slow');
    assert.ok((await page.locator('#tl li', { hasText: 'Læsning · 30' }).innerText()).includes('The orchard chapter was slow'));
    await shot(page, 'r6_laesning.png');
    errs.push(...x.errs); await x.ctx.close();
  });

  // ---- the desk
  await check('at 1280 px the card sits at the top of Ideas on the desk, and Write goes to the writing pane', async () => {
    const x = await open(browser, SAT, { width: 1280 }); const page = x.page;
    assert.ok(await page.isVisible('#desk'));
    await page.click('.tb-tabs [data-tb="ideas"]'); await page.waitForTimeout(80);
    assert.ok(await page.isVisible('#tb-mentor'));
    await page.click('#tb-mentor [data-mtwrite="0"]'); await page.waitForTimeout(150);
    assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'tb-j-text');
    assert.strictEqual(await page.$eval('#tb-journal', el => !!el.closest('#col-write')), true, 'the editor is in the writing pane');
    assert.ok((await page.inputValue('#tb-j-where')).startsWith('Mentor · What would you stop'));
    await shot(page, 'r6_desk.png');
    errs.push(...x.errs); await x.ctx.close();
  });

  // ---- the old app
  await check('the fields R6 adds survive the old Tankebænken app\'s merge, from either side', async () => {
    const mine = { quarry: [{ id: 'q-0001', text: 'x', status: 'worked', discussed: 'A', outcome: 'three\nlines\nhere', outcomeAt: 'B', updatedAt: '2026-01-10T10:00:00Z' },
        { id: 'q-0002', text: 'y', status: 'open', fromReading: 'r-0002', updatedAt: '2026-01-10T10:00:00Z' }],
      books: [{ id: 'b-0001', title: 't', status: 'done', started: '2026-01-05', finished: '2026-01-10', updatedAt: '2026-01-10T10:00:00Z' }],
      readingLog: [{ id: 'r-0002', bookId: 'b-0001', minutes: 25, note: 'one thing', updatedAt: '2026-01-10T10:00:00Z' }], stones: [], counters: {} };
    const old = { quarry: [{ id: 'q-0001', text: 'x', status: 'open', updatedAt: '2026-01-03T10:00:00Z' }], books: [{ id: 'b-0001', title: 't', status: 'reading', updatedAt: '2026-01-01T10:00:00Z' }],
      readingLog: [], stones: [], counters: {}, journal: {}, sync: {} };
    for (const out of [oldTb.stateForRemote(oldTb.mergeState(old, mine)), oldTb.stateForRemote(oldTb.mergeState(oldTb.mergeState(old, mine), mine))]) {
      const q = out.quarry.find(x => x.id === 'q-0001'), q2 = out.quarry.find(x => x.id === 'q-0002'), b = out.books[0], r = out.readingLog[0];
      assert.deepStrictEqual([q.discussed, q.outcome, q.outcomeAt, q2.fromReading, b.started, b.finished, r.note], ['A', 'three\nlines\nhere', 'B', 'r-0002', '2026-01-05', '2026-01-10', 'one thing']);
    }
    // and a top-level key would not survive, which is why R6 adds none
    assert.strictEqual(oldTb.mergeState({ quarry: [] }, { quarry: [], mentor: {} }).mentor, undefined);
  });

  await check('no page errors', async () => { assert.deepStrictEqual(errs, []); });
  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${results.length - failed} of ${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})();
