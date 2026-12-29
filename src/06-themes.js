// ---- themes with a weekly budget (5 Dec, his choice A): Upkeep (Praktisk and Hus) and Fremtid get hours a week instead of
// fixed blocks. He starts a session with one tap when he has the energy; each tick inside it is time-stamped, so the real
// duration of an item is learned from the gap between ticks. A session ends with Stop, or by itself 45 minutes after the
// last tick (ending at that tick); one with no tick for 3 hours is dropped. sessions.json: this app is its only writer.
const THEMES = { upkeep:{ name:"Upkeep", blocks:["praktisk","hus"] }, fremtid:{ name:"Fremtid", blocks:["fremtid"] } };
const SESSION_IDLE_MIN = 45, SESSION_EMPTY_MIN = 180;
let sessions = ls.get("overblik.sessions", {items:[],dirty:false});
let sessMore=false, sessLogOpen=false;
const themeOf = block => Object.keys(THEMES).find(t=>THEMES[t].blocks.includes(block));
const budgets = () => (template && template.planning && template.planning.budgets) || {};
const liveSessions = () => (sessions.items||[]).filter(x=>!x.deleted);
const activeSession = () => liveSessions().find(x=>!x.end);
function saveSessions(){ sessions.dirty=true; ls.set("overblik.sessions",sessions); }
function putSession(x){ x.updated=new Date().toISOString(); const i=sessions.items.findIndex(y=>y.id===x.id); if(i>=0) sessions.items[i]=x; else sessions.items.push(x); saveSessions(); }
function mondayOf(d){ const x=new Date(d); x.setHours(0,0,0,0); x.setDate(x.getDate()-((x.getDay()+6)%7)); return x; }
function themeHours(theme, from, to){
  // sessions, plus agenda blocks he logged done or partly (the block's length times the share of items done), as the planner
  // counts them in the weekly line; a block that overlaps a session of the same theme is not counted twice
  const a=ymd(from), b=ymd(to); let h=0; const mine=liveSessions().filter(x=>x.theme===theme&&x.end&&ymd(new Date(x.start))>=a&&ymd(new Date(x.start))<=b);
  mine.forEach(x=>{ const d=(new Date(x.end)-new Date(x.start))/36e5; if(d>0&&d<=4) h+=d; });
  Object.entries(logBook.days||{}).forEach(([d,rows])=>{ if(d<a||d>b) return; Object.values(rows||{}).forEach(r=>{
    if(!r||!r.start||!r.end||!["done","partly"].includes(r.status)) return;
    const rule=((template&&template.events)||[]).find(x=>x.kind==="block"&&r.name&&r.name.split(/[\s:]/)[0].toLowerCase()===x.name.split(/[\s:]/)[0].toLowerCase());
    if(!rule||themeOf(rule.block)!==theme) return;
    const s0=new Date(d+"T"+r.start+":00"), e0=new Date(d+"T"+r.end+":00");
    if(mine.some(x=>new Date(x.start)<e0&&new Date(x.end)>s0)) return;
    const share=r.items&&r.items.planned?r.items.done/r.items.planned:(r.status==="done"?1:0.5); h+=Math.max(0,(toMin(r.end)-toMin(r.start))/60)*share; }); });
  return Math.round(h*10)/10;
}
function weekThemes(n){ const m=mondayOf(n), out={}; Object.keys(THEMES).forEach(t=>{ out[t]={ budget:budgets()[t]||null, hours:themeHours(t,m,n) }; }); return out; }
function behindTheme(n){   // the theme furthest behind its budget this week, or null when every budget is met
  const w=weekThemes(n); let best=null;
  Object.entries(w).forEach(([t,v])=>{ if(!v.budget||v.hours>=v.budget) return; const r=v.hours/v.budget; if(!best||r<best.r) best={t,r}; });
  return best&&best.t;
}
// Since 18 Dec the to-do blocks have fixed days again (Praktisk Thursday, Hus Sunday, Fremtid Saturday) and no weekly budget.
// Extra time is offered only for a to-do whose date comes before its block's next turn.
function beforeBlock(i){ const by=byOf(i); if(!by||i.done||!isDue(i)||by>addDays(ymd(now()),URGENT_DAYS)) return false; const d=nextBlockDate(i.block); return !d || by<d; }
function nextBlockDate(b){ const n=now(), t=ymd(n), cards=[todayCard,tomorrowCard].flatMap(c=>(c&&c.next)||[]).filter(x=>x.block===b&&x.end&&new Date(x.end)>n).map(x=>String(x.start).slice(0,10));
  if(cards.length) return cards.sort()[0];
  for(let k=0;k<15;k++){ const d=addDays(t,k); if(rulesFor(new Date(d+"T12:00")).some(r=>r.kind==="block"&&r.block===b&&(k||toMin(r.end)>n.getHours()*60+n.getMinutes()))) return d; } return null; }
const pressing = t => items.filter(i=>THEMES[t].blocks.includes(i.block)&&beforeBlock(i)).sort(byImportance);
const offered = () => Object.keys(THEMES).filter(t=>Object.keys(budgets()).length ? budgets()[t] : pressing(t).length);   // which themes may be offered extra time
function themeItems(theme){ return items.filter(i=>THEMES[theme].blocks.includes(i.block)&&isDue(i)).sort(byImportance); }
function closeStaleSession(n){
  const x=activeSession(); if(!x) return;
  const ticks=x.ticks||[], last=ticks.length?new Date(ticks[ticks.length-1].at):null;
  if(last && n-last>SESSION_IDLE_MIN*6e4){ putSession({...x, end:last.toISOString(), auto:true}); setTimeout(()=>sync("session"),0); }
  else if(!last && n-new Date(x.start)>SESSION_EMPTY_MIN*6e4){ putSession({...x, deleted:true}); setTimeout(()=>sync("session"),0); }
}
function sessionTick(it, on){   // called when he ticks an item: inside a running session of its theme, the tick is time-stamped
  const x=activeSession(); if(!x||themeOf(it.block)!==x.theme) return;
  const ticks=(x.ticks||[]).filter(t=>t.id!==it.id); if(on) ticks.push({ id:it.id, at:new Date().toISOString() });
  putSession({...x, ticks});
}
function itemTook(x, id){   // minutes from the previous tick (or the start) to this one
  const t=x.ticks||[], i=t.findIndex(y=>y.id===id); if(i<0) return null;
  return Math.round((new Date(t[i].at)-new Date(i?t[i-1].at:x.start))/6e4);
}
function renderThemes(n){
  const el=document.getElementById("t-themes"); if(!el) return;
  const w=weekThemes(n), x=activeSession(), f=v=>(Math.round(v*10)/10).toFixed(1);
  const line=Object.entries(w).filter(([,v])=>v.budget).map(([t,v])=>`<span class="th-b"><b>${THEMES[t].name}</b> ${f(v.hours)} of ${v.budget} h</span>`).join(" · ");
  const td=document.getElementById("td-themes");   // the To-dos page always has the line (10 Dec); Start there opens Today
  if(td) td.innerHTML=line&&!x?`<div class="th">${line}</div><div class="th-a">${Object.keys(THEMES).filter(t=>budgets()[t]).map(t=>`<button class="pick" type="button" data-sstart="${t}">Start ${THEMES[t].name}</button>`).join("")}</div>`:x?`<div class="th"><b>${THEMES[x.theme].name}</b> session running: see Today</div>`:"";
  if(x){
    const mins=Math.round((n-new Date(x.start))/6e4), ticked=(x.ticks||[]).map(t=>items.find(i=>i.id===t.id)).filter(Boolean);
    const open=themeItems(x.theme).filter(i=>!ticked.includes(i)), show=open.slice(0,sessMore?8:3);
    const row=(it,done)=>`<li class="item${done?" done":""}"><button class="box" aria-label="Mark done" data-id="${esc(it.id)}"><svg viewBox="0 0 12 12" fill="none" stroke-width="2"><path d="M2 6.5l2.5 2.5L10 3.5"/></svg></button><span class="txt">${esc(it.text.replace(/\s*\(\d+\s*m\)/i,""))}</span><span class="min">${done&&itemTook(x,it.id)!=null?`took ${itemTook(x,it.id)} m`:`${itemMin(it)} m`}</span></li>`;
    el.innerHTML=`<div class="sess"><div class="sess-h"><b>${THEMES[x.theme].name}</b> since ${esc(clock(x.start))} · ${mins} min${ticked.length?` · ${ticked.length} done`:""}<button class="pick" type="button" id="s-stop">Stop</button></div>`
      + `<ul class="items">${ticked.map(i=>row(i,true)).join("")}${show.map(i=>row(i,false)).join("")}</ul>`
      + (open.length>3?`<button type="button" class="link" id="s-more">${sessMore?"Fewer":`${open.length-3} more`}</button>`:"")
      + `<div class="meta">Ends by itself ${SESSION_IDLE_MIN} min after your last tick.</div></div>`;
    return;
  }
  if(sessLogOpen){
    const to=new Date(Math.floor(n.getTime()/9e5)*9e5), from=new Date(to.getTime()-36e5), hh=d=>d.toTimeString().slice(0,5);
    el.innerHTML=`<form class="sess-log" id="s-log"><select id="s-theme" aria-label="Theme">${Object.entries(THEMES).map(([t,v])=>`<option value="${t}">${v.name}</option>`).join("")}</select>`
      + `<label>from <input id="s-from" type="time" value="${hh(from)}"></label><label>to <input id="s-to" type="time" value="${hh(to)}"></label>`
      + `<button class="pick" type="submit">Log</button><button class="pick" type="button" id="s-logx">Cancel</button><div class="meta">Today. Items of that theme you ticked in that time are counted in it.</div></form>`;
    return;
  }
  // Today (10 Dec): the idle line shows once something counts this week or he has used sessions; the To-dos page always has it
  const used=(sessions.items||[]).length>0 || Object.values(w).some(v=>v.hours>0);
  if(!line || !used){ el.innerHTML=""; return; }
  el.innerHTML=`<div class="th">${line}</div><div class="th-a">${Object.keys(THEMES).filter(t=>budgets()[t]).map(t=>`<button class="pick" type="button" data-sstart="${t}">Start ${THEMES[t].name}</button>`).join("")}<button type="button" class="link" id="s-logo">Log a session</button></div>`;
}
function windowRows(day, date, nowMin){
  // the planner's good windows (today.json `windows`), shown for the theme furthest behind while no session runs
  const fixed=!Object.keys(budgets()).length, t=fixed?offered()[0]:behindTheme(now()); if(!t||activeSession()||nowMin==null) return [];
  return (day.windows||[]).filter(w=>HHMM.test(w.start||"")&&HHMM.test(w.end||"")&&toMin(w.end)-15>nowMin).map(w=>{
    const room=Math.max(0,toMin(w.end)-Math.max(toMin(w.start),nowMin)); let used=0; const list=[];
    (fixed?pressing(t):themeItems(t)).forEach(i=>{ if(list.length<maxItems()&&used+itemMin(i)<=room){ used+=itemMin(i); list.push(i); } });
    return { e:{ start:w.start, end:w.end, name:"Good window", kind:"window" }, win:{ theme:t, n:list.length, used, why:fixed&&list[0]?list[0]:null } }; });
}
// sessions.json syncs through HUB_FILES (03-sync.js) since 12 Dec.
function renderThemeWeek(){
  // Week page: this week per theme against its budget, and the average of the four weeks before
  const el=document.getElementById("wk-th"); if(!el) return; const n=now(), b=budgets();
  if(!Object.keys(b).length){ el.innerHTML=""; return; }
  const m=mondayOf(n), f=v=>(Math.round(v*10)/10).toFixed(1);
  const avg=t=>{ let s=0; for(let k=1;k<=4;k++){ const a=new Date(m); a.setDate(a.getDate()-7*k); const z=new Date(a); z.setDate(z.getDate()+6); s+=themeHours(t,a,z); } return s/4; };
  el.innerHTML=`<table class="wk grp"><thead><tr><th>Themes</th><th>this week</th><th>budget</th><th class="avg">4-wk avg</th></tr></thead><tbody>${
    Object.keys(THEMES).filter(t=>b[t]).map(t=>{ const h=themeHours(t,m,n), r=Math.min(1,h/b[t]);
      return `<tr><td>${THEMES[t].name}<span class="gbar"><i style="width:${Math.round(r*100)}%"></i></span></td><td>${f(h)}</td><td>${f(b[t])}</td><td class="avg">${f(avg(t))}</td></tr>`; }).join("")
  }</tbody></table><div class="src">Hours from your sessions and the to-do blocks you logged. Budgets are in template.json.</div>`;
}
function agendaItems(e, date){
  // what this agenda block holds today: the items done today in its block, then the open ones that fit, oldest first
  const done=items.filter(i=>i.block===e.block&&doneOn(i,date));
  const cap=toMin(e.end)-toMin(e.start); let used=done.reduce((a,i)=>a+itemMin(i),0); const fits=[];   // done items keep their minutes
  const own=CALM?dueElsewhere(now()):null;   // 29 Dec: what has a block of its own, or a day without one, is not listed here too
  items.filter(i=>i.block===e.block&&isDue(i)&&!(own&&own.has(i.id))).sort(byImportance)
    .forEach(it=>{ const m=itemMin(it); if(used+m<=cap && roomFor(done.concat(fits),it)){ used+=m; fits.push(it); } });
  return done.concat(fits);
}
function logAgenda(date, e){   // an agenda block's entry follows its items: done, partly, or nothing yet
  const list=agendaItems(e,date), done=list.filter(i=>doneOn(i,date)).length, cur=((logBook.days[date]||{})[logKey(e)])||{};
  const tbDid=/^tankebænken/i.test(e.name) && practiceOn(date);   // journal, reading or an idea that day counts for the weekend block (1 Dec)
  if(cur.status==="skipped" && !done && !tbDid) return;
  const status = done ? (done===list.length ? "done" : "partly") : tbDid ? "done" : null;
  if(cur.status===status && cur.items && cur.items.done===done && cur.items.planned===list.length) return;
  setLog(date, e, { status, items:{ done, planned:list.length } });
}
const WHY = [["forgot","Forgot"],["tired","Tired"],["ill","Sick"],["plans","Other plans"]];   // ill since 10 Dec; "Sick", because "Ill" alone reads as three bars on a chip   // why a block was skipped (30 Nov), so the monthly tuning can tell them apart
function whyHTML(r, k){
  if(r.status!=="skipped") return "";
  return WHY.filter(([w])=>!r.why||r.why===w).map(([w,l])=>`<button type="button" class="why" data-why="${k}" data-w="${w}" aria-pressed="${r.why===w}" style="--c:var(--fg-2)">${l}</button>`).join("");
}
function logHTML(date, e){
  const r=((logBook.days[date]||{})[logKey(e)])||{}, k=esc(date+"/"+logKey(e));
  if(e.kind==="block" && BLOCKS.includes(e.block)){
    const list=agendaItems(e,date), done=list.filter(i=>doneOn(i,date)).length;
    const rows=list.map(it=>`<li class="item${doneOn(it,date)?" done":""}"><button class="box" aria-label="Mark done" data-id="${esc(it.id)}"><svg viewBox="0 0 12 12" fill="none" stroke-width="2"><path d="M2 6.5l2.5 2.5L10 3.5"/></svg></button><button class="txt" data-edit="${esc(it.id)}" data-where="day" aria-label="Edit">${esc(it.text.replace(/\s*\(\d+\s*m\)/i,""))}</button><span class="min">${itemMin(it)} m</span></li>${editing===it.id&&editWhere==="day"?editFormHTML(it):""}${it.auto&&!doneOn(it,date)?grInline(it):""}`).join("");   // 13 Dec: the text opens the edit form here, the box marks it done
    return `<ul class="items">${rows}</ul><div class="lg"><span class="st">${list.length?`${done} of ${list.length} done; the rest moves on`:"nothing planned"}</span>`
      + `<button type="button" data-log="${k}" data-st="skipped" aria-pressed="${r.status==="skipped"}" style="--c:var(--bad)">Skipped</button>${whyHTML(r,k)}</div>`;
  }
  const b=(st,label,c)=>`<button type="button" data-log="${k}" data-st="${st}" aria-pressed="${r.status===st}" style="--c:var(--${c})">${label}</button>`;
  if(isTrainingRow(e) && (!r.status || r.from==="training")){
    if(r.status==="done") return `<div class="lg"><span class="st">Done · from the training app</span></div>`;
    return `<div class="lg"><span class="st">Log it in the training app; it shows here.</span>${b("skipped","Skipped","bad")}${whyHTML(r,k)}`
      + (r.status ? `<input class="ln" type="text" enterkeyhint="done" placeholder="note (optional)" data-lognote="${k}" value="${esc(r.note||"")}">` : "") + `</div>`;
  }
  const all=[["done","Done","ok"],["partly","Partly","warn"],["skipped","Skipped","bad"]];   // once logged only the choice shows; a tap on it reopens the three
  return `<div class="lg">${all.filter(([st])=>!r.status||r.status===st).map(x=>b(...x)).join("")}${whyHTML(r,k)}`
    + (r.status ? `<input class="ln" type="text" enterkeyhint="done" placeholder="note (optional)" data-lognote="${k}" value="${esc(r.note||"")}">` : "") + `</div>`;
}
