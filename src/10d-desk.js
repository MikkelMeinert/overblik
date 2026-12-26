// =====================================================================
// R4 (12 Dec): the Mac. The phone is for ticking and capture; the Mac is for planning, writing and review.
// From DESK_MIN px wide the page is a desk of three columns built from the pages that exist (their nodes are moved, so every
// renderer and listener keeps working): Today and Tomorrow; To-dos and Week ahead; the writing pane (the journal editor with
// a day's record beside it, and the idea being worked) above the Journal page. Week and Beach open full width in place of
// the desk. Under DESK_MIN every node is put back where the shell has it, so the phone's page is v35's.
// Keys: n capture, 1 to 6 the pages, j the journal, Cmd-K search, Escape closes. Never while a text field has focus.
// Search runs on the device over what the app holds; journal and day months load on demand, newest first.
// =====================================================================
const DESK_FULL = ["week","beach"];   // his answer 1: these open full width in place of the desk
const DRAFT_ALL_WIDTHS = true;        // his answer 2: the journal draft is kept on the device at every width
const KEYS_ALL_WIDTHS = true;         // his answer 3: the keys and search also work in a Mac window under DESK_MIN
const WRITE_YESTERDAY_UNTIL = 12;     // his answer 4: before 12:00 the record beside the editor is yesterday's
const DESK_NO_AUTOFOCUS = true;       // his answer 5: on the desk the app opens with no field focused, so the keys work at once
const DRAFT_KEY = "overblik.jdraft", WORK_KEY = "overblik.workIdea";
let wDate = null;                     // the day beside the editor; null means the default above
let workIdea = ls.get(WORK_KEY, null);// the idea being worked in the writing pane (an id in tankebaenken-data's quarry)
let ideasAll = false;                 // search opened an idea beyond the twelve the list shows

// ---- layout: nodes are parked in the desk's columns and put back after a comment left where they were
function park(node, into, before){
  if(!node || !into || node.parentNode===into) return;
  if(!node._home){ const c=document.createComment(" home "); node.parentNode.insertBefore(c, node); node._home=c; }
  into.insertBefore(node, before||null);
}
function unpark(node){ if(node && node._home && node._home.nextSibling!==node) node._home.parentNode.insertBefore(node, node._home.nextSibling); }
const pageEl = p => document.querySelector(`.page[data-page="${p}"]`);
function deskPlace(cur){   // called by renderTabs; true when the desk is on screen
  const desk=document.getElementById("desk"); if(!desk) return false;
  const nodes=[pageEl("today"), pageEl("tomorrow"), pageEl("todos"), pageEl("tb"), document.getElementById("wa-sec"), document.getElementById("tb-journal")];
  if(!deskOn()){ nodes.forEach(unpark); desk.hidden=true; return false; }
  const day=document.getElementById("col-day"), plan=document.getElementById("col-plan"), write=document.getElementById("col-write");
  park(pageEl("today"), day); park(pageEl("tomorrow"), day);
  park(pageEl("todos"), plan);
  park(document.getElementById("tb-journal"), document.getElementById("wr-ed"), document.getElementById("wr-draft"));
  park(pageEl("tb"), write);
  const full=DESK_FULL.includes(cur), wa=document.getElementById("wa-sec");
  if(full) unpark(wa); else park(wa, plan);
  desk.hidden=full;
  return !full;
}
// A tab on the desk scrolls its column to that page; the page stays where it is. Since 13 Dec (his wish: "switching to
// To-dos doesn't switch anything"), when he taps a tab or presses its number (nav): To-dos goes to Next up, the list itself,
// below Focus, and a second tap goes back up to Focus; and whatever it scrolled to is lit for a moment, so a tab that
// needs no scrolling still shows where its page is.
const yIn = (col, x) => x.getBoundingClientRect().top - col.getBoundingClientRect().top + col.scrollTop;
function deskFocus(p, nav){
  const el=pageEl(p), col=el&&el.closest(".col"); if(!col) return;
  let to=el, y = p==="tb" ? 0 : yIn(col, el);
  const nu = nav && p==="todos" && el.querySelector('section[aria-label="Next up"]');
  if(nu){ const ny=Math.max(0, yIn(col, nu)-8), max=col.scrollHeight-col.clientHeight;   // 8 px above, so the light is not cut off
    if(Math.abs(col.scrollTop-Math.min(ny,max))>4){ to=nu; y=ny; } }   // already at Next up (or as far down as the column goes): back to Focus
  col.scrollTop = y;
  if(nav) deskLight(to===el ? ([...el.querySelectorAll(".sec")].find(x=>x.getClientRects().length)||el) : to);
}
function deskLight(x){ if(!x) return; x.classList.remove("dlight"); void x.offsetWidth; x.classList.add("dlight"); clearTimeout(x._dl); x._dl=setTimeout(()=>x.classList.remove("dlight"), 1000); }
window.matchMedia(`(min-width: ${DESK_MIN}px)`).addEventListener("change", ()=>render());

// ---- the writing pane: a day's record beside the editor, and the idea being worked
const writeDay = () => wDate || (now().getHours()<WRITE_YESTERDAY_UNTIL ? addDays(ymd(now()),-1) : ymd(now()));
const wAsked = {};   // months asked for by stepping back, so each is read once per visit
function renderWrite(n){
  const sec=document.getElementById("wr-sec"); if(!sec || !deskOn()) return;
  const date=writeDay(), today=ymd(n), m=date.slice(0,7);
  if(m<monthAdd(monthOf(n),-1) && !daysFiles[m] && !jMonths[m] && !wAsked[m]){ wAsked[m]=true; loadDayMonth(m).then(c=>{ if(c) render(); }); }
  const e=dayEntry(date) || { date, rows:[] };
  const has=(e.rows||[]).length||e.todos||e.sessions||e.training||journalOn(date).length||readingOn(date).length;
  const label=date===today?"Today":date===addDays(today,-1)?"Yesterday":shortDate(date);
  document.getElementById("wr-nav").innerHTML=`<button type="button" class="pick" data-wday="-1" aria-label="The day before">‹</button><b>${esc(label)}</b>`
    + `<button type="button" class="pick" data-wday="1" aria-label="The day after"${date>=today?" disabled":""}>›</button>`
    + (wDate?`<button type="button" class="link" data-wday="0">${now().getHours()<WRITE_YESTERDAY_UNTIL?"Yesterday":"Today"}</button>`:"");
  document.getElementById("wr-day").innerHTML = has ? dayHTML(e, date===today).replace('<details class="d-more">','<details class="d-more" open>')
    : `<p class="tb-note">Nothing in the record for ${esc(shortDate(date))}.</p>`;
  // the idea being worked
  const q=workIdea && tbList("quarry").find(x=>x.id===tbId(workIdea)&&x.status!=="moved");
  const box=document.getElementById("wr-idea"); box.hidden=!q;
  box.innerHTML = q ? `<div class="wr-ih">Working on an idea <small>${esc(String(q.createdAt||"").slice(0,10))}${q.source?" · "+esc(q.source):""}</small></div><p>${esc(q.text)}</p>`
    + `<div class="acts"><a href="${esc(claudeLink(q))}" target="_blank" rel="noopener">Discuss with Claude</a>`
    + `<button type="button" class="pick" data-wwork="worked">Worked</button><button type="button" class="pick" data-wwork="kept">Keep for later</button><button type="button" class="pick" data-wwork="off">Put away</button></div>` : "";
  const where=document.getElementById("tb-j-where"); where.placeholder = q ? "Idea · "+ideaWhere(q).slice(7) : "where (optional)";
  const d=ls.get(DRAFT_KEY,null), t=document.getElementById("tb-j-text");
  document.getElementById("wr-draft").textContent = t.value.trim() ? (d&&d.at?`Draft kept on this device, ${clock(d.at)}. Save puts it in the journal.`:"Save puts it in the journal.") : "";
  const mine=(tb.entries||[]).filter(x=>x.date.slice(0,7)===monthOf(n)).length+(tb.journal||[]).filter(x=>!x.id).length;
  document.getElementById("wr-count").textContent=`${mine} this month`;
}
const ideaWhere = q => { const t=String(q.text).replace(/\s+/g," ").trim(); return "Idea · "+(t.length>60?t.slice(0,60)+"…":t); };
function journalWhere(typed){ if(typed) return typed;   // the save in 12-push-init.js asks this for the where-line
  const q=deskOn() && workIdea && tbList("quarry").find(x=>x.id===tbId(workIdea)&&x.status!=="moved"); return q ? ideaWhere(q) : null; }
// The draft: kept on the device while he writes, put back on the next open, gone once saved.
function saveDraft(){ const t=document.getElementById("tb-j-text").value, w=document.getElementById("tb-j-where").value;
  if(!t.trim() && !w.trim()){ try{ localStorage.removeItem(DRAFT_KEY); }catch(e){} return; }
  ls.set(DRAFT_KEY, { text:t, where:w, at:isoNow() }); }
function clearDraft(){ try{ localStorage.removeItem(DRAFT_KEY); }catch(e){} }
["tb-j-text","tb-j-where"].forEach(id=>document.getElementById(id).addEventListener("input",()=>{ if(DRAFT_ALL_WIDTHS||deskOn()) saveDraft();
  const el=document.getElementById("wr-draft"); if(el && deskOn()) el.textContent = document.getElementById("tb-j-text").value.trim() ? `Draft kept on this device, ${clock(isoNow())}. Save puts it in the journal.` : ""; }));
(()=>{ const d=ls.get(DRAFT_KEY,null), t=document.getElementById("tb-j-text"), w=document.getElementById("tb-j-where");
  if(d && (DRAFT_ALL_WIDTHS||deskOn()) && !t.value && !w.value){ t.value=d.text||""; w.value=d.where||""; } })();
document.querySelector(".wrap").addEventListener("click",ev=>{
  const s=ev.target.closest("[data-wday]"); if(s){ const v=+s.dataset.wday, today=ymd(now());
    if(!v) wDate=null; else { const d=addDays(writeDay(), v); wDate = d>today ? today : d; }
    render(); return; }
  const w=ev.target.closest("[data-wwork]"); if(w){ const id=workIdea&&tbId(workIdea);
    if(w.dataset.wwork!=="off" && id){ tbIdeaStatus(id, w.dataset.wwork); tbSync(); }
    workIdea=null; ls.set(WORK_KEY,null); render(); return; }
  const k=ev.target.closest("[data-tbwork]"); if(k){ workIdea=k.dataset.tbwork; ls.set(WORK_KEY,workIdea); render(); writeFocus(); return; }
  const h=ev.target.closest("#days .dh"); if(h && deskOn()){ const li=h.closest("li.day"); if(li&&li.dataset.date){ openDay(li.dataset.date); } }
});
function writeFocus(){
  const col=document.getElementById("col-write"); if(col) col.scrollTop=0;
  const t=document.getElementById("tb-j-text"); t.focus(); try{ t.setSelectionRange(t.value.length, t.value.length); }catch(e){}
}

// ---- keys
function fieldFocused(){
  const a=document.activeElement; if(!a || a===document.body) return false;
  if(a.isContentEditable) return true;
  const t=a.tagName; if(t==="TEXTAREA" || t==="SELECT") return true;
  return t==="INPUT" && !["checkbox","radio","button","submit","reset","range","file","color"].includes(String(a.type||"").toLowerCase());
}
let lastDeskPage = null;
function openJournal(){
  if(deskOn()){ if(DESK_FULL.includes(page)) showPage(lastDeskPage||"today"); writeFocus(); return; }
  tbTab="journal"; showPage("tb"); writeFocus();
}
function escapeOne(){
  const setupEl=document.getElementById("setup");
  if(!setupEl.hidden){ setupEl.hidden=true; return true; }
  if(capMenu){ capMenu=false; renderCapKind(); syncCap(); return true; }
  if(editing){ editing=null; render(); return true; }
  if(deskOn() && DESK_FULL.includes(page)){ showPage(lastDeskPage||"today"); return true; }
  return false;
}
document.addEventListener("keydown", ev=>{
  if(ev.defaultPrevented || ev.isComposing) return;
  if(!KEYS_ALL_WIDTHS && !deskOn()) return;
  if(searchIsOpen()) return;   // the search box has its own keys
  const k=ev.key, mod=ev.metaKey||ev.ctrlKey;
  if(fieldFocused()){ if(k==="Escape" && !mod) document.activeElement.blur(); return; }   // never while a text field has focus; Escape leaves it, the text stays
  if(mod && !ev.altKey && !ev.shiftKey && (k==="k"||k==="K")){ ev.preventDefault(); openSearch(); return; }
  if(mod || ev.altKey) return;   // Cmd-1 and the like stay the browser's
  if(k==="Escape"){ if(escapeOne()){ ev.preventDefault(); countUse("tap","key"); } return; }
  if(k==="n"||k==="j"||/^[1-6]$/.test(k)) countUse("tap","key");
  if(k==="n"){ ev.preventDefault(); const c=document.getElementById("cap"); c.focus(); c.scrollIntoView({block:"nearest"}); return; }
  if(k==="j"){ ev.preventDefault(); openJournal(); return; }
  if(/^[1-6]$/.test(k)){ const p=PAGES[+k-1], b=document.querySelector(`#tabs [data-tab="${p}"]`); if(b && !b.hidden){ ev.preventDefault(); showPage(p, true); } }
});

// ---- search, on the device: to-dos (done and archived too), notes, ideas, journal, reading, books, events, day records
const sNorm = s => String(s||"").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g,"").replace(/ø/g,"o").replace(/æ/g,"ae").replace(/ß/g,"ss");
const Q_GROUPS = [["todo","To-dos"],["note","Notes"],["idea","Ideas"],["journal","Journal"],["day","Days"],["app","App ideas"],["reading","Reading"],["book","Books"],["event","Events"],["project","Projects"]];
const Q_SHOW = 6;
let qBack = 1, qEmpty = 0, qSel = 0, qHits = [], qMore = {};
const searchIsOpen = () => !document.getElementById("search").hidden;
function searchDocs(){
  const out=[], today=ymd(now()), cap=s=>s?s[0].toUpperCase()+s.slice(1):"";
  allItems().forEach(i=>{ if(i.removed) return;
    const kind=i.block==="note"?"note":i.block==="app"?"app":BLOCKS.includes(i.block)?"todo":null; if(!kind) return;
    const done=i.done&&!i.dropped&&!i.moved ? localDay(i.done) : null;
    const meta = kind==="todo" ? cap(i.block)+" · "+(i.dropped?"dropped":done?"done "+shortDate(done):i.filed&&i.filed.from==="note"?"filed from a note, "+shortDate(i.created):"open since "+shortDate(i.created))
      : kind==="note" ? (i.done?(i.filed?"note, filed as "+(FILED_AS[i.filed.kind]||i.filed.kind).toLowerCase():"note, done")+", ":"note, ")+shortDate(i.created)
      : (done?"built "+shortDate(done):i.dropped?"let go":"open since "+shortDate(i.created));
    const pj=i.project&&projById(i.project);   // R7: a to-do is found by its project's name too
    out.push({ kind, id:i.id, text:String(i.text).replace(/\s*\(\d+\s*m\)/i,""), ...(pj?{ extra:pj.name }:{}), date:done||i.created, meta:meta+(pj?" · "+pj.name:""), open:!i.done&&!i.dropped, item:i }); });
  projAll().forEach(p=>out.push({ kind:"project", id:p.id, text:p.name, extra:p.outcome||"", date:p.created||"", meta:{active:"active",someday:"someday",done:"done"}[p.status]+(p.by?" · by "+shortDate(p.by):"") }));
  tbList("quarry").filter(q=>q&&q.status!=="moved"&&q.status!=="benched").forEach(q=>out.push({ kind:"idea", id:q.id, text:q.text, extra:[q.source, q.outcome].filter(Boolean).join(" "), date:String(q.createdAt||"").slice(0,10),
    meta:[shortDate(String(q.createdAt||"").slice(0,10)||today), q.source, q.status&&q.status!=="open"?q.status:""].filter(Boolean).join(" · ") }));
  const months=new Set([monthOf(now())].concat(Object.keys(jMonths)));
  months.forEach(m=>{ const list=m===monthOf(now()) ? (tb.entries||[]).concat((tb.journal||[]).filter(e=>!e.id).map(e=>({ date:ymd(new Date(e.createdAt)), time:clock(e.createdAt), text:e.text, waiting:true }))) : (jMonths[m]||[]);
    list.forEach((e,k)=>out.push({ kind:"journal", id:e.id||"w"+k, text:e.text, date:e.date, time:e.time||"", meta:shortDate(e.date)+(e.time?" "+e.time:"")+(e.waiting?" · waiting to sync":"") })); });
  const books=tbList("books");
  tbReadings().forEach(r=>{ const b=books.find(x=>x.id===r.bookId)||{}; const t=b.kind==="news"?"The paper":(b.title||"a book");
    out.push({ kind:"reading", id:r.id, text:t+(r.note?" · "+r.note:""), extra:b.author||"", date:r.date, meta:shortDate(r.date)+" · "+minLabel(+r.minutes||0) }); });
  books.filter(b=>b.kind!=="news").forEach(b=>out.push({ kind:"book", id:b.id, text:b.title, extra:b.author||"", date:"", meta:[b.author, {shelf:"on the shelf",reading:"reading now",done:"read"}[b.status]].filter(Boolean).join(" · ") }));
  (events.items||[]).filter(e=>!e.cancelled&&!e.theme&&e.date).forEach(e=>out.push({ kind:"event", id:e.id, text:e.title, date:e.date, meta:shortDate(e.date)+" "+(e.start||"") }));
  // day records: what the record says beyond the to-dos and events above (rows, notes, why, training, sport, sessions)
  const dates=new Set(); Object.values(daysFiles).forEach(f=>Object.keys((f&&f.days)||{}).forEach(d=>dates.add(d)));
  for(let k=0;k<=3;k++) dates.add(addDays(today,-k));
  dates.forEach(d=>{ const e=dayEntry(d); if(!e) return;
    const bits=[]; (e.rows||[]).forEach(r=>{ bits.push(r.name); if(r.session) bits.push(r.session); if(r.note) bits.push(r.note); if(r.why) bits.push(WHY_WORD[r.why]||r.why); });
    const tr=e.training||{}; if(tr.workout) bits.push(tr.workout.session); (tr.sport||[]).forEach(s=>bits.push(s.kind));
    (e.sessions||[]).forEach(s=>bits.push(THEMES[s.theme]?THEMES[s.theme].name:s.theme));
    (e.events||[]).forEach(v=>{ if(!(events.items||[]).some(x=>x.title===v.title&&x.date===v.date)) bits.push(v.title); });
    if(e.heavy) bits.push("heavy day", e.heavy);
    if(!bits.length) return;
    out.push({ kind:"day", id:d, text:(e.rows||[]).filter(r=>r.note).map(r=>r.name+": "+r.note).join(" · ") || daySummary(e) || bits.join(", "), extra:bits.join(" "), date:d, meta:shortDate(d) }); });
  return out;
}
// Where the query's words sit in the text, as ranges of the original characters (accents and case ignored)
function qRanges(text, words){
  const src=String(text||""); let norm="", map=[];
  for(let i=0;i<src.length;i++){ const n=sNorm(src[i]); for(let j=0;j<n.length;j++){ norm+=n[j]; map.push(i); } }
  const out=[]; words.forEach(w=>{ let at=norm.indexOf(w); while(at>=0 && w){ out.push([map[at], map[at+w.length-1]+1]); at=norm.indexOf(w, at+w.length); } });
  return out.sort((a,b)=>a[0]-b[0]).reduce((acc,r)=>{ const l=acc[acc.length-1]; if(l&&r[0]<=l[1]) l[1]=Math.max(l[1],r[1]); else acc.push(r.slice()); return acc; },[]);
}
function qMark(text, words, max){
  let t=String(text||"").replace(/\s+/g," ").trim(), r=qRanges(t, words), pre="", post="";
  if(t.length>max){ const s=r.length?Math.max(0, r[0][0]-50):0, e=Math.min(t.length, s+max);
    pre=s>0?"…":""; post=e<t.length?"…":""; t=t.slice(s,e); r=qRanges(t, words); }
  let html="", at=0; r.forEach(([a,b])=>{ html+=esc(t.slice(at,a))+"<mark>"+esc(t.slice(a,b))+"</mark>"; at=b; });
  return pre+html+esc(t.slice(at))+post;
}
function runSearch(){
  const q=document.getElementById("q").value, words=sNorm(q).split(/[^a-z0-9]+/).filter(Boolean);
  const res=document.getElementById("q-res"), foot=document.getElementById("q-foot");
  if(!words.length){ qHits=[]; res.innerHTML='<p class="q-empty">To-dos (done ones too), notes, ideas, journal, days, reading, books and events.</p>'; renderQFoot(); return; }
  const docs=searchDocs().filter(d=>{ const h=sNorm(d.text+" "+(d.extra||"")+" "+(d.meta||"")); return words.every(w=>h.includes(w)); });
  const by={}; docs.forEach(d=>(by[d.kind]=by[d.kind]||[]).push(d));
  Object.values(by).forEach(l=>l.sort((a,b)=>(b.open===true)-(a.open===true) || String(b.date).localeCompare(String(a.date)) || String(b.time||"").localeCompare(String(a.time||"")) || String(a.text).localeCompare(String(b.text))));
  by.book && by.book.sort((a,b)=>String(a.text).localeCompare(String(b.text)));
  qHits=[]; let html="";
  Q_GROUPS.forEach(([k,label])=>{ const l=by[k]; if(!l||!l.length) return;
    const shown=qMore[k]?l:l.slice(0,Q_SHOW);
    html+=`<div class="q-g" data-qg="${k}"><div class="q-gh">${esc(label)} <small>${l.length}</small></div><ul>`
      + shown.map(d=>{ const i=qHits.push(d)-1; return `<li><button type="button" class="q-hit${i===qSel?" sel":""}" data-qi="${i}"><span class="q-t">${qMark(d.text, words, 160)}</span><small>${esc(d.meta||"")}</small></button></li>`; }).join("")
      + `</ul>${l.length>shown.length?`<button type="button" class="link q-more" data-qmore="${k}">${l.length-shown.length} more</button>`:""}</div>`; });
  if(qSel>=qHits.length) qSel=Math.max(0, qHits.length-1);
  res.innerHTML = html || `<p class="q-empty">Nothing found for “${esc(q.trim())}” in what is on this device.</p>`;
  res.querySelectorAll(".q-hit").forEach(b=>b.classList.toggle("sel", +b.dataset.qi===qSel));
  renderQFoot();
}
function renderQFoot(){
  const cur=monthOf(now()), m=monthAdd(cur,-qBack), name=x=>new Date(x+"-15T12:00").toLocaleDateString("en-GB",{ month:"long", year:"numeric" });
  document.getElementById("q-foot").innerHTML = `Journal and days searched back to ${esc(name(m))}. `
    + (qEmpty>=3 ? "Nothing older." : `<button type="button" class="link" id="q-older">Search older: ${esc(name(monthAdd(m,-1)))}</button>`);
}
async function searchOlder(){
  qBack++; const m=monthAdd(monthOf(now()),-qBack), foot=document.getElementById("q-foot"); foot.textContent="Reading "+m+"…";
  await loadDayMonth(m); const empty=!daysFiles[m] && !((jMonths[m]||[]).length);
  qEmpty = empty ? qEmpty+1 : 0; runSearch();
}
function openSearch(){
  const s=document.getElementById("search"), q=document.getElementById("q");
  s.hidden=false; qSel=0; qMore={}; q.focus(); q.select(); runSearch(); countUse("tap","search");
  loadDays().then(()=>{ if(searchIsOpen()) runSearch(); });
}
function closeSearch(){ document.getElementById("search").hidden=true; const q=document.getElementById("q"); if(document.activeElement===q) q.blur(); }
document.getElementById("q").addEventListener("input",()=>{ qSel=0; qMore={}; runSearch(); });
document.getElementById("q").addEventListener("keydown",ev=>{
  const k=ev.key;
  if(k==="Escape"){ ev.preventDefault(); closeSearch(); return; }
  if((ev.metaKey||ev.ctrlKey) && (k==="k"||k==="K")){ ev.preventDefault(); closeSearch(); return; }
  if(k==="ArrowDown"||k==="ArrowUp"){ ev.preventDefault(); if(!qHits.length) return; qSel=(qSel+(k==="ArrowDown"?1:-1)+qHits.length)%qHits.length;
    document.querySelectorAll("#q-res .q-hit").forEach(b=>b.classList.toggle("sel", +b.dataset.qi===qSel));
    const s=document.querySelector("#q-res .q-hit.sel"); if(s) s.scrollIntoView({block:"nearest"}); return; }
  if(k==="Enter"){ ev.preventDefault(); if(qHits[qSel]) openHit(qHits[qSel]); }
});
document.getElementById("search").addEventListener("click",ev=>{
  if(ev.target.id==="search"){ closeSearch(); return; }   // the backdrop
  const h=ev.target.closest("[data-qi]"); if(h){ openHit(qHits[+h.dataset.qi]); return; }
  const m=ev.target.closest("[data-qmore]"); if(m){ qMore[m.dataset.qmore]=true; runSearch(); document.getElementById("q").focus(); return; }
  if(ev.target.closest("#q-older")){ searchOlder(); document.getElementById("q").focus(); }
});
document.getElementById("q-open").addEventListener("click", openSearch);
document.getElementById("td-q").addEventListener("click", openSearch);   // 13 Dec: on the phone, from the To-dos page
document.getElementById("q-close").addEventListener("click", closeSearch);

// ---- a hit opens where the item lives: the to-do in its list with its edit form, a day in the record, and so on
function flash(el){ if(!el) return false; el.classList.add("hit"); el.scrollIntoView({ block:"center" }); setTimeout(()=>el.classList.remove("hit"), 2600); return true; }
const byData = (attr, v) => document.querySelector(`[${attr}="${CSS.escape(String(v))}"]`);
const afterRender = fn => setTimeout(fn, 0);
function openDay(date){
  if(deskOn()){ if(DESK_FULL.includes(page)) showPage(lastDeskPage||"today"); wDate=date; render();
    afterRender(()=>{ const col=document.getElementById("col-write"); if(col) col.scrollTop=0; flash(document.getElementById("wr-rec")); }); return; }
  const back=(()=>{ const [y1,m1]=monthOf(now()).split("-").map(Number), [y2,m2]=date.slice(0,7).split("-").map(Number); return (y1*12+m1)-(y2*12+m2); })();
  if(back>daysBack){ daysBack=back; loadDays(); }
  if(CALM) document.body.classList.add("calm-days");   // the day record is behind the scenes; a search hit in it opens it
  showPage("tb");
  afterRender(()=>{ const li=byData("data-date", date); if(li){ const d=li.querySelector("details.d-more"); if(d) d.open=true; flash(li); } else flash(document.getElementById("days-sec")); });
}
function openHit(h){
  if(!h) return; closeSearch(); countUse("tap","searchopen"); const today=ymd(now());
  if(h.kind==="todo" || (h.kind==="app" && h.open)){
    if(!h.open){ openDay(h.date); return; }
    if(h.kind==="app"){ appsOpen=true; ls.set("overblik.appsOpen",true); }
    editing=h.id; editWhere=editPlace(h.id); showPage("todos");
    const inList=()=>document.querySelector(`[data-edit="${CSS.escape(String(h.id))}"]:not([data-where])`);   // 13 Dec: not the copy under a block on Today
    afterRender(()=>{ const b=inList(), li=b&&b.closest("li");
      if(li && li.closest("#backlog") && !backlogOpen){ backlogOpen=true; ls.set("overblik.backlogOpen",true); render(); }
      afterRender(()=>{ const b2=inList(); flash(b2&&b2.closest("li")); const e=document.getElementById("e-text"); if(e) e.focus(); }); });
    return; }
  if(h.kind==="app"){ appsOpen=true; ls.set("overblik.appsOpen",true); showPage("todos");
    afterRender(()=>{ const d=document.querySelector("#apps details.built"); if(d) d.open=true;
      flash([...document.querySelectorAll("#apps details.built li")].find(li=>li.textContent.includes(h.item.text))||d); }); return; }
  if(h.kind==="note"){ if(!h.open){ openDay(h.item.created); return; }
    showPage("tb"); afterRender(()=>{ const b=byData("data-note", h.id); flash(b&&b.closest("li")); }); return; }
  if(h.kind==="idea"){ tbTab="ideas"; ideasAll=true; showPage("tb");
    afterRender(()=>{ const b=byData("data-tbidea", h.id)||byData("data-tbwork", h.id); flash(b&&b.closest("li")); }); return; }
  if(h.kind==="book"){ openBook(h.id); return; }   // R6: the book's own page
  if(h.kind==="project"){ showPage("todos"); const p=projById(h.id); if(p&&p.status!=="active"){ projEditing=p.id; render(); }   // R7: a project in Focus, Someday or Done
    afterRender(()=>flash(byData("data-pedit", h.id)&&byData("data-pedit", h.id).closest("li"))); return; }
  if(h.kind==="event" && h.date>=today){ showPage("todos");
    afterRender(()=>flash([...document.querySelectorAll("#cu li")].find(li=>li.textContent.includes(h.text)))); return; }
  openDay(h.date);   // journal, day, reading, a past event
}
