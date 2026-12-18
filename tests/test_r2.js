// R2 of the roadmap (12 Dec 2026): one capture stream. Everything he types is kept; a text with an action in it is a to-do,
// a day and a time an event, app feedback an app idea, anything else a note. One label under the box says the guess; the
// choices sit behind it. Notes are listed on the Tankebænken page with To-do, Idea, Journal and Drop; Claude's triage may
// file a note (to-do, idea, app idea) and the app shows Undo for a week. Mocked repos, made-up texts.
// Run: node tests/test_r2.js   (exit code 0 = all checks passed; SHOT_DIR=/path saves screenshots)
const { chromium } = require('playwright');
const assert = require('assert');
const pick = require('./_pick');
const path = require('path');
const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
const CFG = { owner: 'someone', repo: 'overblik-data', branch: 'main', token: 'github_pat_TEST', tbRepo: 'tankebaenken-data' };
const ALL = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const TEMPLATE = { version: 1, anchor_a_monday: '2026-01-05', events: [
  { name: 'Praktisk', kind: 'block', block: 'praktisk', source: 'Arbejde', days: ['sun'], start: '10:00', end: '11:00' },
  { name: 'Hus', kind: 'block', block: 'hus', source: 'Arbejde', days: ['sun'], start: '11:00', end: '12:00' },
  { name: 'Læsning', kind: 'quiet', source: 'Læsning · 30 min', days: ALL, start: '21:00', end: '21:30' } ] };
const STATE = { version: 1, appVersion: '1.1.1', stones: [], quarry: [
  { id: 'q-0003', createdAt: '2026-01-02T09:00:00.000Z', updatedAt: '2026-01-02T09:00:00.000Z', text: 'An old idea', source: '', parentStoneId: null, status: 'open', benchedAsStoneId: null } ],
  books: [], readingLog: [], counters: { stone: 0, quarry: 3, book: 0, reading: 0, journal: 2 }, settings: {}, backup: {} };
const JOURNAL = '# January 2026\n\n## 2026-01-04 21:10 · j-0002\n\nA line from Sunday.\n';
const ITEMS = [   // his past filing, made up: the words his to-dos open with and their words
  { id: 'p1', text: 'Bestil tid hos frisøren', block: 'praktisk', created: '2026-01-01', updated: '2026-01-01T10:00:00.000Z', done: '2026-01-02T10:00:00.000Z' },
  { id: 'p2', text: 'Cykellygte til vinteren', block: 'hus', created: '2026-01-01', updated: '2026-01-01T10:00:00.000Z', done: null },
  { id: 'p3', text: 'Gavekort til mormor', block: 'praktisk', created: '2026-01-02', updated: '2026-01-02T10:00:00.000Z', done: null },
  { id: 'n0', text: 'The quiet on the train this morning was good', block: 'note', created: '2026-01-05', updated: '2026-01-05T08:00:00.000Z', done: null },
  { id: 'n9', text: 'Tænk mere over sabbatår', block: 'note', created: '2026-01-05', updated: '2026-01-05T08:01:00.000Z', done: null },
  { id: 't1', text: 'Kontakt banken om lån', block: 'praktisk', created: '2026-01-05', updated: '2026-01-05T09:00:00.000Z', done: null } ];

(async () => {
  const results = []; let failed = 0;
  const check = async (name, fn) => {
    try { await fn(); results.push('ok    ' + name); }
    catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n').slice(0, 6).join(' ')); }
  };
  const repos = { 'overblik-data': { 'template.json': JSON.stringify(TEMPLATE), 'inbox.json': JSON.stringify({ version: 1, updated: 'x', items: ITEMS }) },
    'tankebaenken-data': { 'state.json': JSON.stringify(STATE), 'journal/2026-01.md': JOURNAL } };
  const handler = async route => {
    const req = route.request(); const u = new URL(req.url()); const repo = u.pathname.split('/')[3]; const p = u.pathname.split('/contents/')[1];
    const store = repos[repo] || {}; const sha = k => 'sha-' + repo + '-' + k + '-' + (store['_v' + k] || 0);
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
  const ctx = await browser.newContext({ viewport: { width: 400, height: 1400 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB' });
  await require('./_all_pages')(ctx);
  await ctx.clock.install({ time: new Date('2026-01-06T18:30:00+01:00') });
  await ctx.route('https://api.github.com/**', handler);
  await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(APP);
  await page.evaluate(cfg => localStorage.setItem('overblik.cfg', JSON.stringify(cfg)), CFG);
  const idle = async () => { await page.waitForTimeout(400); await page.waitForFunction(() => !tbBusy && !/syncing/.test(document.getElementById('status').textContent), null, { timeout: 8000 }); };
  await page.reload(); await idle();
  const hub = f => JSON.parse(repos['overblik-data'][f]);
  const inboxItem = id => hub('inbox.json').items.find(i => i.id === id);
  const byText = t => hub('inbox.json').items.find(i => i.text === t);
  const state = () => JSON.parse(repos['tankebaenken-data']['state.json']);
  const label = () => page.textContent('#cap-kind-l');
  const type = async t => { await page.fill('#cap', ''); await page.type('#cap', t); };
  const sync = async () => { await page.evaluate(() => sync('test')); await idle(); };
  const shot = async name => { if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, name + '.png'), fullPage: true }); };

  await check('the guess: an action is a to-do, a thought a note, a day and a time an event, app feedback an app idea', async () => {
    await page.focus('#cap'); assert.strictEqual(await label(), 'Note', 'the empty box starts on Note');
    await type('Odd light in the stairwell this morning'); assert.strictEqual(await label(), 'Note');
    await type('Køb skruer'); assert.strictEqual(await label(), 'To-do · Praktisk', 'a verb first');
    await type('Få lavet en nøgle mere'); assert.strictEqual(await label(), 'To-do · Praktisk', 'a two-letter verb counts');
    await type('Put up the shelf in the hall'); assert.strictEqual(await label(), 'To-do · Hus', 'English, and a seed word decides the block');
    await type('Skattekortet inden fredag'); assert.match(await label(), /^To-do/, 'a deadline');
    await type('Cykellygte foran'); assert.strictEqual(await label(), 'To-do · Hus', 'a word from his own to-dos, in a short text');
    await type('Vinduesrengøring'); assert.strictEqual(await label(), 'To-do · Hus', 'a seed word inside a compound');
    await type('I need to call the dentist'); assert.match(await label(), /^To-do/, '"I need to"');
    await type('I wonder why the bike feels slower in winter, maybe the cold, maybe me, maybe the tyres losing pressure overnight again'); assert.strictEqual(await label(), 'Note', 'a long thought, even with his words in it');
    await type('fredag kl 14 tandlæge'); assert.strictEqual(await label(), 'Event');
    await type('The Today tab keeps jumping when I log'); assert.strictEqual(await label(), 'App idea');
  });
  await check('the choices sit behind the label; a pick wins until the item is saved', async () => {
    await type('Odd light in the stairwell'); assert.ok(!(await page.isVisible('#cap-menu')));
    await page.click('#cap-kind'); assert.ok(await page.isVisible('#cap-menu'));
    assert.deepStrictEqual(await page.$$eval('#cap-menu .chip', els => els.map(e => e.textContent)), ['Praktisk', 'Hus', 'Fremtid', 'Note', 'Idea', 'App idea', 'Event', 'Groceries']);
    await page.click('.capture .chip.hus'); assert.strictEqual(await label(), 'To-do · Hus'); assert.ok(!(await page.isVisible('#cap-menu')));
    await page.type('#cap', ' again'); assert.strictEqual(await label(), 'To-do · Hus', 'typing does not undo his pick');
    await page.fill('#cap', '');
    await page.click('#cap-kind'); await page.click('section[aria-label="Today"] h2'); assert.ok(!(await page.isVisible('#cap-menu')), 'a tap elsewhere closes them');
  });
  await type('Odd light in the stairwell this morning'); await page.press('#cap', 'Enter'); await idle();
  await check('a note is kept in inbox.json as block "note", out of every to-do list and count', async () => {
    const it = byText('Odd light in the stairwell this morning');
    assert.ok(it, 'written'); assert.strictEqual(it.block, 'note'); assert.strictEqual(it.done, null); assert.ok(!it.by && !it.repeat);
    assert.ok(!(await page.textContent('#groups')).includes('stairwell') && !(await page.textContent('#backlog')).includes('stairwell'));
    assert.strictEqual(await page.textContent('#tab-td-n'), '3', 'the badge counts to-dos only');
    assert.strictEqual(await label(), 'Note', 'back to the default after saving');
  });
  await check('Notes on the Tankebænken page: newest first, with To-do, Idea, Journal and Drop', async () => {
    assert.ok(await page.isVisible('#notes-sec'));
    assert.deepStrictEqual(await page.$$eval('#notes li.note .nt', els => els.map(e => e.firstChild.textContent)),
      ['Odd light in the stairwell this morning', 'Tænk mere over sabbatår', 'The quiet on the train this morning was good']);
    assert.match(await page.textContent('#notes-count'), /3 loose/);
    const acts = await page.$$eval('#notes li.note:first-child .acts button', els => els.map(e => e.textContent));
    assert.deepStrictEqual(acts, ['To-do · Praktisk', 'Idea', 'Journal', 'Drop']);
  });
  await check('To-do files a note in the guessed block, and Undo brings it back', async () => {
    const id = byText('Odd light in the stairwell this morning').id;
    await page.click(`#notes [data-note="${id}"][data-v="todo"]`); await idle();
    let it = inboxItem(id); assert.strictEqual(it.block, 'praktisk'); assert.deepStrictEqual({ ...it.filed, at: 'x' }, { from: 'note', kind: 'todo', by: 'you', at: 'x' });
    assert.ok((await page.textContent('#groups')).includes('stairwell'), 'now in Next up');
    assert.match(await page.textContent('#notes-filed'), /Filed as To-do · Praktisk: Odd light/);
    assert.ok(!(await page.$eval('#notes-filed details', e => e.open)), 'his own filings stay folded');
    await page.click('#notes-filed summary'); await page.click(`#notes-filed [data-unfile="${id}"]`); await idle();
    it = inboxItem(id); assert.strictEqual(it.block, 'note'); assert.ok(!it.filed && it.nofile);
    assert.ok(!(await page.textContent('#groups')).includes('stairwell'));
  });
  await check('Idea makes an idea in tankebaenken-data and marks the note moved; Journal appends a line', async () => {
    await page.click('#notes [data-note="n9"][data-v="idea"]'); await idle();
    const q = state().quarry.find(x => x.fromNote === 'n9'); assert.ok(q, 'idea made'); assert.strictEqual(q.id, 'q-0004'); assert.strictEqual(q.text, 'Tænk mere over sabbatår'); assert.strictEqual(q.status, 'open');
    const it = inboxItem('n9'); assert.ok(it.done); assert.strictEqual(it.moved, 'idea'); assert.strictEqual(it.filed.idea, 'tmp-' + it.filed.idea.slice(4), 'the tmp id, resolved through the id map');
    await page.click('#notes [data-note="n0"][data-v="journal"]'); await idle();
    assert.match(repos['tankebaenken-data']['journal/2026-01.md'], /## 2026-01-06 18:30 · j-0003\n\n\*From a note\*\n\nThe quiet on the train this morning was good\n$/);
    assert.strictEqual(inboxItem('n0').moved, 'journal');
    assert.deepStrictEqual(await page.$$eval('#notes li.note .nt', els => els.map(e => e.firstChild.textContent)), ['Odd light in the stairwell this morning'], 'the one he took back is left');
  });
  await check('Undo on an idea filed from a note sets the idea moved, so both apps leave it out', async () => {
    if (!(await page.$eval('#notes-filed details', e => e.open))) await page.click('#notes-filed summary');
    await page.click('#notes-filed [data-unfile="n9"]'); await idle();
    const q = state().quarry.find(x => x.fromNote === 'n9'); assert.strictEqual(q.status, 'moved'); assert.strictEqual(q.movedTo, 'overblik-note');
    assert.strictEqual(inboxItem('n9').block, 'note'); assert.strictEqual(inboxItem('n9').done, null);
    await page.click('#tabs [data-tab="tb"]'); await page.click('.tb-tabs [data-tb="ideas"]');
    assert.ok(!(await page.textContent('#tb-ideas')).includes('sabbatår'), 'not in Ideas');
  });
  // Claude's triage of the evening: three notes, one to-do he filed himself
  await type('Pakke til naboen'); await page.click('#cap-kind'); await page.click('.capture .chip.note'); await page.press('#cap', 'Enter'); await idle();
  await type('Whether the club should get a second court'); await page.press('#cap', 'Enter'); await idle();
  await type('Sorting the photos by year would be nice'); await page.press('#cap', 'Enter'); await idle();
  const T = t => byText(t);
  repos['overblik-data']['triage.json'] = JSON.stringify({ generated: '2026-01-06T17:43:00+01:00', items: {
    [T('Pakke til naboen').id]: { text: 'Pakke til naboen', kind: 'todo', block: 'praktisk', minutes: 15, importance: 3, effort: 'errand' },
    [T('Whether the club should get a second court').id]: { text: 'Whether the club should get a second court', kind: 'idea' },
    [T('Sorting the photos by year would be nice').id]: { text: 'Sorting the photos by year would be nice', kind: 'note' },
    t1: { text: 'Kontakt banken om lån', kind: 'idea', minutes: 20, importance: 2 },
    n9: { text: 'Tænk mere over sabbatår', kind: 'idea' } } });
  await sync();
  await check('triage files notes without a tap: a to-do in its block, an idea in tankebaenken-data; a note stays a note', async () => {
    const td = T('Pakke til naboen'); assert.strictEqual(td.block, 'praktisk'); assert.strictEqual(td.filed.by, 'claude'); assert.strictEqual(td.filed.kind, 'todo');
    const id = T('Whether the club should get a second court'); assert.strictEqual(id.moved, 'idea'); assert.ok(id.done);
    assert.strictEqual(state().quarry.filter(x => x.fromNote === id.id).length, 1, 'one idea');
    assert.strictEqual(T('Sorting the photos by year would be nice').block, 'note');
    assert.strictEqual(inboxItem('t1').block, 'praktisk', 'a to-do he filed is never moved without his tap');
    assert.strictEqual(inboxItem('n9').block, 'note', 'a note he took back is not filed again');
  });
  await check('"Claude filed as …" with Undo under Notes, and on the to-do itself, for a week', async () => {
    assert.match(await page.textContent('#notes-filed'), /Claude filed as To-do · Praktisk: Pakke til naboen/);
    assert.match(await page.textContent('#notes-filed'), /Claude filed as Idea: Whether the club/);
    assert.ok(await page.$eval('#notes-filed details', e => e.open), 'open while Claude filed something');
    const td = T('Pakke til naboen');
    assert.match(await page.textContent('#groups'), /Claude filed this from a note/);
    await shot('r2-notes');
    await page.click(`#groups [data-unfile="${td.id}"]`); await idle();
    assert.strictEqual(T('Pakke til naboen').block, 'note');
    await page.clock.fastForward(8 * 864e5); await page.evaluate(() => render());
    assert.ok(!(await page.textContent('#notes-filed')).includes('second court'), 'gone after a week');
  });
  await check('a second sync files nothing twice', async () => {
    const before = state().quarry.length; await sync(); assert.strictEqual(state().quarry.length, before);
    assert.strictEqual(T('Pakke til naboen').block, 'note', 'his Undo stands');
  });
  await check('two devices filing the same note make one idea', async () => {
    const r = await page.evaluate(() => { const it = { id: 'nx', text: 'x', block: 'note', created: '2026-01-06', updated: 'y', done: null };
      tb.pend.quarry.push({ id: 'q-0099', text: 'x', status: 'open', fromNote: 'nx', updatedAt: 'y' }); items.push(it);
      fileNote(it, 'idea', 'claude'); const n = tbList('quarry').filter(q => q.fromNote === 'nx').length;
      items.splice(items.indexOf(it), 1); tb.pend.quarry = tb.pend.quarry.filter(q => q.fromNote !== 'nx'); tbSave(); saveLocal(); return { n, idea: it.filed.idea }; });
    assert.deepStrictEqual(r, { n: 1, idea: 'q-0099' });
  });
  await check('with + Prep under way, a text with no action is a to-do for that event', async () => {
    const g = await page.evaluate(() => { prepFor = { id: 'e1', title: 'Party', date: '2026-01-10', until: new Date(now().getTime() + 6e5).toISOString() };
      const out = [capGuess('gløgg og æbleskiver'), capGuess('')]; prepFor = null; return out; });
    assert.deepStrictEqual(g, ['praktisk', 'praktisk']);
  });
  await check('the edit form can make a to-do a note', async () => {
    await page.click('#tabs [data-tab="todos"]'); await page.click('button.txt[data-edit="p3"]'); await page.selectOption('#e-block', 'note'); await page.click('#e-save'); await idle();
    assert.strictEqual(inboxItem('p3').block, 'note'); assert.ok((await page.textContent('#notes')).includes('Gavekort'));
  });
  await check('no page errors', async () => assert.deepStrictEqual(errs, []));
  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${results.length - failed} of ${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
