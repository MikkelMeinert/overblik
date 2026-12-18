// events.json, ooo.json, accepts.json and log.json sync through HUB_FILES (03-sync.js) since 12 Dec.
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
function mergeLog(local, remote){   // per day and row, the newest `at` wins; a cleared row is kept as {cleared:true} so the clear travels too
  const out={...remote};
  Object.entries(local||{}).forEach(([d,rows])=>{ out[d]={...(out[d]||{})}; Object.entries(rows).forEach(([k,v])=>{ const r=out[d][k]; if(!r||(v.at||"")>(r.at||"")) out[d][k]=v; }); });
  return out;
}
const logKey = e => e.start+"|"+e.name;
function setLog(date, e, patch){
  const d=logBook.days[date]=logBook.days[date]||{}, cur=d[logKey(e)]||{};
  d[logKey(e)]={ ...cur, name:e.name, start:e.start, end:e.end, kind:e.kind, ...(e.theme?{ theme:e.theme }:{}), ...patch, at:new Date().toISOString() };   // theme: a booked session (R5)
  logBook.dirty=true; ls.set(LS.log,logBook);
}
const maxItems = () => (template && template.planning && template.planning.max_items) || Infinity;   // three things a block (30 Nov), the planner's rule too
function honestLine(){
  // the backlog against what the week can clear (30 Nov): open to-dos and their minutes, the last 7 days in and done,
  // and the agenda blocks of the template week times the items a block holds
  const todo=items.filter(i=>BLOCKS.includes(i.block)), open=todo.filter(isDue), week=ymd(new Date(now().getTime()-7*864e5));
  const inN=todo.filter(i=>(i.created||"")>week).length, doneN=todo.filter(i=>i.done&&i.done.slice(0,10)>week&&!i.dropped&&!i.merged).length;
  const blocks=((template&&template.events)||[]).filter(r=>r.kind==="block"&&BLOCKS.includes(r.block)&&ruleOn(r,ymd(now()))).reduce((a,r)=>a+r.days.length*(r.weeks?0.5:1),0);
  const per=maxItems()===Infinity?null:Math.round(blocks*maxItems()), h=open.reduce((a,i)=>a+itemMin(i),0)/60;
  if(!open.length&&!inN) return "";
  return `${open.length} open, about ${h<1?Math.round(h*60)+" min":h.toFixed(h<10?1:0)+" h"} · last 7 days ${inN} in, ${doneN} done`+(per?` · the blocks clear about ${per} a week`:"");
}
