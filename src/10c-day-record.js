// =====================================================================
// R3 (12 Dec): the day record. One entry per date, assembled from what he already logged, at the top of the Journal page
// (his answers: Days on that page, the tab called Journal). The Action writes days/YYYY-MM.json (its only writer; morning and
// evening runs rebuild the last three days); this device lays its own log taps over it, so a catch-up tap shows at once, and
// builds today (and a recent day the file does not hold yet) from what it has. Journal entries and reading titles come from
// tankebaenken-data, which only the app reads. His part is one optional line, asked by a question made from the day.
// =====================================================================
let daysFiles = ls.get("overblik.days", {});          // YYYY-MM -> the month's days file as the Action wrote it
let jMonths = ls.get("overblik.jmonths", {});          // YYYY-MM -> journal entries of an earlier month (this month is tb.entries)
const daysFetched = {};                                // YYYY-MM -> when this device last read it (ms)
let daysBack = 0;                                      // earlier months he asked to see ("Earlier: November")
const DAYS_REFRESH = 30*60e3, Q_FROM = 17, Q_ANYWAY = 21, Q_AFTER_TAP = 3;   // the question: from 17:00, 3 min after his last row tap, from 21:00 regardless
const FIRST_DAYS = 28;
let dayQ = null;                                       // the question on screen, saved with his answer                                 // "a first": a row done today that was not done in the four weeks before
const monthAdd = (m, n) => { const [y,mm]=m.split("-").map(Number), d=new Date(y, mm-1+n, 1); return monthOf(d); };
const shortDate = date => new Date(date+"T12:00").toLocaleDateString("en-GB",{ weekday:"short", day:"numeric", month:"short" });

async function loadDayMonth(month, force){
  if(!configured()) return false;
  const cur=month>=monthAdd(monthOf(now()),-1), every=cur?DAYS_REFRESH:12*3600e3;   // a year ago and earlier months change rarely
  if(!force && daysFetched[month] && Date.now()-daysFetched[month] < every) return false;
  daysFetched[month]=Date.now(); let changed=false;
  try{ const r=await ghGet(`days/${month}.json`);
    const f=r.missing?null:JSON.parse(r.text); if(JSON.stringify(f)!==JSON.stringify(daysFiles[month]||null)){ if(f) daysFiles[month]=f; else delete daysFiles[month]; changed=true; } }catch(e){}
  if(month!==monthOf(now())){ try{ const r=await ghGet(`journal/${month}.md`, tbRepo());
    const e=r.missing?[]:parseJournalTb(r.text); if(JSON.stringify(e)!==JSON.stringify(jMonths[month]||null)){ jMonths[month]=e; changed=true; } }catch(e){} }
  if(changed){ const keep=Object.keys(daysFiles).sort().slice(-14); Object.keys(daysFiles).forEach(k=>{ if(!keep.includes(k)) delete daysFiles[k]; });
    ls.set("overblik.days", daysFiles); ls.set("overblik.jmonths", jMonths); }
  return changed;
}
// The months the page needs: this one, the one before (the first days of a month and "a month ago"), the one a year ago,
// and any earlier month he opened. Read after each sync, at most every half hour per month.
async function loadDays(){
  const m=monthOf(now()), want=[m, monthAdd(m,-1), monthAdd(m,-12)];
  for(let i=2;i<=daysBack+1;i++) want.push(monthAdd(m,-i));
  let changed=false; for(const x of want){ if(await loadDayMonth(x)) changed=true; }
  if(changed) render();
}

// ---- one entry: the file's, or built here for today and a recent day the file does not hold yet; this device's log on top
function deviceRows(date, card){
  const log=logBook.days[date]||{}, seen=new Set(), rows=[];
  ((card&&card.date===date&&card.events)||[]).forEach(e=>{ const k=logKey(e); seen.add(k); rows.push({ start:e.start, end:e.end, name:e.name, kind:e.kind, planned:true, ...(e.session?{session:e.session}:{}) }); });
  Object.entries(log).forEach(([k,v])=>{ if(seen.has(k)||k.startsWith("_")||!v||v.cleared||v.status==null) return;
    rows.push({ start:v.start||k.split("|")[0], end:v.end, name:v.name||k.split("|").slice(1).join("|"), kind:v.kind }); });
  return rows;
}
function overlayLog(date, rows){
  const log=logBook.days[date]||{}, seen=new Set();
  const out=rows.map(r=>{ const k=r.start+"|"+r.name; seen.add(k); const v=log[k]; if(!v) return r;
    if(v.cleared||v.status==null) return { ...r, status:null };
    return { ...r, status:v.status, ...(v.why?{why:v.why}:{}), ...(v.note?{note:v.note}:{}), ...(v.items?{items:v.items}:{}), ...(v.from?{from:v.from}:{}), ...(v.added?{added:true, group:v.group}:{}) }; });
  Object.entries(log).forEach(([k,v])=>{ if(seen.has(k)||k.startsWith("_")||!v||v.cleared||v.status==null) return;
    out.push({ start:v.start||k.split("|")[0], end:v.end, name:v.name||k.split("|").slice(1).join("|"), kind:v.kind, status:v.status, ...(v.why?{why:v.why}:{}), ...(v.note?{note:v.note}:{}), ...(v.added?{added:true, group:v.group}:{}) }); });
  return out.sort((a,b)=>String(a.start).localeCompare(String(b.start))||String(a.name).localeCompare(String(b.name)));
}
const localDay = iso => iso ? ymd(new Date(iso)) : null;
function dayEntry(date){
  const file=((daysFiles[date.slice(0,7)]||{}).days||{})[date];
  const today=ymd(now()), recent=date>=addDays(today,-3);
  if(!file && !recent) return null;
  const e=file ? JSON.parse(JSON.stringify(file)) : { date, rows:deviceRows(date, dayFor(date, true)) };
  e.rows=overlayLog(date, e.rows||[]);
  if(!file || date===today){   // to-dos and sessions as this device has them
    const all=allItems(), done=all.filter(i=>i.block!=="note"&&!i.dropped&&!i.moved&&(localDay(i.done)===date||(i.repeat&&localDay(i.last)===date)));
    const cap=all.filter(i=>i.created===date&&!i.from_idea);
    if(done.length||cap.length) e.todos={ done:done.map(i=>({ id:i.id, text:i.text, block:i.block })), captured:cap.map(i=>({ id:i.id, text:i.text, kind:BLOCKS.includes(i.block)?"todo":i.block, ...(i.filed?{filed:i.filed.kind}:{}) })) };
    const ss=(sessions.items||[]).filter(s=>!s.deleted&&s.end&&localDay(s.start)===date).map(s=>({ theme:s.theme, start:clock(s.start), minutes:Math.max(0,Math.round((new Date(s.end)-new Date(s.start))/60000)), ticks:(s.ticks||[]).length }));
    if(ss.length) e.sessions=ss;
  }
  return e;
}
// Journal entries and reading of a date, from tankebaenken-data (this month's file is loaded by the Tankebænken sync)
function journalOn(date){
  const m=date.slice(0,7), list=m===monthOf(now()) ? (tb.entries||[]).concat((tb.journal||[]).filter(e=>!e.id).map(e=>({ date:ymd(new Date(e.createdAt)), time:clock(e.createdAt), text:e.text, waiting:true }))) : (jMonths[m]||[]);
  return list.filter(e=>e.date===date).sort((a,b)=>String(a.time).localeCompare(String(b.time)));
}
function readingOn(date){
  const books=tbList("books"); return tbReadings().filter(r=>r.date===date).map(r=>{ const b=books.find(x=>x.id===r.bookId)||{}; return { title:b.kind==="news"?"the paper":(b.title||"a book"), minutes:+r.minutes||0, note:r.note||"" }; });
}
const WHY_WORD = { forgot:"forgot", tired:"tired", ill:"sick", plans:"other plans" };
function daySummary(e){
  const rows=(e.rows||[]).filter(r=>!r.added), done=rows.filter(r=>r.status==="done").length, sk=rows.filter(r=>r.status==="skipped").length;
  const parts=[];
  if(rows.length) parts.push(`${done} of ${rows.length} done`+(sk?`, ${sk} skipped`:""));
  const tr=e.training||{}; if(tr.workout) parts.push(tr.workout.session);
  (tr.sport||[]).forEach(s=>parts.push(`${s.kind} ${minLabel(s.minutes)}`));
  const td=((e.todos||{}).done||[]).length; if(td) parts.push(`${td} to-do${td===1?"":"s"}`);
  const sm=(e.sessions||[]).reduce((a,s)=>a+s.minutes,0); if(sm) parts.push(`themes ${minLabel(sm)}`);
  const rd=readingOn(e.date).reduce((a,r)=>a+r.minutes,0); if(rd) parts.push(`read ${minLabel(rd)}`);
  if(e.heavy) parts.push("heavy day");
  return parts.join(" · ");
}
function dayHTML(e, isToday){
  const j=journalOn(e.date), rd=readingOn(e.date), td=e.todos||{}, rows=e.rows||[];
  const rowLine=r=>`<li><span class="mono">${esc(r.start||"")}</span> ${esc(r.name)}${r.session?` <small>${esc(r.session)}</small>`:""} <span class="st ${esc(r.status||"none")}">${r.status?esc(r.status)+(r.why?", "+esc(WHY_WORD[r.why]||r.why):""):r.planned?"not logged":""}</span>${r.note?`<small> · ${esc(r.note)}</small>`:""}${r.added?`<small> · added, ${esc(r.group||"")}</small>`:""}</li>`;
  const more=[];
  if(rows.length) more.push(`<ul class="d-rows">${rows.map(rowLine).join("")}</ul>`);
  if((td.done||[]).length) more.push(`<div class="d-h">Done</div><ul class="d-list">${td.done.map(i=>`<li>${esc(String(i.text).replace(/\s*\(\d+\s*m\)/i,""))}</li>`).join("")}</ul>`);
  const cap=(td.captured||[]); if(cap.length) more.push(`<div class="d-h">Captured</div><ul class="d-list">${cap.map(i=>`<li>${esc(i.text)} <small>${esc(i.filed?"note, filed as "+i.filed:i.kind==="app"?"app idea":i.kind)}</small></li>`).join("")}</ul>`);
  (e.sessions||[]).forEach(s=>more.push(`<div class="d-l">${esc(THEMES[s.theme]?THEMES[s.theme].name:s.theme)} session ${esc(s.start)}, ${esc(minLabel(s.minutes))}${s.ticks?`, ${s.ticks} ticked`:""}</div>`));
  (e.events||[]).forEach(v=>more.push(`<div class="d-l">Captured event: ${esc(v.title)}, ${esc(shortDate(v.date))} ${esc(v.start)}</div>`));
  const head=`<div class="dh"><b>${isToday?"Today":esc(shortDate(e.date))}</b><span class="ds">${esc(daySummary(e))}</span></div>`;
  const journal=j.map(x=>`<p class="dj">${x.time?`<small>${esc(x.time)}</small> `:""}${esc(x.text)}${x.waiting?' <small>· waiting to sync</small>':""}</p>`).join("");
  const reading=rd.length?`<div class="d-l">Read ${rd.map(r=>`${esc(minLabel(r.minutes))} of ${esc(r.title)}${r.note?`: <i>${esc(r.note)}</i>`:""}`).join(", ")}</div>`:"";
  return head + journal + reading + (more.length?`<details class="d-more"><summary>Rows and to-dos</summary>${more.join("")}</details>`:"") + (isToday?agoHTML(e.date):"");
}
// "A month ago" and "A year ago" at the foot of today's entry, once the record reaches back that far
function agoHTML(date){
  const d=new Date(date+"T12:00"), out=[];
  [["A month ago", new Date(d.getFullYear(), d.getMonth()-1, d.getDate(), 12)], ["A year ago", new Date(d.getFullYear()-1, d.getMonth(), d.getDate(), 12)]].forEach(([label, t])=>{
    const x=ymd(t), e=((daysFiles[x.slice(0,7)]||{}).days||{})[x]; if(!e) return;
    const j=journalOn(x)[0], s=daySummary(e);
    out.push(`<div class="d-ago"><b>${label}</b>, ${esc(shortDate(x))}: ${esc(s||"nothing logged")}${j?`. <i>${esc(j.text.length>140?j.text.slice(0,140)+"…":j.text)}</i>`:""}</div>`); });
  return out.join("");
}
function renderDays(n){
  const ul=document.getElementById("days"); if(!ul) return;
  const today=ymd(n), first=monthAdd(monthOf(n), -daysBack)+"-01", dates=[];
  for(let d=today; d>=first; d=addDays(d,-1)) dates.push(d);
  const items=dates.map(d=>({ d, e:dayEntry(d) })).filter(x=>x.d===today||(x.e&&((x.e.rows||[]).length||x.e.todos||x.e.sessions||x.e.training))||journalOn(x.d).length||readingOn(x.d).length)
    .map(x=>({ ...x, e:x.e||{ date:x.d, rows:[] } }));
  ul.innerHTML=items.map(x=>`<li class="day${x.d===today?" today":""}" data-date="${x.d}">${dayHTML(x.e, x.d===today)}</li>`).join("");
  document.getElementById("days-count").textContent=`${items.length} day${items.length===1?"":"s"}`;
  const older=monthAdd(monthOf(n), -daysBack-1), name=new Date(older+"-15T12:00").toLocaleDateString("en-GB",{ month:"long" });
  const recordStart=Object.values(daysFiles).flatMap(f=>Object.keys((f&&f.days)||{})).sort()[0];
  document.getElementById("days-more").innerHTML = recordStart && older+"-31" >= recordStart.slice(0,7)+"-01" ? `<button type="button" class="link" id="days-earlier">Earlier: ${esc(name)}</button>` : "";
  const gen=(daysFiles[monthOf(n)]||{}).generated;
  document.getElementById("days-src").textContent = gen ? `Assembled from what you logged; the planner's runs rebuild the last three days (last ${clock(gen)}${localDay(gen)!==today?" "+esc(shortDate(localDay(gen))):""}). Today is built on this device.` : "Today is built on this device; earlier days appear after the planner's next run.";
}
document.querySelector(".wrap").addEventListener("click",ev=>{
  if(!ev.target.closest("#days-earlier")) return; daysBack++; render(); loadDays();
});

// ---- the question: one line under Today, made by rules from the day; the answer goes to the journal as "End of day"
function lastRowTap(date){
  return Object.values(logBook.days[date]||{}).filter(v=>v&&v.at&&!v.from&&v.status).map(v=>v.at).sort().pop()||null;
}
function dayQuestion(day, date){
  const log=logBook.days[date]||{}, n=now(), nowMin=n.getHours()*60+n.getMinutes();
  const rows=(day.events||[]).filter(e=>toMin(e.start)<=nowMin).map(e=>({ e, r:log[logKey(e)]||{} }));
  const routine=new Set(((template&&template.events)||[]).map(t=>String(t.name).split(/\s+/)[0].toLowerCase()).concat(["work","meditation","læsning"]));
  // a first: done today, and not done in the four weeks before, while the log reaches back that far
  const logged=Object.keys(logBook.days).sort(), since=addDays(date,-FIRST_DAYS);
  if(logged[0] && logged[0]<=addDays(date,-14)){
    const doneBefore=new Set(); logged.filter(d=>d>=since&&d<date).forEach(d=>Object.values(logBook.days[d]||{}).forEach(v=>{ if(v&&v.status==="done") doneBefore.add(String(v.name).toLowerCase()); }));
    const f=Object.values(log).find(v=>v&&v.status==="done"&&v.name&&!routine.has(String(v.name).split(/\s+/)[0].toLowerCase())&&!doneBefore.has(String(v.name).toLowerCase()));
    if(f) return { kind:"first", text:`The first ${f.name} in four weeks. What was it like?` };
  }
  const sk=rows.find(x=>x.r.status==="skipped"&&x.r.why);
  if(sk) return { kind:"skipped", text:`${sk.e.name} skipped, ${WHY_WORD[sk.r.why]||sk.r.why}. The right call, or what got in the way?` };
  const mv=(accepts.items||[]).find(a=>a.plan_id==="today"&&a.date===date&&a.to&&!a.drop);
  if(mv) return { kind:"moved", text:`You moved ${mv.title} to ${mv.to.start}. Did the new time work?` };
  if(day.load&&day.load.heavy) return { kind:"heavy", text:`A heavy day${day.load.why?": "+day.load.why:""}. How did you hold up?` };
  if(rows.length>=3 && rows.every(x=>x.r.status==="done")) return { kind:"alldone", text:"Everything on the day done. What made it work?" };
  return { kind:"plain", text:"What stood out today?" };
}
function questionDue(day, date, n){
  const h=n.getHours(); if(h<Q_FROM) return false; if(h>=Q_ANYWAY) return true;
  const nowMin=h*60+n.getMinutes(), log=logBook.days[date]||{};
  const started=(day.events||[]).filter(e=>toMin(e.start)<=nowMin);
  if(started.length && started.every(e=>{ const r=log[logKey(e)]; return r&&r.status; })) return true;
  const t=lastRowTap(date); return !!t && ymd(new Date(t))===date && new Date(t).getHours()>=Q_FROM && (n-new Date(t))>=Q_AFTER_TAP*60e3;
}
function renderUnrec(day, n){   // the name stays: the 19:00 line of 1 Dec lived here; the question replaces it (R3)
  const el=document.getElementById("t-unrec"), date=ymd(n);
  const lines=(tb.entries||[]).filter(e=>e.date===date).map(e=>({text:e.text})).concat((tb.journal||[]).filter(e=>!e.id&&ymd(new Date(e.createdAt))===date).map(e=>({text:e.text,waiting:true})));
  el.hidden=!questionDue(day, date, n); if(el.hidden){ dayQ=null; return; }
  const q=dayQ=dayQuestion(day, date);
  el.innerHTML=`<div class="pk-h q" data-q="${esc(q.kind)}">${esc(q.text)}</div>`
    + (lines.length?`<ul class="eod-list">${lines.map(l=>`<li>${esc(l.text.length>140?l.text.slice(0,140)+"…":l.text)}${l.waiting?' <span class="w">waiting to sync</span>':""}</li>`).join("")}</ul>`:"")
    + `<form class="eod-f" id="eod-f"><input class="eod" id="eod" type="text" enterkeyhint="done" placeholder="${lines.length?"Another line":"One line, if you like"}" aria-label="${esc(q.text)}" autocomplete="off"><button class="pick" type="submit">Save to journal</button></form>`;
}
