async function syncEvents(){
  // events.json: this app is its only writer, on every device; merged by id, the newest `updated` wins. Past dates are pruned.
  const today=ymd(now()), keep=list=>(list||[]).filter(i=>(i.date||"")>=today);
  const remote=await ghGet("events.json"); let rItems=[]; if(!remote.missing){ try{ rItems=JSON.parse(remote.text).items||[]; }catch(e){} }
  const merge=(a,b)=>{ const m={}; b.concat(a).forEach(i=>{ const o=m[i.id]; if(!o||(i.updated||"")>(o.updated||"")) m[i.id]=i; }); return keep(Object.values(m)); };
  if(!events.dirty){ events={items:keep(rItems),dirty:false}; ls.set("overblik.events",events); return; }
  let list=merge(events.items,rItems);
  for(let attempt=0, sha=remote.missing?null:remote.sha; attempt<3; attempt++){
    const put=await ghPut("events.json", JSON.stringify({updated:new Date().toISOString(),items:list},null,1)+"\n", sha, "overblik: event");
    if(!put.conflict){ const after=merge(events.items,list), more=JSON.stringify(after)!==JSON.stringify(list); events={items:after,dirty:more}; ls.set("overblik.events",events); return; }
    const again=await ghGet("events.json"); sha=again.missing?null:again.sha; let ai=[]; if(!again.missing){ try{ ai=JSON.parse(again.text).items||[]; }catch(e){} } list=merge(events.items,ai);
  }
  throw new Error("events.json: could not write");
}
async function syncOoo(){
  // ooo.json: this app is its only writer, on every device; merged by id, the newest `updated` wins. Past dates are pruned.
  // The Arbejdskalender task reads it and sets each one once in the work calendar (out of office), or removes it when cancelled.
  const today=ymd(now()), keep=list=>(list||[]).filter(i=>(i.date||"")>=today);
  const remote=await ghGet("ooo.json"); let rItems=[]; if(!remote.missing){ try{ rItems=JSON.parse(remote.text).items||[]; }catch(e){} }
  const merge=(a,b)=>{ const m={}; b.concat(a).forEach(i=>{ const o=m[i.id]; if(!o||(i.updated||"")>(o.updated||"")) m[i.id]=i; }); return keep(Object.values(m)); };
  if(!ooo.dirty){ ooo={items:merge(ooo.items,rItems),dirty:false}; ls.set("overblik.ooo",ooo); return; }
  let list=merge(ooo.items,rItems);
  for(let attempt=0, sha=remote.missing?null:remote.sha; attempt<3; attempt++){
    const put=await ghPut("ooo.json", JSON.stringify({updated:new Date().toISOString(),items:list},null,1)+"\n", sha, "overblik: out of office");
    if(!put.conflict){ const after=merge(ooo.items,list), more=JSON.stringify(after)!==JSON.stringify(list); ooo={items:after,dirty:more}; ls.set("overblik.ooo",ooo); return; }
    const again=await ghGet("ooo.json"); sha=again.missing?null:again.sha; let ai=[]; if(!again.missing){ try{ ai=JSON.parse(again.text).items||[]; }catch(e){} } list=merge(ooo.items,ai);
  }
  throw new Error("ooo.json: could not write");
}
const oooFor = (date,start,end) => ooo.items.find(i=>!i.cancelled&&i.date===date&&i.start===start&&i.end===end);
function oooToggle(date, start, end, why){
  const cur=oooFor(date,start,end), ts=new Date().toISOString();
  if(cur){ cur.cancelled=true; cur.updated=ts; } else ooo.items.push({ id:uid(), date, start, end, ...(why?{why}:{}), created:ts, updated:ts });
  ooo.dirty=true; ls.set("overblik.ooo",ooo); render(); sync("ooo");
}
function oooHTML(c){   // the planner's suggestions for tomorrow, one tap each
  const list=(c&&c.ooo)||[]; if(!list.length) return "";
  return list.map(o=>{ const on=!!oooFor(o.date,o.start,o.end);
    return `<div class="prop ooo"><div class="p-h"><span class="tag">Work calendar</span><b>Out of office</b> <span class="mono">${esc(o.start)} to ${esc(o.end)}</span></div>`
      + `<div class="p-w">${esc((o.for||[]).join(", "))} in office hours</div>`
      + `<div class="slots"><button class="slot" type="button" data-ooo="${esc(o.date+"|"+o.start+"|"+o.end)}" aria-pressed="${on}">${on?"Set: tap to take it back":"Set out of office"}</button></div>`
      + `<div class="p-a">${on?"Your work calendar gets it at the next run of the work-calendar task (04:31 or 16:31).":"Only the time goes to the work calendar, titled Out of office."}</div></div>`; }).join("");
}
async function syncAccepts(){
  // accepts.json: this app is its only writer; the Mac job reads it and moves each accepted event once. Past dates are pruned.
  const today=ymd(now()), keep=list=>(list||[]).filter(i=>(i.date||"")>=today);
  const remote = await ghGet("accepts.json"); let rItems=[]; if(!remote.missing){ try{ rItems=JSON.parse(remote.text).items||[]; }catch(e){} }
  if(!accepts.dirty){ accepts={items:keep(rItems),dirty:false}; ls.set(LS.accepts,accepts); return; }
  const list=keep(accepts.items);
  for(let attempt=0, sha=remote.missing?null:remote.sha; attempt<3; attempt++){
    const put = await ghPut("accepts.json", JSON.stringify({updated:new Date().toISOString(),items:list},null,1)+"\n", sha, "overblik: accept");
    if(!put.conflict){ const more=JSON.stringify(keep(accepts.items))!==JSON.stringify(list); accepts={items:more?accepts.items:list,dirty:more}; ls.set(LS.accepts,accepts); return; }
    const again=await ghGet("accepts.json"); sha=again.missing?null:again.sha;
  }
  throw new Error("accepts.json: could not write");
}
function mergeLog(local, remote){   // per day and row, the newest `at` wins; a cleared row is kept as {cleared:true} so the clear travels too
  const out={...remote};
  Object.entries(local||{}).forEach(([d,rows])=>{ out[d]={...(out[d]||{})}; Object.entries(rows).forEach(([k,v])=>{ const r=out[d][k]; if(!r||(v.at||"")>(r.at||"")) out[d][k]=v; }); });
  return out;
}
async function syncLog(){
  // log.json: this app is its only writer (every device). Merged per row, so two devices never lose each other's taps.
  const remote = await ghGet("log.json"); let rDays={}; if(!remote.missing){ try{ rDays=JSON.parse(remote.text).days||{}; }catch(e){} }
  if(!logBook.dirty){ logBook={days:mergeLog(logBook.days,rDays),dirty:false}; ls.set(LS.log,logBook); return; }
  for(let attempt=0, sha=remote.missing?null:remote.sha, base=rDays; attempt<3; attempt++){
    const days=mergeLog(logBook.days,base);
    const put = await ghPut("log.json", JSON.stringify({version:1,updated:new Date().toISOString(),days},null,1)+"\n", sha, "overblik: log");
    if(!put.conflict){ const after=mergeLog(logBook.days,days), more=JSON.stringify(after)!==JSON.stringify(days); logBook={days:after,dirty:more}; ls.set(LS.log,logBook); return; }   // a tap made while the write was on its way stays and goes next (1 Dec: a Done tap was lost)
    const again=await ghGet("log.json"); sha=again.missing?null:again.sha; base={}; if(!again.missing){ try{ base=JSON.parse(again.text).days||{}; }catch(e){} }
  }
  throw new Error("log.json: could not write");
}
const logKey = e => e.start+"|"+e.name;
function setLog(date, e, patch){
  const d=logBook.days[date]=logBook.days[date]||{}, cur=d[logKey(e)]||{};
  d[logKey(e)]={ ...cur, name:e.name, start:e.start, end:e.end, kind:e.kind, ...patch, at:new Date().toISOString() };
  logBook.dirty=true; ls.set(LS.log,logBook);
}
const maxItems = () => (template && template.planning && template.planning.max_items) || Infinity;   // three things a block (30 Nov), the planner's rule too
function honestLine(){
  // the backlog against what the week can clear (30 Nov): open to-dos and their minutes, the last 7 days in and done,
  // and the agenda blocks of the template week times the items a block holds
  const todo=items.filter(i=>BLOCKS.includes(i.block)), open=todo.filter(isDue), week=ymd(new Date(now().getTime()-7*864e5));
  const inN=todo.filter(i=>(i.created||"")>week).length, doneN=todo.filter(i=>i.done&&i.done.slice(0,10)>week&&!i.dropped&&!i.merged).length;
  const blocks=((template&&template.events)||[]).filter(r=>r.kind==="block"&&BLOCKS.includes(r.block)).reduce((a,r)=>a+r.days.length*(r.weeks?0.5:1),0);
  const per=maxItems()===Infinity?null:Math.round(blocks*maxItems()), h=open.reduce((a,i)=>a+itemMin(i),0)/60;
  if(!open.length&&!inN) return "";
  return `${open.length} open, about ${h<1?Math.round(h*60)+" min":h.toFixed(h<10?1:0)+" h"} · last 7 days ${inN} in, ${doneN} done`+(per?` · the blocks clear about ${per} a week`:"");
}
