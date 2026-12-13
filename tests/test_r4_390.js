// R4 of the roadmap (12 Dec 2026), at 390 px: nothing changes under 900 px. The same made-up data is opened in the fixture
// build (tests/fixtures/v40_index.html since 13 Dec, which adds Search to-dos and Log early on purpose; v39 since R8, which adds the trends and People to the Week page on purpose; v38 since R7, which adds Focus at the top of the To-dos page on purpose; v37 since R6, v36 since R5, v35 before) and in this one; on every page the position, size and text of
// every element with an id that is on screen must be the same. Then the parts R4 adds are checked to stay out of sight.
// A later session that changes the phone layout on purpose replaces the fixture with the build it starts from and says so.
// Run: node tests/test_r4_390.js   (exit code 0 = all passed)
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');
const { mockRepos, CFG } = require('./_r4_data');
const NEW = 'file://' + path.resolve(__dirname, '..', 'index.html');
const OLD = 'file://' + path.resolve(__dirname, 'fixtures', 'v40_index.html');
const PAGES = ['today', 'todos', 'tb', 'week'];

async function open(browser, app, time){
  const { handler, repos } = mockRepos(), errs = [];
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB' });
  await ctx.clock.install({ time: new Date(time) });
  await ctx.route('https://api.github.com/**', handler);
  await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  await page.goto(app);
  await page.evaluate(cfg => localStorage.setItem('overblik.cfg', JSON.stringify(cfg)), CFG);
  await page.reload();
  await page.waitForTimeout(400);
  await page.waitForFunction(() => !tbBusy && !/syncing/.test(document.getElementById('status').textContent), null, { timeout: 8000 });
  await page.waitForTimeout(200);
  return { ctx, page, errs, repos };
}
// Every element with an id that is laid out (not display: none), its box and its own text; the page's height
// 13 Dec adds Search to-dos at the top of the To-dos page (#td-q) and Log early on rows later today (.early-l, and .early
// once opened) on purpose: in this build they are hidden while the page is measured, so everything else must still sit
// where the fixture (the v40 build) has it; test_dec13.js checks them itself. (R8's trends and People are in the fixture now.)
const ADDED = ['#td-q', '.early-l', '.early'];
async function fingerprint(page, hide){
  return page.evaluate(hide => {
    const held = (hide || []).flatMap(sel => [...document.querySelectorAll(sel)]).map(el => [el, el.style.display]);
    held.forEach(([el]) => { el.style.display = 'none'; });
    const out = [];
    document.querySelectorAll('[id]').forEach(el => {
      if (!el.getClientRects().length) return;
      const r = el.getBoundingClientRect(), s = getComputedStyle(el);
      if (s.visibility === 'hidden') return;
      out.push([el.id, Math.round(r.x), Math.round(r.y + window.scrollY), Math.round(r.width), Math.round(r.height), (el.innerText || el.value || '').replace(/\s+/g, ' ').slice(0, 120)]);
    });
    const res = { els: out, height: document.documentElement.scrollHeight, focus: document.activeElement && document.activeElement.id };
    held.forEach(([el, d]) => { el.style.display = d; });
    return res;
  }, hide);
}

(async () => {
  const results = []; let failed = 0;
  const check = async (name, fn) => {
    try { await fn(); results.push('ok    ' + name); }
    catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n').slice(0, 8).join(' ')); }
  };
  const browser = await chromium.launch();
  const prints = { old: {}, new: {} }, errs = [];
  for (const [time, tag] of [['2026-01-06T18:00:00+01:00', 'evening'], ['2026-01-06T09:30:00+01:00', 'morning']]) {
    for (const v of ['old', 'new']) {
      const o = await open(browser, v === 'old' ? OLD : NEW, time);
      for (const p of PAGES) {
        await o.page.click(`#tabs [data-tab="${p}"]`); await o.page.waitForTimeout(80);
        prints[v][tag + ' ' + p] = await fingerprint(o.page, v === 'new' ? ADDED : []);
      }
      // the journal page with its Ideas and Read panes open, as he would tap them
      for (const t of ['ideas', 'read']) { await o.page.click('#tabs [data-tab="tb"]'); await o.page.click(`.tb-tabs [data-tb="${t}"]`); prints[v][tag + ' tb ' + t] = await fingerprint(o.page, v === 'new' ? ADDED : []); }
      if (v === 'new') errs.push(...o.errs);
      if (v === 'new' && tag === 'evening') {
        const page = o.page;
        await check('the parts R4 adds stay out of sight: no desk, no search button, no key line, Write and its editor where they were', async () => {
          for (const sel of ['#desk', '#q-open', '#f-keys', '#search', '#wr-sec']) assert.ok(!(await page.isVisible(sel)), sel + ' hidden');
          await page.click('#tabs [data-tab="tb"]');
          assert.ok(await page.isVisible('.tb-tabs [data-tb="journal"]'));
          assert.strictEqual(await page.$eval('#tb-journal', el => el.parentElement.id), 'tb-sec');
          await page.click('.tb-tabs [data-tb="ideas"]');
          assert.strictEqual(await page.$$eval('[data-tbwork]', l => l.length), 0, 'no Work on it under 900 px');
          assert.deepStrictEqual(await page.$$eval('.wrap > .page', ps => ps.map(p => p.dataset.page)), ['today', 'tomorrow', 'beach', 'todos', 'tb', 'week']);
        });
        await check('the capture box still has the cursor when the app opens on the phone', async () => {
          await page.reload(); await page.waitForTimeout(600);
          assert.strictEqual(await page.evaluate(() => document.activeElement.id), 'cap');
        });
        await check('a draft typed on the phone is there after a reload, and gone once saved (his answer 2)', async () => {
          await page.click('#tabs [data-tab="tb"]'); await page.click('.tb-tabs [data-tb="journal"]');
          await page.fill('#tb-j-text', 'Half a thought');
          await page.reload(); await page.waitForTimeout(600);
          assert.strictEqual(await page.inputValue('#tb-j-text'), 'Half a thought');
          await page.click('#tabs [data-tab="tb"]'); await page.click('.tb-tabs [data-tb="journal"]'); await page.click('#tb-j-save');
          await page.waitForTimeout(600);
          assert.ok(o.repos['tankebaenken-data']['journal/2026-01.md'].includes('Half a thought'));
          await page.reload(); await page.waitForTimeout(400);
          assert.strictEqual(await page.inputValue('#tb-j-text'), '');
        });
      }
      await o.ctx.close();
    }
  }
  for (const key of Object.keys(prints.old)) {
    await check(`390 px, ${key}: every element where the fixture build has it`, async () => {
      const a = prints.old[key], b = prints.new[key];
      const ka = new Map(a.els.map(e => [e[0], e])), kb = new Map(b.els.map(e => [e[0], e]));
      const diffs = [];
      ka.forEach((e, id) => { const f = kb.get(id); if (!f) diffs.push('missing ' + id); else if (JSON.stringify(e) !== JSON.stringify(f)) diffs.push(id + ' ' + JSON.stringify(e.slice(1, 5)) + ' became ' + JSON.stringify(f.slice(1, 5)) + (e[5] !== f[5] ? ` text "${e[5]}" became "${f[5]}"` : '')); });
      kb.forEach((e, id) => { if (!ka.has(id)) diffs.push('new on screen ' + id); });
      if (a.height !== b.height) diffs.push(`page height ${a.height} became ${b.height}`);
      if (a.focus !== b.focus) diffs.push(`focus ${a.focus} became ${b.focus}`);
      assert.deepStrictEqual(diffs, []);
      assert.ok(a.els.length >= 15, `the fingerprint holds the page (${a.els.length} elements)`);
    });
  }
  await check('no page errors', async () => { assert.deepStrictEqual(errs, []); });
  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${results.length - failed} of ${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
})();
