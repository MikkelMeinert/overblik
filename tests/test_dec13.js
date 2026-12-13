// His wishes of 13 Dec 2026: log a row before its time ("Log early"), change a to-do where a block on Today shows it, and
// search to-dos on the phone (Search to-dos on the To-dos page, Close in the search box). Playwright against a mocked
// GitHub Contents API, made-up template and items, at 390 px and once at 1280 px.
// Run: node tests/test_dec13.js        (exit code 0 = all checks passed; SHOT_DIR=/path saves screenshots)
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
const CFG = { owner: 'someone', repo: 'overblik-data', branch: 'main', token: 'github_pat_TEST' };
const ALL = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const TEMPLATE = { version: 1, anchor_a_monday: '2026-01-05', events: [
  { name: 'Meditation', kind: 'quiet', source: 'Hjem', days: ALL, start: '07:00', end: '07:10' },
  { name: 'Desk', kind: 'work', source: 'office', days: ['mon', 'tue', 'wed', 'thu', 'fri'], start: '09:00', end: '17:00' },
  { name: 'Praktisk', kind: 'block', block: 'praktisk', source: 'Cal', days: ['tue'], start: '18:00', end: '18:30' },
  { name: 'Meditation, home', kind: 'quiet', source: 'Hjem', days: ALL, start: '19:30', end: '19:40' },
  { name: 'Læsning', kind: 'quiet', source: 'Læsning · 30 min', days: ALL, start: '21:00', end: '21:30' },
] };
const INBOX = { version: 1, items: [
  { id: 'a', text: 'Call the bank (10m)', block: 'praktisk', created: '2026-01-01', updated: '2026-01-01T08:00:00Z', done: null },
  { id: 'b', text: 'Pay the bill (10m)', block: 'praktisk', created: '2026-01-02', updated: '2026-01-02T08:00:00Z', done: null },
  { id: 'c', text: 'Book a table (10m)', block: 'praktisk', created: '2026-01-03', updated: '2026-01-03T08:00:00Z', done: null },
  { id: 'd', text: 'Sort the papers (20m)', block: 'praktisk', created: '2026-01-04', updated: '2026-01-04T08:00:00Z', done: null },
  { id: 'h', text: 'Fix the hinge on the wardrobe', block: 'hus', created: '2025-12-01', updated: '2025-12-01T08:00:00Z', done: null },
] };

(async () => {
  const results = []; let failed = 0;
  const check = async (name, fn) => {
    try { await fn(); results.push('ok    ' + name); }
    catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n')[0]); }
  };
  const repo = {}; let n = 0;
  const put = (p, o) => { repo[p] = { sha: 's' + (++n), text: JSON.stringify(o) }; };
  put('template.json', TEMPLATE); put('inbox.json', INBOX);
  const handler = async route => {
    const req = route.request(); const p = decodeURIComponent(new URL(req.url()).pathname.split('/contents/')[1] || '');
    if (req.method() === 'GET') {
      if (!repo[p]) return route.fulfill({ status: 404, body: '{}' });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: repo[p].sha, content: Buffer.from(repo[p].text).toString('base64') }) });
    }
    const body = JSON.parse(req.postData());
    if (repo[p] && body.sha !== repo[p].sha) return route.fulfill({ status: 409, body: '{}' });
    repo[p] = { sha: 's' + (++n), text: Buffer.from(body.content, 'base64').toString('utf8') };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: { sha: repo[p].sha } }) });
  };
  const errs = [], shots = process.env.SHOT_DIR;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB' });
  await ctx.clock.install({ time: new Date('2026-01-06T12:00:00+01:00') });   // a Tuesday, noon
  await ctx.route('https://api.github.com/**', handler);
  await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(APP);
  await page.evaluate(cfg => localStorage.setItem('overblik.cfg', JSON.stringify(cfg)), CFG);
  const synced = () => page.waitForFunction(() => /^synced/.test(document.getElementById('status').textContent), null, { timeout: 5000 });
  const settle = async () => { await page.waitForTimeout(300); await page.waitForFunction(() => !/syncing/.test(document.getElementById('status').textContent), null, { timeout: 5000 }); };
  await page.reload(); await synced();
  const tab = async t => { await page.click(`#tabs [data-tab="${t}"]`); await page.waitForTimeout(80); };
  const log = () => repo['log.json'] ? JSON.parse(repo['log.json'].text).days['2026-01-06'] || {} : {};
  const inbox = () => JSON.parse(repo['inbox.json'].text).items;
  const rowSel = name => `#tl li:has(.name:text-is("${name}"))`;
  const rowOf = name => page.$$eval('#tl li', (lis, name) => { const li = lis.find(l => (l.querySelector('.name') || {}).textContent === name);
    return li ? { log: [...li.querySelectorAll('[data-log]')].map(b => b.textContent), early: [...li.querySelectorAll('[data-early]')].map(b => b.textContent), move: !!li.querySelector('[data-mv]') } : null; }, name);

  await tab('today');
  await check('a row later today offers Log early, next to Move; a started row, work, and Læsning do not', async () => {
    assert.deepStrictEqual((await rowOf('Meditation, home')).early, ['Log early']);
    assert.deepStrictEqual((await rowOf('Meditation, home')).log, [], 'nothing to log until he asks');
    assert.deepStrictEqual((await rowOf('Praktisk')).early, ['Log early']);
    assert.deepStrictEqual((await rowOf('Meditation')).early, [], 'started: it has Done, Partly, Skipped already');
    assert.deepStrictEqual((await rowOf('Meditation')).log, ['Done', 'Partly', 'Skipped']);
    assert.deepStrictEqual((await rowOf('Desk')).early, [], 'not work');
    assert.deepStrictEqual((await rowOf('Læsning')).early, [], 'Log reading already marks Læsning');
  });
  await page.click(`${rowSel('Meditation, home')} [data-early]`);
  await check('Log early opens the same three the row gets at its start, and reads Close', async () => {
    const r = await rowOf('Meditation, home');
    assert.deepStrictEqual(r.log, ['Done', 'Partly', 'Skipped']); assert.deepStrictEqual(r.early, ['Close']);
  });
  await page.click(`${rowSel('Meditation, home')} [data-early]`);
  await check('Close folds it again without writing anything', async () => {
    assert.deepStrictEqual((await rowOf('Meditation, home')).log, []);
    assert.ok(!log()['19:30|Meditation, home']);
  });
  await page.click(`${rowSel('Meditation, home')} [data-early]`);
  await page.click(`${rowSel('Meditation, home')} [data-log][data-st="done"]`); await settle();
  if (shots) await page.screenshot({ path: path.join(shots, 'dec13-early.png'), fullPage: true });
  await check('Done before its time is written to log.json and only the choice stays', async () => {
    const e = log()['19:30|Meditation, home'];
    assert.strictEqual(e.status, 'done'); assert.strictEqual(e.start, '19:30'); assert.ok(e.at);
    const r = await rowOf('Meditation, home'); assert.deepStrictEqual(r.log, ['Done']); assert.deepStrictEqual(r.early, [], 'no Log early on a logged row');
    assert.ok(await page.$(`${rowSel('Meditation, home')} input[data-lognote]`), 'and the note field');
  });
  await page.reload(); await synced(); await tab('today');
  await check('after a reload the row still shows Done from the log', async () => {
    assert.deepStrictEqual((await rowOf('Meditation, home')).log, ['Done']);
  });
  await page.click(`${rowSel('Meditation, home')} [data-log][data-st="done"]`); await settle();
  await check('the same tap clears it, and the three stay open to pick again', async () => {
    assert.strictEqual(log()['19:30|Meditation, home'].status, null);
    const r = await rowOf('Meditation, home'); assert.deepStrictEqual(r.log, ['Done', 'Partly', 'Skipped']); assert.deepStrictEqual(r.early, ['Close']);
  });

  // an agenda block opened early: its list with tick boxes, the block's entry follows the ticks
  await page.click(`${rowSel('Praktisk')} [data-early]`);
  await check('an agenda block opened early shows its list and Skipped', async () => {
    assert.deepStrictEqual(await page.$$eval(`${rowSel('Praktisk')} .items .txt`, l => l.map(x => x.textContent)), ['Call the bank', 'Pay the bill', 'Book a table']);
    assert.deepStrictEqual((await rowOf('Praktisk')).log, ['Skipped']);
  });
  await page.click(`${rowSel('Praktisk')} button.box[data-id="a"]`); await settle();
  await check('a tick in a block opened early logs the block as partly', async () => {
    const e = log()['18:00|Praktisk'];
    assert.strictEqual(e.status, 'partly'); assert.deepStrictEqual(e.items, { done: 1, planned: 3 });
    assert.ok(inbox().find(i => i.id === 'a').done);
  });

  // change a to-do where the block shows it
  await page.click(`${rowSel('Praktisk')} button.txt[data-edit="b"]`);
  await check('tapping an item in a block on Today opens its edit form there, once, and does not tick it', async () => {
    assert.strictEqual(await page.$$eval('#e-text', l => l.length), 1, 'one form in the document');
    assert.ok(await page.$(`${rowSel('Praktisk')} #e-text`), 'under the block on Today');
    assert.strictEqual(await page.inputValue('#e-text'), 'Pay the bill (10m)');
    assert.strictEqual(inbox().find(i => i.id === 'b').done, null);
  });
  if (shots) await page.screenshot({ path: path.join(shots, 'dec13-edit-in-block.png'), fullPage: true });
  await page.fill('#e-text', 'Pay the electricity bill (10m)');
  await page.click('#e-save'); await settle();
  await check('Save changes the to-do in inbox.json and the block shows the new words', async () => {
    assert.strictEqual(inbox().find(i => i.id === 'b').text, 'Pay the electricity bill (10m)');
    assert.ok(!(await page.$('#e-text')), 'the form is gone');
    assert.ok((await page.$$eval(`${rowSel('Praktisk')} .items .txt`, l => l.map(x => x.textContent))).includes('Pay the electricity bill'));
  });
  await page.click(`${rowSel('Praktisk')} button.txt[data-edit="c"]`);
  await page.selectOption(`${rowSel('Praktisk')} #e-block`, 'hus'); await page.click('#e-save'); await settle();
  await check('moving a to-do to another block from the day takes it out of this block', async () => {
    assert.strictEqual(inbox().find(i => i.id === 'c').block, 'hus');
    assert.ok(!(await page.$(`${rowSel('Praktisk')} button.txt[data-edit="c"]`)));
  });
  await page.click(`${rowSel('Praktisk')} button.txt[data-edit="b"]`);
  await page.click(`${rowSel('Praktisk')} button.txt[data-edit="b"]`);
  await check('a second tap on the text closes the form', async () => {
    assert.ok(!(await page.$('#e-text')));
  });
  await page.click(`${rowSel('Praktisk')} button.txt[data-edit="b"]`);
  await tab('todos');
  await page.click('#groups button.txt[data-edit="b"]');
  await check('the same item tapped on the To-dos page moves the form there', async () => {
    assert.strictEqual(await page.$$eval('#e-text', l => l.length), 1);
    assert.ok(await page.$('#groups #e-text'));
  });
  await page.click('#e-cancel');

  // search on the phone
  await check('the To-dos page has Search to-dos at its top on the phone', async () => {
    assert.ok(await page.isVisible('#td-q')); assert.ok(!(await page.isVisible('#q-open')), 'the desk button stays hidden');
    const [q, fc] = await Promise.all([page.$eval('#td-q', e => e.getBoundingClientRect().top), page.$eval('#fc-sec', e => e.getBoundingClientRect().top)]);
    assert.ok(q < fc, 'above Focus');
  });
  await page.click('#td-q');
  await page.keyboard.type('hinge');
  if (shots) await page.screenshot({ path: path.join(shots, 'dec13-search.png') });
  await check('it opens the search box with the cursor in it, and finds a to-do by a word', async () => {
    assert.ok(await page.isVisible('#search')); assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'q');
    assert.deepStrictEqual(await page.$$eval('#q-res [data-qg="todo"] .q-t', l => l.map(x => x.textContent)), ['Fix the hinge on the wardrobe']);
  });
  await page.click('#q-res [data-qg="todo"] .q-hit');
  await page.waitForTimeout(150);
  await check('a hit closes the search and opens the to-do with its edit form on the To-dos page', async () => {
    assert.ok(!(await page.isVisible('#search')));
    assert.strictEqual(await page.inputValue('#e-text'), 'Fix the hinge on the wardrobe');
    assert.ok(await page.$eval('#e-text', e => !!e.closest('#groups, #backlog')), 'in the list, not on Today');
  });
  await page.click('#e-cancel');
  await page.click('#td-q'); await page.click('#q-close');
  await check('Close shuts the search box', async () => { assert.ok(!(await page.isVisible('#search'))); });

  await page.setViewportSize({ width: 1280, height: 900 }); await page.waitForTimeout(150);
  await check('on the desk the header Search stays and Search to-dos is hidden', async () => {
    assert.ok(await page.isVisible('#q-open')); assert.ok(!(await page.isVisible('#td-q')));
  });
  await check('Log early works on the desk too', async () => {
    assert.deepStrictEqual((await rowOf('Meditation, home')).log, ['Done', 'Partly', 'Skipped']);
  });

  // the desk: a tab on the Mac (13 Dec, "switching to To-dos doesn't switch anything")
  await page.setViewportSize({ width: 1280, height: 520 }); await page.waitForTimeout(150);
  await page.keyboard.press('Escape');
  const colTop = () => page.$eval('#col-plan', c => c.scrollTop);
  const nuY = () => page.$eval('#col-plan', c => { const s = c.querySelector('section[aria-label="Next up"]'); return Math.round(s.getBoundingClientRect().top - c.getBoundingClientRect().top + c.scrollTop); });
  const lit = sel => page.$eval(sel, e => e.classList.contains('dlight'));
  await page.click('#tabs [data-tab="todos"]'); await page.waitForTimeout(50);
  await check('on the desk the To-dos tab scrolls the middle column to Next up and lights it', async () => {
    const t = await colTop(), y = await nuY();
    assert.ok(t > 0 && Math.abs(t - (y - 8)) <= 2, `column at ${t}, Next up at ${y}`);
    assert.ok(await lit('#col-plan section[aria-label="Next up"]'));
  });
  if (shots) await page.screenshot({ path: path.join(shots, 'dec13-desk-todos.png') });
  await check('the light goes after a second', async () => {
    await page.waitForTimeout(1150); assert.ok(!(await lit('#col-plan section[aria-label="Next up"]')));
  });
  await page.click('#tabs [data-tab="todos"]'); await page.waitForTimeout(50);
  await check('a second tap goes back up to Focus and lights it', async () => {
    assert.ok(Math.abs((await colTop()) - (await page.$eval('#col-plan', c => { const e = c.querySelector('.page[data-page="todos"]'); return Math.round(e.getBoundingClientRect().top - c.getBoundingClientRect().top + c.scrollTop); }))) <= 2);
    assert.ok(await lit('#fc-sec'));
  });
  await page.keyboard.press('3'); await page.waitForTimeout(50);
  await check('the number key does the same as the tab', async () => {
    assert.ok(Math.abs((await colTop()) - ((await nuY()) - 8)) <= 2);
  });
  await page.click('#tabs [data-tab="today"]'); await page.waitForTimeout(50);
  await check('a tab whose column needs no scrolling still lights its page', async () => {
    assert.ok(await page.$eval('#col-day', c => !!c.querySelector('.dlight')));
    assert.ok(Math.abs((await colTop()) - ((await nuY()) - 8)) <= 2, 'the middle column stays where it was');
  });

  await check('no page errors', async () => { assert.deepStrictEqual(errs, []); });
  await browser.close();
  console.log(results.join('\n'));
  console.log(failed ? `\n${failed} failed` : `\nall ${results.length} passed`);
  process.exit(failed ? 1 : 0);
})();
