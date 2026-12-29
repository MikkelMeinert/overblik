// =====================================================================
// 4. Render
// =====================================================================
// Pages behind the tab bar. The page is remembered per device and can be named in the address (#tomorrow from the evening push).
const PAGES=["today","tomorrow","todos","tb","week","beach"];
let page=PAGES.includes(location.hash.slice(1)) ? location.hash.slice(1) : ls.get("overblik.page","today");
let weekly=ls.get("overblik.weekly",[]), weeklyFrom="";
// R4 (12 Dec): from DESK_MIN px the pages sit on a desk of three columns (src/10d-desk.js); a tab there scrolls its column.
const DESK_MIN=900;
function deskOn(){ return window.matchMedia("(min-width: "+DESK_MIN+"px)").matches; }
// nav: a tab or a number key (13 Dec), see deskFocus
function showPage(p, nav){ if(!PAGES.includes(p)) return; if(p!==page){ countUse("page",p); const a=document.activeElement; if(CALM&&a&&a.id!=="cap"&&a.matches("input,textarea,select")) a.blur(); }   // an open field holds the redraw, so a tab did nothing (26 Dec)
  page=p; ls.set("overblik.page",p); if(location.hash!=="#"+p) history.replaceState(null,"","#"+p);
  if(deskOn() && !DESK_FULL.includes(p)) lastDeskPage=p; render(); window.scrollTo(0,0); if(deskOn() && !DESK_FULL.includes(p)) deskFocus(p, nav); }
function renderTabs(){
  const has={ tomorrow:!!(tomorrowCard||previewCard), beach:!!beachCard };
  const shown=p=>has[p]!==false;
  const cur=shown(page)?page:"today";
  document.querySelectorAll("#tabs button[data-tab]").forEach(b=>{ b.hidden=!shown(b.dataset.tab); if(b.dataset.tab===cur) b.setAttribute("aria-current","page"); else b.removeAttribute("aria-current"); });
  const desk=deskPlace(cur);   // R4: on the desk every page but Week and Beach is on screen
  document.querySelectorAll(".page[data-page]").forEach(d=>{ d.hidden = desk ? DESK_FULL.includes(d.dataset.page) : d.dataset.page!==cur; });
  const bar=document.getElementById("tabs"), act=bar.querySelector("[aria-current]");
  if(act){ const r=act.getBoundingClientRect(), br=bar.getBoundingClientRect();
    if(r.left<br.left) bar.scrollLeft+=r.left-br.left-12; else if(r.right>br.right-24) bar.scrollLeft+=r.right-br.right+36; }
  bar.classList.toggle("at-end", bar.scrollLeft+bar.clientWidth>=bar.scrollWidth-2);
  // badges: what on a page waits for him. Tomorrow: proposals he has not answered; To-dos: open items in the blocks.
  const c=tomorrowCard, waiting=c?(c.proposals||[]).filter(p=>p.action!=="moved" && !(p.action==="move" && accepts.items.some(x=>x.id===acceptId(c,p)))).length:0;
  document.getElementById("tab-tm-n").textContent=waiting||"";
  document.getElementById("tab-td-n").textContent=items.filter(i=>BLOCKS.includes(i.block)&&isDue(i)).length||"";
}
// Conflicts in few words: "Praktisk 10:00, Hus 11:00 clash with Forældre" instead of one long line each.
function shortConflicts(list){
  const by=new Map(), rest=[];
  (list||[]).forEach(c=>{ const m=String(c).match(/^(.+?) (\d\d:\d\d) to \d\d:\d\d overlaps (.+?)(?: \(\d\d:\d\d to \d\d:\d\d\))?$/);
    if(m){ if(!by.has(m[3])) by.set(m[3],[]); by.get(m[3]).push(`${m[1]} ${m[2]}`); } else rest.push(String(c)); });
  return [...by].map(([k,v])=>`${v.join(", ")} ${v.length>1?"clash":"clashes"} with ${k}`).concat(rest);
}
const shortWhy = w => String(w||"").replace(/^overlaps /,"clashes with ").replace(/ \(\d\d:\d\d to \d\d:\d\d\)/g,"");
// ---- packing rules (26 Nov): {id, item, for, on?, every?, from?, created, updated, removed?}; "for" is an activity key from
// template.json's packing lists, "Work", or "Every day" (every day he leaves home). The planner applies them (packing_rules_for).
let pkOpen=ls.get("overblik.pkOpen",false);
const DAYNAME={mon:"Monday",tue:"Tuesday",wed:"Wednesday",thu:"Thursday",fri:"Friday",sat:"Saturday",sun:"Sunday"};
// A rule from his own words (wish of 8 Dec: "items with the wished occurrence rather than the full text I wrote"): when a
// to-do becomes a packing rule, the form gets a short item, what it is for and how often, read from the text. He checks it
// before he saves; a rule's item can be tapped to edit it.
const PK_DAY = "mandag|tirsdag|onsdag|torsdag|fredag|lørdag|søndag|monday|tuesday|wednesday|thursday|friday|saturday|sunday";
function packSuggest(text, keys){
  const raw=String(text||"").replace(/\s*\(\d+\s*m\)/i,"").replace(/\s+/g," ").trim(), low=" "+raw.toLowerCase()+" ";
  keys=keys||["Every day","Work"];
  const out={ item:raw, for:"Every day", when:"", on:null };
  if(/\b(work\s?days?|weekdays?|arbejdsdag\w*|hverdag\w*|at work|på arbejde)\b/.test(low)) out.for="Work";
  else { const k=keys.find(k=>k!=="Every day"&&k!=="Work"&&low.includes(k.toLowerCase())); if(k) out.for=k; else if(/\b(work|arbejde)\b/.test(low)&&keys.includes("Work")) out.for="Work"; }
  const d=low.match(new RegExp(`\\b(${PK_DAY})(e|s)?\\b`));
  if(d && out.for!=="Work"){ out.on=WDKEY[d[1]]; out.when=/(every other|hver anden|every two weeks|every second|two weeks|to uger|biweekly|14 dage)/.test(low)?"14":"7"; }
  // the thing itself: the words after bring/add/pack/take/husk, up to where the sentence moves on
  const m=raw.match(/\b(?:bring|add|pack|take|remember|husk(?:e)?(?:\s+at)?(?:\s+tage)?|tag|medbring|pakke?)\s+(.+?)(?=\s+(?:to|in|on|onto|into|til|på|i)\s+(?:the\s+|my\s+)?(?:packing|paknings?)|\s+(?:for|til)\s+(?:the\s+)?\w*(?:volley|beach|gym|padel|squash|work|arbejde)|\s+(?:on|om|hver|every|each|alle)\s+(?:other\s+|anden\s+)?(?:work\s?days?|weekdays?|hverdag\w*|arbejdsdag\w*|days?|dag|weeks?|uge|weekend|${PK_DAY})|\s+(?:if|hvis|when|når)\s|[,.;]|$)/i);
  let item=m?m[1]:raw.replace(new RegExp(`\\b(every|each|hver|alle)\\s+(other\\s+|anden\\s+)?(work\\s?day|weekday|day|week|weekend|${PK_DAY})s?\\b`,"gi")," ");
  item=item.replace(/\b(med|along|with me|too)\s*$/i,"").replace(/^\s*(a|an|the|my|some|en|et|min|mit|mine)\s+/i,"").replace(/[,.;:\s]+$/,"").trim();
  if(/\b(if|hvis)\b[^.]*\b(room|space|plads)\b/i.test(raw)) item+=" (if room)";
  out.item = item ? item[0].toUpperCase()+item.slice(1) : raw;
  return out;
}
let pkEditing=null;
function pkFill(r){   // put a rule (or a suggestion) into the form
  document.getElementById("pk-item").value=r.item||"";
  const f=document.getElementById("pk-for"); if([...f.options].some(o=>o.value===r.for)) f.value=r.for;
  document.getElementById("pk-when").value = r.when!=null ? r.when : (r.on ? (r.every===14?"14":"7") : "");
  if(r.on) document.getElementById("pk-on").value = Array.isArray(r.on)?r.on[0]:r.on;
  renderPacking();
  if(r.from){ const st=document.getElementById("pk-start"); if(![...st.options].some(o=>o.value===r.from)) st.insertAdjacentHTML("afterbegin",`<option value="${esc(r.from)}">first ${esc(evLabel({date:r.from}))}</option>`); st.value=r.from; }
  document.getElementById("pk-save").textContent=pkEditing?"Save rule":"Add rule"; document.getElementById("pk-cancel").hidden=!pkEditing;
}
function pkWhen(r){ return r.date ? `only ${evLabel({date:r.date})}` : !r.on ? "every time" : `${r.every===14?"every other":"every"} ${DAYNAME[r.on[0]]}`; }
function pkNext(r){ let d=ymd(now()); for(let k=0;k<30;k++){ const wd=WEEKDAYS[new Date(d+"T12:00").getDay()];
  if(!r.on||r.on.includes(wd)){ if(!(r.every&&r.from) || ((new Date(d+"T12:00")-new Date(r.from+"T12:00"))/86400000)%r.every===0) return d; } d=addDays(d,1); } return null; }
function renderPacking(){
  const keys=[["Every day","Every day out"],["Work","Work"]].concat(Object.keys((template&&template.packing)||{}).filter(k=>k!=="Work").map(k=>[k,k]));
  const sel=document.getElementById("pk-for"); if(sel.options.length!==keys.length) sel.innerHTML=keys.map(([v,l])=>`<option value="${esc(v)}">${esc(l)}</option>`).join("");
  const on=document.getElementById("pk-on"); if(!on.options.length) on.innerHTML=Object.entries(DAYNAME).map(([v,l])=>`<option value="${v}">${l}</option>`).join("");
  const when=document.getElementById("pk-when").value, st=document.getElementById("pk-start");
  on.hidden=!when; st.hidden=when!=="14";
  if(when==="14"){ const first=firstOn(ymd(now()),[on.value]), keep=st.value; st.innerHTML=[first,addDays(first,7)].map(d=>`<option value="${d}">first ${esc(evLabel({date:d}))}</option>`).join(""); if([...st.options].some(o=>o.value===keep)) st.value=keep; }
  const live=(packing.rules||[]).filter(r=>!r.removed&&(!r.date||r.date>=ymd(now())));
  document.getElementById("pk-list").innerHTML=live.length?live.map(r=>{ const nx=pkNext(r);
    return `<li><span><button type="button" class="link pk-ed" data-pkedit="${esc(r.id)}" aria-label="Edit this rule">${esc(r.item)}</button> <span class="w">· ${esc(r.for==="Every day"?"every day out":r.for)} · ${esc(pkWhen(r))}${nx?` · next ${esc(evLabel({date:nx}))}`:""}</span></span><button class="pick" type="button" data-pkdel="${esc(r.id)}">Remove</button></li>`; }).join(""):'<li class="w">No rules yet.</li>';
  document.getElementById("pk-count").textContent=live.length?`${live.length}`:"";
  document.getElementById("pk").hidden=!pkOpen; document.getElementById("pk-toggle").setAttribute("aria-expanded",String(pkOpen));
}
// packing.json syncs through HUB_FILES (03-sync.js) since 12 Dec.
// ---- groups (26 Nov): the six he chose; "Sport" and "Upkeep" are working names (rename here and in planner.py GROUPS).
const GROUPS = { Work:["Work"], Sport:["Training","Sport"], People:["S&M","Out"], Upkeep:["Praktisk","Hus"], Mind:["Tankebænken","Morning","Fremtid"], Rest:["Home"] };
let targets = ls.get("overblik.targets", {targets:{},dirty:false});   // hours per week he wants per group; written to targets.json
function groupsOf(w){ if(w.groups) return w.groups; const o={}; Object.entries(GROUPS).forEach(([g,as])=>o[g]={ planned:null, done:Math.round(as.reduce((t,a)=>t+((w.hours||{})[a]||0),0)*10)/10 }); return o; }
let targetsOpen=false;   // the target column (never used in two weeks) shows when a target is set or he asks for it (1 Dec)
function renderGroups(){
  const el=document.getElementById("wk-g"), rows=(weekly||[]).filter(w=>w.hours).slice(-6);
  if(!rows.length){ el.innerHTML=""; return; }
  const showT=targetsOpen||Object.keys(targets.targets||{}).length>0;
  const last=rows[rows.length-1], g=groupsOf(last), base=rows.filter(w=>!NOT_BASELINE.includes(w.week));
  const avg=k=>base.length?base.reduce((t,w)=>t+(groupsOf(w)[k].done||0),0)/base.length:null, f=v=>v==null?"·":(Math.round(v*10)/10).toFixed(1);
  el.innerHTML=`<table class="wk grp"><thead><tr><th>W${esc(last.week.slice(-2))}</th><th>plan</th><th>done</th>${showT?"<th>target</th>":""}<th class="avg">avg</th></tr></thead><tbody>${
    Object.keys(GROUPS).map(k=>{ const t=targets.targets[k], d=g[k].done||0, ratio=t?Math.min(1,d/t):null;
      return `<tr><td>${esc(k)}${t?`<span class="gbar"><i style="width:${Math.round(ratio*100)}%"></i></span>`:""}</td><td>${f(g[k].planned)}</td><td>${f(d)}</td>`
        + (showT?`<td><input class="tg" type="number" inputmode="decimal" min="0" step="0.5" data-tg="${esc(k)}" value="${t??""}" placeholder="·" aria-label="Target for ${esc(k)}, hours a week"></td>`:"")+`<td class="avg">${f(avg(k))}</td></tr>`; }).join("")
  }</tbody></table><div class="src">Done: the calendar, less what you logged as skipped, plus the hours you gave at the end of a day. Avg: ordinary weeks.${showT?" Targets are hours a week; the monthly tuning reads them.":` <button type="button" class="link" id="tg-open">Set targets</button>`}</div>`;
}
// pack_ticks.json and targets.json sync through HUB_FILES (03-sync.js) since 12 Dec.
// ---- the end of the day (26 Nov): hours not in the calendar, given per group with a tap each (half an hour per tap)
// What happened, after the fact (10 Dec, his idea of 6 Dec: log how a day was actually spent when it went otherwise than
// planned).
// A row with what, from, to and a group goes into log.json as `added`; it shows on Today and counts for its group on the Week
// page. It replaces the half-hour taps of 26 Nov ("Hours not in the calendar"), which he never used on purpose.
let whatOpen=false, whatDraft={ what:"", from:"", to:"", group:ls.get("overblik.whatGroup","People"), day:"0" }, whatMsg="";
function renderWhat(n){
  const el=document.getElementById("t-what");
  if(!whatOpen){ el.innerHTML=`<button type="button" class="link whatl" id="what-open">Add what happened</button>${whatMsg?` <span class="meta">${esc(whatMsg)}</span>`:""}`; return; }
  const w=whatDraft;
  el.innerHTML=`<form class="whatf" id="what-f"><input class="wf" type="text" id="w-what" placeholder="What, like dinner out" aria-label="What happened" autocomplete="off" value="${esc(w.what)}">`
    + `<input class="wf" type="time" step="300" id="w-from" aria-label="From" value="${esc(w.from)}"><span>to</span><input class="wf" type="time" step="300" id="w-to" aria-label="To" value="${esc(w.to)}">`
    + `<select id="w-group" aria-label="Group">${Object.keys(GROUPS).map(g=>`<option${g===w.group?" selected":""}>${esc(g)}</option>`).join("")}</select>`
    + `<select id="w-day" aria-label="Day"><option value="0"${w.day==="0"?" selected":""}>today</option><option value="-1"${w.day==="-1"?" selected":""}>yesterday</option></select>`
    + `<button class="pick" type="submit">Add</button><button type="button" class="link" id="what-cancel">Cancel</button>`
    + `<span class="msg">${esc(whatMsg||"Something that is not in the calendar, or went otherwise than planned. It counts for its group on the Week page. Mark a planned row Skipped if it did not happen.")}</span></form>`;
}
document.querySelector(".wrap").addEventListener("click",ev=>{
  if(ev.target.closest("#what-open")){ whatOpen=true; whatMsg=""; render(); const f=document.getElementById("w-what"); if(f) f.focus(); return; }
  if(ev.target.closest("#what-cancel")){ whatOpen=false; whatMsg=""; render(); return; }
  const rm=ev.target.closest("button[data-whatrm]"); if(rm){ const [date,key]=[rm.dataset.whatrm.slice(0,10), rm.dataset.whatrm.slice(11)], d=logBook.days[date];
    if(d&&d[key]){ d[key]={ cleared:true, at:new Date().toISOString() }; logBook.dirty=true; ls.set(LS.log,logBook); render(); sync("log"); } }
});
document.querySelector(".wrap").addEventListener("input",ev=>{ const f=ev.target.closest("#what-f"); if(!f) return;
  whatDraft={ what:document.getElementById("w-what").value, from:document.getElementById("w-from").value, to:document.getElementById("w-to").value, group:document.getElementById("w-group").value, day:document.getElementById("w-day").value }; });
document.querySelector(".wrap").addEventListener("change",ev=>{ if(ev.target.closest("#w-group,#w-day")){ whatDraft.group=document.getElementById("w-group").value; whatDraft.day=document.getElementById("w-day").value; } });
document.querySelector(".wrap").addEventListener("submit",ev=>{ const f=ev.target.closest("#what-f"); if(!f) return; ev.preventDefault();
  const w={ what:document.getElementById("w-what").value.trim(), from:document.getElementById("w-from").value, to:document.getElementById("w-to").value, group:document.getElementById("w-group").value, day:document.getElementById("w-day").value };
  whatDraft={ ...w };
  if(!w.what||!w.from||!w.to||w.to<=w.from){ whatMsg=!w.what?"Say what it was.":(!w.from||!w.to)?"Give a from and a to.":"The end must be after the start."; render(); return; }
  const date=w.day==="-1"?addDays(ymd(now()),-1):ymd(now()), d=logBook.days[date]=logBook.days[date]||{}, key=`${w.from}|${w.what}`;
  d[key]={ name:w.what, start:w.from, end:w.to, kind:"added", group:w.group, status:"done", added:true, at:new Date().toISOString() };
  logBook.dirty=true; ls.set(LS.log,logBook); ls.set("overblik.whatGroup",w.group);
  whatMsg=`Added ${w.what} ${w.from} to ${w.to} (${w.group})${w.day==="-1"?" to yesterday":""}.`;
  whatDraft={ what:"", from:w.to, to:"", group:w.group, day:w.day };   // the next one often starts where this one ended
  document.activeElement&&document.activeElement.blur&&document.activeElement.blur(); render(); sync("log");
  const x=document.getElementById("w-what"); if(x) x.focus();
});
// renderUnrec (the 19:00 line of 1 Dec) is replaced by the day's question: src/10c-day-record.js (R3, 12 Dec).
// Hours per area from the weekly lines. The build week (W47) is shown but left out of the average: his decision of 22 Nov.
const NOT_BASELINE=["2026-W47"];
const AREAS=["Work","Training","Sport","S&M","Out","Praktisk","Hus","Fremtid","Tankebænken","Morning","Home"];
function renderWeek(){
  const el=document.getElementById("wk"), rows=(weekly||[]).filter(w=>w.hours).slice(-6);
  if(!rows.length){ el.innerHTML='<div class="empty">No week logged yet. The Action writes one line every Sunday evening.</div>'; document.getElementById("wk-count").textContent=""; document.getElementById("wk-src").textContent=""; return; }
  const base=rows.filter(w=>!NOT_BASELINE.includes(w.week)), areas=AREAS.filter(a=>rows.some(w=>(w.hours[a]||0)>0));
  const f=v=>v==null?"":(Math.round(v*10)/10).toFixed(1), avg=a=>base.length?base.reduce((t,w)=>t+(w.hours[a]||0),0)/base.length:null;
  const tot=w=>areas.reduce((t,a)=>t+(w.hours[a]||0),0);
  el.innerHTML=`<table class="wk"><thead><tr><th>h</th>${rows.map(w=>`<th class="${NOT_BASELINE.includes(w.week)?"x":""}">W${esc(w.week.slice(-2))}</th>`).join("")}${base.length?'<th class="avg">avg</th>':""}</tr></thead><tbody>`
    + areas.map(a=>`<tr><td>${esc(a)}</td>${rows.map(w=>`<td class="${NOT_BASELINE.includes(w.week)?"x":""}">${f(w.hours[a]||0)}</td>`).join("")}${base.length?`<td class="avg">${f(avg(a))}</td>`:""}</tr>`).join("")
    + `</tbody><tfoot><tr><td>Total</td>${rows.map(w=>`<td>${f(tot(w))}</td>`).join("")}${base.length?`<td class="avg">${f(base.reduce((t,w)=>t+tot(w),0)/base.length)}</td>`:""}</tr></tfoot></table>`;
  document.getElementById("wk-count").textContent=`${rows.length} week${rows.length===1?"":"s"}`;
  document.getElementById("wk-src").textContent=(rows.some(w=>NOT_BASELINE.includes(w.week))?"W47 was the build week: shown, not in the average. ":"")
    +(base.length?`Average of ${base.length} week${base.length===1?"":"s"}. `:"No ordinary week yet, so no average. ")+"From the calendar; overlaps are not netted out. Written each Sunday evening"+(weeklyFrom.startsWith("shadow/")?" (shadow run)":"")+".";
}
let renderHeld=false;   // a note being typed is not wiped by a re-render; the render waits until he leaves the field
document.addEventListener("focusout",ev=>{ if(ev.target.matches&&ev.target.matches("input.ln, input.tg, input.pka, input.eod, input.wf, #s-from, #s-to, #e-text, #e-by, #e-rd, #e-rt, #tb-j-text, #tb-j-where, #tb-b-title, #tb-b-author, input.one, #tb-out-text, input.pp, #cl-in, .trip input, #tp-f input")&&renderHeld){ renderHeld=false; setTimeout(render,0); } });
function typing(){ const a=document.activeElement; return !!(a&&a.matches&&a.matches('input:not([type]), input[type="text"], input[type="search"], textarea')); }
// The edit form of a to-do (words, block, repeat, weekday, project, done by). Since 13 Dec also under an item in an agenda
// block on Today (his wish of 13 Dec: change a to-do where the day shows it): `editWhere` says which list holds the form,
// so it is drawn once and its ids stay unique on the desk, where Today and To-dos are on screen together.
function editFormHTML(it){
  const label=b=>b[0].toUpperCase()+b.slice(1);
  return `<li class="edit"><input id="e-text" value="${esc(it.text)}" aria-label="Text">
      <select id="e-block" aria-label="Block">${BLOCKS.concat("app","note").map(b=>`<option value="${b}"${it.block===b?" selected":""}>${b==="app"?"App idea":label(b)}</option>`).join("")}</select>
      <select id="e-repeat" aria-label="Repeat">${(()=>{ const cur=!it.repeat?"":it.repeat===1?(it.on&&it.on.length===5?"wd":"1"):String(it.repeat);
        return [["","No repeat"],["1","Every day"],["wd","Every workday"],["7","Every week"],["14","Every other week"],["30","Every month"]].map(([v,l])=>`<option value="${v}"${cur===v?" selected":""}>${l}</option>`).join(""); })()}</select>
      <select id="e-on" aria-label="On">${[["","any day"],["mon","Monday"],["tue","Tuesday"],["wed","Wednesday"],["thu","Thursday"],["fri","Friday"],["sat","weekend"],["sun","Sunday"]].map(([v,l])=>`<option value="${v}"${(it.on&&it.on.length===1?it.on[0]:"")===v?" selected":""}>${l}</option>`).join("")}</select>
      ${projSelect(it)}<label class="e-by">by <input id="e-by" type="date" value="${esc(it.by||((!it.noby&&(tri(it)||{}).deadline)||""))}" aria-label="Done by"></label>
      <label class="e-by e-rm">remind <input id="e-rd" type="date" value="${esc((it.remind&&it.remind.date)||"")}" aria-label="Remind me on"><input id="e-rt" type="time" step="300" value="${esc((it.remind&&it.remind.time)||"")}" aria-label="Remind me at, empty for the usual time"></label>
      <span class="acts"><button class="pick" id="e-save">Save</button><button class="pick" id="e-cancel">Cancel</button></span></li>`;
}
function render(){
  // While he types (any text field has focus), a redraw from a sync or the minute timer must not move the page: the page
  // may grow but never shrinks, and the scroll position is put back. Released when the field loses focus.
  if(!typing()) return renderNow();
  const y=window.scrollY, b=document.body; b.style.minHeight=Math.max(b.offsetHeight, parseFloat(b.style.minHeight)||0)+"px";
  renderNow(); if(Math.abs(window.scrollY-y)>1) window.scrollTo(0,y);
}
document.addEventListener("focusout",()=>setTimeout(()=>{ if(!typing()) document.body.style.minHeight=""; },0));
function renderNow(){
  const a=document.activeElement; if(a&&a.matches&&a.matches("input.ln, input.tg, input.pka, input.eod, input.wf, #s-from, #s-to, #e-text, #e-by, #e-rd, #e-rt, #tb-j-text, #tb-j-where, #tb-b-title, #tb-b-author, input.one, #tb-out-text, #pj-name, #pj-out, #pj-by, #pq-text, input.pp, #cl-in, .trip input, #tp-f input")){ renderHeld=true; return; }
  if(logPractice() && !syncing) setTimeout(()=>sync("log"),0);
  const n=now(); closeStaleSession(n); const day = withBookings(withTraining(todayCard || templateDay(n) || { week:null, events:[], info:[] }, ymd(n)), ymd(n));   // R5: a session booked today is a row at once
  document.getElementById("h-date").textContent = n.toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long"});
  const wk = day.week || weekLetter(n), wkNote = wk && template && template.week_notes && template.week_notes[wk];
  document.getElementById("h-sub").textContent = `Week ${isoWeek(n)}` + (wk ? ` · ${wk} week` : "") + (wkNote ? ` · ${wkNote}` : "");
  const nowMin=n.getHours()*60+n.getMinutes();
  if(rekeyLog(ymd(n), day) && !syncing) setTimeout(()=>sync("log"),0);
  renderOff(day, ymd(n));
  renderThemes(n);
  const planned = timeline(document.getElementById("tl"), day, ymd(n), nowMin);
  renderWhat(n);
  document.getElementById("t-sum").textContent = (day.events||[]).length ? `${Math.round(planned/60*10)/10} h in blocks` : "";
  document.getElementById("fyi").innerHTML = (day.info&&day.info.length)?`<b>FYI</b> ${day.info.map(esc).join(" · ")}`:"";
  document.getElementById("t-notes").innerHTML = optLine(day, ymd(n)) + loadNotes(day) + shortConflicts(day.conflicts).map(c=>`<li class="conf"><b>Conflict</b> ${esc(c)}</li>`).join("")
    + (day.adjustments||[]).map(a=>`<li><b>Adjusted</b> ${esc(a)}</li>`).join("");
  foldNotes("t");
  document.getElementById("t-pack").innerHTML = packHTML(eveningToday, ymd(n));
  renderTomorrow(n);
  document.getElementById("t-src").textContent = (todayCard ? (todayFromEvening ? `from last evening's plan, ${clock(todayCard.generated)}` : `from planner card, ${clock(todayCard.generated)}`)
    : template ? "from template.json; the planner card replaces this once the morning run writes today.json"
    : configured() ? "No template.json in the data repo yet, so there is no week to show."
    : "Set up the data repo to see your week here.")
    + (templateError ? " · template.json in the repo has a format error" + (template ? ", showing the last good copy" : "") : "");

  const g=document.getElementById("groups"); g.innerHTML=""; const bl=document.getElementById("backlog"); bl.innerHTML="";
  let nextCount=0, backCount=0; const today=ymd(n);
  const label=b=>b[0].toUpperCase()+b.slice(1);
  const pending=it=>meta.dirty && (!meta.lastSync || (it.updated||"")>meta.lastSync);
  // Claude's suggestion for an item, one tap each (26 Nov): another block, an app wish, a packing rule, an event, a duplicate.
  const stale=it=>!it.repeat&&!it.later&&imp(it)===1&&BLOCKS.includes(it.block)&&daysSince(it.created.slice(0,10))>=STALE_DAYS;
  const suggest=it=>{ const t=tri(it); if(!t||it.done||it.nosuggest) return "";
    const acts=[], why=[];
    if(t.kind==="wish"&&it.block!=="app"){ why.push("looks like an app idea"); acts.push(["app","Move to App ideas"]); }
    else if(t.kind==="packing"){ why.push("looks like a packing rule"); acts.push(["pack","Make a packing rule"]); }
    else if(t.kind==="event"){ why.push("looks like an event"); acts.push(["event","Make an event"]); }
    else if(t.block&&BLOCKS.includes(t.block)&&t.block!==it.block&&it.block!=="app"){ why.push(`fits ${t.block[0].toUpperCase()+t.block.slice(1)} better`); acts.push(["block:"+t.block,"Move"]); }
    const dup=t.duplicate_of&&items.find(i=>i.id===t.duplicate_of&&!i.done);
    if(dup){ why.push(`same as \u201c${dup.text.replace(/\s*\(\d+\s*m\)/i,"").slice(0,40)}\u201d`); acts.push(["merge","Merge"]); }
    if(t.kind==="purchase") why.push(`a purchase${t.price_dkk?`, about ${t.price_dkk} kr`:""}`);
    if(stale(it)){ why.push(`open ${Math.round(daysSince(it.created.slice(0,10))/7)} weeks, low importance`); acts.push(["drop","Drop"],["later","In 4 weeks"]); }   // the honest backlog (30 Nov)
    if(!why.length) return "";
    return `<li class="edit tri"><span>Claude: ${esc(why.join("; "))}</span><span class="acts">${acts.map(([v,l])=>`<button class="pick" type="button" data-tri="${esc(it.id)}" data-v="${esc(v)}">${l}</button>`).join("")}<button class="pick" type="button" data-tri="${esc(it.id)}" data-v="no">Keep as is</button></span></li>`; };
  rowSuggest=suggest;
  const filedUndo=it=>it.filed&&it.filed.by==="claude"&&!it.done&&now()-new Date(it.filed.at)<FILED_DAYS*864e5   // R2: a note Claude filed as a to-do or app idea
    ? `<li class="edit tri"><span>Claude filed this from a note</span><span class="acts"><button class="pick" type="button" data-unfile="${esc(it.id)}">Undo</button></span></li>` : "";
  const row=(it,m)=>`<li class="item${it.done?" done":""}${pending(it)?" pending":""}${imp(it)===3?" imp":""}">
      <button class="box" aria-label="Mark done" data-id="${esc(it.id)}"><svg viewBox="0 0 12 12" fill="none" stroke-width="2"><path d="M2 6.5l2.5 2.5L10 3.5"/></svg></button>
      <button class="txt" data-edit="${esc(it.id)}" aria-label="Edit">${esc(it.text.replace(/\s*\(\d+\s*m\)/i,""))}<small>${it.created===today?"today":new Date(it.created).toLocaleDateString("en-GB",{day:"numeric",month:"short"})}${it.prep&&!it.done?` · for ${esc(it.prep.title)}`:""}${projTag(it)}</small></button>
      <span class="min">${remindTag(it)}${byOf(it)&&!it.done?`<span class="rep by${byOf(it)<today?" late":urgent(it)?" soon":""}">${byOf(it)<today?"was due":"by"} ${esc(evLabel({date:byOf(it)}))}</span> `:""}${it.repeat?`<span class="rep">${esc(repeatLabel(it))}${it.due&&it.due>ymd(now())?` · ${esc(evLabel({date:it.due}))}`:""}</span> `:it.due&&it.due>ymd(now())?`<span class="rep">from ${esc(evLabel({date:it.due}))}</span> `:""}${m} m</span></li>${it.repeat&&it.due&&!it.done&&daysSince(it.due)>=Math.max(7,2*it.repeat)?`<li class="edit rc"><span>Not done for ${daysSince(it.due)<14?daysSince(it.due)+" days":Math.round(daysSince(it.due)/7)+" weeks"}. Still worth it?</span>
      <span class="acts">${[["keep","Keep"],["less","Less often"],["drop","Drop"]].map(([v,l])=>`<button class="pick" data-rc="${esc(it.id)}" data-v="${v}">${l}</button>`).join("")}</span></li>`:""}${remindOffer(it)}${suggest(it)}${projSuggest(it)}${filedUndo(it)}${editing===it.id&&editWhere==="list"?editFormHTML(it):""}`;
  BLOCKS.forEach(b=>{
    const open=items.filter(i=>i.block===b&&isDue(i)).sort(byImportance);
    const doneToday=items.filter(i=>i.block===b&&i.done&&!i.dropped&&(i.done.slice(0,10)===today));
    const nb=nextBlock(b,n,todayCard,tomorrowCard); const cap=nb?nb.minutes:DEFAULT_BLOCK_MIN; let used=0; const fits=[], rolls=[];
    open.forEach(it=>{ const m=itemMin(it); if(used+m<=cap && roomFor(fits.map(f=>f[0]),it)){used+=m;fits.push([it,m]);} else rolls.push([it,m]); });
    if(fits.length||doneToday.length){
      const sec=document.createElement("section"); sec.className="group "+b;
      sec.innerHTML=`<div class="gh"><span class="name">${label(b)}</span><span class="when">${nb?nb.label+" · "+cap+" min":""}</span></div><ul class="items">${fits.map(([it,m])=>row(it,m)).join("")}${doneToday.map(it=>row(it,itemMin(it))).join("")}</ul>
        <div class="fill"><i style="width:${Math.min(100,used/cap*100)}%"></i></div><div class="fill-l">${used} of ${cap} min planned${rolls.length?` · ${rolls.length} waiting in backlog`:""}</div>`;
      g.appendChild(sec); nextCount+=fits.length;
    }
    if(rolls.length){
      const sec=document.createElement("section"); sec.className="group "+b;
      sec.innerHTML=`<div class="gh"><span class="name">${label(b)}</span><span class="when">${rolls.reduce((a,[,m])=>a+m,0)} min</span></div><ul class="items">${rolls.map(([it,m])=>row(it,m)).join("")}</ul>`;
      bl.appendChild(sec); backCount+=rolls.length;
    }
  });
  if(!items.some(i=>!i.done&&BLOCKS.includes(i.block))) g.innerHTML='<div class="empty">Nothing open. Type above and press Enter.</div>';
  document.getElementById("i-count").textContent=`${nextCount} planned · ${items.filter(i=>i.done&&!i.dropped&&!i.moved&&i.block!=="note"&&i.done.slice(0,10)===today).length} done today`;
  document.getElementById("b-count").textContent=backCount?`${backCount} waiting`:"empty";
  const nSweep=sweepCandidates().filter(i=>daysSince(i.created.slice(0,10))>=STALE_DAYS).length;   // 10 Dec: the sweep replaces "drop or put off"
  document.getElementById("i-honest").innerHTML=esc(honestLine())+(nSweep?` · <button type="button" class="link" id="i-sweep">${nSweep} waiting 2+ weeks: sweep the oldest</button>`:"");
  if(!backCount) bl.innerHTML='<div class="empty">Everything open fits in the next blocks.</div>';
  // Repeating items that are not due yet (since 26 Nov): listed at the end of the backlog with their rhythm and next date,
  // so he can see and edit them; before, an item waiting for its date was nowhere in the app.
  const later=items.filter(i=>BLOCKS.includes(i.block)&&!i.done&&i.due&&i.due>today).sort((x,y)=>x.due.localeCompare(y.due));
  if(later.length){ const sec=document.createElement("section"); sec.className="group later";
    sec.innerHTML=`<div class="gh"><span class="name">Not due yet</span><span class="when">${later.length}</span></div><ul class="items">${later.map(it=>row(it,itemMin(it))).join("")}</ul>`;
    bl.appendChild(sec); }
  bl.hidden=!backlogOpen; document.getElementById("b-toggle").setAttribute("aria-expanded",String(backlogOpen));
  // App wishes: what he wants changed in Overblik itself. Read by each session; never planned into a block.
  const ap=document.getElementById("apps"), wishes=items.filter(i=>i.block==="app"&&(!i.done||i.done.slice(0,10)===today)).sort((x,y)=>x.created.localeCompare(y.created));
  // Built wishes (since 26 Nov): ticking a wish marks it built; it stays on record under "Built", newest first, with its date.
  // A wish he let go (dropped) is not "built". Archived wishes count too (R1). The sort sat inside this comment until 12 Dec.
  const built=allItems().filter(i=>i.block==="app"&&i.done&&!i.dropped&&i.done.slice(0,10)!==today).sort((x,y)=>y.done.localeCompare(x.done));
  ap.innerHTML=(wishes.length?`<section class="group app"><ul class="items">${wishes.map(it=>row(it,itemMin(it))).join("")}</ul></section>`:'<div class="empty">No app ideas open. Tap App idea when you capture one.</div>')
    + (built.length?`<details class="built"><summary>Built (${built.length})</summary><ul>${built.map(i=>`<li><span class="mono">${esc(i.done.slice(0,10))}</span> ${esc(i.text)}</li>`).join("")}</ul></details>`:"");
  ap.hidden=!appsOpen; document.getElementById("a-toggle").setAttribute("aria-expanded",String(appsOpen));
  document.getElementById("a-count").textContent=`${items.filter(i=>i.block==="app"&&!i.done).length} open`;

  renderBeach(n);
  renderEvents(); renderReminders(n); renderGroceries(n); renderFocus(); renderComingUp(); renderYday(n); renderThisWeek(n); renderAhead(n); renderPlanWeek(n); renderSweep(n); renderNotes(); syncCap();
  renderDays(n); renderTb(n); renderWrite(n);
  renderWeek(); renderThemeWeek(); renderGroups(); renderPeople(n); renderUnrec(day, n);
  renderPacking();
  renderTabs();
  renderTrips(n); renderCalm(n);   // 26 Dec: after the tabs, which say which page is on screen
  renderTrends();   // R8: after the tabs, so the Week page is shown and its width can be measured

  document.getElementById("f-note").textContent = configured()
    ? `${items.filter(i=>!i.done).length} open · ${cfg.owner}/${cfg.repo}` + (meta.dirty?" · changes waiting to sync":"")
    : "Not connected: items stay in this browser until setup is done.";
}
// Court names (wish of 28 Nov): which court, and whether it is in the Dome or inside the hall. inde-N is "Inside N",
// dome-N "Dome N"; anything else is shown as the Action wrote it. Inside first, then the Dome, numbers in order.
function courtNames(list){
  const by={}; (list||[]).forEach(c=>{ const m=String(c).match(/^(inde|dome)-(\d+)$/i); const k=m?(m[1].toLowerCase()==="inde"?"Inside":"Dome"):String(c);
    (by[k]=by[k]||[]); if(m&&!by[k].includes(+m[2])) by[k].push(+m[2]); });
  return ["Inside","Dome"].filter(k=>by[k]).map(k=>`${k} ${by[k].sort((a,b)=>a-b).join(", ")}`)
    .concat(Object.keys(by).filter(k=>k!=="Inside"&&k!=="Dome")).join(" · ");
}
function ownBooking(b){ const o=(b.own_bookings||[]).filter(x=>x&&x.court)[0]; return o?` (${courtNames([o.court])}${o.start?" "+o.start:""})`:""; }
function renderBeach(n){
  // Free indoor courts for the next 7 days, grouped by day. Member courts are free to book now; chance courts are free by
  // calling the hall within 24 hours, or booked publicly. Morning rows are dimmed (a maybe). Stale after 12 hours.
  const sec=document.getElementById("bc-sec"), b=beachCard; sec.hidden=!b; if(!b) return;
  const today=ymd(n), last=ymd(new Date(n.getFullYear(),n.getMonth(),n.getDate()+6)), nm=n.getHours()*60+n.getMinutes();
  const keep=r=>r && r.date>=today && r.date<=last && HHMM.test(r.start||"") && HHMM.test(r.end||"") && !(r.date===today && toMin(r.end)<=nm);
  const rows={}; [["member",b.member_free],["chance",b.chance]].forEach(([src,list])=>(Array.isArray(list)?list:[]).filter(keep).forEach(r=>{
    const k=`${r.date}|${r.start}|${src}`; (rows[k]=rows[k]||{...r,src,courts:[]}).courts.push(r.court); }));
  const list=Object.values(rows).sort((x,y)=>(x.date+x.start).localeCompare(y.date+y.start)||x.src.localeCompare(y.src));
  const blocked=b.blocked_until&&new Date(b.blocked_until)>n ? new Date(b.blocked_until) : null;
  const dayName=d=>{ const x=new Date(d+"T12:00:00"); return dayWord(x,n); };
  let html="", cur="";
  list.forEach(r=>{
    if(r.date!==cur){ cur=r.date; html+=`<div class="bc-day">${esc(dayName(r.date))}</div>`; }
    const courts=courtNames(r.courts);
    const how = r.src==="member" ? (blocked ? "member · blocked by your booking" : "<b>member, free</b>")
      : `chance · call from ${esc(new Date(r.call_from||"").toLocaleString("en-GB",{weekday:"short",hour:"2-digit",minute:"2-digit"}))}${r.public_price?` or ${esc(r.public_price)} kr.`:""}`;
    html+=`<div class="bc-row ${r.src}${r.tier==="morning"?" dim":""}"><span class="t">${esc(r.start)} to ${esc(r.end)}</span><span class="w">${esc(r.tier||"")} · ${how}${courts?`<span class="c">${esc(courts)}</span>`:""}</span></div>`;
  });
  // His own bookings first (his wish of 5 Dec): what is booked matters more than what is free. A booking has a start and a
  // court; it ends at blocked_until when that is the same day, otherwise after the usual 90 minutes.
  const mine=(Array.isArray(b.own_bookings)?b.own_bookings:[]).filter(o=>o&&o.date>=today&&HHMM.test(o.start||"")).map(o=>{
    const bu=b.blocked_until?new Date(b.blocked_until):null, s=new Date(o.date+"T"+o.start+":00");
    const end=bu&&ymd(bu)===o.date&&bu>s&&bu-s<=3*36e5 ? clock(b.blocked_until) : (m=>`${String(Math.floor(m/60)%24).padStart(2,"0")}:${String(m%60).padStart(2,"0")}`)(toMin(o.start)+90);
    return {...o,end}; }).filter(o=>!(o.date===today&&toMin(o.end)<=nm)).sort((x,y)=>(x.date+x.start).localeCompare(y.date+y.start));
  const booked = mine.length ? `<div class="bc-mine"><div class="bc-day">Booked</div>${mine.map(o=>`<div class="bc-row own"><span class="t">${esc(dayName(o.date))} ${esc(o.start)} to ${esc(o.end)}</span><span class="w"><b>your court</b><span class="c">${esc(courtNames([o.court]))}</span></span></div>`).join("")}</div>` : "";
  document.getElementById("bc").innerHTML = booked + (html || '<div class="empty">No free courts in the next 7 days.</div>');
  document.getElementById("bc-count").textContent = list.length ? `${list.filter(r=>r.tier!=="morning").length} slots` : "";
  const age=(n-new Date(b.generated))/36e5;
  document.getElementById("bc-src").textContent = `checked ${clock(b.generated)}` + (isNaN(age)?"":age>12?` · stale: last checked ${Math.floor(age)} h ago`:"")
    + (blocked?` · your booking${ownBooking(b)} blocks member courts until ${blocked.toLocaleString("en-GB",{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}`:"")
    + ((b.notes||[]).some(x=>/not verified/i.test(x)) && list.some(r=>r.src==="chance") ? " · chance court numbers not verified" : "");
}
// Move or drop later today (his wish of 3 Dec): a row the planner can name (uid, calendar, its calendar time `at`) gets
// "Move", which offers up to three free slots later today of the same length, and for Overblik's own training event
// "Drop", which removes it from the calendar. A tap writes accepts.json; the calendar writer applies it within half an hour.
let moveOpen=null;
const todayMoveId=(date,e)=>`today|${date}|${e.uid}|${e.at.start}`;
const hhmm=m=>`${String(Math.floor(m/60)).padStart(2,"0")}:${String(m%60).padStart(2,"0")}`;
function slotsLaterToday(day, e, nowMin){
  const len=toMin(e.end)-toMin(e.start), hi=(e.kind==="quiet"?22*60+30:22*60), lo=Math.ceil((nowMin+10)/15)*15;
  const busy=(day.events||[]).filter(x=>x!==e).map(x=>[toMin(x.start),Math.max(toMin(x.end),toMin(x.start))]).sort((a,b)=>a[0]-b[0]);
  const out=[], own=toMin(e.start); let cur=lo;
  const take=(a,b)=>{ const m=a===own?toMin(e.end):a; if(b-m>=len) out.push(m); };   // in its own gap: right after where it is now
  busy.forEach(([a,b])=>{ if(b<=cur) return; if(a-cur>=len) take(cur,a); cur=Math.max(cur,Math.ceil(b/15)*15); });
  if(hi-cur>=len) take(cur,hi);
  return out.slice(0,3).map(m=>({start:hhmm(m),end:hhmm(m+len)}));
}
// Since 8 Dec the same on Tomorrow (wish of 6 Dec: "options of adjusting the day"): any row with a uid, slots from 06:00.
function moveHTML(day, date, e, nowMin){
  const ahead = nowMin==null && date>ymd(now());
  if((nowMin==null && !ahead) || !e.uid || !e.at || e.kind==="work" || (!ahead && toMin(e.end)<=nowMin)) return "";
  if(ahead) nowMin=6*60-10;
  const id=todayMoveId(date,e), cur=accepts.items.find(x=>x.id===id), k=esc(date+"|"+e.start+"|"+e.name), training=/^overblik-training-/.test(e.uid);
  if(cur) return `<div class="mv"><span class="st">${cur.drop?"Dropped: it leaves the calendar within half an hour":`Moving to ${esc(cur.to.start)}: the calendar follows within half an hour`}</span><button type="button" class="link" data-mvundo="${esc(id)}">Undo</button></div>`;
  if(moveOpen!==date+"|"+e.start+"|"+e.name) return `<div class="mv"><button type="button" class="link" data-mv="${k}">Move${training?" or drop":""}</button></div>`;
  const sl=slotsLaterToday(day,e,nowMin);
  return `<div class="mv slots">${sl.map(x=>`<button class="slot" type="button" data-mvto="${esc(k+"|"+x.start+"|"+x.end)}">${esc(x.start)}</button>`).join("")||`<span class="st">No free slot ${ahead?"that day":"later today"}</span>`}`
    + (training?`<button class="slot" type="button" data-mvdrop="${k}" style="--c:var(--bad)">${ahead?"Drop":"Drop today"}</button>`:"") + `<button type="button" class="link" data-mv="">Cancel</button></div>`;
}
// Log early (his wish of 13 Dec: "almost all blocks can happen earlier in the day, like meditation"). A row later today gets
// "Log early" beside Move; a tap opens the same Done, Partly, Skipped (or the block's list) that the row gets at its start,
// and a row logged ahead keeps showing its choice. Not for work, a booked session (Start covers it) or the evening Læsning
// row (Log reading on it already marks the row). The open state is kept in memory only: it is one tap.
const logEarly = new Set();
const earlyOK = e => e.kind!=="work" && !e.theme && !/^læsning/i.test(e.name||"");
function earlyState(date, e){
  const k=date+"|"+logKey(e), r=((logBook.days[date]||{})[logKey(e)])||{};
  return { k, logged:!!r.status, open:!!r.status||logEarly.has(k) };
}
function earlyMove(early, mv){
  if(!early || early.logged) return mv;
  const b=`<button type="button" class="link early-l" data-early="${esc(early.k)}">${early.open?"Close":"Log early"}</button>`;
  if(!mv) return `<div class="mv early-l">${b}</div>`;
  if(mv.startsWith('<div class="mv slots">')) return mv;   // while he picks a slot, the line is about the move
  const plain='<div class="mv"><button type="button" class="link" data-mv=';
  return mv.startsWith(plain) ? '<div class="mv">'+b+mv.slice('<div class="mv">'.length) : mv.replace(/<\/div>$/, b+"</div>");   // after "Moving to … Undo"
}
function timeline(tl, day, date, nowMin){
  // One day's rows. nowMin is null for a day that is not today (nothing is past, nothing is "now"). Returns minutes outside work.
  if(CALM) return calmTimeline(tl, day, date, nowMin);
  tl.innerHTML=""; let planned=0;
  const wins=windowRows(day, date, nowMin);   // a good window for a theme (5 Dec) replaces the quick gaps it overlaps
  const gaps=(day.gaps||[]).filter(g=>!wins.some(w=>g.start<w.e.end&&w.e.start<g.end)).map(g=>({e:{start:g.start,end:g.end,name:g.text,kind:"gap"},gap:g})).concat(wins);
  const isPicked=e=>choices.options[date+"|"+e.name]==="yes";   // options not picked are one line under the day (1 Dec), not rows
  const added=nowMin==null?[]:Object.entries(logBook.days[date]||{}).filter(([k,r])=>r&&r.added&&r.status==="done").map(([k,r])=>({e:{ start:r.start, end:r.end, name:r.name, group:r.group, key:k }, added:true}));
  const rows=(day.events||[]).map(e=>({e})).concat((day.options||[]).filter(isPicked).map(e=>({e,opt:true}))).concat(gaps).concat(added).sort((x,y)=>x.e.start.localeCompare(y.e.start)||x.e.end.localeCompare(y.e.end));
  rows.forEach(({e,opt,gap,win,added})=>{
    if(added){   // what happened, added after the fact (10 Dec): a record for the Week page, not a plan
      const li=document.createElement("li"); li.className="added past"; li.style.setProperty("--c","var(--line)");
      li.innerHTML=`<span class="t">${esc(e.start)}<br>${esc(e.end)}</span><span class="bar"></span><div class="body split"><div><div class="name">${esc(e.name)}</div><div class="meta">added afterwards · ${esc(e.group||"")}</div></div><button class="pick" type="button" data-whatrm="${esc(date+"/"+e.key)}">Remove</button></div>`;
      tl.appendChild(li); return; }
    if(win){
      const li=document.createElement("li"); li.className="gap win"; li.style.setProperty("--c",`var(--${win.theme==="fremtid"?"fremtid":"praktisk"})`);
      li.innerHTML=`<span class="t">${esc(e.start)}<br>${esc(e.end)}</span><span class="bar"></span><div class="body split"><div><div class="name">Good window: ${esc(THEMES[win.theme].name)}</div><div class="meta">${win.why?`before its date: ${esc(win.why.text.replace(/\s*\(\d+\s*m\)/i,"").slice(0,60))}`:`free at home · ${win.n} thing${win.n===1?"":"s"}, about ${win.used} min, if you have the energy`}</div></div><button class="pick" type="button" data-sstart="${esc(win.theme)}">Start</button></div>`;
      tl.appendChild(li); return; }
    if(gap){   // free time at home with one quick to-do in it (26 Nov): a suggestion, never a block
      const it=items.find(i=>i.id===gap.id); if(!it) return; const li=document.createElement("li");
      const past=nowMin!=null&&toMin(gap.end)<=nowMin; li.className="gap"+(past?" past":""); li.style.setProperty("--c","var(--line)");
      li.innerHTML=`<span class="t">${esc(gap.start)}<br>${esc(gap.end)}</span><span class="bar"></span><div class="body split"><div><div class="name">${esc(gap.text)}</div><div class="meta">free at home · a quick one, ${gap.minutes} m, if you feel like it</div></div><button class="pick" type="button" data-id="${esc(it.id)}" aria-pressed="${!!it.done}">${it.done?"Done":"Do it"}</button></div>`;
      tl.appendChild(li); return; }
    const li=document.createElement("li"); const s=toMin(e.start), en=toMin(e.end), key=date+"|"+e.name, picked=choices.options[key]==="yes";
    const colour = e.kind==="block" ? (BLOCKS.includes(e.block)?e.block:e.theme==="fremtid"?"fremtid":"praktisk") : e.kind==="sport"||e.kind==="body" ? "body" : e.kind==="work" ? "work" : "quiet";
    li.className=[e.kind==="work"?"work":"", opt&&!picked?"opt":"", nowMin==null?"":en<=nowMin?"past":(s<=nowMin&&nowMin<en?"now":"")].filter(Boolean).join(" ");
    li.style.setProperty("--c",`var(--${opt?"body":colour})`);
    if(e.kind!=="work" && !opt) planned+=en-s;
    const pmOn = e.pm && accepts.items.some(x=>x.id===pmId(e,date));
    const btn = (opt||picked) ? `<button class="pick" type="button" data-opt="${esc(key)}" aria-pressed="${picked}">${picked?"Going":"I'm going"}</button>`
      : (e.pm && (nowMin==null || s>nowMin-30)) ? `<button class="pick" type="button" data-pm="${esc(date+"|"+e.start+"|"+e.name)}" aria-pressed="${pmOn}">${pmOn?"Moving to "+esc(e.pm.to.start):"Afternoon "+esc(e.pm.to.start)}</button>` : "";
    const meta = opt ? (picked ? "picked: the plan follows at the next planner run" : "option · blocks nothing until you pick it") : (e.source||"");
    let log = (nowMin!=null && !opt && s<=nowMin) ? logHTML(date,e) : "";
    const early = nowMin!=null && !opt && s>nowMin && earlyOK(e) ? earlyState(date, e) : null;   // 13 Dec: log a row before its time
    if(early && early.open) log = `<div class="early">${logHTML(date,e)}</div>`;
    if(nowMin!=null && !opt && /^tankebænken/i.test(e.name)) log = mentorRowHTML() + `<div class="lg">${["journal","read","ideas"].map(t=>`<button type="button" data-tbgo="${t}">${t==="journal"?"Journal":t==="read"?"Read":"Work an idea"}</button>`).join("")}</div>` + log;   // a block can be logged once it has started
    else if(nowMin!=null && !opt && /^læsning/i.test(e.name)) log = readRowHTML(date, e, s<=nowMin) + log;   // the evening reading of 29 Nov: one way in to the reading log
    if(e.theme) log = bookedRowHTML(e, date, nowMin) + log;   // a booked session (R5): Start when its time comes
    if(!opt) log += earlyMove(early, moveHTML(day, date, e, nowMin)) + bringHTML(e, date, nowMin);   // R8: what to bring up with a person in the row
    li.innerHTML=`<span class="t">${esc(e.start)}<br>${esc(e.end)}</span><span class="bar"></span><div class="body${btn?" split":""}"><div><div class="name">${esc(e.name)}${e.session?` <span class="mono" style="font-weight:400;color:var(--fg-2)">${esc(sessionRest(e))}</span>`:""}</div><div class="meta">${esc(meta)}</div>${log}</div>${btn}</div>`;
    tl.appendChild(li);
  });
  return planned;
}
function optLine(day, date){   // the options he has not picked, in one dimmed line with their "I'm going"
  const o=(day&&day.options||[]).filter(e=>choices.options[date+"|"+e.name]!=="yes"); if(!o.length) return "";
  return `<li class="optl"><b>Option</b> ${o.map(e=>`${esc(e.name)} ${esc(e.start)} <button class="pick" type="button" data-opt="${esc(date+"|"+e.name)}" aria-pressed="false">I'm going</button>`).join(" · ")}</li>`;
}
function packHTML(card, date){
  // The packing lists of a plan as tick boxes. Ticks are kept per date on this device; they carry from the evening into the day.
  // Since 1 Dec he can add a thing for this one date (packing.json, `date`): it shows at once under Extra, and the next
  // re-plan puts it in the plan's own Extra list too.
  date=date||(card&&card.date); if(!date) return ""; if(CALM) return dayPackHTML(card, date);
  const extra=(packing.rules||[]).filter(r=>!r.removed&&r.date===date).map(r=>r.item);
  const lists=((card&&card.date===date&&card.pack)||[]).map(p=>({...p, items:p.items.slice()}));
  if(extra.length){ const x=lists.find(p=>p.for==="Extra"); if(x) extra.forEach(i=>{ if(!x.items.includes(i)) x.items.push(i); }); else lists.push({ for:"Extra", items:extra }); }
  const add=`<form class="pk-add" data-pkadd="${esc(date)}"><input class="pka" placeholder="Add something to bring ${date===ymd(now())?"today":"tomorrow"}" aria-label="Add to the packing list" autocomplete="off"><button class="pick" type="submit">Add</button></form>`;
  if(!lists.length) return add;
  card={ date, pack:lists };
  const t=k=>packed(card.date,k), all=lists.flatMap(p=>p.items.map(i=>p.for+"|"+i)), done=all.filter(t).length;
  // the every-day list (keys, phone, water bottle...) folds to one line (10 Dec): it is the same every day out
  const daily=p=>p.for==="Every day", nPacked=p=>p.items.filter(i=>t(p.for+"|"+i)).length;
  return `<div class="pk-n">${done} of ${all.length} packed</div>` + lists.map(p=>`<div${daily(p)?' class="pk-daily"':""}><div class="pk-h">${esc(p.for)}</div>`
    + (daily(p)?`<div class="pk-sum">${p.items.length} things you take every day${nPacked(p)?`, ${nPacked(p)} packed`:""} · <button type="button" class="link" data-pkdaily="1">${pkDailyOpen?"hide":"show"}</button></div>`:"")
    + `<div class="ticks${daily(p)&&!pkDailyOpen?" folded":""}">${
    p.items.map(i=>{ const k=p.for+"|"+i; return `<button class="tick" type="button" data-pack="${esc(card.date+"/"+k)}" aria-pressed="${t(k)}">${esc(i)}</button>`; }).join("")}</div></div>`).join("") + add;
}
// Day load (26 Nov): one line when the day is heavy, one when the evening before ended late.
function loadNotes(card){ const l=card&&card.load; if(!l) return "";
  return (l.heavy?`<li class="load"><b>Heavy day</b> ${esc(l.why)}. To-do blocks after ${esc(l.from||"")} are offered on lighter days.</li>`:"")
    + (l.after_late?`<li class="load"><b>Late evening</b> It ended ${esc(l.after_late)}: an early workout is offered in the afternoon.</li>`:""); }
const pmId=(e,date)=>`pm|${date}|${e.pm.uid}`;
const acceptId=(c,p)=>`${c.plan_id}|${p.what}|${p.from?p.from.start:""}`;
function renderTomorrow(n){
  const sec=document.getElementById("tm-sec"), c=tomorrowCard||previewCard; sec.hidden=!c; if(!c) return;
  const draft=!tomorrowCard;   // the morning's draft: proposals are shown, answered only once the evening plan is in
  const tm=tomorrowOf(n);
  timeline(document.getElementById("tm-tl"), CALM?withBookings(c, c.date):c, c.date, null);
  const away=c.away||[];
  document.getElementById("tm-sum").textContent = away.length ? `leave ${away[0].from}` : "nowhere to be";
  document.getElementById("tm-fyi").innerHTML = (c.info&&c.info.length?`<b>FYI</b> ${c.info.map(esc).join(" · ")}`:"")
    + (c.week_line?`<div class="wkl"><b>The week</b> ${esc(c.week_line)}</div>`:"");   // Friday evening's plan (R5)
  const props=c.proposals||[], movedNames=props.filter(p=>p.action==="moved").map(p=>p.what);
  const notes=[];
  if(away.length) notes.push(`<li><b>Away</b> ${away.map(a=>`${esc(a.from)} to ${esc(a.to)} (${a.for.map(esc).join(", ")})`).join(", home, ")}</li>`);
  (c.adjustments||[]).filter(a=>!movedNames.some(m=>a.startsWith(m+" "))).forEach(a=>notes.push(`<li><b>Adjusted</b> ${esc(a)}</li>`));
  document.getElementById("tm-notes").innerHTML=optLine(c, c.date)+loadNotes(c)+notes.join("");
  foldNotes("tm");
  document.getElementById("tm-pack").innerHTML=packHTML(c, c.date);
  // proposals: short cards. The first slot is the suggestion; "Accept suggested" takes the first slot of every card in one tap,
  // and the Mac job moves them at its next run. Dragging in the calendar still works.
  const cal=`calshow:${Math.round((new Date(tm.getFullYear(),tm.getMonth(),tm.getDate(),12)-Date.UTC(2001,0,1))/1000)}`;
  const open=`<a href="${cal}">Open calendar</a>`, at=p=>p.from?` <span class="mono">${esc(p.from.start)}</span>`:"";
  const head=(tag,p)=>`<div class="p-h"><span class="tag">${tag}</span><b>${esc(p.what)}</b>${at(p)}</div><div class="p-w">${esc(shortWhy(p.why))}</div>`;
  const slots=list=>list.length?`<div class="slots">${list.map((s,i)=>`<span class="slot${i===0?" first":""}">${esc(s.label)}</span>`).join("")}</div>`:"";
  const tappable=p=>!draft && p.action==="move" && p.uid && (p.slots||[]).length;
  const taps=(p,pi)=>{ const a=accepts.items.find(x=>x.id===acceptId(c,p));
    return `<div class="slots">${p.slots.map((s,si)=>{ const on=!!a&&a.to.date===s.date&&a.to.start===s.start;
      return `<button class="slot" type="button" data-acc="${pi}|${si}" aria-pressed="${on}">${esc(s.label)}${si===0?'<span class="sug">suggested</span>':""}</button>`; }).join("")}</div>`; };
  const open_=props.filter(p=>tappable(p) && !accepts.items.some(x=>x.id===acceptId(c,p))).length, anyTap=props.some(tappable);
  const allBar = draft ? `<div class="src draft"><b>Draft</b> from this morning. The plan comes at about 17:17, checked again against your calendar; its proposals can be answered then.</div>` : anyTap ? `<div class="acc-all">${open_?`<button class="btn primary" type="button" id="acc-all">Accept suggested (${open_})</button><span>The calendar follows within half an hour.</span>`:`<span>All answered. The calendar follows within half an hour.</span>`} ${open}</div>` : "";
  document.getElementById("tm-props").innerHTML = oooHTML(c) + allBar + props.map((p,pi)=>{
    if(tappable(p)){ const a=accepts.items.find(x=>x.id===acceptId(c,p));
      return `<div class="prop move">${head("Yours to move",p)}${taps(p,pi)}${a?`<div class="p-a">Accepted. Tap it again to take it back.</div>`:""}</div>`; }
    if(p.action==="moved") return `<div class="prop moved">${head("Moved",p)}${slots((p.slots||[]).slice(0,1))}</div>`;
    if(p.action==="move") return `<div class="prop move">${head("Yours to move",p)}${slots(p.slots||[])}<div class="p-a">Drag it in your calendar. ${open}</div></div>`;
    if(p.action==="skip") return `<div class="prop skip">${head("No room",p)}<div class="p-a">No free slot: skipped tomorrow.</div></div>`;
    return `<div class="prop choose"><div class="p-h"><span class="tag">Yours to choose</span></div><div class="p-w">${esc(shortWhy(p.what))}</div><div class="p-a">${open}</div></div>`;
  }).join("");
  const pr=document.getElementById("tm-props"); if(!draft && !pr.innerHTML.trim()) pr.innerHTML=`<div class="src">Nothing to decide. If tomorrow will go differently, tap Move on a row.</div>`;
  document.getElementById("tm-src").textContent = `${draft?"draft":"planned"} ${clock(c.generated)}` + ((c.changes||[]).length ? ` · ${c.changes.length} calendar change${c.changes.length===1?"":"s"} for the calendar writer` : "");
}
function esc(s){ return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }

