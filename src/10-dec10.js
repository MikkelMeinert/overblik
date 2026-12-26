// =====================================================================
// 4b. Built 10 Dec from the usage review (his picks 1 to 5) and his meditation answer
// =====================================================================
// The card for a day: today's as before; yesterday's from yesterday.json (the Action's morning run, from the calendar), else
// the copy this device kept of yesterday's card, else nothing (strict) or the template.
function dayFor(date, strict){
  const today=ymd(now());
  if(date===today) return todayCard||templateDay(now());
  if(yesterdayCard&&yesterdayCard.date===date) return yesterdayCard;
  const kept=ls.get("overblik.dayCards",{}); if(kept[date]) return kept[date];
  return strict ? null : templateDay(new Date(date+"T12:00"));
}
// "Træning Lower · strength" with the session "Lower · strength · Nordics, 4 reps opens": the name once (10 Dec)
function sessionRest(e){ const nm=String(e.name||"").replace(/^\S+\s+/,""), s=String(e.session||"");
  return nm&&s.startsWith(nm) ? s.slice(nm.length).replace(/^\s*·\s*/,"") : s; }
// The planner's notes under a day (heavy day, late evening, away, adjusted) fold into one line, "Why the day looks like this";
// conflicts, the option line and FYI (his reminders) stay in view (10 Dec).
let notesOpen=ls.get("overblik.notesOpen",false), pkDailyOpen=ls.get("overblik.pkDailyOpen",false);
function foldNotes(pre){
  const ul=document.getElementById(pre+"-notes"), why=document.getElementById(pre+"-why");
  const n=[...ul.querySelectorAll("li")].filter(li=>!li.classList.contains("conf")&&!li.classList.contains("optl")).length;
  ul.classList.toggle("folded", !notesOpen);
  why.innerHTML = n ? `<button type="button" class="link" data-whyday="1">${notesOpen?"Hide the notes":`Why the day looks like this (${n})`}</button>` : "";
}
document.querySelector(".wrap").addEventListener("click",ev=>{
  if(ev.target.closest("[data-whyday]")){ notesOpen=!notesOpen; ls.set("overblik.notesOpen",notesOpen); render(); return; }
  if(ev.target.closest("[data-pkdaily]")){ pkDailyOpen=!pkDailyOpen; ls.set("overblik.pkDailyOpen",pkDailyOpen); render(); return; }
});

// ---- 1. Yesterday's catch-up (until noon): the rows of yesterday he did not log, one tap each. He logs in one or two sittings,
// mostly before 21:00, so the evening rows were never logged (Læsning on 1 of 10 evenings). The evening reading is one tap:
// the book he read last, for the minutes he logged last; no reminder to read, only a record of what he did.
let cuTouched={}, cuLeft=ls.get("overblik.cuLeft",null);
function lastBook(){ const newsId=(tbList("books").find(b=>b.kind==="news")||{}).id;
  const r=tbReadings().filter(x=>+x.minutes>0&&tbId(x.bookId)!==newsId).sort((a,b)=>String(readAt(b)).localeCompare(String(readAt(a))))[0];
  const b=r&&tbList("books").find(x=>x.id===tbId(r.bookId)); return b?{ book:b, minutes:tbDefaultMinutes(b.id) }:null; }
function renderYday(n){
  const el=document.getElementById("t-yday"), y=addDays(ymd(n),-1), c=dayFor(y,true);
  if(n.getHours()>=12 || !c || cuLeft===y){ el.hidden=true; el.innerHTML=""; return; }
  const log=logBook.days[y]||{}, rows=(withTraining(c,y).events||[]).filter(e=>!CALM||(isHabit(e)&&!isWorkout(e))).filter(e=>!(log[logKey(e)]||{}).status||cuTouched[y+"/"+logKey(e)]);
  if(!rows.length){ el.hidden=true; el.innerHTML=""; return; }
  const open=rows.filter(e=>!(log[logKey(e)]||{}).status).length, lb=lastBook();
  el.hidden=false;
  el.innerHTML=`<div class="yd-h"><span><b>Yesterday</b> · ${open?`${open} not logged`:"all logged"}</span><button type="button" class="link" id="cu-leave">${open?"Leave them":"Close"}</button></div><ul>`
    + rows.map(e=>{ const k=esc(y+"/"+logKey(e)), r=log[logKey(e)]||{}, b=(st,l,c)=>`<button type="button" data-log="${k}" data-st="${st}" aria-pressed="${r.status===st}" style="--c:var(--${c})">${l}</button>`;
      let acts;
      if(isTrainingRow(e)) acts=`<div class="lg">${r.status==="done"?'<span class="st">Done · from the training app</span>':`<span class="st">Log it in the training app, or</span>${b("skipped","Skipped","bad")}${whyHTML(r,k)}`}</div>`;
      else if(/^læsning/i.test(e.name) && !r.status && lb) acts=`<div class="lg"><button type="button" data-curead="${k}">Read ${lb.minutes} min of ${esc(lb.book.title)}</button><button type="button" data-tbgo="read" data-cuother="1">Other</button>${b("skipped","Skipped","bad")}</div>`;
      else acts=`<div class="lg">${(CALM?[["done","Did it","ok"],["skipped","No","warn"]]:[["done","Done","ok"],["partly","Partly","warn"],["skipped","Skipped","bad"]]).filter(([st])=>!r.status||r.status===st).map(x=>b(...x)).join("")}${whyHTML(r,k)}</div>`;
      return `<li><div class="yd-n"><span>${esc(e.start)}</span>${esc(e.name)}</div>${acts}</li>`; }).join("") + `</ul>`;
}
document.querySelector(".wrap").addEventListener("click",ev=>{
  const lg=ev.target.closest("#t-yday button[data-log], #t-yday button[data-why]"); if(lg){ cuTouched[(lg.dataset.log||lg.dataset.why)]=true; return; }   // the shared handlers log it; the row stays to show the choice
  if(ev.target.closest("#cu-leave")){ cuLeft=addDays(ymd(now()),-1); ls.set("overblik.cuLeft",cuLeft); render(); return; }
  const rd=ev.target.closest("button[data-curead]"); if(rd){ const { date, e }=rowOf(rd.dataset.curead), lb=lastBook(); if(!e||!lb) return;
    const r=tbLogReading(lb.book.id, lb.minutes, new Date(date+"T"+e.start+":00").toISOString());
    setLog(date, e, { status:"done", from:"reading", note:`${lb.minutes} min read` }); cuTouched[rd.dataset.curead]=true;
    render(); sync("log"); tbSync(); return; }
  if(ev.target.closest("[data-cuother]")){ setTimeout(()=>{ const w=document.getElementById("tb-r-when"); if(w){ w.value="yesterday"; w.dispatchEvent(new Event("change",{bubbles:true})); } },0); }
});

// ---- 4. The Sunday sweep: the five oldest to-dos, one tap each (This week, Later, Drop, Keep). At most five open for a week;
// they show on Today and go before importance in the blocks, the app and the planner alike. On Sunday the week is the
// coming one. Nothing was ever dropped or put off before (30 Nov to 10 Dec), with 12 to-dos open for two weeks or more.
const SWEEP_N=5, WEEK_MAX=5;
let sweepOpen=false;
const sweepWeek = () => { const n=now(); return isoWeekKey(n.getDay()===0 ? new Date(n.getTime()+864e5) : n); };
function sweepCandidates(){ const wk=sweepWeek(), since=addDays(ymd(now()),-14);
  return items.filter(i=>BLOCKS.includes(i.block)&&!i.done&&isDue(i)&&!i.repeat&&i.week!==wk&&!(i.swept&&i.swept>since)).sort((x,y)=>x.created.localeCompare(y.created)||x.id.localeCompare(y.id)); }
const weekItems = wk => items.filter(i=>i.week===wk&&BLOCKS.includes(i.block)&&!i.dropped);
function sweepDue(n){ const d=n.getDay(), h=n.getHours(); return (d===0&&h>=12)||(d===1&&h<12); }
let sweepShown=[];   // the five shown in this sweep, so a choice stays on screen
function renderSweep(n){
  // R5: from Sunday noon to Monday noon the sweep is step 2 of Plan the week (#pw-sw) and this section stays hidden
  const flow=document.getElementById("pw-sw"), sec=document.getElementById("sw-sec"), el=flow||document.getElementById("sw"), wk=sweepWeek(), done=ls.get("overblik.swept",null)===wk;
  if(pwDue(n)) sec.hidden=true;
  if(!flow && (pwDue(n) || !(sweepOpen || (sweepDue(n)&&!done)))){ sec.hidden=true; if(!pwDue(n)) sweepShown=[]; return; }
  if(!sweepShown.length) sweepShown=sweepCandidates().slice(0,SWEEP_N).map(i=>i.id);
  const list=sweepShown.map(id=>items.find(i=>i.id===id)).filter(Boolean), picked=weekItems(wk).filter(i=>!i.done).length;
  if(!flow) sec.hidden=false; document.getElementById("sw-count").textContent=`${picked} of ${WEEK_MAX} for ${wk===isoWeekKey(n)?"this week":"next week"}`;
  const state=i=>i.dropped?"drop":i.later&&i.due>ymd(n)?"later":i.week===wk?"week":i.swept===ymd(n)?"keep":"";
  el.innerHTML = list.length ? `<ul>${list.map(i=>{ const st=state(i), full=picked>=WEEK_MAX&&st!=="week";
      const b=(v,l)=>`<button class="pick" type="button" data-sweep="${esc(i.id)}" data-v="${v}" aria-pressed="${st===v}"${v==="week"&&full?" disabled":""}>${l}</button>`;
      return `<li><div class="sw-t">${esc(i.text.replace(/\s*\(\d+\s*m\)/i,""))}<small>${esc(String(daysSince(i.created.slice(0,10))))} days · ${esc(i.block)}</small></div><div class="acts">${b("week",wk===isoWeekKey(n)?"This week":"Next week")}${b("later","In 4 weeks")}${b("drop","Drop")}${b("keep","Keep")}</div></li>`; }).join("")}</ul>`
      + `<div class="meta">The oldest open to-dos. What you pick shows on Today and goes first in the blocks.${flow?"":` <button type="button" class="link" id="sw-done">Done</button>`}</div>`
    : `<div class="done">Nothing old to sweep.${flow?"":` <button type="button" class="link" id="sw-done">Close</button>`}</div>`;
}
document.querySelector(".wrap").addEventListener("click",ev=>{
  if(ev.target.closest("#i-sweep")){ sweepOpen=true; sweepShown=[]; showPage("week"); if(pwDue(now())){ pwOpenStep="sweep"; render(); } if(pwDue(now())) setTimeout(()=>{ const s=document.getElementById("pw-sw"); if(s) s.scrollIntoView({block:"center"}); },0); return; }
  if(ev.target.closest("#sw-done")){ sweepOpen=false; ls.set("overblik.swept",sweepWeek()); sweepShown=[]; render(); return; }
  const b=ev.target.closest("button[data-sweep]"); if(!b) return; const it=items.find(i=>i.id===b.dataset.sweep); if(!it) return;
  const v=b.dataset.v, ts=new Date().toISOString(), today=ymd(now()), wk=sweepWeek();
  // a second tap on the same choice takes it back
  const undo=()=>{ if(it.week===wk) delete it.week; if(it.later&&it.sweptLater){ delete it.later; delete it.due; delete it.sweptLater; } if(it.dropped&&it.sweptDrop){ it.done=null; delete it.dropped; delete it.sweptDrop; } };
  const was=it.dropped?"drop":it.later&&it.sweptLater?"later":it.week===wk?"week":it.swept===today?"keep":"";
  undo();
  if(was!==v){
    if(v==="week"){ if(weekItems(wk).filter(i=>!i.done).length>=WEEK_MAX) return; it.week=wk; }
    else if(v==="later"){ it.due=addDays(today,28); it.later=true; it.sweptLater=true; }
    else if(v==="drop"){ it.done=ts; it.dropped=true; it.sweptDrop=true; }
    it.swept=today;
  } else delete it.swept;
  it.updated=ts; meta.dirty=true; saveLocal(); render(); sync("sweep");
});
// This week on Today: what he picked in the sweep, with tick boxes
function renderThisWeek(n){
  const el=document.getElementById("t-week"), wk=isoWeekKey(n), list=weekItems(wk).sort((x,y)=>(!!x.done-!!y.done)||x.created.localeCompare(y.created));
  if(!list.length){ el.hidden=true; el.innerHTML=""; return; }
  const done=list.filter(i=>i.done).length; el.hidden=false;
  el.innerHTML=`<div class="tw-h"><span><b>This week</b> · ${done} of ${list.length} done</span></div><ul class="items">${list.map(it=>`<li class="item${it.done?" done":""}"><button class="box" aria-label="Mark done" data-id="${esc(it.id)}"><svg viewBox="0 0 12 12" fill="none" stroke-width="2"><path d="M2 6.5l2.5 2.5L10 3.5"/></svg></button><span class="txt">${esc(it.text.replace(/\s*\(\d+\s*m\)/i,""))}</span><span class="min">${itemMin(it)} m</span></li>`).join("")}</ul>`;
}

// ---- 3. Week ahead (week_ahead.json, the Action's morning run and each evening run): seven days, one compact entry each.
// Rows that come every day (meditation, reading) are left out; what is due that day and his options are added.
function routineNames(){ const per={}; ((template&&template.events)||[]).forEach(r=>{ per[r.name]=(per[r.name]||new Set()); (r.days||[]).forEach(d=>per[r.name].add(d)); });
  return new Set(Object.entries(per).filter(([,d])=>d.size>=6).map(([nm])=>nm)); }
function renderAhead(n){
  const el=document.getElementById("wa"), a=aheadCard, today=ymd(n), src=document.getElementById("wa-src");
  const days=((a&&a.days)||[]).filter(d=>d.date>=today);
  if(!days.length){ el.innerHTML=`<li>No week ahead yet. The planner writes it every morning and evening.</li>`; src.textContent=""; document.getElementById("wa-count").textContent=""; return; }
  const routine=routineNames(), isRoutine=e=>routine.has(e.name)||[...routine].some(r=>e.name.startsWith(r+",")||e.name.startsWith(r+":"));
  const label=d=>d===today?"Today":d===addDays(today,1)?"Tomorrow":evLabel({date:d});
  el.innerHTML=days.map(d=>{
    const rows=(d.events||[]).filter(e=>!isRoutine(e));
    const known=new Set(rows.map(e=>e.name)), pend=(events.items||[]).filter(e=>!e.theme&&!e.cancelled&&e.date===d.date&&!known.has(e.title)).map(e=>({ start:e.start, end:e.end, name:e.title, kind:"quiet" }));
    const all=rows.filter(e=>!e.theme).concat(pend).sort((x,y)=>x.start.localeCompare(y.start));
    const due=items.filter(i=>!i.done&&BLOCKS.includes(i.block)&&byOf(i)===d.date), free=(d.windows||[])[0];
    const line=(lab,txt)=>txt?`<div class="wa-l"><b>${lab}</b> ${txt}</div>`:"";
    return `<li class="${d.heavy?"heavy":""}"><div class="wa-h"><b>${esc(label(d.date))}</b>${d.heavy?'<span class="mono">heavy day</span>':""}</div>`
      + `<div class="wa-ev">${all.length?all.map(e=>`<span class="mono t">${esc(e.start)}</span> ${esc(e.name)}${e.kind==="work"&&e.end?` <span class="mono">to ${esc(e.end)}</span>`:""}`).join(" · "):"Nothing in the calendar"}</div>`
      + line(CALM?"":"Free at home", CALM?"":(d.windows||[]).map(w=>`${esc(w.start)} to ${esc(w.end)}`).join(", "))
      + bookedHTML(d.date) + ((d.windows||[]).filter(w=>HHMM.test(w.start||"")&&HHMM.test(w.end||"")).map(w=>bookHTML(d.date,w)).join("").replace(/^(.+)$/s,'<div class="bk-acts">$1</div>'))   // R5
      + line("Option", (d.options||[]).map(o=>`${esc(o.name)} ${esc(o.start)}`).join(", "))
      + line("Due", due.map(i=>esc(i.text.replace(/\s*\(\d+\s*m\)/i,""))).join("; "))
      + line("Conflict", (d.conflicts||[]).length?shortConflicts(d.conflicts).map(esc).join("; "):"")
      + `</li>`; }).join("");
  document.getElementById("wa-count").textContent=`${days.length} days`;
  const gen=a.generated&&a.generated.slice(0,10)!==today?` ${evLabel({date:a.generated.slice(0,10)})}`:"";
  src.textContent=`From your calendars at ${clock(a.generated)}${gen}. Meditation and reading are left out: they come every day.`;
}

// ---- 2. The chips show while the box is in use (focused, text in it, a chip picked, an event or prep under way): on every
// page the box with six chips took a quarter of the first screen.
let capHold=0;
function syncCap(){ const inp=document.getElementById("cap"), c=document.querySelector(".capture");
  c.classList.toggle("active", document.activeElement===inp || !!inp.value.trim() || chipByHand || capMenu || block==="event" || capBell || !!prepFor || !!stepFor || Date.now()<capHold); }
document.getElementById("cap").addEventListener("focus",syncCap);
document.getElementById("cap").addEventListener("blur",()=>setTimeout(syncCap,Math.max(350,capHold-Date.now()+50)));
document.querySelector(".capture").addEventListener("pointerdown",ev=>{ if(ev.target.closest(".chips, .evform, .evrow")) capHold=Date.now()+1500; });

// ---- 5. Usage counters (10 Dec): only writes left a trace, so opening the app, the pages he looks at and the push taps were
// invisible. Counts per day on this device (opens, pages, push taps, taps per feature), written once a day to usage.json.
// Counts only: no text, no titles.
let usage=ls.get("overblik.usage",{ days:{}, sent:null });
function countUse(kind, name){ const d=ymd(now()), u=usage.days[d]=usage.days[d]||{ opens:0, pages:{}, push:0, taps:{} };
  if(kind==="open") u.opens++; else if(kind==="push") u.push++; else if(kind==="page") u.pages[name]=(u.pages[name]||0)+1; else u.taps[name]=(u.taps[name]||0)+1;
  ls.set("overblik.usage",usage); }
const TAPS=[["#t-yday [data-log], #t-yday [data-curead]","catchup"],["[data-log]","log"],["[data-why]","why"],["[data-mv], [data-mvto]","move"],["[data-mvdrop]","drop"],["[data-sstart]","session"],
  ["#cap-bell","bell"],["[data-gr], [data-grrm], #gr-go, [data-grfold], #gr-toggle, [data-grrec]","groceries"],["[data-rmset], [data-rmto]","remind"],["[data-opt]","option"],["[data-acc], #acc-all","accept"],["[data-tri]","triage"],["[data-prep]","prep"],["#what-open","what"],["#off-skip","offskip"],["[data-tbgo]","tankebaenken"],
  ["[data-id]","tick"],["[data-pack]","pack"],["[data-sweep]","sweep"],["[data-ooo]","ooo"],["[data-evcancel]","evcancel"],["[data-tbtoapp]","toapp"],["#tb-r-log","reading"],
  ["[data-whyday]","notes"],["[data-book]","book"],["[data-unbook]","unbook"],["[data-pw], [data-pwno], [data-pwopen]","planweek"],["[data-pkdaily]","packdaily"],["[data-edit]","edit"],["[data-early]","early"],[".capture .chip","chip"],["#cap-kind","kind"],["[data-note]","note"],["[data-unfile]","unfile"],["#tabs [data-tab]",null]];
document.addEventListener("click",ev=>{ for(const [sel,name] of TAPS){ if(ev.target.closest(sel)){ if(name) countUse("tap",name); return; } } },true);
document.addEventListener("submit",ev=>{ if(ev.target.closest("#cap-form")) countUse("tap","capture"); else if(ev.target.closest("#eod-f")) countUse("tap","eod"); },true);
async function syncUsage(){
  // usage.json: each device writes its own entry, once a day, with the days before today (counts only)
  const today=ymd(now()); if(usage.sent===today) return;
  const mine=Object.fromEntries(Object.entries(usage.days).filter(([d])=>d<today)); if(!Object.keys(mine).length){ usage.sent=today; ls.set("overblik.usage",usage); return; }
  const id=deviceId(), cut=addDays(today,-120);
  await rewriteFile("usage.json", j=>{ const u=(j&&typeof j==="object")?j:{ devices:{} }; u.devices=u.devices||{};
    const dev=u.devices[id]||{ name:deviceName(), days:{} };
    dev.name=deviceName(); dev.days={ ...(dev.days||{}), ...mine }; Object.keys(dev.days).forEach(d=>{ if(d<cut) delete dev.days[d]; }); u.devices[id]=dev; u.updated=new Date().toISOString();
    return u; }, "overblik: usage");
  usage.sent=today; Object.keys(usage.days).forEach(d=>{ if(d<addDays(today,-14)) delete usage.days[d]; }); ls.set("overblik.usage",usage);
}

