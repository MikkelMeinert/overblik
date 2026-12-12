// The hub files the app writes, driven through one sync with every device copy dirty, one write from another device
// (a 409) on each, then a second sync with nothing to send while the other device writes again. Records what reaches the
// repo and what the device keeps. Used by test_r1.js against tests/fixtures/r1_golden.json, which was recorded from v32
// (the last build before the sync layer of 12 Dec): the bytes other readers see must not change by accident.
// All data is made up.
const { chromium } = require('playwright');
const path = require('path');

const NOW = '2026-01-06T12:00:00+01:00';   // Tuesday
const CFG = { owner: 'someone', repo: 'overblik-data', branch: 'main', token: 'github_pat_TEST' };
const T = n => `2026-01-0${n}T08:00:00.000Z`;
const TEMPLATE = { version: 1, anchor_a_monday: '2026-01-05', events: [
  { name: 'Praktisk', kind: 'block', block: 'praktisk', source: 'Cal', days: ['tue'], start: '18:00', end: '18:45' }] };

// what the repo holds before the device syncs
const REMOTE = {
  'inbox.json': { version: 1, updated: T(5), items: [
    { id: 'a1', text: 'Call the bank', block: 'praktisk', created: '2026-01-02', updated: T(2), done: null },
    { id: 'b1', text: 'Oil the chain', block: 'hus', created: '2026-01-03', updated: T(3), done: null }] },
  'choices.json': { updated: T(5), options: { '2026-01-07|Club': 'yes', '2026-01-01|Old': 'yes' } },
  'accepts.json': { updated: T(5), items: [
    { id: 'p|Call|10:00', plan_id: 'p', calendar: 'Hjem', uid: 'u1', title: 'Call', date: '2026-01-07', from: { start: '10:00', end: '10:30' }, to: { date: '2026-01-07', start: '11:00', end: '11:30' }, at: T(4) },
    { id: 'p|Old|09:00', plan_id: 'p', calendar: 'Hjem', uid: 'u0', title: 'Old', date: '2026-01-02', from: { start: '09:00', end: '09:30' }, to: { date: '2026-01-02', start: '10:00', end: '10:30' }, at: T(1) }] },
  'events.json': { updated: T(5), items: [
    { id: 'e1', title: 'Dentist', date: '2026-01-09', start: '14:00', end: '15:00', calendar: 'Transport', created: T(3), updated: T(3) },
    { id: 'e0', title: 'Past', date: '2026-01-02', start: '14:00', end: '15:00', calendar: 'Transport', created: T(1), updated: T(1) }] },
  'ooo.json': { updated: T(5), items: [{ id: 'o1', date: '2026-01-08', start: '08:30', end: '12:00', created: T(4), updated: T(4) }] },
  'packing.json': { updated: T(5), rules: [{ id: 'r1', item: 'Towel', for: 'Gym', created: T(2), updated: T(2) }] },
  'pack_ticks.json': { version: 1, updated: T(5), days: {
    '2026-01-06': { 'Gym|Towel': { on: true, at: T(4) } }, '2026-01-01': { 'Gym|Towel': { on: true, at: T(1) } } } },
  'targets.json': { updated: T(5), targets: { Work: 30 } },
  'log.json': { version: 1, updated: T(5), days: { '2026-01-05': { '18:00|Praktisk': { name: 'Praktisk', start: '18:00', end: '18:45', kind: 'block', status: 'done', at: T(5) } } } },
  'sessions.json': { updated: T(5), items: [
    { id: 's2', theme: 'upkeep', start: '2026-01-05T17:00:00.000Z', end: '2026-01-05T17:40:00.000Z', ticks: [], updated: T(5) },
    { id: 's1', theme: 'fremtid', start: '2026-01-04T09:00:00.000Z', end: '2026-01-04T09:30:00.000Z', ticks: [], updated: T(4) }] },
};
// what the device holds, every copy waiting to be sent
const LOCAL = {
  'overblik.items': [
    { id: 'a1', text: 'Call the bank about the card', block: 'praktisk', created: '2026-01-02', updated: T(4), done: null },
    { id: 'c1', text: 'Vand planter hver weekend', block: 'hus', created: '2026-01-05', updated: T(5), done: null },
    { id: 'd1', text: 'Pay the rent til fredag', block: 'praktisk', created: '2026-01-05', updated: T(5), done: null }],
  'overblik.meta': { sha: null, lastSync: null, dirty: true },
  'overblik.choices': { options: { '2026-01-08|Beach': 'yes', '2026-01-02|Past': 'yes' }, dirty: true },
  'overblik.accepts': { items: [
    { id: 'today|2026-01-06|u2|19:00', plan_id: 'today', calendar: 'Hjem', uid: 'u2', title: 'Read', date: '2026-01-06', from: { start: '19:00', end: '19:30' }, to: { date: '2026-01-06', start: '20:00', end: '20:30' }, at: T(5) },
    { id: 'p|Old2|09:00', plan_id: 'p', calendar: 'Hjem', uid: 'u9', title: 'Old2', date: '2026-01-01', from: { start: '09:00', end: '09:30' }, to: { date: '2026-01-01', start: '10:00', end: '10:30' }, at: T(1) }], dirty: true },
  'overblik.events': { items: [
    { id: 'e1', title: 'Dentist', date: '2026-01-09', start: '14:00', end: '15:00', calendar: 'Transport', created: T(3), updated: T(5), cancelled: true },
    { id: 'e3', title: 'Dinner', date: '2026-01-10', start: '18:30', end: '21:00', calendar: 'S&M', created: T(5), updated: T(5) }], dirty: true },
  'overblik.ooo': { items: [{ id: 'o2', date: '2026-01-12', start: '08:30', end: '15:30', why: 'away', created: T(5), updated: T(5) }], dirty: true },
  'overblik.packing': { rules: [
    { id: 'r1', item: 'Towel', for: 'Gym', created: T(2), updated: T(5), removed: true },
    { id: 'r2', item: 'Sand socks', for: 'Beach', on: ['mon'], every: 14, from: '2026-01-12', created: T(5), updated: T(5) }], dirty: true },
  'overblik.pack': { days: { '2026-01-06': { 'Gym|Towel': { on: false, at: T(5) }, 'Every day|Keys': { on: true, at: T(5) } }, '2026-01-07': { 'Beach|Sand socks': { on: true, at: T(5) } } }, dirty: true },
  'overblik.targets': { targets: { Work: 35, Sport: 5 }, dirty: true },
  'overblik.log': { days: {
    '2026-01-05': { '18:00|Praktisk': { name: 'Praktisk', start: '18:00', end: '18:45', kind: 'block', status: 'partly', at: T(4) } },
    '2026-01-06': { '07:00|Meditation': { name: 'Meditation', start: '07:00', end: '07:10', kind: 'mind', status: 'done', at: T(5) } } }, dirty: true },
  'overblik.sessions': { items: [{ id: 's3', theme: 'upkeep', start: '2026-01-06T08:00:00.000Z', end: '2026-01-06T08:20:00.000Z', ticks: [], updated: T(5) }], dirty: true },
  'overblik.usage': { days: { '2026-01-05': { opens: 3, pages: { today: 3 }, push: 0, taps: { tick: 2 } } }, sent: null },
  'overblik.device': 'dev1',
};
// another device writes once between this device's read and its write (the 409); targets is left out on purpose:
// before the sync layer a conflict there was given up, now it is re-read and retried like every other file
const OTHER = {
  'inbox.json': j => { j.items.push({ id: 'x1', text: 'Written by the other device', block: 'hus', created: '2026-01-06', updated: T(6), done: null }); },
  'choices.json': j => { j.options['2026-01-09|Quiz'] = 'yes'; },
  'accepts.json': j => { j.items.push({ id: 'p|Other|12:00', plan_id: 'p', calendar: 'Hjem', uid: 'u5', title: 'Other', date: '2026-01-08', from: { start: '12:00', end: '12:30' }, to: { date: '2026-01-08', start: '13:00', end: '13:30' }, at: T(6) }); },
  'events.json': j => { j.items.push({ id: 'e4', title: 'Haircut', date: '2026-01-11', start: '10:00', end: '10:30', calendar: 'Transport', created: T(6), updated: T(6) }); },
  'ooo.json': j => { j.items.push({ id: 'o3', date: '2026-01-13', start: '12:00', end: '15:30', created: T(6), updated: T(6) }); },
  'packing.json': j => { j.rules.push({ id: 'r3', item: 'Lunch box', for: 'Work', on: ['mon', 'tue'], created: T(6), updated: T(6) }); },
  'pack_ticks.json': j => { j.days['2026-01-07'] = { 'Gym|Shoes': { on: true, at: T(6) } }; },
  'log.json': j => { j.days['2026-01-06'] = { '17:00|Hus': { name: 'Hus', start: '17:00', end: '18:00', kind: 'block', status: 'skipped', why: 'tired', at: T(6) } }; },
  'sessions.json': j => { j.items.push({ id: 's4', theme: 'fremtid', start: '2026-01-06T06:00:00.000Z', end: '2026-01-06T06:30:00.000Z', ticks: [], updated: T(6) }); },
};
// the second sync: nothing to send; the other device has written to every file
const LATER = {
  'choices.json': j => { j.options['2026-01-10|Late'] = 'yes'; },
  'accepts.json': j => { j.items = j.items.slice(0, 1); },
  'events.json': j => { j.items.forEach(i => { if (i.id === 'e3') { i.title = 'Dinner out'; i.updated = '2026-01-06T10:30:00.000Z'; } }); },
  'ooo.json': j => { j.items.push({ id: 'o4', date: '2026-01-14', start: '08:30', end: '10:00', created: T(6), updated: T(6) }); },
  'packing.json': j => { j.rules.push({ id: 'r4', item: 'Gloves', for: 'Every day', created: T(6), updated: T(6) }); },
  'pack_ticks.json': j => { j.days['2026-01-06']['Every day|Keys'] = { on: false, at: '2026-01-06T10:30:00.000Z' }; },
  'targets.json': j => { j.targets = { Work: 32 }; j.updated = '2026-01-06T10:30:00.000Z'; },
  'log.json': j => { j.days['2026-01-06']['17:00|Hus'].status = 'done'; j.days['2026-01-06']['17:00|Hus'].at = '2026-01-06T10:30:00.000Z'; },
  'sessions.json': j => { j.items.push({ id: 's0', theme: 'upkeep', start: '2026-01-03T09:00:00.000Z', end: '2026-01-03T09:30:00.000Z', ticks: [], updated: T(6) }); },
};
const STORES = ['overblik.items', 'overblik.meta', 'overblik.choices', 'overblik.accepts', 'overblik.events', 'overblik.ooo', 'overblik.packing',
  'overblik.pack', 'overblik.targets', 'overblik.log', 'overblik.sessions', 'overblik.usage'];

// time stamps the app makes itself are replaced, so two runs compare
// (the clock starts at 11:00Z and runs; the fixtures never use 11:xx on that day)
const norm = text => text == null ? text : text.replace(/2026-01-06T11:\d{2}:\d{2}\.\d{3}Z/g, '<now>').replace(/"sha\d+"/g, '"<sha>"');

async function run(app){
  const repo = {}; let shaN = 0; const puts = [], conflicted = new Set();
  const put = (p, obj) => { repo[p] = { sha: 'sha' + (++shaN), text: typeof obj === 'string' ? obj : JSON.stringify(obj, null, 1) + '\n' }; };
  Object.entries(REMOTE).forEach(([p, j]) => put(p, j)); put('template.json', TEMPLATE);
  const handler = async route => {
    const req = route.request(), u = new URL(req.url()), p = decodeURIComponent(u.pathname.split('/contents/')[1]);
    if (!u.pathname.includes('/overblik-data/')) return route.fulfill({ status: 404, body: '{}' });   // other repos are not set up here
    if (req.method() === 'GET') {
      if (!repo[p]) return route.fulfill({ status: 404, body: '{}' });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: repo[p].sha, content: Buffer.from(repo[p].text).toString('base64') }) });
    }
    const body = JSON.parse(req.postData()), text = Buffer.from(body.content, 'base64').toString('utf8');
    puts.push({ path: p, message: body.message, sha: body.sha || null, text });
    if (repo[p] && body.sha !== repo[p].sha) return route.fulfill({ status: 409, body: '{}' });
    if (OTHER[p] && !conflicted.has(p)) { conflicted.add(p); const j = JSON.parse(repo[p].text); OTHER[p](j); put(p, j); return route.fulfill({ status: 409, body: '{}' }); }
    put(p, text); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: { sha: repo[p].sha } }) });
  };
  const browser = await chromium.launch(), errs = [];
  const ctx = await browser.newContext({ viewport: { width: 400, height: 900 }, timezoneId: 'Europe/Copenhagen', locale: 'en-GB' });
  await ctx.clock.install({ time: new Date(NOW) });
  await ctx.route('https://api.github.com/**', handler);
  await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await ctx.addInitScript(([cfg, local]) => { if (localStorage.getItem('overblik.cfg')) return;
    localStorage.setItem('overblik.cfg', JSON.stringify(cfg)); Object.entries(local).forEach(([k, v]) => localStorage.setItem(k, JSON.stringify(v))); }, [CFG, LOCAL]);
  const page = await ctx.newPage(); page.on('pageerror', e => errs.push(e.message));
  const settle = async () => { await page.waitForFunction(() => /^synced|failed|offline/.test(document.getElementById('status').textContent), null, { timeout: 8000 }); await page.waitForTimeout(400); };
  const stores = () => page.evaluate(keys => Object.fromEntries(keys.map(k => [k, localStorage.getItem(k)])), STORES);
  await page.goto(app); await settle();
  const nPuts = () => puts.map(x => ({ path: x.path, message: norm(x.message), sha: x.sha ? '<sha>' : null, text: norm(x.text) }));
  const nStores = async () => Object.fromEntries(Object.entries(await stores()).map(([k, v]) => [k, norm(v)]));
  const first = { status: await page.textContent('#status'), puts: nPuts(), files: Object.fromEntries(Object.entries(repo).map(([p, f]) => [p, norm(f.text)])), stores: await nStores() };
  puts.length = 0;
  Object.entries(LATER).forEach(([p, f]) => { const j = JSON.parse(repo[p].text); f(j); put(p, j); });
  await page.evaluate(() => sync('again')); await settle();
  const second = { status: await page.textContent('#status'), puts: nPuts(), stores: await nStores() };
  await browser.close();
  return { first, second, errs };
}
module.exports = { run, norm };
if (require.main === module) {
  const app = process.argv[2] || 'file://' + path.resolve(__dirname, '..', 'index.html');
  run(app).then(r => { process.stdout.write(JSON.stringify(r, null, 1) + '\n'); });
}
