// Groceries and food prep (18 Dec 2026): capture read as groceries, the list, the weekly fill and its two to-dos, the recipe
// and its swap, two devices. Playwright against a mocked GitHub API, made-up items. Run: node tests/test_groceries.js (SHOT_DIR=/path)
const { chromium } = require('playwright');
const assert = require('assert'), path = require('path');
const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
const CFG = { owner: 'someone', repo: 'overblik-data', branch: 'main', token: 'github_pat_TEST' };
const TEMPLATE = { version: 1, anchor_a_monday: '2026-01-05', planning: { max_items: 3 }, events: [
  { name: 'Praktisk', kind: 'block', block: 'praktisk', source: 'Cal', days: ['thu'], start: '17:00', end: '18:00' },
  { name: 'Hus', kind: 'block', block: 'hus', source: 'Cal', days: ['sun'], start: '11:00', end: '12:30' }] };
const ts = '2026-01-01T00:00:00.000Z', K = (kind, id, x) => ({ id, kind, ...x, created: ts, updated: ts });
const rec = (n, id, name, ingredients) => K('recipe', id, { name, order: n, portions: 6, protein: 30, keeps: 'freezes well', ingredients, steps: ['Cook it.'] });
const GROC = { version: 1, items: [K('staple', 's1', { text: 'Skyr' }), K('staple', 's2', { text: 'Bananer' }), K('prep', 'prep', { first: '2026-01-18', every: 14 }),
  rec(1, 'r1', 'Chili', ['2 dåser bønner', '2 løg']), rec(2, 'r2', 'Curry', ['600 g tofu', '400 g ris'])] };
const INBOX = { version: 1, items: [{ id: 'lamp', text: 'Hang the lamp (45m)', block: 'hus', created: '2025-12-01', updated: '2025-12-01T08:00:00Z', done: null, by: '2026-01-02' }] };
(async () => {
  const results = []; let failed = 0;
  const check = async (name, fn) => { try { await fn(); results.push('ok    ' + name); } catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n').slice(0, 4).join(' | ')); } };
  const repo = {}; let n = 0; const put = (p, o) => { repo[p] = { sha: 's' + (++n), text: JSON.stringify(o) }; };
  put('template.json', TEMPLATE); put('inbox.json', INBOX); put('groceries.json', GROC);
  const handler = async route => {
    const req = route.request(), p = decodeURIComponent(new URL(req.url()).pathname.split('/contents/')[1] || '');
    if (req.method() === 'GET') return repo[p] ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: repo[p].sha, content: Buffer.from(repo[p].text).toString('base64') }) }) : route.fulfill({ status: 404, body: '{}' });
    const b = JSON.parse(req.postData()); if (repo[p] && b.sha !== repo[p].sha) return route.fulfill({ status: 409, body: '{}' });
    repo[p] = { sha: 's' + (++n), text: Buffer.from(b.content, 'base64').toString('utf8') };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: { sha: repo[p].sha } }) });
  };
  const errs = [], shots = process.env.SHOT_DIR, browser = await chromium.launch();
  const open = async iso => { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB' });
    await ctx.clock.install({ time: new Date(iso) }); await ctx.route('https://api.github.com/**', handler);
    await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.addInitScript(c => localStorage.setItem('overblik.cfg', JSON.stringify(c)), CFG); await p.goto(APP); await sync(p); return p; };
  const sync = async p => { await p.waitForTimeout(350); await p.waitForFunction(() => !syncing && !syncAgain && !meta.dirty && !groc.dirty, null, { timeout: 8000 }); };
  const to = async (p, iso) => { await p.clock.setFixedTime(new Date(iso)); await p.evaluate(() => sync('t')); await sync(p); };
  const G = () => JSON.parse(repo['groceries.json'].text).items, I = () => JSON.parse(repo['inbox.json'].text).items;
  const buy = () => G().filter(x => x.kind === 'item' && !x.got && !x.removed).map(x => x.text).sort();
  const a = await open('2026-01-06T12:00:00+01:00');   // a Tuesday

  await check('food is read as groceries; gifts, chores, coffee with someone and thoughts are not', async () => {
    const g = t => a.evaluate(t => capGuess(t), t);
    for (const t of ['Køb mælk', 'mælk, æg og rugbrød', 'køb 2 dåser kikærter', 'Laktosefri mælk', 'buy milk', 'Husk at købe ost', 'cherrytomater', 'indkøb: lys til kagen', 'lys på indkøbslisten']) assert.strictEqual(await g(t), 'grocery', t);
    for (const t of ['Køb gavepapir', 'Køb overlag til elcykel', 'Vand planter hver weekend', 'Kaffe med Peter', 'Bestil vin til mor', 'Hang the lamp', 'I like coffee when it rains']) assert.notStrictEqual(await g(t), 'grocery', t);
  });
  await check('what he types lands on the list, split, once; any text can be put there by hand', async () => {
    const add = async t => { await a.fill('#cap', t); await a.click('#cap-go'); await sync(a); };
    await add('Køb mælk, æg og rugbrød'); await add('mælk'); assert.deepStrictEqual(buy(), ['Mælk', 'Rugbrød', 'Æg']);
    await a.fill('#cap', 'Fødselsdagslys'); await a.click('#cap-kind'); await a.click('.chip.grocery'); await a.click('#cap-go'); await sync(a); assert.ok(buy().includes('Fødselsdagslys'));
    assert.strictEqual(await a.evaluate(() => capGuess('fødselsdagslys')), 'grocery', 'and it is known the next time'); assert.strictEqual(I().length, 1, 'no to-do');
  });
  await check('nothing is filled in before Wednesday; then the staples and Handle ind, first in Hus', async () => {
    assert.ok(!I().some(i => i.auto)); await to(a, '2026-01-07T08:00:00+01:00');
    assert.ok(buy().includes('Skyr') && buy().includes('Bananer')); const s = I().find(i => i.id === 'shop-2026-01-11'); assert.deepStrictEqual([s.block, s.by, s.top], ['hus', '2026-01-11', true]);
    assert.deepStrictEqual(await a.evaluate(() => items.filter(i => i.block === 'hus').sort(byImportance).map(i => i.id)), ['shop-2026-01-11', 'lamp']);
    const was = repo['groceries.json'].sha + repo['inbox.json'].sha; await to(a, '2026-01-07T09:00:00+01:00'); assert.strictEqual(repo['groceries.json'].sha + repo['inbox.json'].sha, was, 'once');
  });
  await check('the list on the To-dos page, grouped as in the shop, opened from Today', async () => {
    await a.click('#gr-go'); const t = await a.textContent('#gr'); assert.ok(t.indexOf('Frugt og grønt') < t.indexOf('Brød') && t.indexOf('Brød') < t.indexOf('Køl')); assert.match(t, /Next food prep: Sun 18 Jan/); if (shots) await a.screenshot({ path: path.join(shots, 'list.png') });
  });
  await check('a second device with an old copy never brings back what was bought', async () => {
    await a.click('#gr .box[data-gr="w-2026-01-11-s1"]'); await sync(a); const b = await open('2026-01-08T10:00:00+01:00');
    assert.ok(!buy().includes('Skyr')); assert.strictEqual(I().filter(i => i.auto === 'shop').length, 1); await b.context().close();
  });
  await check('the last tick does Handle ind too, and putting one back opens it', async () => {
    for (let k = 0; k < 9 && await a.locator('#gr .item:not(.done) .box').count(); k++) { await a.clock.setFixedTime(new Date(Date.parse('2026-01-08T18:00:00+01:00') + k * 6e4)); await a.locator('#gr .item:not(.done) .box').first().click(); await a.waitForTimeout(60); }
    await sync(a); assert.deepStrictEqual(buy(), []); assert.ok(I().find(i => i.auto === 'shop').done);
    await a.clock.setFixedTime(new Date('2026-01-08T19:00:00+01:00')); await a.locator('#gr .item.done .box').first().click(); await sync(a); assert.ok(!I().find(i => i.auto === 'shop').done); assert.strictEqual(buy().length, 1);
  });
  await check('a food prep week: ingredients, the recipe as Hus, shopping in Praktisk before it; what is left is not doubled', async () => {
    const left = buy()[0]; await to(a, '2026-01-14T08:00:00+01:00'); const l = buy(); ['2 dåser bønner', '2 løg', 'Skyr', 'Bananer'].forEach(x => assert.strictEqual(l.filter(y => y === x).length, 1, x)); assert.strictEqual(l.filter(x => x === left).length, 1);
    const p = I().find(i => i.id === 'prep-2026-01-18'), s = I().find(i => i.id === 'shop-2026-01-18'); assert.strictEqual(p.text, 'Food prep: Chili (90m)'); assert.deepStrictEqual([p.block, s.block], ['hus', 'praktisk']);
    const old = I().find(i => i.id === 'shop-2026-01-11'); assert.ok(old.done && old.dropped, "last week's is let go");
  });
  await check('another recipe, or none, for that Sunday: list and to-do follow', async () => {
    await a.clock.setFixedTime(new Date('2026-01-14T08:05:00+01:00')); await a.selectOption('#gr-pick', 'r2'); await sync(a); assert.ok(buy().includes('600 g tofu') && !buy().includes('2 løg')); assert.match(I().find(i => i.auto === 'prep').text, /Curry/);
    await a.clock.setFixedTime(new Date('2026-01-14T08:06:00+01:00')); await a.selectOption('#gr-pick', ''); await sync(a); assert.ok(!buy().includes('600 g tofu')); assert.ok(I().find(i => i.auto === 'prep').dropped); assert.match(await a.textContent('#gr'), /Next food prep: Sun 1 Feb/);
    await a.clock.setFixedTime(new Date('2026-01-14T08:07:00+01:00')); await a.evaluate(() => { setPrep('2026-01-18', 'r1'); render(); sync('t'); }); await sync(a); assert.ok(buy().includes('2 løg') && !I().find(i => i.auto === 'prep').done);
  });
  await check('on the day: the recipe stands in the Hus block', async () => {
    await to(a, '2026-01-18T11:05:00+01:00'); await a.click('#tabs [data-tab="today"]'); const t = await a.textContent('#tl'); assert.match(t, /Food prep: Chili.*6 portions.*2 dåser bønner.*Cook it/); assert.ok(!t.includes('Hang the lamp'), 'it takes the whole block'); if (shots) await a.screenshot({ path: path.join(shots, 'prep.png') });
  });
  await check('staples are added, also to this week, and removed', async () => {
    await a.evaluate(() => { showPage('todos'); grOpen.staples = true; render(); }); await a.fill('#gr-new', 'hummus'); await a.press('#gr-new', 'Enter'); await sync(a); assert.ok(G().some(x => x.kind === 'staple' && x.text === 'Hummus') && buy().includes('Hummus'));
    await a.clock.setFixedTime(new Date('2026-01-18T11:10:00+01:00')); await a.click('.gr-s [data-grrm="s2"]'); await sync(a); assert.ok(G().find(x => x.id === 's2').removed); assert.ok(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  });
  await check('no script error', async () => assert.deepStrictEqual(errs, []));
  await browser.close(); results.forEach(r => console.log(r)); console.log(failed ? `\n${failed} failed` : `\nall ${results.length} passed`); process.exit(failed ? 1 : 0);
})();
