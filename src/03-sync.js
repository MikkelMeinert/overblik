// =====================================================================
// 3. GitHub sync (Contents API). Merge by id, newest `updated` wins.
// =====================================================================
const api = repo => `https://api.github.com/repos/${cfg.owner}/${repo||cfg.repo}/contents/`;
const headers = () => ({ "Authorization":`Bearer ${cfg.token}`, "Accept":"application/vnd.github+json", "X-GitHub-Api-Version":"2022-11-28" });
const configured = () => !!(cfg.owner && cfg.repo && cfg.token);
function b64encode(str){ const bytes=new TextEncoder().encode(str); let bin=""; for(let i=0;i<bytes.length;i+=0x8000) bin+=String.fromCharCode(...bytes.subarray(i,i+0x8000)); return btoa(bin); }
function b64decode(b64){ const bin=atob(b64.replace(/\s/g,"")); const bytes=Uint8Array.from(bin,c=>c.charCodeAt(0)); return new TextDecoder().decode(bytes); }
async function ghGet(path, repo){
  const r = await fetch(api(repo)+path+(repo?`?t=${Date.now()}`:`?ref=${encodeURIComponent(cfg.branch)}&t=${Date.now()}`), { headers: headers(), cache:"no-store" });
  if(r.status===404) return { missing:true };
  if(!r.ok) throw new Error(`GET ${path}: ${r.status}`);
  const j = await r.json(); return { sha:j.sha, text:b64decode(j.content) };
}
async function ghPut(path, text, sha, message, repo){
  const body = { message, content:b64encode(text) }; if(!repo) body.branch=cfg.branch; if(sha) body.sha=sha;
  const r = await fetch(api(repo)+path, { method:"PUT", headers:{...headers(),"Content-Type":"application/json"}, body:JSON.stringify(body) });
  if(r.status===409 || r.status===422) return { conflict:true };
  if(!r.ok) throw new Error(`PUT ${path}: ${r.status}`);
  const j = await r.json(); return { sha:j.content.sha };
}
// =====================================================================
// 3a. One sync layer (R1, 12 Dec 2026). Every hub file this app writes goes through one of two functions:
//   syncFile(spec)                       a collection the device keeps a copy of and marks dirty when he changes it
//   rewriteFile(path, change, message)   read, change, write: for files where each device writes its own entry
// Both re-read and merge on a 409 or 422 (another device wrote in between) and try three times. A collection that could
// not be written stays dirty on the device, which is the offline queue: it goes with the next sync. The files keep the
// format they had before the layer, byte for byte (tests/test_r1.js against a recording from v32), because the planner,
// the calendar writer and the triage task read them. One row per file in HUB_FILES; a new collection is one more row.
// =====================================================================
const MERGE = {
  // union by id, per id the newest stamp wins (a tie keeps the file's copy); a removal travels as a flag on the item
  id: stamp => (local, remote) => { const m=new Map(); (remote||[]).concat(local||[]).forEach(i=>{ const o=m.get(i.id); if(!o||(i[stamp]||"")>(o[stamp]||"")) m.set(i.id,i); }); return [...m.values()]; },
  // {date:{row:{...,at}}}: per date and row the newest `at` wins; a cleared row is kept as {cleared:true} so the clear travels
  days: () => (local, remote) => mergeLog(local, remote),
  // the device's copy replaces the file: for files whose removals leave no trace (choices, accepts, targets), so a union
  // would bring a removed entry back
  replace: () => local => local,
};
const futureOnly = list => (list||[]).filter(i=>(i.date||"")>=ymd(now()));   // events, accepts, out of office: past dates go
const byCreated = (a,b) => a.created.localeCompare(b.created)||a.id.localeCompare(b.id);
const hubJSON = obj => JSON.stringify(obj,null,1)+"\n";
async function readHub(path){ const r=await ghGet(path); let j=null; if(!r.missing){ try{ j=JSON.parse(r.text); }catch(e){} } return { r, j }; }
// A row of HUB_FILES:
//   path, field  the file in the hub and the key that holds its data, in the file and in the device's copy
//   get, set     the device's copy ({[field], dirty, ...}); set replaces it, so code elsewhere may hold a fresh object
//   store        where the copy is kept on the device (or save, when it is kept another way)
//   merge        "id" (with stamp, default "updated"), "days" or "replace", see MERGE
//   keep         applied to every merged result and to what the file holds: past dates dropped, an order
//   idle         with nothing to send: "file" takes the file's copy, "merge" merges the device's own into it
//   write        "dirty" (when he changed something) or "changed" (whenever the merge differs from the file: the inbox,
//                whose fill-ins can change items he did not touch)
//   fill, key    the inbox's fill-ins after a merge and its comparison
//   shape        the object written; message the commit message; extra what else the device keeps from the file
async function syncFile(s, reason){
  const f=s.field, merge=MERGE[s.merge||"id"](s.stamp||"updated"), keep=s.keep||(x=>x), blank=()=>s.map?{}:[];
  const save=()=>s.save?s.save():ls.set(s.store, s.get()), key=s.key||JSON.stringify, extra=j=>s.extra?s.extra(j):{};
  let { r, j } = await readHub(s.path);
  const theirs = () => (j&&j[f]) || blank();
  if(s.write!=="changed" && !s.get().dirty){
    const st=s.get(); s.set({ ...st, [f]: keep(s.idle==="merge" ? merge(st[f],theirs()) : theirs()), dirty:false, ...extra(j) }); save(); return;
  }
  for(let attempt=0; attempt<3; attempt++){
    const before = r.missing ? null : key(theirs());
    let data = keep(merge(s.get()[f], theirs())); if(s.fill) data=s.fill(data);
    if(s.write==="changed" && before!==null && key(data)===before){ s.set({ ...s.get(), [f]:data, dirty:false }); if(s.done) s.done(r.sha); save(); return; }
    const put = await ghPut(s.path, hubJSON(s.shape(data, new Date().toISOString())), r.missing?null:r.sha, s.message(data, reason));
    if(put.conflict){ ({ r, j } = await readHub(s.path)); continue; }   // someone else wrote in between: re-read and merge again
    // a tap made while the write was on its way stays on the device and goes next (1 Dec: a Done tap was lost)
    const cur=s.get(), after=keep(merge(cur[f], data)), more=JSON.stringify(after)!==JSON.stringify(data);
    s.set({ ...cur, [f]:after, dirty:more }); if(s.done) s.done(put.sha); save(); return;
  }
  throw new Error(`${s.path}: could not write`);
}
// Read, change, write, for a file where each device writes its own entry (usage.json, push.json) or a sum is recomputed
// (practice.json). change(json or null) returns the object to write, or null when there is nothing to write.
async function rewriteFile(path, change, message){
  for(let attempt=0; attempt<3; attempt++){
    const { r, j } = await readHub(path), next=change(j); if(next==null) return false;
    const put=await ghPut(path, hubJSON(next), r.missing?null:r.sha, typeof message==="function"?message(next):message);
    if(!put.conflict) return true;
  }
  throw new Error(`${path}: could not write`);
}
// The hub files this app writes, in the order a sync writes them. HUB.md has each file's contract.
const HUB_FILES = {
  inbox:     { path:"inbox.json", field:"items", write:"changed",
               get:()=>({ items, dirty:meta.dirty }), set:v=>{ items=v.items; meta.dirty=v.dirty; }, save:()=>{ meta.lastSync=new Date().toISOString(); saveLocal(); },
               done:sha=>{ meta.sha=sha; },
               fill:list=>{ const l=list.map(i=>({...i}));   // copies: the fill-ins must not touch the file's copy (1 Dec)
                 repeatFromText(l);   // older items whose words say how often (captured before repeats existed, 21 Nov)
                 byFromText(l);       // and the date their words give (1 Dec)
                 return l; },
               key:l=>JSON.stringify([...l].sort(byCreated)),
               shape:(list,ts)=>({ version:1, updated:ts, items:[...list].sort(byCreated) }),
               message:(list,reason)=>`overblik: ${reason||"sync"} (${list.filter(i=>!i.done).length} open)` },
  choices:   { path:"choices.json", field:"options", map:true, merge:"replace", store:LS.choices, get:()=>choices, set:v=>{ choices=v; },
               keep:o=>Object.fromEntries(Object.entries(o||{}).filter(([k])=>k.slice(0,10)>=ymd(now()))),
               shape:(options,ts)=>({ updated:ts, options }), message:()=>"overblik: choices" },
  accepts:   { path:"accepts.json", field:"items", merge:"replace", keep:futureOnly, store:LS.accepts, get:()=>accepts, set:v=>{ accepts=v; },
               shape:(items,ts)=>({ updated:ts, items }), message:()=>"overblik: accept" },
  ooo:       { path:"ooo.json", field:"items", idle:"merge", keep:futureOnly, store:"overblik.ooo", get:()=>ooo, set:v=>{ ooo=v; },
               shape:(items,ts)=>({ updated:ts, items }), message:()=>"overblik: out of office" },
  events:    { path:"events.json", field:"items", keep:futureOnly, store:"overblik.events", get:()=>events, set:v=>{ events=v; },
               shape:(items,ts)=>({ updated:ts, items }), message:()=>"overblik: event" },
  packing:   { path:"packing.json", field:"rules", store:"overblik.packing", get:()=>packing, set:v=>{ packing=v; },
               shape:(rules,ts)=>({ updated:ts, rules }), message:()=>"overblik: packing rule" },
  packTicks: { path:"pack_ticks.json", field:"days", map:true, merge:"days", idle:"merge", keep:prunePack, store:LS.pack, get:()=>packTicks, set:v=>{ packTicks=v; },
               shape:(days,ts)=>({ version:1, updated:ts, days }), message:()=>"overblik: packing ticks" },
  targets:   { path:"targets.json", field:"targets", map:true, merge:"replace", store:"overblik.targets", get:()=>targets, set:v=>{ targets=v; },
               extra:j=>({ updated:(j&&j.updated)||"" }), shape:(t,ts)=>({ updated:ts, targets:t }), message:()=>"overblik: targets" },
  log:       { path:"log.json", field:"days", map:true, merge:"days", idle:"merge", store:LS.log, get:()=>logBook, set:v=>{ logBook=v; },
               shape:(days,ts)=>({ version:1, updated:ts, days }), message:()=>"overblik: log" },
  sessions:  { path:"sessions.json", field:"items", keep:l=>[...l].sort((x,y)=>x.start.localeCompare(y.start)), store:"overblik.sessions", get:()=>sessions, set:v=>{ sessions=v; },
               shape:(items,ts)=>({ updated:ts, items }), message:()=>"overblik: session" },
};
let syncing=false, syncAgain=false;
// An open to-do with no repeat whose words say how often ("Vand planter hver weekend") gets that repeat, once: choosing
// "No repeat" in the edit form sets `norepeat`, and the text is never read again. App wishes never repeat.
const PACKWORDS=/\b(bring|pack|packing|medbring|tage med|pakke|pakkeliste)\b/i;   // "every workday bring a box" is a packing rule, not a to-do
function repeatFromText(list){
  let n=0; const ts=new Date().toISOString();
  list.forEach(i=>{ if(i.done||i.repeat||i.norepeat||!BLOCKS.includes(i.block)||PACKWORDS.test(i.text)) return; const r=parseRepeat(i.text); if(!r) return;
    i.repeat=r.repeat; if(r.on) i.on=r.on; i.due=firstOn(ymd(now()),r.on); i.updated=ts; n++; });
  return n;
}
async function sync(reason){
  if(!configured()){ setStatus("not set up","warn"); return; }
  if(syncing){ syncAgain=true; return; } syncing=true; setStatus("syncing…","");
  try{
    await syncFile(HUB_FILES.inbox, reason);   // the inbox first: if it cannot be read or written, the sync failed
    for(const k of ["choices","accepts","ooo","events","packing","packTicks","targets","log","sessions"]){
      try{ await syncFile(HUB_FILES[k]); }catch(e){ console.warn(e); }   // a change that could not be written stays queued; the inbox sync still counts
    }
    try{ await syncUsage(); }catch(e){ console.warn(e); }
    tbSync();
    await loadCards();
    logTraining(); if(logBook.dirty){ try{ await syncFile(HUB_FILES.log); }catch(e){ console.warn(e); } }
    setStatus("synced "+clock(meta.lastSync),"ok");
  }catch(e){
    meta.dirty=true; saveLocal();
    setStatus(navigator.onLine? "sync failed" : "offline", "bad");
    console.warn(e);
  }finally{ syncing=false; render(); if(syncAgain){ syncAgain=false; sync("retry"); } }
}
