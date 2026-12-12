// Made-up data for the R4 suites (test_r4.js at 1280 px, test_r4_390.js at 390 px): a template week, to-dos open, done,
// dropped and archived, a note, app ideas, day records with a note on a row, ideas, books, reading, journal months and a
// captured event. The clock in both suites is Tue 6 Jan 2026. mockRepos() gives fresh repos and the GitHub API handler.
const ALL = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const TEMPLATE = { version: 1, anchor_a_monday: '2026-01-05', events: [
  { name: 'Meditation', kind: 'quiet', source: 'Hjem', days: ALL, start: '07:00', end: '07:10' },
  { name: 'Work', kind: 'work', source: 'Arbejde', days: ALL, start: '08:00', end: '16:00' },
  { name: 'Call home', kind: 'quiet', source: 'Hjem', days: ALL, start: '17:00', end: '17:30' },
  { name: 'Læsning', kind: 'quiet', source: 'Læsning · 30 min', days: ALL, start: '21:00', end: '21:30' } ] };
const T = d => d + 'T09:00:00.000Z';
const ITEMS = [
  { id: 'o1', text: 'Ring til banken (20m)', block: 'praktisk', created: '2026-01-02', updated: T('2026-01-02'), done: null },
  { id: 'o2', text: 'Skift pærer i gangen', block: 'hus', created: '2025-12-20', updated: T('2025-12-20'), done: null },
  { id: 'o3', text: 'Rens tagrender', block: 'hus', created: '2025-12-01', updated: T('2025-12-01'), done: null },
  { id: 'o4', text: 'Sortér kvitteringer', block: 'praktisk', created: '2025-12-02', updated: T('2025-12-02'), done: null },
  { id: 'o5', text: 'Book tandlæge', block: 'praktisk', created: '2025-12-03', updated: T('2025-12-03'), done: null },
  { id: 'o6', text: 'Opdater budget for foråret', block: 'fremtid', created: '2025-12-04', updated: T('2025-12-04'), done: null },
  { id: 'p1', text: 'Bestil nyt pas hos borgerservice', block: 'praktisk', created: '2025-11-20', updated: T('2025-12-03'), done: '2025-12-03T15:20:00.000Z' },
  { id: 'p2', text: 'Køb vinterdæk', block: 'praktisk', created: '2025-11-10', updated: T('2025-11-30'), done: '2025-11-30T10:00:00.000Z', dropped: true },
  { id: 'n1', text: 'Snow on the roofs this morning', block: 'note', created: '2026-01-06', updated: '2026-01-06T07:30:00.000Z', done: null },
  { id: 'a1', text: 'Dark mode for the Week page', block: 'app', created: '2026-01-03', updated: T('2026-01-03'), done: null },
  { id: 'a2', text: 'Shorter conflict lines', block: 'app', created: '2025-11-22', updated: T('2025-12-01'), done: '2025-12-01T09:00:00.000Z' } ];
const ARCHIVE = [{ id: 'z1', text: 'Forny bilforsikring', block: 'praktisk', created: '2025-08-20', updated: T('2025-09-01'), done: '2025-09-01T08:00:00.000Z' }];
const row = (start, end, name, kind, extra) => ({ start, end, name, kind, planned: true, ...(extra || {}) });
const DAYS_JAN = { version: 2, month: '2026-01', generated: '2026-01-06T04:17:00+01:00', days: {
  '2026-01-04': { date: '2026-01-04', weekday: 'Sun', rows: [row('07:00', '07:10', 'Meditation', 'quiet', { status: 'done' })], counts: {} },
  '2026-01-05': { date: '2026-01-05', weekday: 'Mon', rows: [row('07:00', '07:10', 'Meditation', 'quiet', { status: 'done' }), row('08:00', '16:00', 'Work', 'work', { status: 'done' }),
      row('17:00', '17:30', 'Call home', 'quiet', { status: 'done', note: 'long talk about the garden shed' })],
    training: { workout: { session: 'Upper · vertical', start: '06:00', end: '06:40' }, sport: [{ kind: 'Padel', minutes: 90 }] }, counts: {} } } };
const DAYS_DEC = { version: 2, month: '2025-12', generated: 'x', days: {
  '2025-12-03': { date: '2025-12-03', rows: [row('08:00', '16:00', 'Work', 'work', { status: 'done' })], todos: { done: [{ id: 'p1', text: 'Bestil nyt pas hos borgerservice', block: 'praktisk' }] },
    events: [{ title: 'Julefrokost', date: '2025-12-03', start: '18:00', end: '23:00' }] } } };
const STATE = { version: 1, appVersion: '1.1.1', stones: [],
  quarry: [{ id: 'q-0001', createdAt: '2026-01-03T10:00:00.000Z', updatedAt: '2026-01-03T10:00:00.000Z', text: 'Attention as a budget you spend before noon', source: 'a walk', parentStoneId: null, status: 'open', benchedAsStoneId: null }],
  books: [{ id: 'b-0001', title: 'Made-up Book', author: 'A. Writer', kind: 'thinking', status: 'reading', owned: true, createdAt: T('2026-01-01'), updatedAt: T('2026-01-01') },
    { id: 'b-0002', title: 'The Quiet Orchard', author: 'B. Gardener', kind: 'easy', status: 'shelf', owned: true, createdAt: T('2026-01-01'), updatedAt: T('2026-01-01') }],
  readingLog: [{ id: 'r-0001', bookId: 'b-0001', date: '2026-01-05', minutes: 25, createdAt: '2026-01-05T20:30:00.000Z', updatedAt: '2026-01-05T20:30:00.000Z' }],
  counters: { stone: 0, quarry: 1, book: 2, reading: 1, journal: 3 }, settings: {}, backup: {} };
const JOURNAL_JAN = '# 2026-01\n\n## 2026-01-04 21:10 · j-0003\n\nA quiet Sunday with long walks by the lakes.\n';
const JOURNAL_DEC = '# 2025-12\n\n## 2025-12-06 20:00 · j-0002\n\nThe first snow, and the bakery was closed.\n';
const JOURNAL_NOV = '# 2025-11\n\n## 2025-11-14 21:00 · j-0001\n\nThinking about the lighthouse trip next summer.\n';
const EVENTS = { updated: 'x', items: [{ id: 'e1', title: 'Jule hygge · Frederiksberg', calendar: 'Transport', date: '2026-01-10', start: '13:00', end: '14:00', created: '2026-01-05T10:00:00.000Z', updated: '2026-01-05T10:00:00.000Z' }] };

function mockRepos(){
  const repos = { 'overblik-data': { 'template.json': JSON.stringify(TEMPLATE), 'inbox.json': JSON.stringify({ version: 1, updated: 'x', items: ITEMS }),
      'inbox_archive.json': JSON.stringify({ version: 1, updated: 'x', items: ARCHIVE }), 'events.json': JSON.stringify(EVENTS),
      'days/2026-01.json': JSON.stringify(DAYS_JAN), 'days/2025-12.json': JSON.stringify(DAYS_DEC) },
    'tankebaenken-data': { 'state.json': JSON.stringify(STATE), 'journal/2026-01.md': JOURNAL_JAN, 'journal/2025-12.md': JOURNAL_DEC, 'journal/2025-11.md': JOURNAL_NOV } };
  const gets = [];
  const handler = async route => {
    const req = route.request(); const u = new URL(req.url()); const repo = u.pathname.split('/')[3]; const p = decodeURIComponent(u.pathname.split('/contents/')[1] || '');
    const store = repos[repo] || {}; const sha = k => 'sha-' + repo + '-' + k + '-' + (store['_v' + k] || 0);
    if (req.method() === 'GET') {
      gets.push(repo + '/' + p);
      if (store[p] === undefined) return route.fulfill({ status: 404, body: '{}' });
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sha: sha(p), content: Buffer.from(store[p]).toString('base64') }) });
    }
    const body = JSON.parse(req.postData());
    if (store[p] !== undefined && body.sha !== sha(p)) return route.fulfill({ status: 409, body: '{}' });
    store[p] = Buffer.from(body.content, 'base64').toString('utf8'); store['_v' + p] = (store['_v' + p] || 0) + 1;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ content: { sha: sha(p) } }) });
  };
  return { repos, gets, handler };
}
const CFG = { owner: 'someone', repo: 'overblik-data', branch: 'main', token: 'github_pat_TEST', tbRepo: 'tankebaenken-data', trRepo: 'training-data' };
module.exports = { mockRepos, CFG };
