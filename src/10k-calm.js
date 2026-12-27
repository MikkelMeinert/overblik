
// =====================================================================
// The calm view (26 Dec 2026). The default;
// Setup has "Show the full app", which brings back everything as it was before. Nothing is deleted: this file decides what is shown.
//  - The calendar is taken as what happened. Only habits ask (template.json `habits`), with one tap; any row can be tapped open
//    to say it went otherwise, and one line a day takes anything else, for the check-in with Claude to read.
//  - Every open to-do gets the date of the block it will be done in, as far ahead as it takes, so nothing waits in a backlog
//    and nothing needs him outside the blocks. The share of his waking week that the blocks take is said in one line.
//  - Journal: Claude's questions, reading, and what he wrote himself. The day record of blocks and to-dos stays behind the scenes.
// =====================================================================
const CALM = (window.OVERBLIK_VIEW || ls.get("overblik.view","calm"))!=="full";   // OVERBLIK_VIEW: the older suites (tests/_full.js)
document.body.classList.toggle("calm", CALM);
const habitNames = () => ((template&&Array.isArray(template.habits)&&template.habits)||["Meditation","Læsning"]).map(h=>String(h).toLowerCase());
const isHabit = e => { const nm=String((e&&e.name)||"").toLowerCase(); return habitNames().some(h=>nm.startsWith(h)&&!/[a-zæøå]/.test(nm[h.length]||"")); };   // whole words: Hus is not Husk
// How a habit is counted without asking twice (26 Dec): a workout from the training app alone; a to-do block when something
// in it was ticked, and only a block that ended with nothing ticked asks; Tankebænken and reading also from what he wrote and read.
const isWorkout = e => !!e && (e.kind==="body"||e.kind==="sport") && isTrainingRow(e) && !Object.values(SPORT_MATCH).some(re=>re.test(e.name||""));
const habitName = r => isWorkout(r) ? "Training" : r.name;
const box = it => `<button class="box" aria-label="Mark done" data-id="${esc(it.id)}"><svg viewBox="0 0 12 12" fill="none" stroke-width="2"><path d="M2 6.5l2.5 2.5L10 3.5"/></svg></button>`;

// ---- Today and Tomorrow: a row is a time and a name. What asks: a habit once it has started. What shows: a block's list.
let calmOpen = null;   // the row he tapped open, "date/HH:MM|name"
function calmHabit(date, e, r){
  const k=esc(date+"/"+logKey(e)), b=(st,l,c)=>`<button type="button" data-log="${k}" data-st="${st}" aria-pressed="${r.status===st}" style="--c:var(--${c})">${l}</button>`;
  return r.status==="done" ? b("done","Did it","ok") : r.status==="skipped" ? b("skipped","Not today","warn") : b("done","Did it","ok")+b("skipped","Not today","warn");
}
function calmRow(day, date, e, nowMin){
  const k=date+"/"+logKey(e), r=((logBook.days[date]||{})[logKey(e)])||{}, open=calmOpen===k, started=nowMin!=null&&toMin(e.start)<=nowMin;
  const agenda=e.kind==="block"&&BLOCKS.includes(e.block)&&!e.theme, tb=/^tankebænken/i.test(e.name), read=/^læsning/i.test(e.name);
  let h="";
  if(agenda){ const list=agendaItems(e,date);
    h+=`<ul class="items">${list.map(it=>calmItem(it, "day", doneOn(it,date))).join("")}</ul>`+(list.length||tb?"":`<div class="meta">Nothing for this one.</div>`); }
  const booked=e.kind==="block"&&THEMES[e.theme], bk=booked&&bookings().find(x=>x.id===e.bookId||themeUid(x)===e.uid);
  if(booked){ const list=themedList(e,date); h+=`<ul class="items">${list.map(it=>calmItem(it,"day",doneOn(it,date))).join("")}</ul>`+(list.length?"":`<div class="meta">Nothing open.</div>`); }
  if(open && bk && (nowMin==null||toMin(e.start)>nowMin)) h+=`<div class="mv"><button type="button" class="link" data-unbook="${esc(bk.id)}">Take it out again</button></div>`;
  if(nowMin!=null && tb) h+=`<div class="lg"><button type="button" data-tbgo="journal">Write</button><button type="button" data-tbgo="read">Read</button><button type="button" data-tbgo="ideas">Ideas</button></div>`;
  if(nowMin!=null && read && !r.status) h+=readRowHTML(date, e, started).replace(/<\/div>$/, (started?calmHabit(date,e,r).replace(/<button[^>]*data-st="done"[^>]*>.*?<\/button>/,""):"")+"</div>");
  else if(agenda && isHabit(e) && nowMin!=null && r.status!=="partly" && (toMin(e.end)<=nowMin||r.status) && !agendaItems(e,date).some(i=>doneOn(i,date))) h+=`<div class="lg">${calmHabit(date,e,r)}</div>`;
  else if(!agenda && isHabit(e) && !isWorkout(e) && (started||r.status)) h+=`<div class="lg">${calmHabit(date,e,r)}</div>`;
  if(open){
    if(nowMin!=null) h+=`<div class="early">${agenda?`<div class="lg"><button type="button" data-log="${esc(k)}" data-st="skipped" aria-pressed="${r.status==="skipped"}" style="--c:var(--warn)">Did not happen</button></div>`:logHTML(date,e)}</div>`;
    h+=moveHTML(day, date, e, nowMin);
    if(e.pm && (nowMin==null||toMin(e.start)>nowMin-30)){ const on=accepts.items.some(x=>x.id===pmId(e,date)); h+=`<div class="mv"><button class="slot" type="button" data-pm="${esc(date+"|"+e.start+"|"+e.name)}" aria-pressed="${on}">${on?"Moving to":"Afternoon"} ${esc(e.pm.to.start)}</button></div>`; }
    h+=bringHTML(e, date, nowMin);
  } else if(accepts.items.some(x=>e.uid&&e.at&&x.id===todayMoveId(date,e))) h+=moveHTML(day, date, e, nowMin);
  const note = r.status==="skipped"&&!isHabit(e) ? "did not happen" : r.status==="done"&&r.from==="training" ? "trained" : r.note&&!open ? r.note : "";
  return { html:h, note, k, open };
}
function calmTimeline(tl, day, date, nowMin){
  tl.innerHTML=""; let planned=0;
  const added=nowMin==null?[]:Object.entries(logBook.days[date]||{}).filter(([,r])=>r&&r.added&&r.status==="done").map(([,r])=>({ start:r.start, end:r.end, name:r.name, kind:"added" }));
  const picked=(day.options||[]).filter(e=>choices.options[date+"|"+e.name]==="yes").map(e=>({...e,opt:true}));
  (day.events||[]).concat(picked, added).sort((x,y)=>x.start.localeCompare(y.start)||x.end.localeCompare(y.end)).forEach(e=>{
    const li=document.createElement("li"), s=toMin(e.start), en=toMin(e.end);
    const colour = e.kind==="block" ? (BLOCKS.includes(e.block)?e.block:"praktisk") : e.kind==="sport"||e.kind==="body" ? "body" : e.kind==="work" ? "work" : "quiet";
    li.className="cr "+(nowMin==null?"":en<=nowMin?"past":s<=nowMin?"now":""); li.style.setProperty("--c",`var(--${colour})`);
    if(e.kind!=="work"&&e.kind!=="added"&&!e.opt) planned+=en-s;
    const x = e.kind==="added"||e.opt ? { html:"", note:e.opt?"picked":"added", k:"" } : calmRow(day, date, e, nowMin);
    const nm=esc(e.name)+(e.session&&sessionRest(e)?` <span class="cr-s">${esc(sessionRest(e))}</span>`:"");
    li.innerHTML=`<span class="t">${esc(e.start)}<br>${esc(e.end)}</span><span class="bar"></span><div class="body"><div>${x.k?`<button type="button" class="name cr-n" data-calm="${esc(x.k)}" aria-expanded="${x.open}">${nm}</button>`:`<div class="name">${nm}</div>`}${x.note?`<div class="meta">${esc(x.note)}</div>`:""}${x.html}</div></div>`;
    tl.appendChild(li);
  });
  return planned;
}
function calmItem(it, where, done){
  const by=byOf(it), past=by&&!it.done&&by<ymd(now()), late=by&&!it.done&&!past&&it.slotDate&&it.slotDate>by;
  const ask=askId()===it.id&&!it.done&&!done&&editing!==it.id;
  return `<li class="item${done||it.done?" done":""}">${box(it)}<button class="txt" data-edit="${esc(it.id)}" data-where="${where}" aria-label="Edit">${esc(plain(it.text))}${
    it.sorted&&!it.done&&now()-new Date(it.sorted.at)<FILED_DAYS*864e5?`<small>Claude moved it here from ${esc(it.sorted.from)}</small>`:""}${it.repeat?`<small>${esc(repeatLabel(it))}</small>`:""}${past?`<small>its date was ${esc(evLabel({date:by}))}</small>`:by&&!it.done&&!late?`<small>by ${esc(evLabel({date:by}))}</small>`:""}${late?`<small class="warn">wanted by ${esc(evLabel({date:by}))}, before its block</small>`:""}</button><span class="min">${remindTag(it)}${itemMin(it)} m</span></li>`
    + (ask?`<li class="edit tri still"><span>Has waited ${Math.floor(daysSince(waitBase(it))/7)} weeks. Does it still matter?</span><span class="acts"><button class="pick" type="button" data-keepit="${esc(it.id)}">Keep it</button><button class="pick" type="button" data-tri="${esc(it.id)}" data-v="later">In 4 weeks</button><button class="pick" type="button" data-tri="${esc(it.id)}" data-v="drop">Let it go</button></span></li>`:"")
    + (editing===it.id&&editWhere===where ? editFormHTML(it)+calmOffers(it) : "");
}
// ---- The promise (27 Dec): a missed session comes back, nothing is passed over for ever, and a rough week asks for nothing.
// One to-do at a time is asked about: the one without a date that has waited longest, from four weeks. Keep it starts its wait again.
const isRough = d => pwStep(isoWeekKey(new Date(d+"T12:00")),"rough")==="yes";   // week_plan.json, key "rough" of that ISO week
function askId(){
  if(!CALM||isRough(ymd(now()))) return null; const last=addDays(ymd(now()),-ASK_DAYS);
  const l=items.filter(i=>BLOCKS.includes(i.block)&&!i.repeat&&!i.top&&!byOf(i)&&isDue(i)&&waitBase(i)<=last).sort((x,y)=>waitBase(x).localeCompare(waitBase(y))||x.id.localeCompare(y.id));
  return l.length?l[0].id:null;
}
function themedList(e, date){   // what a booked session holds: ticked today, then the open ones of its blocks that fit
  const blocks=THEMES[e.theme].blocks, cap=toMin(e.end)-toMin(e.start), out=items.filter(i=>blocks.includes(i.block)&&doneOn(i,date)); let used=0;
  const fits=[]; themeItems(e.theme).filter(i=>!out.includes(i)).forEach(it=>{ const m=itemMin(it); if((used+m<=cap||!fits.length)&&roomFor(fits,it)){ used+=m; fits.push(it); } });
  return out.concat(fits);
}
const MISS_LEN = 30, MISS_BACK = 6;   // half an hour is enough, in his words also in a bad week
function missedSlots(n, until){   // up to three free half hours, one a day, before the block's next turn; heavy days left alone
  const today=ymd(n), out=[];
  ((aheadCard&&aheadCard.days)||[]).filter(d=>d.date>=today&&(!until||d.date<until)).forEach(d=>{
    if(out.length>=3||d.heavy) return; const work=(d.events||[]).some(e=>e.kind==="work");
    let s=work?16*60+30:10*60; const end=work?20*60+30:18*60;
    if(d.date===today) s=Math.max(s,Math.ceil((n.getHours()*60+n.getMinutes()+30)/15)*15);
    const busy=(d.events||[]).map(e=>{ const m=e.kind==="quiet"||e.kind==="block"?0:15; return [toMin(e.start)-m,toMin(e.end)+m]; })
      .concat(bookings().filter(b=>b.date===d.date).map(b=>[toMin(b.start),toMin(b.end)])).sort((a,b)=>a[0]-b[0]);
    for(const [a,z] of busy){ if(z<=s) continue; if(a>=s+MISS_LEN) break; s=Math.ceil(z/15)*15; }
    if(s+MISS_LEN<=end) out.push({ date:d.date, start:hhmm(s), end:hhmm(s+MISS_LEN) }); });
  return out;
}
function missedBlock(n){   // the latest Praktisk or Hus of the last days in which nothing of its kind got done, there or since
  const today=ymd(n); if(isRough(today)) return null; const seen=new Set();
  const blockOf=r=>{ const t=((template&&template.events)||[]).find(x=>x.kind==="block"&&x.name.toLowerCase()===String(r.name).toLowerCase()); return r.block||(t&&t.block); };
  for(let k=1;k<=MISS_BACK;k++){ const d=addDays(today,-k), e=dayEntry(d);
    for(const r of ((e&&e.rows)||[]).filter(r=>r.kind==="block"&&!r.added).reverse()){ const b=blockOf(r); if(!THEMES.upkeep.blocks.includes(b)||seen.has(b)) continue; seen.add(b);
      if(isRough(d)||["done","partly"].includes(r.status)||pwStep(isoWeekKey(new Date(d+"T12:00")),`miss|${d}|${b}`)) continue;
      if(items.some(i=>i.block===b&&((i.done&&!i.dropped&&localDay(i.done)>=d)||(i.last&&localDay(i.last)>=d)))) continue;   // done elsewhere counts the same
      if(!items.some(i=>i.block===b&&isDue(i)&&i.created<=d)||bookings().some(x=>x.theme==="upkeep"&&x.date>=d)) continue;
      const next=nextBlockDate(b); if(next&&next<=addDays(today,1)) continue;
      const slots=missedSlots(n,next); if(slots.length) return { date:d, block:b, name:r.name, slots, key:`miss|${d}|${b}` };
    } }
  return null;
}
function promiseHTML(n){   // on Today, above the day's line
  const rough=isRough(ymd(n)), m=missedBlock(n), day=d=>d===ymd(n)?"Today":dayWord(new Date(d+"T12:00"),n);
  return (m?`<div class="missed"><div><b>${esc(m.name)}</b> on ${esc(new Date(m.date+"T12:00").toLocaleDateString("en-GB",{weekday:"long"}))} did not happen. Half an hour another day?</div><div class="acts">${
      m.slots.map(s=>`<button class="pick" type="button" data-book="${esc(`${s.date}|upkeep|${s.start}|${s.end}`)}">${esc(day(s.date))} ${s.start}</button>`).join("")}<button class="pick" type="button" data-miss="${esc(m.date+"/"+m.key)}">Not this time</button></div></div>`:"")
    + `<div class="rough">${rough?`<span>Rough week noted. Nothing extra is asked until Monday.</span> `:""}<button type="button" class="link" data-rough aria-pressed="${rough}">${rough?"Take it back":"A rough week?"}</button></div>`;
}
document.querySelector(".wrap").addEventListener("click",ev=>{
  let b=ev.target.closest("button[data-keepit]");
  if(b){ const it=items.find(i=>i.id===b.dataset.keepit); if(!it) return; it.kept=ymd(now()); it.updated=new Date().toISOString(); meta.dirty=true; saveLocal(); render(); sync("keep"); return; }
  b=ev.target.closest("button[data-miss]");
  if(b){ const d=b.dataset.miss.slice(0,10); setStep(isoWeekKey(new Date(d+"T12:00")), b.dataset.miss.slice(11), "no"); render(); sync("missed session"); return; }
  if(ev.target.closest("button[data-rough]")){ setStep(isoWeekKey(now()),"rough","yes"); render(); sync("rough week"); } });
// which list holds an item's edit form: in the calm view a to-do sits under its block (the later ones unfold for it); app ideas keep the old list
function editPlace(id){ const it=items.find(i=>i.id===id); if(!CALM||!it||!BLOCKS.includes(it.block)) return "list"; laterOpen=laterOpen||!slotPlan(now()).slots.filter(s=>s.items.length).slice(0,3).some(s=>s.items.includes(it)); return "calm"; }
function calmOffers(it){   // under the open edit form: let it go, a reminder, Claude's remaining suggestions (a duplicate, an event, a packing rule)
  return `<li class="edit tri"><span class="acts"><button class="pick" type="button" data-tri="${esc(it.id)}" data-v="drop">Let it go</button><button class="pick" type="button" data-tri="${esc(it.id)}" data-v="later">In 4 weeks</button></span></li>`
    + remindOffer(it) + (rowSuggest?rowSuggest(it):"");
}
document.querySelector(".wrap").addEventListener("click",ev=>{ const b=ev.target.closest("button[data-calm]"); if(!b) return;
  calmOpen=calmOpen===b.dataset.calm?null:b.dataset.calm; render(); });

// ---- the day's line: anything that went otherwise, in his own words. log.json, key "_n|<id>"; the check-in reads it.
let calmLineDay="0";
function renderCalmLine(n){
  const el=document.getElementById("t-line"); if(!CALM){ el.hidden=true; return; } el.hidden=false;
  if(document.activeElement&&document.activeElement.id==="cl-in") return;
  const of=d=>Object.entries(logBook.days[d]||{}).filter(([k,v])=>k.startsWith("_n|")&&v&&v.text&&!v.cleared).sort((a,b)=>a[1].at.localeCompare(b[1].at)).map(([k,v])=>({d,k,t:v.text}));
  const y=addDays(ymd(n),-1), morning=n.getHours()<12; if(!morning) calmLineDay="0";
  const list=(morning?of(y):[]).concat(of(ymd(n)));
  el.innerHTML=(list.length?`<ul class="cl-l">${list.map(x=>`<li><span>${x.d===y?"<small>yesterday</small> ":""}${esc(x.t)}</span><button type="button" class="link" data-clrm="${esc(x.d+"/"+x.k)}" aria-label="Remove this line">remove</button></li>`).join("")}</ul>`:"")
    + `<form id="cl-f">${morning?`<select id="cl-d" aria-label="Day"><option value="-1"${calmLineDay==="-1"?" selected":""}>Yesterday</option><option value="0"${calmLineDay==="0"?" selected":""}>Today</option></select>`:""}<input id="cl-in" type="text" maxlength="400" autocomplete="off" enterkeyhint="done" placeholder="Went differently? One line" aria-label="What went differently"><button class="pick" type="submit">Save</button></form>` + promiseHTML(n);
}
document.querySelector(".wrap").addEventListener("change",ev=>{ if(ev.target.id==="cl-d") calmLineDay=ev.target.value; });
document.querySelector(".wrap").addEventListener("submit",ev=>{ if(ev.target.id!=="cl-f") return; ev.preventDefault();
  const i=document.getElementById("cl-in"), t=i.value.trim(); if(!t) return; const d=addDays(ymd(now()), +calmLineDay);
  (logBook.days[d]=logBook.days[d]||{})["_n|"+uid()]={ text:t, at:new Date().toISOString() }; logBook.dirty=true; ls.set(LS.log,logBook); i.value=""; i.blur(); render(); sync("log"); });
document.querySelector(".wrap").addEventListener("click",ev=>{ const b=ev.target.closest("button[data-clrm]"); if(!b) return;
  const d=b.dataset.clrm.slice(0,10), k=b.dataset.clrm.slice(11); logBook.days[d][k]={ cleared:true, at:new Date().toISOString() }; logBook.dirty=true; ls.set(LS.log,logBook); render(); sync("log"); });

// ---- To-dos: every open one in the block it will be done in
const SLOT_DAYS = 120;
function blockSlots(n){   // the coming occurrences of the three blocks: the week ahead as the planner sees it, then the template
  const today=ymd(n), nm=n.getHours()*60+n.getMinutes(), out=[], seen={};
  const byName=new Map(((template&&template.events)||[]).filter(r=>r.kind==="block"&&BLOCKS.includes(r.block)).map(r=>[r.name.toLowerCase(),r.block]));
  const add=(date,b,s,e,name)=>{ if(date===today&&toMin(e)<=nm) return; out.push({ date, block:b, start:s, end:e, name, min:toMin(e)-toMin(s) }); };
  ((aheadCard&&aheadCard.days)||[]).filter(d=>d.date>=today).forEach(d=>{ seen[d.date]=true;
    const src=d.date===today&&todayCard?todayCard.events:tomorrowCard&&d.date===tomorrowCard.date?tomorrowCard.events:d.events;
    (src||[]).forEach(e=>{ const b=e.kind==="block"&&(e.block||byName.get(String(e.name).toLowerCase())); if(BLOCKS.includes(b)) add(d.date,b,e.start,e.end,e.name); }); });
  for(let i=0;i<SLOT_DAYS;i++){ const dt=new Date(n); dt.setHours(12,0,0,0); dt.setDate(dt.getDate()+i); const d=ymd(dt); if(seen[d]) continue;
    rulesFor(dt).filter(r=>r.kind==="block"&&BLOCKS.includes(r.block)).forEach(r=>add(d,r.block,r.start,r.end,r.name)); }
  return out.sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
}
function slotPlan(n){   // the same rule as the planner's (most important first, `max_items` and the minutes of the block), carried on until all have a place
  const slots=blockSlots(n).map(s=>({ ...s, items:[], used:0 })), rest=[];
  BLOCKS.forEach(b=>{ let left=items.filter(i=>i.block===b&&!i.done).sort(byImportance);
    slots.filter(s=>s.block===b).forEach(s=>{ const keep=[]; orderWeek=isoWeekKey(new Date(s.date+"T12:00")); left.sort(byImportance); orderWeek=null;
      left.forEach(it=>{ const m=itemMin(it), ok=(!it.due||it.due<=s.date)&&roomFor(s.items,it)&&(s.used+m<=s.min||!s.items.length); if(ok){ s.items.push(it); s.used+=m; } else keep.push(it); }); left=keep; });
    left.forEach(it=>rest.push(it)); });
  return { slots, rest };
}
const slotName = s => `${dayWord(new Date(s.date+"T12:00"), now())} ${s.start}`;
function slotOf(id){ const p=slotPlan(now()), s=p.slots.find(x=>x.items.some(i=>i.id===id)); return s||null; }
let laterOpen=ls.get("overblik.laterOpen",false);
function shareLine(){
  const hrs=((template&&template.events)||[]).filter(r=>r.kind==="block"&&BLOCKS.includes(r.block)&&r.block!=="fremtid"&&ruleOn(r,addDays(ymd(now()),14))).reduce((a,r)=>a+r.days.length*(r.weeks?.5:1)*(toMin(r.end)-toMin(r.start))/60,0);
  if(!hrs) return ""; const pc=Math.round(hrs/112*100);
  return `Practical things and the home get ${String(Math.round(hrs*10)/10)} hours a week, about ${pc}% of your time awake. Everything below has its place there. The rest of the week is free of it.`;
}
function renderCalmTodos(n){
  const el=document.getElementById("tq"); if(!CALM) return;
  const { slots, rest }=slotPlan(n), full=slots.filter(s=>s.items.length), near=full.slice(0,3), later=full.slice(3);
  slots.forEach(s=>s.items.forEach(i=>{ Object.defineProperty(i,"slotDate",{ value:s.date, enumerable:false, configurable:true, writable:true }); }));
  const today=ymd(n), done=items.filter(i=>BLOCKS.includes(i.block)&&i.done&&!i.dropped&&!i.moved&&i.done.slice(0,10)===today);
  const sec=s=>`<section class="group ${s.block}"><div class="gh"><span class="name">${esc(slotName(s))}</span><span class="when">${esc(s.name)}</span></div><ul class="items">${s.items.map(i=>calmItem(i,"calm")).join("")}</ul></section>`;
  const nLater=later.reduce((a,s)=>a+s.items.length,0)+rest.length;
  el.innerHTML=`<p class="share">${esc(shareLine())}</p>` + (near.map(sec).join("")||'<div class="empty">Nothing open.</div>')
    + (nLater?`<button type="button" class="link lt" id="lt-t" aria-expanded="${laterOpen}">${laterOpen?"Hide the later ones":`${nLater} more, already placed from ${esc(slotName(later[0]||near[near.length-1]))}`}</button>`:"")
    + (laterOpen?later.map(sec).join("")+(rest.length?`<section class="group later"><div class="gh"><span class="name">Not placed yet</span></div><ul class="items">${rest.map(i=>calmItem(i,"calm")).join("")}</ul></section>`:""):"")
    + (done.length?`<section class="group later"><div class="gh"><span class="name">Done today</span></div><ul class="items">${done.map(i=>calmItem(i,"calm")).join("")}</ul></section>`:"");
}
document.querySelector(".wrap").addEventListener("click",ev=>{ if(!ev.target.closest("#lt-t")) return; laterOpen=!laterOpen; ls.set("overblik.laterOpen",laterOpen); render(); });

// ---- what happened to what he typed: said under the box until he types again
let capSaidT=null;
function capSaid(html){ const el=document.getElementById("cap-said"); if(!CALM||!el) return; el.innerHTML=html; el.hidden=!html; clearTimeout(capSaidT); if(html) capSaidT=setTimeout(()=>{ el.hidden=true; },20000); }
function saidTodo(it){
  if(it.block==="app") return capSaid("Kept as an app idea for the next check-in.");
  const s=slotOf(it.id); capSaid(s?`Placed: <b>${esc(slotName(s))}</b>, ${esc(s.name)}. Claude checks the place this evening.`:"Kept. It gets a block when one is free.");
}
document.getElementById("cap").addEventListener("input",e=>{ if(e.target.value) capSaid(""); });
// Claude's evening triage moves a to-do to the block it belongs in, without asking; the row says so for a week. A block he
// chose himself, at capture or in the edit form, stays. A to-do that is really a wish for the app goes to the app ideas.
function sortFromTriage(){
  if(!CALM) return 0; let n=0; const ts=new Date().toISOString();
  items.forEach(i=>{ if(i.done||i.nosuggest||i.hand||i.sorted||!BLOCKS.includes(i.block)) return; const t=tri(i); if(!t) return;
    const to=t.kind==="wish"?"app":["todo","purchase"].includes(t.kind)&&BLOCKS.includes(t.block)?t.block:null; if(!to||to===i.block) return;
    i.sorted={ from:i.block[0].toUpperCase()+i.block.slice(1), at:ts, by:"claude" }; i.block=to; i.updated=ts; n++; });
  if(n){ meta.dirty=true; saveLocal(); render(); }
  return n;
}

// ---- Journal: Claude's questions first, then reading (his wish of 20 Dec), writing and ideas; his entries, whole, month by month
function renderCalmJournal(){
  if(!CALM) return;
  const mt=document.getElementById("tb-mtop"), h=mentorInner(false); mt.hidden=!h; mt.innerHTML=h;
  const own=(tb.entries||[]).concat(...Object.values(jMonths||{}).map(l=>l||[])), seen=new Set();
  const list=own.filter(e=>{ const k=e.id||e.date+e.time+e.text; if(seen.has(k)) return false; seen.add(k); return true; }).concat(tb.journal.filter(e=>!e.id).map(e=>({ date:ymd(new Date(e.createdAt)), time:"", text:e.text, waiting:true })))
    .sort((a,b)=>(b.date+(b.time||"")).localeCompare(a.date+(a.time||"")));
  const promoted=new Set(tbList("quarry").map(q=>q.fromJournal).filter(Boolean));
  document.getElementById("tb-j-list").innerHTML=list.slice(0,40).map(e=>`<li><small>${esc(shortDate(e.date))}${e.where?` · ${esc(e.where)}`:""}${e.waiting?" · not synced":""}</small><span class="je">${esc(e.text)}</span>${e.id&&!promoted.has(e.id)?`<span class="acts"><button type="button" data-tbpromote="${esc(e.id)}">Make it an idea</button></span>`:""}</li>`).join("")||"<li><small>Nothing written yet.</small></li>";
}

// ---- Week: his habits over the last four weeks, from the day record
function habitStats(n){
  const out={}, today=ymd(n); for(let k=27;k>=0;k--){ const d=addDays(today,-k), e=dayEntry(d), of={}; if(isRough(d)) continue;   // a rough week does not count against a habit
   
    ((e&&e.rows)||[]).forEach(r=>{ if(!isHabit(r)||r.added) return; const h=habitName(r), st=r.status||(h==="Training"&&d<today?"skipped":null); if(!of[h]||st==="done") of[h]=st||of[h]||"?"; });
    if(e&&e.training&&e.training.workout&&habitNames().some(h=>h==="træning"||h==="gym")) of.Training="done";   // trained with nothing planned counts too
    Object.entries(of).forEach(([h,st])=>{ if(d===today&&st==="?") return; (out[h]=out[h]||[]).push({ d, st:st==="?"?null:st }); }); }
  // by the row's own name, so the evening meditation is not mixed with the morning one; one no longer in the week is left out
  Object.keys(out).forEach(h=>{ if(out[h][out[h].length-1].d<addDays(ymd(n),-8)) delete out[h]; });
  return out;
}
function renderHabits(n){
  const sec=document.getElementById("hb-sec"); sec.hidden=!CALM; if(!CALM) return;
  const st=habitStats(n), keys=Object.keys(st);
  document.getElementById("hb").innerHTML=keys.length?keys.map(h=>{ const l=st[h], did=l.filter(x=>x.st==="done"||x.st==="partly").length, pc=did/l.length;
    return `<div class="hb"><div class="hb-h"><b>${esc(h[0].toUpperCase()+h.slice(1))}</b><span class="mono">${did} of ${l.length}</span></div><div class="hb-d" aria-hidden="true">${l.map(x=>`<i class="${x.st==="done"||x.st==="partly"?"on":x.st==="skipped"?"no":""}" title="${esc(shortDate(x.d))}"></i>`).join("")}</div>${
      l.filter(x=>!x.st).length>l.length/2?`<div class="meta">Mostly not answered, so this says little yet.</div>`:h==="Training"&&l.length>=8&&pc<.5?`<div class="meta">Planned more often than done. The next check-in looks at how many a week are realistic.</div>`:l.length>=(/^(Praktisk|Hus|Tankebænken)$/.test(h)?3:8)&&pc<.5?`<div class="meta">It is not sticking. The next check-in looks at another time, a smaller version, or letting it go.</div>`:""}</div>`; }).join(""):'<div class="empty">No habits in the last four weeks.</div>';
}
document.getElementById("more-t").addEventListener("click",()=>{ document.body.classList.toggle("calm-more"); render(); });
document.getElementById("fc-t").addEventListener("click",()=>{ const o=document.body.classList.toggle("calm-focus"); document.getElementById("fc-t").setAttribute("aria-expanded",String(o)); });
document.getElementById("seg").addEventListener("click",ev=>{ const b=ev.target.closest("button[data-seg]"); if(b) showPage(b.dataset.seg); });
document.getElementById("view-t").textContent = CALM ? "Show the full app" : "Back to the calm view";
document.getElementById("view-t").addEventListener("click",()=>{ ls.set("overblik.view",CALM?"full":"calm"); location.reload(); });
if(CALM){ tbTab="read"; document.querySelector("#tb-sec h2").textContent="Journal"; }
let rowSuggest=null;
function renderCalm(n){
  document.getElementById("seg").hidden = !CALM || deskOn() || !["today","tomorrow"].includes(page);
  document.querySelectorAll("#seg button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.seg===(page==="tomorrow"&&(tomorrowCard||previewCard)?"tomorrow":"today"))));
  if(!CALM) return;
  if(page==="tomorrow"){ const t=document.querySelector('#tabs button[data-tab="today"]'); t.setAttribute("aria-current","page"); }
  document.getElementById("h-sub").textContent=`Week ${isoWeek(n)}`;
  renderCalmLine(n); renderCalmTodos(n); renderCalmJournal(); renderHabits(n);
}
TAPS.unshift(["[data-calm]","row"],["#cl-f button, [data-clrm]","line"],["#lt-t","later"],["[data-keepit]","keepit"],["[data-miss]","miss"],["[data-rough]","rough"],["#seg button","seg"],["#more-t","morecharts"],["#fc-t","projects"]);
