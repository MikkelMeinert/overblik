// Tankebænken folded into Overblik: journal, reading and ideas against a mocked tankebaenken-data repo in the old
// app's format. Made-up entries. Run: node tests/test_tb.js        (exit code 0 = all checks passed)
const { chromium } = require('playwright');
const assert = require('assert');
const pick = require('./_pick');   // R2: the chips sit behind the label
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
const CFG = { owner: 'someone', repo: 'overblik-data', branch: 'main', token: 'github_pat_TEST', tbRepo: 'tankebaenken-data' };
const ALL = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const TEMPLATE = { version: 1, anchor_a_monday: '2026-01-05', events: [
  { name: 'Tankebænken', kind: 'quiet', source: 'Læsning', days: ALL, start: '20:40', end: '21:30' },
  { name: 'Læsning', kind: 'quiet', source: 'Læsning · 30 min', days: ALL, start: '21:00', end: '21:30' } ] };
const STATE = { version: 1, appVersion: '1.1.1', stones: [], quarry: [
  { id: 'q-0016', createdAt: '2026-01-02T09:00:00.000Z', updatedAt: '2026-01-02T09:00:00.000Z', text: 'An old idea', source: 'At the office', parentStoneId: null, status: 'open', benchedAsStoneId: null } ],
  books: [ { id: 'b-0006', title: 'Kongens fald', author: 'J. V. Jensen', kind: 'easy', status: 'reading', earnedBy: null, addedAt: '2026-01-01T10:00:00.000Z', updatedAt: '2026-01-01T10:00:00.000Z' } ],
  readingLog: [ { id: 'r-0001', date: '2026-01-03', bookId: 'b-0006', minutes: 25 }, { id: 'r-0000', date: '2025-12-31', bookId: 'b-0006', minutes: 20 } ],
  counters: { stone: 2, quarry: 16, book: 6, reading: 1, journal: 7 }, settings: { weeklyReadingTarget: 2 }, backup: {} };
const JOURNAL = '# January 2026\n\n## 2026-01-04 21:10 · j-0007\n\nWritten on the Mac, by hand.\n';

(async () => {
  const results = []; let failed = 0;
  const check = async (name, fn) => {
    try { await fn(); results.push('ok    ' + name); }
    catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n')[0]); }
  };
  // practice.json as written in December: the app now loads only January's journal, so 31 Dec's journal count must stay.
  const PRACTICE = { updated: '2025-12-31T22:00:00.000Z', days: { '2025-12-31': { journal: 2, reading_min: 20, reading_sessions: 1, ideas: 0 } } };
  const repos = { 'overblik-data': { 'template.json': JSON.stringify(TEMPLATE), 'practice.json': JSON.stringify(PRACTICE) }, 'tankebaenken-data': { 'state.json': JSON.stringify(STATE), 'journal/2026-01.md': JOURNAL } };
  let n = 0; const puts = [];
  const handler = async route => {
    const req = route.request(); const u = new URL(req.url()); const repo = u.pathname.split('/')[3]; const p = u.pathname.split('/contents/')[1];
    const store = repos[repo] || {}; const sha = k => 'sha-' + repo + '-' + k + '-' + (store['_v' + k] || 0);
    if (req.method() === 'GET') {
      if (store[p] === undefined) return route.fulfill({ status: 404, body: '{}' });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: sha(p), content: Buffer.from(store[p]).toString('base64') }) });
    }
    const body = JSON.parse(req.postData());
    if (slowMs && p === 'state.json') await new Promise(r => setTimeout(r, slowMs));   // a slow network: taps land while a sync is on its way
    if (store[p] !== undefined && body.sha !== sha(p)) return route.fulfill({ status: 409, body: '{}' });
    store[p] = Buffer.from(body.content, 'base64').toString('utf8'); store['_v' + p] = (store['_v' + p] || 0) + 1; puts.push(repo + ':' + p + ': ' + body.message);
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: { sha: sha(p) } }) });
  };
  const errs = []; let slowMs = 0;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 400, height: 1400 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB' });
  await require('./_all_pages')(ctx);
  await ctx.clock.install({ time: new Date('2026-01-06T20:45:00+01:00') });
  await ctx.route('https://api.github.com/**', handler);
  await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(APP);
  await page.evaluate(cfg => localStorage.setItem('overblik.cfg', JSON.stringify(cfg)), CFG);
  const idle = async () => { await page.waitForTimeout(400); await page.waitForFunction(() => !tbBusy && !/syncing/.test(document.getElementById('status').textContent), null, { timeout: 5000 }); };
  await page.reload(); await idle();
  const state = () => JSON.parse(repos['tankebaenken-data']['state.json']);
  // reading since 28 Nov: one duration on a slider (or -5/+5), then one Log button
  const dial = n => page.$eval('#tb-r-min', (e, v) => { e.value = String(v); e.dispatchEvent(new Event('input', { bubbles: true })); }, n);
  const logRead = async n => { await dial(n); await page.click('#tb-r-log'); };

  await check('the evening Tankebænken row offers journal, read or an idea', async () => {
    const b = await page.$$eval('#tl [data-tbgo]', els => els.map(e => e.textContent));
    assert.deepStrictEqual(b, ['Journal', 'Read', 'Work an idea', 'Log reading'], 'the evening reading row (29 Nov) has one button');
    await page.click('#tl [data-tbgo="read"]');
    assert.strictEqual(await page.$eval('#tb-read', e => e.hidden), false);
    await page.click('#tl [data-tbgo="journal"]');
  });
  await check('the evening Læsning row opens the reading log', async () => {
    await page.click('#tl button:text-is("Log reading")');
    assert.strictEqual(await page.$eval('#tb-read', e => e.hidden), false);
    await page.click('#tl [data-tbgo="journal"]');
  });
  await check('this month\'s journal is read from the file, hand-written entries included', async () => {
    assert.match(await page.textContent('#tb-j-list'), /Written on the Mac, by hand\./);
  });
  await page.fill('#tb-j-text', 'A thought about roles.'); await page.fill('#tb-j-where', 'couch'); await page.click('#tb-j-save'); await idle();
  await check('a journal entry is appended in the old format, numbered after the highest id in the file', async () => {
    assert.strictEqual(repos['tankebaenken-data']['journal/2026-01.md'], JOURNAL + '\n## 2026-01-06 20:45 · j-0008\n\n*couch*\n\nA thought about roles.\n');
    assert.strictEqual(state().counters.journal, 8);
  });
  await page.fill('#cap', 'Why do roles feel heavier at work?'); await pick(page, 'idea'); await page.press('#cap', 'Enter'); await idle();
  await check('the Idé chip puts an idea in the quarry, not a to-do in the inbox', async () => {
    const q = state().quarry.find(x => x.text === 'Why do roles feel heavier at work?');
    assert.ok(q, 'in state.json'); assert.strictEqual(q.id, 'q-0017'); assert.strictEqual(q.status, 'open');
    assert.ok(state().quarry.find(x => x.id === 'q-0016'), 'the old idea stays');
    const inbox = repos['overblik-data']['inbox.json'];
    assert.ok(!inbox || !inbox.includes('heavier'), 'not in the inbox');
  });
  await page.click('.tb-tabs [data-tb="read"]');
  await page.click('.tb-add summary');
  await page.fill('#tb-b-title', 'Asylums'); await page.fill('#tb-b-author', 'Goffman'); await page.selectOption('#tb-b-status', 'reading'); await page.click('#tb-b-add');
  await page.selectOption('#tb-r-book', { label: 'Asylums (reading)' }); await logRead(25); await idle();
  await check('a new book and a session on it in one sync: the book gets its id and the log follows it', async () => {
    const b = state().books.find(x => x.title === 'Asylums');
    assert.strictEqual(b.id, 'b-0007'); assert.strictEqual(b.owned, true); assert.strictEqual(b.kind, 'thinking');
    const r = state().readingLog.find(x => x.minutes === 25 && x.date === '2026-01-06');
    assert.strictEqual(r.bookId, 'b-0007'); assert.strictEqual(r.id, 'r-0002');
    assert.deepStrictEqual(state().counters, { stone: 2, quarry: 17, book: 7, reading: 2, journal: 8 });
  });
  await page.selectOption('#tb-r-book', { label: 'Kongens fald (reading)' });
  await check('the dial starts at what he last logged for the book, and moves by 5 minutes', async () => {
    assert.strictEqual(await page.$eval('#tb-r-min', e => e.value), '25', 'Kongens fald: 25 min in the made-up log');
    await page.click('#tb-r-up'); await page.click('#tb-r-up');
    assert.strictEqual(await page.textContent('#tb-r-val'), '35 min'); assert.strictEqual(await page.textContent('#tb-r-log'), 'Log 35 min');
    await page.click('#tb-r-dn'); assert.strictEqual(await page.textContent('#tb-r-val'), '30 min');
    await dial(75); assert.strictEqual(await page.textContent('#tb-r-val'), '1 h 15 min');
  });
  await logRead(45); await idle();
  await check('a log says what was logged, when, and that it is saved, with an undo', async () => {
    assert.match(await page.textContent('#tb-r-done'), /^Logged45 min of Kongens fald at 20:4\d · savedUndoKeep$/);   // R6: the line ends in "One thing from this" (its Keep button)
    assert.match(await page.textContent('#tb-r-list li:first-child'), /^Today 20:4\dKongens fald: 45 minRemove$/, 'the newest session first, with its time');
  });
  if (process.env.SHOT_LOG) await (await page.$('#tb-read')).screenshot({ path: process.env.SHOT_LOG });   // the line after a log
  await check('the same book again within 15 minutes needs a second tap (his triple log of 28 Nov)', async () => {
    const n0 = state().readingLog.length; await page.click('#tb-r-log'); await idle();
    assert.strictEqual(state().readingLog.length, n0, 'nothing logged on the first tap');
    assert.match(await page.textContent('#tb-r-done'), /^Already logged45 min of Kongens fald at 20:4\d\. Tap again/);
    assert.strictEqual(await page.textContent('#tb-r-log'), 'Log again: 45 min');
    await page.click('#tb-r-log'); await idle();
    assert.strictEqual(state().readingLog.filter(x => x.bookId === 'b-0006' && x.minutes === 45).length, 2, 'the second tap logs');
  });
  await check('a session is removed with one tap: a tombstone in state.json, gone from lists and counts', async () => {
    await page.click('#tb-r-done [data-tbrdel]'); await idle();
    const k = state().readingLog.filter(x => x.bookId === 'b-0006' && x.date === '2026-01-06');
    assert.deepStrictEqual(k.map(x => [x.minutes, !!x.deleted]).sort(), [[0, true], [45, false]]);
    assert.strictEqual(await page.textContent('#tb-r-done'), '');
    assert.strictEqual((await page.$$('#tb-r-list li')).length, 4, 'four live sessions, the removed one left out');
  });
  await check('fiction is logged too (his call, 21 Nov)', async () => {
    assert.ok(state().readingLog.find(x => x.bookId === 'b-0006' && x.minutes === 45));
    assert.match(await page.textContent('#tb-count'), /this week: 1 journal · 70 min read/);
  });
  await page.click('.tb-tabs [data-tb="journal"]'); await page.click('[data-tbpromote="j-0008"]'); await idle();
  await check('a journal entry becomes an idea with one tap, linked to its entry', async () => {
    const q = state().quarry.find(x => x.fromJournal === 'j-0008');
    assert.ok(q); assert.strictEqual(q.text, 'A thought about roles.');
    assert.ok(!(await page.$('[data-tbpromote="j-0008"]')), 'and the button goes');
  });
  await page.click('.tb-tabs [data-tb="ideas"]');
  await check('an idea opens a mentoring conversation with Claude, prompt included', async () => {
    const href = await page.getAttribute('#tb-i-list li:first-child a', 'href');
    assert.ok(href.startsWith('https://claude.ai/new?q='));
    assert.match(decodeURIComponent(href), /Be my mentor/);
  });
  await page.click('[data-tbidea="q-0016"][data-st="kept"]'); await idle();
  await check('keep for later and worked change the idea\'s status in state.json', async () => {
    assert.strictEqual(state().quarry.find(x => x.id === 'q-0016').status, 'kept');
  });
  await check('practice.json in the hub counts the week, no text', async () => {
    const d = JSON.parse(repos['overblik-data']['practice.json']).days;
    assert.deepStrictEqual(d['2026-01-06'], { journal: 1, reading_min: 70, reading_sessions: 2, ideas: 2, news_min: 0 });
    assert.ok(!repos['overblik-data']['practice.json'].includes('roles'));
  });
  await check('a day in an earlier month keeps its journal count when this month is recounted', async () => {
    const d = JSON.parse(repos['overblik-data']['practice.json']).days;
    assert.deepStrictEqual(d['2025-12-31'], { journal: 2, reading_min: 20, reading_sessions: 1, ideas: 0, news_min: 0 });
    assert.strictEqual(d['2026-01-04'].journal, 1);
  });
  const GR = 'Book Id,Title,Author,Author l-f,Additional Authors,ISBN,ISBN13,My Rating,Bookshelves,Exclusive Shelf\n'
    + '1,"Ulysses",James Joyce,"Joyce, James",,"=""123""","=""9780""",0,"to-read, kat",to-read\n'
    + '2,"Kongens fald",Johannes V. Jensen,"Jensen, Johannes V.",,,,0,"kat",read\n'
    + '3,"The Plague",Albert Camus,"Camus, Albert",,,,0,"read, kat",read\n'
    + '4,"Kindred",Octavia E. Butler,"Butler, Octavia E.",,,,0,"",read\n'
    + '5,"A Book I Do Not Own",Someone Else,,,,,0,"to-read",to-read\n'
    + '6,"Satantango (Apocalypse Quartet, #1)",László Krasznahorkai,,,,,0,"kat, to-read",currently-reading\n'
    + '7,"Din foranderlige bevidsthed: Den nye videnskab",Michael Pollan,,,,,0,"",read\n';
  const EXTRA = 'Title,Author,Bookshelves,Exclusive Shelf,Kind,Note\nKindred,Octavia E. Butler,kat,to-read,easy,in Goodreads without kat\nRegensens visebog,,kat,to-read,easy,\nEl Señor de los Anillos: Las dos torres,J.R.R. Tolkien,kat,to-read,easy,\nEl Señor de los Anillos: El retorno del rey,J.R.R. Tolkien,kat,to-read,easy,\nDin foranderlige bevidsthed,Michael Pollan,kat,to-read,thinking,\n';
  await page.click('.tb-tabs [data-tb="read"]');
  await page.click('text=Import from Goodreads');
  await page.setInputFiles('#tb-imp', [{ name: 'goodreads.csv', mimeType: 'text/csv', buffer: Buffer.from(GR) }, { name: 'extra.csv', mimeType: 'text/csv', buffer: Buffer.from(EXTRA) }]);
  await page.click('#tb-imp-go'); await page.waitForFunction(() => !/Syncing/.test(document.getElementById('tb-imp-msg').textContent), null, { timeout: 5000 }); await idle();
  await check('Goodreads import: owned books only, status from Goodreads, no duplicates, the extra list too', async () => {
    const b = state().books, t = x => b.find(y => y.title === x);
    assert.match(await page.textContent('#tb-imp-msg'), /^8 books added, 1 marked as owned, 0 already there\.$/);
    assert.strictEqual(t('Ulysses').status, 'shelf'); assert.strictEqual(t('Ulysses').owned, true); assert.strictEqual(t('Ulysses').goodreads, '1');
    assert.strictEqual(t('The Plague').status, 'done');
    assert.strictEqual(t('Satantango').status, 'reading', 'the series suffix goes, currently-reading is reading');
    assert.strictEqual(t('Kindred').status, 'done', 'in the extra list as owned, the status still comes from Goodreads');
    assert.strictEqual(t('Kindred').kind, 'easy');
    assert.ok(t('Regensens visebog'), 'a book with no author');
    assert.ok(t('El Señor de los Anillos: Las dos torres') && t('El Señor de los Anillos: El retorno del rey'), 'two volumes with the same series title stay two books');
    assert.strictEqual(t('Din foranderlige bevidsthed').status, 'done', 'a short title finds its Goodreads row with a subtitle');
    assert.ok(!t('A Book I Do Not Own'), 'not on the shelf kat: not in the library');
    assert.strictEqual(b.filter(x => x.title === 'Kongens fald').length, 1, 'already in the library: marked owned, not added again');
    assert.strictEqual(t('Kongens fald').owned, true);
  });
  await page.click('[data-tbbook="b-0006"][data-f="kind"]'); await idle();
  await check('a book\'s kind and status change with a tap', async () => {
    assert.strictEqual(state().books.find(x => x.id === 'b-0006').kind, 'thinking');
  });
  await page.fill('#tb-lib-q', 'kongens');
  await check('the library is searchable by title or author', async () => {
    const hits = await page.$$eval('#tb-lib li > span:first-child', els => els.map(e => e.textContent));
    assert.deepStrictEqual(hits, ['Kongens fald J. V. Jensen']);
  });
  await page.selectOption('select[data-tbstatus="b-0006"]', 'done'); await idle();
  await check('status is a plain choice per book: on the shelf, reading, read', async () => {
    assert.strictEqual(state().books.find(x => x.id === 'b-0006').status, 'done');
    const groups = await page.$$eval('#tb-r-book optgroup', els => els.map(e => e.label));
    assert.deepStrictEqual(groups, ['Reading now', 'On the shelf', 'Read'], 'every book can be picked to log, read ones too');
  });
  await page.fill('#tb-lib-q', '');
  const again = puts.length;
  await page.click('#tb-imp-go'); await page.waitForFunction(() => !/Syncing/.test(document.getElementById('tb-imp-msg').textContent), null, { timeout: 5000 }); await idle();
  await check('importing the same files again adds nothing', async () => {
    assert.match(await page.textContent('#tb-imp-msg'), /^0 books added, 0 marked as owned, 9 already there\.$/);
  });
  const keptState = repos['tankebaenken-data']['state.json'];
  delete repos['tankebaenken-data']['state.json']; const before = puts.length;
  await page.click('.tb-tabs [data-tb="ideas"]');
  await page.click('[data-tbidea="q-0017"][data-st="worked"]'); await idle();
  await check('a state.json that cannot be read is never created or overwritten', async () => {
    assert.strictEqual(repos['tankebaenken-data']['state.json'], undefined);
    assert.ok(!puts.slice(before).some(p => p.includes('state.json')));
    assert.match(await page.textContent('#tb-src'), /waiting to sync/);
  });
  // A new month: the first entry creates February's file; January's days keep their journal counts.
  await ctx.clock.setSystemTime(new Date('2026-02-01T20:45:00+01:00'));
  await page.click('.tb-tabs [data-tb="journal"]');
  await page.fill('#tb-j-text', 'First of the month.'); await page.click('#tb-j-save'); await idle();
  await check('the first entry of a new month starts its file and counts there, the old month keeps its counts', async () => {
    assert.match(repos['tankebaenken-data']['journal/2026-02.md'], /^# 2026-02\n\n## 2026-02-01 20:45 · j-0009\n/);
    const d = JSON.parse(repos['overblik-data']['practice.json']).days;
    assert.strictEqual(d['2026-02-01'].journal, 1);
    assert.strictEqual(d['2026-01-06'].journal, 1); assert.strictEqual(d['2026-01-04'].journal, 1);
  });
  // Taps while a sync is on its way (28 Nov): before, the whole queue was emptied when the sync finished and such a tap was lost.
  repos['tankebaenken-data']['state.json'] = keptState;   // readable again
  slowMs = 700; await page.click('.tb-tabs [data-tb="read"]');
  await page.selectOption('#tb-r-book', 'b-0006'); await logRead(20);
  await page.waitForTimeout(150); await page.selectOption('#tb-r-book', 'b-0007'); await logRead(10);
  await idle(); await idle();
  await check('a session logged while a sync is on its way is kept and synced after it', async () => {
    const feb = state().readingLog.filter(x => x.date === '2026-02-01' && !x.deleted).map(x => `${x.bookId} ${x.minutes}`).sort();
    assert.deepStrictEqual(feb, ['b-0006 20', 'b-0007 10']);
    assert.ok(state().readingLog.every(x => !String(x.id).startsWith('tmp-')), 'every session has its real id');
  });
  await page.selectOption('#tb-r-book', 'b-0006'); await logRead(30); await page.click('#tb-r-log');   // second tap: logged 20 min ago
  await page.waitForTimeout(150); await page.click('#tb-r-done [data-tbrdel]'); await idle(); await idle(); slowMs = 0;
  await check('a session undone while it is being sent is removed once the sync is back', async () => {
    const r = state().readingLog.filter(x => x.date === '2026-02-01' && x.minutes !== 20 && x.minutes !== 10);
    assert.deepStrictEqual(r.map(x => [x.minutes, !!x.deleted]), [[0, true]]);
    assert.ok(!/Kongens fald: 30 min/.test(await page.textContent('#tb-r-list')));
  });
  await check('no page errors', async () => assert.deepStrictEqual(errs, []));
  if (process.env.SHOT) { await page.click('.tb-tabs [data-tb="read"]'); await (await page.$('#tb-sec')).screenshot({ path: process.env.SHOT }); }
  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${results.length - failed} of ${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
