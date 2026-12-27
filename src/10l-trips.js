
// =====================================================================
// Packing (26 Dec 2026). A trip has its own list: groups with a count, one row per thing with its number, packed things
// step back, and the list lives until he is home, when it can start over for the way back. trips.json, written by the app. A new list is made from template.json `trip_base`: the core
// plus the modules he picks, with clothes counted from the nights. The daily gym and padel lists use the same rows, folded.
// =====================================================================
MERGE.trips = () => (local, remote) => { const m=new Map((remote||[]).map(t=>[t.id,t]));
  (local||[]).forEach(t=>{ const o=m.get(t.id); if(!o){ m.set(t.id,t); return; }
    const head=(t.updated||"")>(o.updated||"")?t:o, its={ ...o.items }; Object.entries(t.items||{}).forEach(([k,v])=>{ if(!its[k]||(v.at||"")>(its[k].at||"")) its[k]=v; });
    m.set(t.id,{ ...head, items:its }); }); return [...m.values()]; };
let trips = ls.get("overblik.trips", { trips:[], dirty:false }), tripOpen = ls.get("overblik.tripOpen", null), tripForm = false, tripFold = {}, dayPackOpen = false;
HUB_FILES.trips = { path:"trips.json", field:"trips", merge:"trips", store:"overblik.trips", get:()=>trips, set:v=>{ trips=v; },
  shape:(list,ts)=>({ version:1, updated:ts, trips:[...list].sort((a,b)=>String(a.from).localeCompare(String(b.from))||a.id.localeCompare(b.id)) }), message:()=>"overblik: trip" };
// A trip leaves Today when its last day is over; it waits three days more on To-dos, in case he came home later, then it is gone.
const TRIP_AFTER = 3;
const liveTrips = () => (trips.trips||[]).filter(t=>!t.done&&ymd(now())<=addDays(t.to,TRIP_AFTER));
const tripSave = why => { trips.dirty=true; ls.set("overblik.trips",trips); render(); sync(why||"trip"); };
const nightsOf = (a,b) => Math.max(0,Math.round((new Date(b+"T12:00")-new Date(a+"T12:00"))/864e5));
function packRow(name, num, on, attr){ return `<li class="pr${on?" on":""}"><button type="button" ${attr} aria-pressed="${on}"><span class="pr-b" aria-hidden="true"></span><span class="pr-n">${esc(num||"")}</span><span class="pr-t">${esc(name)}</span></button></li>`; }
function tripGroups(t){ const g=new Map(); Object.entries(t.items||{}).filter(([,i])=>!i.gone).sort((a,b)=>(a[1].o||0)-(b[1].o||0)).forEach(([k,i])=>{ if(!g.has(i.g)) g.set(i.g,[]); g.get(i.g).push({ k, ...i }); }); return [...g]; }
function tripHTML(t){
  const gs=tripGroups(t), all=gs.flatMap(([,l])=>l), n=all.filter(i=>i.on).length, open=tripOpen===t.id, today=ymd(now());
  const head=`<button type="button" class="tr-hd" data-trip="${esc(t.id)}" aria-expanded="${open}"><span><b>${t.home?"Pack for home":"Pack"}: ${esc(t.name)}</b><small>${esc(evLabel({date:t.from}))} to ${esc(evLabel({date:t.to}))}</small></span><span class="mono">${n} of ${all.length}</span></button><div class="pr-bar"><i style="width:${all.length?Math.round(n/all.length*100):0}%"></i></div>`;
  if(!open) return `<div class="trip">${head}${today>=t.to?`<div class="pr-a"><button type="button" class="pick" data-tdone="${esc(t.id)}">Home, put it away</button></div>`:""}</div>`;
  const order=gs.map(([g,l])=>({ g, l, left:l.filter(i=>!i.on).length })).sort((a,b)=>(!a.left)-(!b.left));
  return `<div class="trip">${head}${order.map(({g,l,left})=>{ const f=tripFold[t.id+"|"+g], shut=f===undefined?!left:f;
      return `<section class="pg"><button type="button" class="pg-h" data-pgfold="${esc(t.id+"|"+g)}" aria-expanded="${!shut}"><b>${esc(g)}</b><span class="mono">${left?`${l.length-left} of ${l.length}`:"packed"}</span></button>${shut?"":`<ul>${l.slice().sort((a,b)=>(!!a.on)-(!!b.on)).map(i=>packRow(i.t,i.n,!!i.on,`data-titem="${esc(t.id+"|"+i.k)}"`)).join("")}</ul>`}</section>`; }).join("")}
    <form class="pk-add" data-tadd="${esc(t.id)}"><input class="pka" placeholder="Add, like 2 t-shirts" aria-label="Add to this list" autocomplete="off"><select aria-label="Group">${gs.map(([g])=>`<option>${esc(g)}</option>`).join("")}<option>Other</option></select><button class="pick" type="submit">Add</button></form>
    <div class="pr-a">${today>=t.from||n===all.length?`<button type="button" class="pick" data-thome="${esc(t.id)}">${t.home?"Start over":"Start over for the way home"}</button>`:""}<button type="button" class="pick" data-tdone="${esc(t.id)}">Done with this list</button></div></div>`;
}
function tripFormHTML(){
  const b=(template&&template.trip_base)||null; if(!tripForm) return `<button type="button" class="pick" id="tp-new">New packing list</button>`;
  return `<form id="tp-f" class="tp-f"><input id="tp-name" placeholder="Where to" aria-label="Name of the trip" autocomplete="off"><div><label>From <input id="tp-from" type="date" value="${ymd(now())}"></label><label>Home <input id="tp-to" type="date" value="${addDays(ymd(now()),2)}"></label></div>`
    + (b?`<div class="tp-m">${Object.keys(b.modules||{}).map(m=>`<label><input type="checkbox" value="${esc(m)}"> ${esc(m)}</label>`).join("")}</div>`:"") + `<div class="pr-a"><button class="btn primary" type="submit">Make the list</button><button type="button" class="pick" id="tp-x">Cancel</button></div></form>`;
}
function newTripItems(mods, nights){   // [name, number]: "n" the nights, "n+1" one more, anything else as it stands
  const b=(template&&template.trip_base)||{ core:{ Bag:[["Phone, keys, wallet"],["Water bottle"]] }, modules:{} }, out={}; let o=0;
  const add=(g,[t,num])=>{ out["i"+(++o)]={ g, t, ...(num?{ n:String(num).replace(/^n(\+(\d+))?$/,(_,__,p)=>String(Math.max(1,nights)+(+p||0))) }:{}), o, at:new Date().toISOString() }; };
  Object.entries(b.core||{}).forEach(([g,l])=>l.forEach(x=>add(g,x))); mods.forEach(m=>((b.modules||{})[m]||[]).forEach(x=>add(m,x)));
  return out;
}
function dayPackHTML(card, date){   // the gym, padel or beach bag for the day: one line, rows when opened
  const extra=(packing.rules||[]).filter(r=>!r.removed&&r.date===date).map(r=>r.item), lists=((card&&card.date===date&&card.pack)||[]).map(p=>({ for:p.for, items:p.items.slice() }));
  if(extra.length){ const x=lists.find(p=>p.for==="Extra"); if(x) extra.forEach(i=>{ if(!x.items.includes(i)) x.items.push(i); }); else lists.push({ for:"Extra", items:extra }); }
  const nice=lists.filter(p=>p.for!=="Every day"&&p.items.length), t=k=>packed(date,k), add=`<form class="pk-add" data-pkadd="${esc(date)}"><input class="pka" placeholder="Add something to bring" aria-label="Add to the packing list" autocomplete="off"><button class="pick" type="submit">Add</button></form>`;
  if(!lists.length) return "";
  const sum=nice.map(p=>{ const d=p.items.filter(i=>t(p.for+"|"+i)).length; return `${esc(p.for.replace(/ \d\d:\d\d$/,""))} ${d} of ${p.items.length}`; }).join(" · ")||"the every-day things";
  return `<div class="trip day"><button type="button" class="tr-hd" id="dp-t" aria-expanded="${dayPackOpen}"><span><b>Bag</b><small>${sum}</small></span></button>${dayPackOpen?nice.concat(lists.filter(p=>p.for==="Every day")).map(p=>`<section class="pg"><div class="pg-h"><b>${esc(p.for)}</b></div><ul>${p.items.map(i=>packRow(i,"",t(p.for+"|"+i),`data-pack="${esc(date+"/"+p.for+"|"+i)}"`)).join("")}</ul></section>`).join("")+add:""}</div>`;
}
function renderTrips(n){
  const today=ymd(n), el=document.getElementById("t-trip"), near=liveTrips().filter(t=>addDays(t.from,-3)<=today&&today<=t.to);
  const busy=document.activeElement&&document.activeElement.closest&&document.activeElement.closest("#t-trip form, #tp form"); if(busy&&document.activeElement.value) return;
  el.hidden=!CALM||!near.length; el.innerHTML=CALM?near.map(tripHTML).join(""):"";
  const tp=document.getElementById("tp"); if(CALM) tp.innerHTML=liveTrips().filter(t=>!near.includes(t)).map(tripHTML).join("")+tripFormHTML();
}
document.querySelector(".wrap").addEventListener("click",ev=>{
  const q=s=>ev.target.closest(s), of=id=>trips.trips.find(t=>t.id===id), ts=new Date().toISOString();
  if(q("#dp-t")){ dayPackOpen=!dayPackOpen; render(); return; }
  if(q("#tp-new")){ tripForm=true; render(); document.getElementById("tp-name").focus(); return; }
  if(q("#tp-x")){ tripForm=false; render(); return; }
  let b=q("button[data-trip]"); if(b){ tripOpen=tripOpen===b.dataset.trip?null:b.dataset.trip; ls.set("overblik.tripOpen",tripOpen); render(); return; }
  if((b=q("button[data-pgfold]"))){ tripFold[b.dataset.pgfold]=b.getAttribute("aria-expanded")==="true"; render(); return; }
  if((b=q("button[data-titem]"))){ const [id,k]=b.dataset.titem.split("|"), i=of(id).items[k]; i.on=!i.on; i.at=ts; tripSave(); return; }
  if((b=q("button[data-thome]"))){ const t=of(b.dataset.thome); t.home=true; t.updated=ts; Object.values(t.items).forEach(i=>{ i.on=false; i.at=ts; }); Object.keys(tripFold).forEach(k=>delete tripFold[k]); tripSave(); return; }
  if((b=q("button[data-tdone]"))){ const t=of(b.dataset.tdone); t.done=ts; t.updated=ts; tripSave(); return; }
});
document.querySelector(".wrap").addEventListener("submit",ev=>{ const ts=new Date().toISOString();
  const a=ev.target.closest("form[data-tadd]"); if(a){ ev.preventDefault(); const i=a.querySelector("input"), raw=i.value.trim(); if(!raw) return; const m=raw.match(/^(\d+)\s*x?\s+(.+)$/), t=trips.trips.find(x=>x.id===a.dataset.tadd);
    t.items[uid()]={ g:a.querySelector("select").value, t:m?m[2]:raw, ...(m?{ n:m[1] }:{}), o:1+Math.max(0,...Object.values(t.items).map(x=>x.o||0)), at:ts }; i.value=""; i.blur(); tripSave(); return; }
  if(ev.target.id!=="tp-f") return; ev.preventDefault();
  const v=id=>document.getElementById(id).value, name=v("tp-name").trim(), from=v("tp-from"), to=v("tp-to"); if(!name||!from||!to||to<from){ document.getElementById(!name?"tp-name":"tp-to").focus(); return; }
  const t={ id:uid(), name, from, to, created:ts, updated:ts, items:newTripItems([...ev.target.querySelectorAll(".tp-m input:checked")].map(x=>x.value), nightsOf(from,to)) };
  trips.trips.push(t); tripOpen=t.id; ls.set("overblik.tripOpen",tripOpen); tripForm=false; document.activeElement&&document.activeElement.blur(); tripSave(); });
TAPS.unshift(["[data-titem], [data-trip], [data-pgfold], [data-thome], [data-tdone], #tp-new, #tp-f button","trip"],["#dp-t","bag"]);
