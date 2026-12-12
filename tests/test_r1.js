// R1 (12 Dec 2026): one sync layer for every hub file the app writes, and the inbox archive.
// Run: node tests/test_r1.js   (exit code 0 = all checks passed). Made-up data only.
//  1. What reaches the repo is what v32 wrote, byte for byte (tests/fixtures/r1_golden.json, recorded from v32 by
//     tests/r1_scenario.js): every file the app writes, each with a write from another device in between.
//  2. The layer: a change made while a write is on its way goes next; a change made offline waits and goes when online;
//     a conflict on targets.json and on usage.json is re-read and retried (v32 gave targets up).
//  3. The archive: done items older than 90 days move to inbox_archive.json and leave the inbox only once the archive is
//     written; a failed archive write loses nothing; a device with an old copy does not bring them back; the block guess and
//     the Built list still read them.
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');
const { run } = require('./r1_scenario');

const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
const GOLDEN = require('./fixtures/r1_golden.json');
const CFG = { owner: 'someone', repo: 'overblik-data', branch: 'main', token: 'github_pat_TEST' };
const NOW = '2026-01-06T12:00:00+01:00';
const TEMPLATE = { version: 1, anchor_a_monday: '2026-01-05', events: [
  { name: 'Praktisk', kind: 'block', block: 'praktisk', source: 'Cal', days: ['tue'], start: '18:00', end: '18:45' }] };
// Where the device may differ from v32 on purpose, with the reason. Anything else that differs fails.
const ALLOWED = {
  '/second/stores/overblik.sessions': 'the device keeps sessions in start order also when another device wrote them out of order (v32 kept the file\'s order; every device writes them sorted)',
};

function diffs(a, b, p = '', out = []){
  if (typeof a !== typeof b || Array.isArray(a) !== Array.isArray(b)) { out.push(p); return out; }
  if (a && typeof a === 'object') {
    new Set([...Object.keys(a), ...Object.keys(b)]).forEach(k => { if (!(k in a) || !(k in b)) out.push(p + '/' + k); else diffs(a[k], b[k], p + '/' + k, out); });
  } else if (a !== b) out.push(p);
  return out;
}

(async () => {
  const results = []; let failed = 0;
  const check = async (name, fn) => { try { await fn(); results.push('ok    ' + name); } catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n')[0]); } };

  // ---- 1. the bytes
  const now = await run(APP);
  await check('every hub file is written as v32 wrote it (19 writes, each with a conflict re-read)', async () => {
    assert.deepStrictEqual(now.errs, []);
    assert.strictEqual(now.first.puts.length, GOLDEN.first.puts.length);
    now.first.puts.forEach((x, i) => { const g = GOLDEN.first.puts[i];
      assert.strictEqual(x.path + ' ' + x.message, g.path + ' ' + g.message, `write ${i}`);
      assert.strictEqual(x.text, g.text, `bytes of write ${i} (${x.path})`); });
    assert.deepStrictEqual(now.first.files, GOLDEN.first.files);
    assert.deepStrictEqual(now.second.puts, GOLDEN.second.puts);
  });
  await check('what the device keeps after both syncs is as v32 kept it, apart from the listed differences', async () => {
    const d = diffs(GOLDEN, now).filter(p => !/^\/first\/(puts|files)|^\/second\/puts/.test(p));
    const unexpected = d.filter(p => !ALLOWED[p]);
    assert.deepStrictEqual(unexpected, []);
  });

  // ---- a small mocked repo for 2 and 3
  const repo = {}; let shaN = 0; const log = []; let down = false; const hold = {}, conflictOnce = new Set(), failPut = new Set();
  const put = (p, obj) => { repo[p] = { sha: 'sha' + (++shaN), text: typeof obj === 'string' ? obj : JSON.stringify(obj, null, 1) + '\n' }; };
  const json = p => JSON.parse(repo[p].text);
  const handler = async route => {
    const req = route.request(), u = new URL(req.url()), p = decodeURIComponent(u.pathname.split('/contents/')[1]);
    if (down) return route.abort('failed');
    if (!u.pathname.includes('/overblik-data/')) return route.fulfill({ status: 404, body: '{}' });
    if (req.method() === 'GET') {
      if (!repo[p]) return route.fulfill({ status: 404, body: '{}' });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: repo[p].sha, content: Buffer.from(repo[p].text).toString('base64') }) });
    }
    const body = JSON.parse(req.postData()), text = Buffer.from(body.content, 'base64').toString('utf8');
    log.push(p + ': ' + body.message);
    if (hold[p]) { const h = hold[p]; delete hold[p]; await h; }
    if (failPut.has(p)) return route.fulfill({ status: 500, body: '{}' });
    if (repo[p] && body.sha !== repo[p].sha) return route.fulfill({ status: 409, body: '{}' });
    if (conflictOnce.has(p)) { conflictOnce.delete(p); put(p, repo[p] ? repo[p].text : '{}'); return route.fulfill({ status: 409, body: '{}' }); }
    put(p, text); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: { sha: repo[p].sha } }) });
  };
  const browser = await chromium.launch(), errs = [];
  const device = async (label, local = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 400, height: 900 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB' });
    await require('./_all_pages')(ctx);
    await ctx.clock.install({ time: new Date(NOW) });
    await ctx.route('https://api.github.com/**', handler);
    await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await ctx.addInitScript(([cfg, local]) => { if (localStorage.getItem('overblik.cfg')) return;
      localStorage.setItem('overblik.cfg', JSON.stringify(cfg)); Object.entries(local).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); }, [CFG, local]);
    const page = await ctx.newPage(); page.on('pageerror', e => errs.push(label + ': ' + e.message));
    return page;
  };
  const settle = async page => { await page.waitForTimeout(150); await page.waitForFunction(() => !/syncing/.test(document.getElementById('status').textContent), null, { timeout: 8000 }); await page.waitForTimeout(250); };
  const syncNow = async (page, why = 'test') => { await page.evaluate(w => sync(w), why); await settle(page); };
  const store = (page, k) => page.evaluate(k => JSON.parse(localStorage.getItem(k)), k);

  const T = d => d + 'T09:00:00.000Z';
  put('template.json', TEMPLATE);
  put('inbox.json', { version: 1, updated: T('2026-01-05'), items: [
    { id: 'old1', text: 'Fix the hinge of the wardrobe', block: 'hus', created: '2025-09-01', updated: T('2025-09-30'), done: T('2025-09-30') },
    { id: 'old2', text: 'Dark mode for the week page', block: 'app', created: '2025-09-02', updated: T('2025-09-20'), done: T('2025-09-20') },
    { id: 'drop1', text: 'Sort old receipts', block: 'praktisk', created: '2025-08-01', updated: T('2025-09-10'), done: T('2025-09-10'), dropped: true },
    { id: 'rec1', text: 'Return the library book', block: 'praktisk', created: '2025-12-01', updated: T('2025-12-20'), done: T('2025-12-20') },
    { id: 'open1', text: 'Call the bank', block: 'praktisk', created: '2025-08-15', updated: T('2025-08-15'), done: null }] });
  const inboxIds = () => json('inbox.json').items.map(i => i.id).sort();

  // ---- 3. the archive (first, on a fresh repo)
  failPut.add('inbox_archive.json');
  const p1 = await device('p1'); await p1.goto(APP); await settle(p1);
  await check('archive: when its write fails, the inbox keeps every item', async () => {
    assert.deepStrictEqual(inboxIds(), ['drop1', 'old1', 'old2', 'open1', 'rec1']);
    assert.ok(!repo['inbox_archive.json']);
    assert.strictEqual((await store(p1, 'overblik.archive')).dirty, true);
    assert.strictEqual((await p1.evaluate(() => items.length)), 5);
  });
  failPut.delete('inbox_archive.json'); log.length = 0;
  await syncNow(p1);
  await check('archive: done items older than 90 days move, the archive written before the inbox', async () => {
    assert.deepStrictEqual(json('inbox_archive.json').items.map(i => i.id), ['drop1', 'old1', 'old2']);
    assert.strictEqual(json('inbox_archive.json').version, 1);
    assert.deepStrictEqual(inboxIds(), ['open1', 'rec1'], 'a done item 17 days old and an open item 144 days old stay');
    const a = log.findIndex(m => m.startsWith('inbox_archive.json')), b = log.findIndex(m => m.startsWith('inbox.json'));
    assert.ok(a >= 0 && b > a, log.join(' | '));
    assert.deepStrictEqual(await p1.evaluate(() => items.map(i => i.id).sort()), ['open1', 'rec1']);
  });
  await check('archive: the Built list and the block guess still read archived items', async () => {
    assert.match(await p1.textContent('#apps details.built'), /Dark mode for the week page/);
    assert.strictEqual(await p1.evaluate(() => guessBlock('oil the wardrobe hinge')), 'hus');
    assert.strictEqual(await p1.evaluate(() => guessBlock('pay the rent')), 'praktisk');
  });
  const writesBefore = log.length;
  const p2 = await device('p2', { 'overblik.items': [
    { id: 'old1', text: 'Fix the hinge of the wardrobe', block: 'hus', created: '2025-09-01', updated: T('2025-09-30'), done: T('2025-09-30') },
    { id: 'open1', text: 'Call the bank', block: 'praktisk', created: '2025-08-15', updated: T('2025-08-15'), done: null }],
    'overblik.meta': { sha: null, lastSync: '2025-12-01T10:00:00.000Z', dirty: false } });
  await p2.goto(APP); await settle(p2);
  await check('archive: a device with an old copy of an archived item does not bring it back', async () => {
    assert.deepStrictEqual(inboxIds(), ['open1', 'rec1']);
    assert.ok(!log.slice(writesBefore).some(m => m.startsWith('inbox.json')), 'no inbox write at all: ' + log.slice(writesBefore).join(' | '));
    assert.deepStrictEqual(await p2.evaluate(() => items.map(i => i.id).sort()), ['open1', 'rec1']);
  });

  { const j = json('inbox.json'); j.items.push({ id: 'old3', text: 'Renew the passport', block: 'praktisk', created: '2025-09-03', updated: T('2025-09-25'), done: T('2025-09-25') }); put('inbox.json', j); }
  log.length = 0; await syncNow(p1);
  await check('archive: an item that turns old moves in the same sync, the inbox written after the archive', async () => {
    assert.deepStrictEqual(json('inbox_archive.json').items.map(i => i.id), ['drop1', 'old1', 'old2', 'old3']);
    assert.deepStrictEqual(inboxIds(), ['open1', 'rec1']);
    const a = log.findIndex(m => m.startsWith('inbox_archive.json')), b = log.findIndex(m => /^inbox\.json: overblik: archive \(1 open\)/.test(m));
    assert.ok(a >= 0 && b > a, log.join(' | '));
  });

  // ---- 2. the layer
  let release; hold['events.json'] = new Promise(r => { release = r; });
  await p1.evaluate(() => { const ts = new Date().toISOString();
    events.items.push({ id: 'ev1', title: 'Dentist', date: '2026-01-09', start: '14:00', end: '15:00', calendar: 'Transport', created: ts, updated: ts }); events.dirty = true; ls.set('overblik.events', events); sync('event'); });
  for (let t = 0; t < 100 && !log.some(m => m.startsWith('events.json')); t++) await new Promise(r => setTimeout(r, 50));   // the write is on its way
  await p1.evaluate(() => { const ts = new Date().toISOString();
    events.items.push({ id: 'ev2', title: 'Haircut', date: '2026-01-10', start: '10:00', end: '10:30', calendar: 'Transport', created: ts, updated: ts }); events.dirty = true; ls.set('overblik.events', events); sync('event'); });
  release(); await settle(p1); await settle(p1);
  await check('layer: a change made while a write is on its way goes next', async () => {
    assert.deepStrictEqual(json('events.json').items.map(i => i.id).sort(), ['ev1', 'ev2']);
    assert.strictEqual((await store(p1, 'overblik.events')).dirty, false);
  });

  down = true;
  await p1.evaluate(() => { const ts = new Date().toISOString();
    packing.rules.push({ id: 'pk1', item: 'Towel', for: 'Gym', created: ts, updated: ts }); packing.dirty = true; ls.set('overblik.packing', packing); sync('packing'); });
  await settle(p1);
  await check('layer: a change made offline waits on the device', async () => {
    assert.ok(!repo['packing.json']);
    assert.strictEqual((await store(p1, 'overblik.packing')).dirty, true);
    assert.match(await p1.textContent('#status'), /offline|failed/);
  });
  down = false; await syncNow(p1);
  await check('layer: and goes with the next sync', async () => {
    assert.deepStrictEqual(json('packing.json').rules.map(r => r.item), ['Towel']);
    assert.strictEqual((await store(p1, 'overblik.packing')).dirty, false);
  });

  put('targets.json', { updated: T('2026-01-05'), targets: { Work: 30 } }); conflictOnce.add('targets.json');
  await p1.evaluate(() => { targets.targets = { Work: 35 }; targets.dirty = true; ls.set('overblik.targets', targets); });
  await syncNow(p1);
  await check('layer: a conflict on targets.json is re-read and retried (v32 gave up)', async () => {
    assert.deepStrictEqual(json('targets.json').targets, { Work: 35 });
    assert.strictEqual((await store(p1, 'overblik.targets')).dirty, false);
  });

  put('usage.json', { devices: { other: { name: 'Mac', days: { '2026-01-04': { opens: 2 } } } } }); conflictOnce.add('usage.json');
  await p1.evaluate(() => { usage.days['2026-01-05'] = { opens: 4, pages: {}, push: 0, taps: {} }; usage.sent = null; ls.set('overblik.usage', usage); });
  await syncNow(p1);
  await check('layer: a conflict on usage.json is re-read and retried, the other device\'s entry kept', async () => {
    const u = json('usage.json');
    assert.deepStrictEqual(Object.keys(u.devices).length, 2);
    assert.strictEqual(u.devices.other.days['2026-01-04'].opens, 2);
  });

  await check('no page errors', async () => assert.deepStrictEqual(errs, []));
  await browser.close();
  console.log(results.join('\n'));
  console.log(failed ? `\n${failed} FAILED` : '\nall passed');
  process.exit(failed ? 1 : 0);
})();
