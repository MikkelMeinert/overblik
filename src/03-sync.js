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
function mergeItems(local, remote){
  const m=new Map(); [...remote, ...local].forEach(it=>{ const cur=m.get(it.id); if(!cur || (it.updated||"")>(cur.updated||"")) m.set(it.id,it); });
  return [...m.values()];
}
function serialize(list){ const sorted=[...list].sort((a,b)=>a.created.localeCompare(b.created)||a.id.localeCompare(b.id)); return JSON.stringify({ version:1, updated:new Date().toISOString(), items:sorted }, null, 1)+"\n"; }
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
    for(let attempt=0; attempt<3; attempt++){
      const remote = await ghGet("inbox.json");
      let remoteItems=[]; if(!remote.missing){ try{ remoteItems=JSON.parse(remote.text).items||[]; }catch(e){ remoteItems=[]; } }
      // compare items only, and take the remote side before anything is filled in: the fill-ins below change the very objects
      // remoteItems holds, so a later comparison saw no change and they were never written (1 Dec; repeats too since 26 Nov)
      const key=l=>JSON.stringify([...l].sort((a,b)=>a.created.localeCompare(b.created)||a.id.localeCompare(b.id)));
      const before = remote.missing ? "" : key(remoteItems);
      const merged = mergeItems(items, remoteItems).map(i=>({...i}));
      repeatFromText(merged);   // older items whose words say how often (captured before repeats existed, 21 Nov)
      byFromText(merged);       // and the date their words give (1 Dec)
      const changed = key(merged) !== before;
      items = merged;
      if(changed || remote.missing){
        const put = await ghPut("inbox.json", serialize(merged), remote.missing?null:remote.sha, `overblik: ${reason||"sync"} (${merged.filter(i=>!i.done).length} open)`);
        if(put.conflict) continue; // someone else wrote in between; re-read and merge again
        meta.sha = put.sha;
      } else meta.sha = remote.sha;
      meta.dirty=false; meta.lastSync=new Date().toISOString(); saveLocal(); break;
    }
    try{ await syncChoices(); }catch(e){ console.warn(e); }   // a pick that could not be written stays queued; the inbox sync still counts
    try{ await syncAccepts(); }catch(e){ console.warn(e); }
    try{ await syncOoo(); }catch(e){ console.warn(e); }
    try{ await syncEvents(); }catch(e){ console.warn(e); }
    try{ await syncPacking(); }catch(e){ console.warn(e); }
    try{ await syncPackTicks(); }catch(e){ console.warn(e); }
    try{ await syncTargets(); }catch(e){ console.warn(e); }
    try{ await syncLog(); }catch(e){ console.warn(e); }
    try{ await syncSessions(); }catch(e){ console.warn(e); }
    try{ await syncUsage(); }catch(e){ console.warn(e); }
    tbSync();
    await loadCards();
    logTraining(); if(logBook.dirty){ try{ await syncLog(); }catch(e){ console.warn(e); } }
    setStatus("synced "+clock(meta.lastSync),"ok");
  }catch(e){
    meta.dirty=true; saveLocal();
    setStatus(navigator.onLine? "sync failed" : "offline", "bad");
    console.warn(e);
  }finally{ syncing=false; render(); if(syncAgain){ syncAgain=false; sync("retry"); } }
}
async function syncChoices(){
  // choices.json: this app is its only writer. Local picks made since the last write replace the remote copy; past dates are pruned.
  const today=ymd(now()), prune=o=>Object.fromEntries(Object.entries(o||{}).filter(([k])=>k.slice(0,10)>=today));
  const remote = await ghGet("choices.json"); let rOpts={}; if(!remote.missing){ try{ rOpts=JSON.parse(remote.text).options||{}; }catch(e){} }
  if(!choices.dirty){ choices={options:prune(rOpts),dirty:false}; ls.set(LS.choices,choices); return; }
  const opts=prune(choices.options);
  for(let attempt=0, sha=remote.missing?null:remote.sha; attempt<3; attempt++){
    const put = await ghPut("choices.json", JSON.stringify({updated:new Date().toISOString(),options:opts},null,1)+"\n", sha, "overblik: choices");
    if(!put.conflict){ const more=JSON.stringify(prune(choices.options))!==JSON.stringify(opts); choices={options:more?choices.options:opts,dirty:more}; ls.set(LS.choices,choices); return; }
    const again=await ghGet("choices.json"); sha=again.missing?null:again.sha;
  }
  throw new Error("choices.json: could not write");
}
