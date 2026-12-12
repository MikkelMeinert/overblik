// R4 of the roadmap (12 Dec 2026), at 1280 px: the Mac desk. Three columns built from the existing pages (Today and
// Tomorrow; To-dos and Week ahead; the writing pane above the Journal page), Week and Beach full width in their place;
// the editor beside a day's record, a draft kept on the device, the idea being worked; the keys (n, 1 to 6, j, Cmd-K,
// Escape, never while a text field has focus); search over to-dos (done and archived too), notes, ideas, journal, days,
// reading, books and events, months loaded on demand, a hit opening where the item lives.
// Mocked repos, made-up data (tests/_r4_data.js). Run: node tests/test_r4.js   (exit 0 = all passed; SHOT_DIR=/path saves screenshots)
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');
const { mockRepos, CFG } = require('./_r4_data');
const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');

(async () => {
  const results = []; let failed = 0;
  const check = async (name, fn) => {
    try { await fn(); results.push('ok    ' + name); }
    catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n').slice(0, 6).join(' ')); }
  };
  const { repos, gets, handler } = mockRepos();
  const errs = [];
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB' });
  await ctx.clock.install({ time: new Date('2026-01-06T18:00:00+01:00') });
  await ctx.route('https://api.github.com/**', handler);
  await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(APP);
  await page.evaluate(cfg => localStorage.setItem('overblik.cfg', JSON.stringify(cfg)), CFG);
  const idle = async () => { await page.waitForTimeout(400); await page.waitForFunction(() => !tbBusy && !/syncing/.test(document.getElementById('status').textContent), null, { timeout: 8000 }); await page.waitForTimeout(200); };
  await page.reload(); await idle();
  const shot = async name => { if (process.env.SHOT_DIR) await page.screenshot({ path: path.join(process.env.SHOT_DIR, name + '.png') }); };
  const box = sel => page.$eval(sel, el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; });
  const parentCol = sel => page.$eval(sel, el => (el.closest('.col') || {}).id || null);
  const current = () => page.$eval('#tabs [aria-current="page"]', b => b.dataset.tab);
  const focused = () => page.evaluate(() => document.activeElement && (document.activeElement.id || document.activeElement.tagName));
  const tb = f => repos['tankebaenken-data'][f];
  await shot('r4-desk');

  await check('three columns side by side: Today and Tomorrow, To-dos and Week ahead, Write above the Journal page', async () => {
    assert.ok(await page.isVisible('#desk'));
    const [a, b, c] = [await box('#col-day'), await box('#col-plan'), await box('#col-write')];
    assert.ok(a.right <= b.x && b.right <= c.x, 'columns in a row');
    assert.ok(Math.abs(a.y - b.y) < 2 && Math.abs(b.y - c.y) < 2, 'tops aligned');
    assert.ok(c.w > a.w * 1.4, 'the writing column is the widest');
    assert.strictEqual(await parentCol('.page[data-page="today"]'), 'col-day');
    assert.strictEqual(await parentCol('.page[data-page="tomorrow"]'), 'col-day');
    assert.strictEqual(await parentCol('.page[data-page="todos"]'), 'col-plan');
    assert.strictEqual(await parentCol('#wa-sec'), 'col-plan');
    assert.strictEqual(await parentCol('#wr-sec'), 'col-write');
    assert.strictEqual(await parentCol('.page[data-page="tb"]'), 'col-write');
    for (const p of ['today', 'todos', 'tb']) assert.ok(await page.isVisible(`.page[data-page="${p}"]`), p + ' shown');
    assert.ok(!(await page.isVisible('.page[data-page="week"]')));
    assert.ok(await page.isVisible('#q-open') && await page.isVisible('#f-keys'));
  });

  await check('the app opens with no field focused on the desk (his answer 5)', async () => {
    assert.strictEqual(await focused(), 'BODY');
  });

  await check('the editor sits beside the day record; after noon the record is today, ‹ steps to yesterday with its note', async () => {
    const rec = await box('#wr-rec'), ed = await box('#tb-j-text');
    assert.ok(rec.right <= ed.x, 'record left of the editor');
    assert.ok(ed.y < rec.bottom && rec.y < ed.bottom, 'on the same height');
    assert.strictEqual(await page.textContent('#wr-nav b'), 'Today');
    assert.ok(await page.$eval('[data-wday="1"]', b => b.disabled), 'no step into tomorrow');
    await page.click('[data-wday="-1"]');
    assert.strictEqual(await page.textContent('#wr-nav b'), 'Yesterday');
    const t = await page.textContent('#wr-day');
    assert.ok(/long talk about the garden shed/.test(t) && /Upper · vertical/.test(t) && /Read 25 min of Made-up Book/.test(t), t.slice(0, 300));
    await page.click('[data-wday="0"]'); assert.strictEqual(await page.textContent('#wr-nav b'), 'Today');
  });

  await check('before noon the record beside the editor is yesterday (his answer 4)', async () => {
    await page.clock.setSystemTime(new Date('2026-01-06T09:30:00+01:00')); await page.evaluate(() => render());
    assert.strictEqual(await page.textContent('#wr-nav b'), 'Yesterday');
    await page.clock.setSystemTime(new Date('2026-01-06T18:00:00+01:00')); await page.evaluate(() => render());
  });

  await check('the Journal page on the desk: Write left its chips (the editor is in the pane), Read shows', async () => {
    assert.ok(!(await page.isVisible('.tb-tabs [data-tb="journal"]')));
    assert.ok(await page.isVisible('#tb-read'));
    assert.strictEqual(await page.$eval('#tb-journal', el => el.parentElement.id), 'wr-ed');
  });

  await check('a long entry keeps its draft through a reload and is saved whole; the draft is gone after', async () => {
    const long = 'First line of a long entry.\n\nA second paragraph, written on the Mac, about the week that was and the one that comes.';
    await page.fill('#tb-j-text', long);
    await page.reload(); await idle();
    assert.strictEqual(await page.inputValue('#tb-j-text'), long);
    assert.ok(/Draft kept on this device/.test(await page.textContent('#wr-draft')));
    await page.click('#tb-j-save'); await idle();
    assert.ok(tb('journal/2026-01.md').includes(long), 'the whole entry in the journal');
    assert.strictEqual(await page.evaluate(() => localStorage.getItem('overblik.jdraft')), null);
    await page.reload(); await idle();
    assert.strictEqual(await page.inputValue('#tb-j-text'), '');
  });

  await check('an idea being worked: Work on it puts it in the pane, the entry is named after it, Worked closes it', async () => {
    await page.click('.tb-tabs [data-tb="ideas"]');
    await page.click('[data-tbwork="q-0001"]');
    assert.ok(await page.isVisible('#wr-idea'));
    assert.ok(/Attention as a budget/.test(await page.textContent('#wr-idea')));
    assert.strictEqual(await focused(), 'tb-j-text');
    await page.fill('#tb-j-text', 'Mornings are where the budget goes.');
    await page.click('#tb-j-save'); await idle();
    assert.ok(/\*Idea · Attention as a budget you spend before noon\*\n\nMornings are where the budget goes\./.test(tb('journal/2026-01.md')), tb('journal/2026-01.md'));
    await page.click('[data-wwork="worked"]'); await idle();
    assert.ok(!(await page.isVisible('#wr-idea')));
    assert.strictEqual(JSON.parse(tb('state.json')).quarry.find(q => q.id === 'q-0001').status, 'worked');
  });

  await check('keys: n focuses capture; with a field focused nothing fires; 3 To-dos, 5 Week full width, Escape back, j the editor', async () => {
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press('n'); assert.strictEqual(await focused(), 'cap');
    assert.strictEqual(await page.inputValue('#cap'), '', 'the n is not typed');
    await page.keyboard.type('3j'); assert.strictEqual(await page.inputValue('#cap'), '3j'); assert.strictEqual(await current(), 'today');
    await page.keyboard.press('Meta+k'); assert.ok(!(await page.isVisible('#search')), 'no search from a text field');
    await page.fill('#cap', ''); await page.keyboard.press('Escape'); assert.strictEqual(await focused(), 'BODY', 'Escape leaves the field');
    await page.keyboard.press('3'); assert.strictEqual(await current(), 'todos'); assert.ok(await page.isVisible('#desk'));
    await page.keyboard.press('5'); assert.strictEqual(await current(), 'week');
    assert.ok(!(await page.isVisible('#desk')) && await page.isVisible('.page[data-page="week"]'));
    assert.strictEqual(await parentCol('#wa-sec'), null, 'Week ahead back on the Week page');
    assert.ok(await page.isVisible('#wa-sec'));
    await shot('r4-week');
    await page.keyboard.press('Escape'); assert.strictEqual(await current(), 'todos'); assert.ok(await page.isVisible('#desk'));
    assert.strictEqual(await parentCol('#wa-sec'), 'col-plan');
    await page.keyboard.press('6'); assert.strictEqual(await current(), 'todos', 'no Beach without beach.json');
    await page.keyboard.press('j'); assert.strictEqual(await focused(), 'tb-j-text');
    await page.keyboard.type('n1'); assert.strictEqual(await page.inputValue('#tb-j-text'), 'n1'); assert.strictEqual(await current(), 'todos');
    await page.fill('#tb-j-text', ''); await page.keyboard.press('Escape');
  });

  await check('a to-do done a month back is found with Cmd-K and the word; Enter opens its day beside the editor', async () => {
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press('Meta+k'); await page.keyboard.type('pas');
    assert.ok(await page.isVisible('#search'));
    const first = await page.textContent('#q-res .q-g:first-child');
    assert.ok(/To-dos/.test(first) && /Bestil nyt pas hos borgerservice/.test(first) && /done Wed 3 Dec/.test(first), first);
    assert.strictEqual(await page.textContent('#q-res .q-hit.sel mark'), 'pas');
    await shot('r4-search');
    await page.keyboard.press('Enter');
    assert.ok(!(await page.isVisible('#search')));
    assert.strictEqual(await page.textContent('#wr-nav b'), 'Wed 3 Dec');
    assert.ok(/Bestil nyt pas/.test(await page.textContent('#wr-day')));
  });

  await check('results grouped by kind: notes, ideas, journal, days, reading, books, events, archived and built items', async () => {
    const search = async q => { await page.evaluate(() => document.activeElement && document.activeElement.blur()); if (!(await page.isVisible('#search'))) await page.keyboard.press('Meta+k'); await page.fill('#q', q); return page.$$eval('#q-res .q-g', gs => gs.map(g => g.dataset.qg + ': ' + g.querySelector('ul').textContent)); };
    assert.ok((await search('snow')).some(g => /^note: Snow on the roofs/.test(g)), 'note');
    const snow = await search('snow'); assert.ok(snow.some(g => /^journal: The first snow/.test(g)), 'journal of an earlier month: ' + snow);
    assert.ok((await search('budget noon')).some(g => /^idea: Attention as a budget/.test(g)), 'idea, two words');
    assert.ok((await search('garden shed')).some(g => /^day: Call home: long talk about the garden shed/.test(g)), 'day note');
    assert.ok((await search('padel')).some(g => /^day:/.test(g)), 'sport in the record');
    assert.ok((await search('made-up')).some(g => /^reading: Made-up Book/.test(g)), 'reading');
    assert.ok((await search('orchard')).some(g => /^book: The Quiet Orchard/.test(g)), 'book');
    assert.ok((await search('frederiksberg')).some(g => /^event: Jule hygge/.test(g)), 'event');
    assert.ok((await search('julefrokost')).some(g => /^day:/.test(g)), 'a past event from the record');
    assert.ok((await search('bilforsikring')).some(g => /^todo: Forny bilforsikring.*done/.test(g)), 'archived to-do');
    assert.ok((await search('conflict')).some(g => /^app: Shorter conflict lines.*built/.test(g)), 'built app idea');
    assert.ok((await search('paerer')).some(g => /^todo: Skift pærer/.test(g)), 'æ found as ae');
    const order = (await search('a')).map(g => g.split(':')[0]);
    assert.deepStrictEqual(order, ['todo', 'note', 'idea', 'journal', 'day', 'app', 'reading', 'book', 'event'].filter(k => order.includes(k)));
    await page.keyboard.press('Escape');
  });

  await check('search older loads the month before, journal and days, newest first', async () => {
    await page.keyboard.press('Meta+k'); await page.fill('#q', 'lighthouse');
    assert.ok(/Nothing found/.test(await page.textContent('#q-res')));
    assert.ok(/back to December 2025/.test(await page.textContent('#q-foot')));
    const before = gets.filter(g => /2025-11/.test(g)).length;
    await page.click('#q-older'); await page.waitForSelector('#q-res .q-g');
    assert.ok(gets.filter(g => /2025-11/.test(g)).length > before, 'November read on demand');
    assert.ok(/back to November 2025/.test(await page.textContent('#q-foot')), await page.textContent('#q-foot'));
    assert.ok(/journal/.test(await page.$eval('#q-res .q-g', g => g.dataset.qg)));
    await page.keyboard.press('Escape');
  });

  await check('a hit opens in place: an open to-do in its list with the edit form, an idea in Ideas, a note in Notes', async () => {
    await page.keyboard.press('Meta+k'); await page.fill('#q', 'tagrender'); await page.keyboard.press('Enter');
    assert.strictEqual(await current(), 'todos');
    assert.strictEqual(await page.inputValue('#e-text'), 'Rens tagrender');
    assert.ok(await page.$eval('#e-text', el => !!el.closest('.col')));
    await page.click('#e-cancel');
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press('Meta+k'); await page.fill('#q', 'roofs'); await page.keyboard.press('Enter');
    await page.waitForSelector('li.hit [data-note="n1"]', { timeout: 2000 });
    await page.keyboard.press('Meta+k'); await page.fill('#q', 'attention'); await page.keyboard.press('Enter');
    assert.ok(await page.isVisible('#tb-ideas'));
    await page.waitForSelector('li.hit [data-tbidea="q-0001"]', { timeout: 2000 });
  });

  await check('arrow keys move the selection; a click on the backdrop closes', async () => {
    await page.keyboard.press('Meta+k'); await page.fill('#q', 'a');
    const n = await page.$$eval('#q-res .q-hit', l => l.length); assert.ok(n > 2);
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
    assert.strictEqual(await page.$eval('#q-res .q-hit.sel', b => +b.dataset.qi), 2);
    await page.mouse.click(5, 850); assert.ok(!(await page.isVisible('#search')));
  });

  await check('narrower than 900 px everything goes back where the phone has it; wider again, the desk returns', async () => {
    await page.setViewportSize({ width: 600, height: 860 }); await page.waitForTimeout(100);
    assert.ok(!(await page.isVisible('#desk')));
    const order = await page.$$eval('.wrap > .page', ps => ps.map(p => p.dataset.page));
    assert.deepStrictEqual(order, ['today', 'tomorrow', 'beach', 'todos', 'tb', 'week']);
    assert.strictEqual(await page.$eval('#tb-journal', el => el.parentElement.id), 'tb-sec');
    assert.strictEqual(await page.$eval('#wa-sec', el => el.parentElement.dataset.page), 'week');
    assert.strictEqual(await page.$$eval('.page:not([hidden])', l => l.length), 1);
    await page.setViewportSize({ width: 1280, height: 860 }); await page.waitForTimeout(100);
    assert.ok(await page.isVisible('#desk')); assert.strictEqual(await parentCol('.page[data-page="todos"]'), 'col-plan');
  });

  await check('no page errors', async () => { assert.deepStrictEqual(errs, []); });

  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${results.length - failed} of ${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})();
