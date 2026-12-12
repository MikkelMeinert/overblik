// The old Tankebænken app's merge (tankebaenken/index.html v1.1.3, lines 540 to 568 and stateForRemote), copied verbatim on
// 12 Dec 2026 for R6: tests/test_r6.js checks that the fields Overblik adds to items survive it. Do not edit; copy it again
// if the old app's merge changes.
function stampOf(o){ return (o && (o.updatedAt || o.createdAt || o.addedAt || o.date)) || ''; }
function mergeLists(local, remote){
  const byId = new Map();
  for(const it of (remote||[])) if(it && it.id) byId.set(it.id, it);
  for(const it of (local||[])){
    if(!it || !it.id) continue;
    const r = byId.get(it.id);
    if(!r || String(stampOf(it)) >= String(stampOf(r))) byId.set(it.id, it);
  }
  return Array.from(byId.values()).sort((a,b)=>{
    const d = String(stampOf(b)).localeCompare(String(stampOf(a)));
    return d !== 0 ? d : String(b.id).localeCompare(String(a.id));
  });
}
function mergeState(local, remote){
  if(!remote || typeof remote !== 'object') return local;
  const out = Object.assign({}, local);
  out.stones     = mergeLists(local.stones,     remote.stones);
  out.quarry     = mergeLists(local.quarry,     remote.quarry);
  out.books      = mergeLists(local.books,      remote.books);
  out.readingLog = mergeLists(local.readingLog, remote.readingLog);
  out.counters = {};
  for(const k of ['stone','quarry','book','reading','journal']){
    out.counters[k] = Math.max((local.counters && local.counters[k])||0,
                               (remote.counters && remote.counters[k])||0);
  }
  out.settings = Object.assign({}, remote.settings||{}, local.settings||{});
  return out;
}
function stateForRemote(st){
  const o = Object.assign({}, st);
  delete o.journal; delete o.sync;
  return o;
}
module.exports = { mergeState, stateForRemote };
