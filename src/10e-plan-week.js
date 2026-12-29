// =====================================================================
// R5 (12 Dec 2026): Plan the week, with bookable theme sessions.
// One flow on the Week page from Sunday 12:00 to Monday 12:00 (the Sunday review push opens the Week page): five steps on
// one scroll, each done or skipped with one tap, resumable on any device until Monday noon (week_plan.json):
//   1. the week ahead: heavy days, evenings out, conflicts, and the good windows with Book Upkeep or Book Fremtid
//   2. the sweep of the five oldest (the sweep of 10 Dec, rendered inside the flow)
//   3. This week, at most five
//   4. options such as fredagsbeach: going or not
//   5. prep for the events coming up
// A booking is an events.json item with `theme` (his answers of 12 Dec: Arbejde, offer only; a to-do with a date no block reaches is the exception, bookDue in 10k-calm.js): the
// calendar writer makes it within half an hour as Overblik's own event with an alert at its start
// (overblik-theme-<date>-<theme>-<id>@overblik), the evening plan writes the theme's top three into its notes. Unbook cancels
// the item and asks the writer to delete the event (accepts.json, drop), only that UID, only where it sits.
// On Today a booked session is a row with Start when its time comes; the session screen of 5 Dec takes over.
// =====================================================================
const PW_STEPS = [["ahead","The week ahead"],["sweep","Sweep the oldest"],["week","This week"],["options","Options"],["prep","Prep"]];
const BOOK_MIN = { upkeep:60, fremtid:60 }, BOOK_MIN_LEN = 45;   // a booking's length, and the shortest free part worth offering
const THEME_CAL = "Arbejde";   // his answer 1 of 12 Dec
let weekPlan = ls.get("overblik.weekplan", { weeks:{}, dirty:false });
let pwOpenStep = null;         // a folded step he tapped open again
const themeUid = b => `overblik-theme-${b.date}-${b.theme}-${b.id}@overblik`;
const pwDue = n => sweepDue(n);
const pwState = wk => (weekPlan.weeks||{})[wk] || {};
const pwStep = (wk, s) => { const r=pwState(wk)[s]; return r && !r.cleared ? r.st : null; };
const weekDates = wk => ((aheadCard&&aheadCard.days)||[]).filter(d=>d.date>=ymd(now()) && isoWeekKey(new Date(d.date+"T12:00:00"))===wk);
function setStep(wk, s, st){
  const w=weekPlan.weeks[wk]=weekPlan.weeks[wk]||{}, cur=w[s];
  w[s] = cur && cur.st===st ? { cleared:true, at:new Date().toISOString() } : { st, at:new Date().toISOString() };   // a second tap takes it back
  weekPlan.dirty=true; ls.set("overblik.weekplan",weekPlan);
}
// ---- bookings
const bookings = () => (events.items||[]).filter(e=>e.theme && !e.cancelled);
function rowFor(b){   // the booking as the planner last saw it in the calendar (it may have moved it, or he did)
  const u=themeUid(b), cards=[todayCard, tomorrowCard, previewCard].concat(((aheadCard&&aheadCard.days)||[]));
  for(const c of cards){ const e=c&&c.date===b.date&&(c.events||[]).find(x=>x.uid===u); if(e) return e; }
  return null;
}
const bookedTimes = b => { const r=rowFor(b); return r ? { start:r.start, end:r.end, inCal:true } : { start:b.start, end:b.end, inCal:false }; };
function freeParts(date, w){   // a window less what is booked in it, parts of BOOK_MIN_LEN minutes or more, none in the past
  let parts=[[toMin(w.start), toMin(w.end)]];
  if(date===ymd(now())){ const n=now(), m=Math.ceil((n.getHours()*60+n.getMinutes()+5)/15)*15; parts=parts.map(([a,z])=>[Math.max(a,m),z]); }
  bookings().filter(b=>b.date===date).forEach(b=>{ const t=bookedTimes(b), s=toMin(t.start), e=toMin(t.end);
    parts=parts.flatMap(([a,z])=>e<=a||s>=z?[[a,z]]:[[a,s],[e,z]]); });
  return parts.filter(([a,z])=>z-a>=BOOK_MIN_LEN);
}
function bookHTML(date, w){
  const th=offered(); if(!th.length) return "";
  return freeParts(date, w).map(([a,z])=>th.map(t=>{ const e=Math.min(z, a+BOOK_MIN[t]);
    return `<button class="pick bk" type="button" data-book="${esc(`${date}|${t}|${hhmm(a)}|${hhmm(e)}`)}">Book ${THEMES[t].name} ${hhmm(a)}</button>`; }).join("")).join("");
}
function bookedHTML(date){
  return bookings().filter(b=>b.date===date).sort((x,y)=>x.start.localeCompare(y.start)).map(b=>{ const t=bookedTimes(b);
    return `<div class="bk-row"><span><b>${esc(b.title)}</b> <span class="mono">${esc(t.start)} to ${esc(t.end)}</span> · ${t.inCal?"in your calendar, with an alert":"booked: in your calendar within half an hour"}</span><button type="button" class="link" data-unbook="${esc(b.id)}">Unbook</button></div>`; }).join("");
}
function weekBooked(wk){ const list=bookings().filter(b=>isoWeekKey(new Date(b.date+"T12:00:00"))===wk);
  return Object.keys(THEMES).map(t=>({ t, n:list.filter(b=>b.theme===t).length, h:list.filter(b=>b.theme===t).reduce((a,b)=>{ const x=bookedTimes(b); return a+(toMin(x.end)-toMin(x.start))/60; },0) })); }
// ---- the flow
function pwBody(step, wk, n){
  const today=ymd(n), dl=d=>d===today?"Today":d===addDays(today,1)?"Tomorrow":evLabel({date:d});
  if(step==="ahead"){
    const days=weekDates(wk), routine=routineNames(), isRoutine=e=>routine.has(e.name)||[...routine].some(r=>e.name.startsWith(r+",")||e.name.startsWith(r+":"));
    if(!days.length) return `<div class="meta">No week ahead yet. The planner writes it every morning and evening.</div>`;
    const b=weekBooked(wk).filter(x=>budgets()[x.t]);
    const head=b.length?`<div class="meta">${b.map(x=>`${THEMES[x.t].name} ${budgets()[x.t]} h a week: ${x.n?`${x.n} booked, ${(Math.round(x.h*10)/10).toFixed(1)} h`:"nothing booked"}`).join(" · ")}</div>`:"";
    return head + `<ul class="pw-days">${days.map(d=>{
      const out=(d.events||[]).filter(e=>!isRoutine(e)&&!e.theme&&e.start>="17:00"&&e.kind!=="block"&&e.kind!=="quiet");
      const notes=[d.heavy?`<span class="warn">heavy day</span>${d.why?" · "+esc(d.why):""}`:"", out.length?"out from "+out.map(e=>`${esc(e.start)} (${esc(e.name)})`).join(", "):"",
        (d.conflicts||[]).length?`${d.conflicts.length} conflict${d.conflicts.length===1?"":"s"}: ${shortConflicts(d.conflicts).map(esc).join("; ")}`:""].filter(Boolean);
      const wins=(d.windows||[]).filter(w=>HHMM.test(w.start||"")&&HHMM.test(w.end||""));
      return `<li><div class="wa-h"><b>${esc(dl(d.date))}</b></div>${notes.map(x=>`<div class="wa-l">${x}</div>`).join("")}${bookedHTML(d.date)}`
        + wins.map(w=>{ const bk=bookHTML(d.date,w); return `<div class="wa-l"><b>Free at home</b> ${esc(w.start)} to ${esc(w.end)}</div>${bk?`<div class="bk-acts">${bk}</div>`:""}`; }).join("")
        + (!notes.length&&!wins.length&&!bookings().some(x=>x.date===d.date)?`<div class="wa-l">Nothing to note</div>`:"") + `</li>`; }).join("")}</ul>`
      + `<div class="meta">A booking is an event in ${THEME_CAL} with an alert at its start; its list arrives in its notes the evening before. Booked only when you tap.</div>`;
  }
  if(step==="sweep") return `<div id="pw-sw"></div>`;
  if(step==="week"){
    const list=weekItems(wk), open=list.filter(i=>!i.done), full=open.length>=WEEK_MAX;
    const cands=full?[]:items.filter(i=>BLOCKS.includes(i.block)&&!i.done&&isDue(i)&&i.week!==wk).sort(byImportance).slice(0,WEEK_MAX);
    const b=(i,l,on)=>`<button class="pick" type="button" data-sweep="${esc(i.id)}" data-v="week" aria-pressed="${on}">${l}</button>`;
    return `<div class="meta">${open.length} of ${WEEK_MAX} for ${wk===isoWeekKey(n)?"this week":"next week"}. What you pick shows on Today and goes first in the blocks.</div>`
      + (list.length?`<ul class="pw-list">${list.map(i=>`<li><span>${esc(i.text.replace(/\s*\(\d+\s*m\)/i,""))}${i.done?" · done":""}</span>${i.done?"":b(i,"Take off",true)}</li>`).join("")}</ul>`:"")
      + (cands.length?`<div class="pw-sub">Most important of the rest</div><ul class="pw-list">${cands.map(i=>`<li><span>${esc(i.text.replace(/\s*\(\d+\s*m\)/i,""))}<small>${esc(i.block)}</small></span>${b(i,"Add",false)}</li>`).join("")}</ul>`:"");
  }
  if(step==="options"){
    const opts=weekDates(wk).flatMap(d=>(d.options||[]).map(o=>({...o, date:d.date})));
    if(!opts.length) return `<div class="meta">No options in the calendar this week.</div>`;
    return `<ul class="pw-list">${opts.map(o=>{ const k=o.date+"|"+o.name, going=choices.options[k]==="yes", no=pwStep(wk,"no|"+k)==="no";
      return `<li><span>${esc(o.name)} <span class="mono">${esc(dl(o.date))} ${esc(o.start)}</span></span><span class="acts"><button class="pick" type="button" data-opt="${esc(k)}" aria-pressed="${going}">Going</button><button class="pick" type="button" data-pwno="${esc(k)}" aria-pressed="${no&&!going}">Not going</button></span></li>`; }).join("")}</ul>`
      + `<div class="meta">Going makes it a place you have to be from the next planner run.</div>`;
  }
  // prep: the events he captured this week, with their prep to-dos
  const evs=(events.items||[]).filter(e=>!e.theme&&!e.cancelled&&e.date>=today&&isoWeekKey(new Date(e.date+"T12:00:00"))===wk).sort((x,y)=>(x.date+x.start).localeCompare(y.date+y.start));
  if(!evs.length) return `<div class="meta">No events captured in Overblik this week. Prep can be added to those only.</div>`;
  return `<ul class="pw-list">${evs.map(e=>{ const p=items.filter(i=>i.prep&&i.prep.id===e.id), open=p.filter(i=>!i.done).length;
    return `<li><span>${esc(e.title)} <span class="mono">${esc(dl(e.date))} ${esc(e.start)}</span>${p.length?`<small>${p.length} prep, ${open} open</small>`:""}</span><button class="pick" type="button" data-prep="${esc(e.id)}">+ Prep</button></li>`; }).join("")}</ul>`;
}
function pwSummary(wk){
  const picked=weekItems(wk).length, b=bookings().filter(x=>isoWeekKey(new Date(x.date+"T12:00:00"))===wk).sort((x,y)=>(x.date+x.start).localeCompare(y.date+y.start));
  const going=Object.keys(choices.options).filter(k=>isoWeekKey(new Date(k.slice(0,10)+"T12:00:00"))===wk);
  return [`${picked} to-do${picked===1?"":"s"} for the week`, b.length?`booked: ${b.map(x=>`${x.title} ${evLabel({date:x.date})} ${bookedTimes(x).start}`).join(", ")}`:"no sessions booked",
    going.length?`going: ${going.map(k=>k.slice(11)).join(", ")}`:""].filter(Boolean).join(" · ");
}
function renderPlanWeek(n){
  const sec=document.getElementById("pw-sec"), el=document.getElementById("pw");
  if(!pwDue(n)){ sec.hidden=true; el.innerHTML=""; return; }
  const wk=sweepWeek(), done=PW_STEPS.filter(([s])=>pwStep(wk,s)).length;
  sec.hidden=false; document.getElementById("pw-count").textContent=`${done} of ${PW_STEPS.length}`;
  document.getElementById("pw-h").textContent=wk===isoWeekKey(n)?"Plan this week":"Plan next week";
  el.innerHTML=(done===PW_STEPS.length?`<div class="pw-sum"><b>Agreed.</b> ${esc(pwSummary(wk))}</div>`:"")
    + PW_STEPS.map(([s,label],i)=>{ const st=pwStep(wk,s), open=!st||pwOpenStep===s;
      const btn=(v,l)=>`<button class="pick" type="button" data-pw="${s}" data-v="${v}" aria-pressed="${st===v}">${l}</button>`;
      return `<div class="pw-step${st?" "+st:""}"><div class="pw-sh"><span class="pw-n mono">${i+1}</span><b>${label}</b>`
        + (st?`<button type="button" class="link" data-pwopen="${s}">${st==="done"?"done":"skipped"}${open?"":" · open"}</button>`:"") + `</div>`
        + (open?`<div class="pw-b">${pwBody(s,wk,n)}</div><div class="pw-acts">${btn("done","Done")}${btn("skipped","Skip")}</div>`:"") + `</div>`; }).join("")
    + peopleLineHTML(n);   // R8: one folded line, who he has not seen in four weeks or more
}
document.querySelector(".wrap").addEventListener("click",ev=>{
  const wk=sweepWeek();
  const st=ev.target.closest("button[data-pw]");
  if(st){ setStep(wk, st.dataset.pw, st.dataset.v); if(st.dataset.pw==="sweep"&&pwStep(wk,"sweep")) ls.set("overblik.swept",wk); pwOpenStep=null; render(); sync("plan the week"); return; }
  const op=ev.target.closest("button[data-pwopen]"); if(op){ pwOpenStep=pwOpenStep===op.dataset.pwopen?null:op.dataset.pwopen; render(); return; }
  const no=ev.target.closest("button[data-pwno]");
  if(no){ const k=no.dataset.pwno; setStep(wk, "no|"+k, "no"); if(choices.options[k]){ delete choices.options[k]; choices.dirty=true; ls.set(LS.choices,choices); } render(); sync("plan the week"); return; }
  const bk=ev.target.closest("button[data-book]");
  if(bk){ const [date,theme,start,end]=bk.dataset.book.split("|"), ts=new Date().toISOString();
    if(!THEMES[theme]||!HHMM.test(start)||!HHMM.test(end)) return;
    events.items.push({ id:uid(), title:THEMES[theme].name, theme, calendar:THEME_CAL, date, start, end, created:ts, updated:ts });
    events.dirty=true; ls.set("overblik.events",events); render(); sync("book"); return; }
  const ub=ev.target.closest("button[data-unbook]");
  if(ub){ const b=events.items.find(x=>x.id===ub.dataset.unbook); if(!b) return; unbook(b); render(); sync("unbook"); return; }
});
function unbook(b){
  const t=bookedTimes(b), ts=new Date().toISOString();
  b.cancelled=true; b.updated=ts; events.dirty=true; ls.set("overblik.events",events);
  // the writer may have made it already: ask it to delete the event where it sits (refused anywhere else)
  accepts.items=accepts.items.filter(x=>x.id!=="unbook|"+b.id).concat([{ id:"unbook|"+b.id, plan_id:"unbook", drop:true, calendar:THEME_CAL, uid:themeUid(b), title:b.title, date:b.date,
    from:{ start:t.start, end:t.end }, to:null, at:ts }]);
  accepts.dirty=true; ls.set(LS.accepts,accepts);
}
// ---- Today: a booked session made after the morning run is a row at once; when its time comes, Start opens the session
function withBookings(day, date){
  const have=new Set((day.events||[]).map(e=>e.uid).filter(Boolean));
  const add=bookings().filter(b=>b.date===date&&!have.has(themeUid(b))).map(b=>({ start:b.start, end:b.end, name:b.title, kind:"block", theme:b.theme, booked:true, bookId:b.id,
    source:`${THEME_CAL} · ${toMin(b.end)-toMin(b.start)} min · booked, in your calendar within half an hour` }));
  return add.length ? { ...day, events:(day.events||[]).concat(add).sort((x,y)=>x.start.localeCompare(y.start)||x.end.localeCompare(y.end)) } : day;
}
function bookedSession(e, date){   // the session that holds this booking: its theme, started within 30 minutes of the booked start
  const s=new Date(date+"T"+e.start+":00");
  return liveSessions().find(x=>x.theme===e.theme&&Math.abs(new Date(x.start)-s)<=30*6e4);
}
function bookedRowHTML(e, date, nowMin){   // under the row's name: Start when its time comes, held, or Unbook before it starts
  if(nowMin==null) return "";
  const s=toMin(e.start), en=toMin(e.end), held=bookedSession(e,date), b=bookings().find(x=>x.id===e.bookId||themeUid(x)===e.uid);
  if(held) return `<div class="lg"><span class="st">${held.end?"Held":"Running"} · session from ${esc(clock(held.start))}</span></div>`;
  if(nowMin>=s-30 && nowMin<en && !activeSession()) return `<div class="lg"><button type="button" class="pick" data-sstart="${esc(e.theme)}">Start ${esc(THEMES[e.theme].name)}</button><span class="st">${esc(themeTop(e.theme))}</span></div>`;
  if(nowMin<s-30 && b) return `<div class="mv"><button type="button" class="link" data-unbook="${esc(b.id)}">Unbook</button></div>`;
  return "";
}
function themeTop(theme){ const l=themeItems(theme).slice(0,Math.min(3,maxItems())); return l.length?l.map(i=>i.text.replace(/\s*\(\d+\s*m\)/i,"")).join(" · "):"nothing open"; }
// HUB_FILES row: week_plan.json (this app writes; per week and step the newest tap wins, a cleared step travels as cleared)
HUB_FILES.weekPlan = { path:"week_plan.json", field:"weeks", map:true, merge:"days", idle:"merge",
  keep:w=>Object.fromEntries(Object.entries(w||{}).filter(([k])=>k>=isoWeekKey(new Date(now().getTime()-28*864e5)))),
  store:"overblik.weekplan", get:()=>weekPlan, set:v=>{ weekPlan=v; },
  shape:(weeks,ts)=>({ version:1, updated:ts, weeks }), message:()=>"overblik: plan the week" };
