// Packing ticks synced across devices (12 Dec 2026): pack_ticks.json in the hub, merged per date and item, the newest tap
// wins (an untick too), ticks kept on a device before the change are carried over once, past dates are dropped.
// Two browser contexts (the phone and the Mac) share one mocked GitHub repo. Made-up data.
// Run: node tests/test_packticks.js        (exit code 0 = all checks passed; SHOT_DIR=/path saves two screenshots)
const { chromium } = require('playwright');
const assert = require('assert');
const path = require('path');

const APP = 'file://' + path.resolve(__dirname, '..', 'index.html');
const CFG = { owner: 'someone', repo: 'overblik-data', branch: 'main', token: 'github_pat_TEST' };
const TEMPLATE = { version: 1, anchor_a_monday: '2026-01-05', events: [
  { name: 'Praktisk', kind: 'block', block: 'praktisk', source: 'Arbejde', days: ['thu'], start: '16:30', end: '17:30' } ] };
const TOMORROW = { date: '2026-01-07', week: 'A', generated: '2026-01-06T18:30:00+01:00', plan_id: '2026-01-07@p', info: [],
  events: [ { start: '18:00', end: '20:00', name: 'Beach', kind: 'sport', source: 'Transport' } ],
  proposals: [], changes: [], away: [ { from: '17:30', to: '20:30', for: ['Beach'] } ],
  pack: [ { for: 'Every day', items: ['keys'] }, { for: 'Beach', items: ['sand socks', 'towel', 'water'] } ] };
const OLD_TICKS = { '2026-01-07': { 'Beach|towel': true }, '2026-01-01': { 'Beach|towel': true } };   // the phone's ticks before 12 Dec
const BTN = k => `#tm-pack button[data-pack="2026-01-07/${k}"]`;

(async () => {
  const results = []; let failed = 0;
  const check = async (name, fn) => {
    try { await fn(); results.push('ok    ' + name); }
    catch (e) { failed++; results.push('FAIL  ' + name + '\n      ' + String(e.message).split('\n').slice(0, 6).join(' ')); }
  };
  const store = { 'template.json': JSON.stringify(TEMPLATE), 'tomorrow.json': JSON.stringify(TOMORROW), 'inbox.json': JSON.stringify({ version: 1, items: [] }) };
  const v = {}; const sha = p => 'sha-' + p + '-' + (v[p] || 0); let conflicts = 0, holdTicks = 0, offline = false;   // routes bypass setOffline, so offline is the handler failing
  const handler = async route => {
    if (offline) return route.abort('internetdisconnected');
    const req = route.request(); const p = decodeURIComponent(new URL(req.url()).pathname.split('/contents/')[1]);
    if (req.method() === 'GET') {
      if (store[p] === undefined) return route.fulfill({ status: 404, body: '{}' });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: sha(p), content: Buffer.from(store[p]).toString('base64') }) });
    }
    const body = JSON.parse(req.postData());
    if (p === 'pack_ticks.json' && holdTicks) await new Promise(r => setTimeout(r, holdTicks));
    if (store[p] !== undefined && body.sha !== sha(p)) { if (p === 'pack_ticks.json') conflicts++; return route.fulfill({ status: 409, body: '{}' }); }
    store[p] = Buffer.from(body.content, 'base64').toString('utf8'); v[p] = (v[p] || 0) + 1;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: { sha: sha(p) } }) });
  };
  const errs = [];
  const browser = await chromium.launch();
  const device = async (name, seed) => {
    const ctx = await browser.newContext({ viewport: { width: 400, height: 1400 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB' });
    await require('./_all_pages')(ctx);
    await ctx.clock.install({ time: new Date('2026-01-06T19:30:00+01:00') });   // a Tuesday evening: tomorrow's plan is in
    await ctx.route('https://api.github.com/**', handler);
    await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    const page = await ctx.newPage(); page.on('pageerror', e => errs.push(name + ': ' + e.message));
    await page.goto(APP);
    await page.evaluate(([cfg, seed]) => { localStorage.setItem('overblik.cfg', JSON.stringify(cfg)); if (seed) localStorage.setItem('overblik.pack', JSON.stringify(seed)); }, [CFG, seed]);
    await page.reload(); await page.waitForFunction(() => /^synced/.test(document.getElementById('status').textContent), null, { timeout: 8000 });
    return page;
  };
  const settle = async page => { await page.waitForTimeout(300); await page.waitForFunction(() => !/syncing/.test(document.getElementById('status').textContent), null, { timeout: 8000 }); };
  const resync = async page => { await page.evaluate(() => sync('resume')); await settle(page); };
  const pressed = async (page, k) => (await page.getAttribute(BTN(k), 'aria-pressed')) === 'true';
  const hub = () => JSON.parse(store['pack_ticks.json']).days;

  const phone = await device('phone', OLD_TICKS);
  await check('the phone\'s ticks from before are carried over to the hub, past dates dropped', async () => {
    const d = hub();
    assert.deepStrictEqual(Object.keys(d), ['2026-01-07']);
    assert.strictEqual(d['2026-01-07']['Beach|towel'].on, true);
    assert.strictEqual(d['2026-01-07']['Beach|towel'].at, '2000-01-01T00:00:00.000Z', 'older than any real tap');
    assert.ok(await pressed(phone, 'Beach|towel'));
  });
  await check('the device copy is in the new shape and is not carried over twice', async () => {
    const ls = await phone.evaluate(() => JSON.parse(localStorage.getItem('overblik.pack')));
    assert.ok(ls.days && ls.dirty === false); assert.deepStrictEqual(Object.keys(ls.days), ['2026-01-07']);
    await phone.reload(); await settle(phone); assert.ok(await pressed(phone, 'Beach|towel'));
  });

  const mac = await device('mac', null);
  await check('a new device shows the ticks from the hub', async () => {
    assert.ok(await pressed(mac, 'Beach|towel')); assert.ok(!(await pressed(mac, 'Beach|water')));
    assert.match(await mac.textContent('#tm-pack .pk-n'), /^1 of 4 packed/);
  });

  await mac.click(BTN('Beach|sand socks')); await settle(mac);
  await check('a tick on the Mac is written to the hub at once', async () => {
    const e = hub()['2026-01-07']['Beach|sand socks']; assert.strictEqual(e.on, true); assert.ok(e.at > '2026-01-06');
  });
  await resync(phone);
  await check('the phone shows it after its next sync', async () => {
    assert.ok(await pressed(phone, 'Beach|sand socks')); assert.match(await phone.textContent('#tm-pack .pk-n'), /^2 of 4 packed/);
  });

  await mac.click(BTN('Beach|towel')); await settle(mac);
  await resync(phone);
  await check('an untick travels too and beats the carried-over tick', async () => {
    assert.strictEqual(hub()['2026-01-07']['Beach|towel'].on, false);
    assert.ok(!(await pressed(phone, 'Beach|towel'))); assert.ok(!(await pressed(mac, 'Beach|towel')));
  });

  // both devices tap at the same time: the Mac's write is held, the phone writes first, the Mac must re-read and merge
  holdTicks = 400;
  await Promise.all([ mac.click(BTN('Beach|water')), phone.click(BTN('Beach|towel')) ]);
  await settle(mac); await settle(phone); holdTicks = 0;
  await resync(mac); await resync(phone);
  await check('two devices tapping at once keep both taps', async () => {
    const d = hub()['2026-01-07'];
    assert.strictEqual(d['Beach|water'].on, true); assert.strictEqual(d['Beach|towel'].on, true); assert.strictEqual(d['Beach|sand socks'].on, true);
    for (const p of [phone, mac]) assert.match(await p.textContent('#tm-pack .pk-n'), /^3 of 4 packed/);
  });

  await check('a tap offline stays on the device and goes with the next sync', async () => {
    offline = true;
    await phone.click(BTN('Beach|water')); await settle(phone);
    assert.strictEqual(hub()['2026-01-07']['Beach|water'].on, true, 'not written while offline');
    assert.ok(!(await pressed(phone, 'Beach|water')), 'but shown on the device');
    offline = false; await resync(phone); await resync(mac);
    assert.strictEqual(hub()['2026-01-07']['Beach|water'].on, false); assert.ok(!(await pressed(mac, 'Beach|water')));
  });

  if (process.env.SHOT_DIR) {
    await (await phone.$('#tm-pack')).screenshot({ path: path.join(process.env.SHOT_DIR, 'packticks-phone.png') });
    await (await mac.$('#tm-pack')).screenshot({ path: path.join(process.env.SHOT_DIR, 'packticks-mac.png') });
  }
  await check('no page errors', async () => assert.deepStrictEqual(errs, []));
  await browser.close();
  console.log(results.join('\n')); console.log(`\n${results.length - failed}/${results.length} passed` + (conflicts ? ` (${conflicts} write conflict(s) merged)` : ''));
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
