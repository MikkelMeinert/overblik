// =====================================================================
// Tankebænken, folded in (decided 21 Nov). Its data stays in tankebaenken-data, in the old app's format, so both
// apps work on the same store while he moves over: state.json (quarry, books, readingLog; merged per id, newest
// stamp wins, counters take the max) and journal/YYYY-MM.md (appended, never regenerated). New items get their
// q-/b-/r- id at sync time from the counters, and journal ids (j-NNNN) from the highest one in the file, so the
// two apps cannot hand out the same id from stale counters. Counting is on (his call, 21 Nov); no reminders.
// =====================================================================
let tb = ls.get(LS.tb, { state:null, pend:{ quarry:[], books:[], readingLog:[] }, journal:[], month:null, entries:[], dirty:false, synced:null });
let tbTab = "journal", tbMinutes = null, tbLast = null, tbAgainKey = null;   // reading: the dial's minutes, the last log (for its confirmation line), a pending "log again"
const READ_AGAIN_MIN = 15;   // the same book logged again within this many minutes asks for a second tap (wish of 28 Nov)
const tbRepo = () => cfg.tbRepo || "tankebaenken-data";
// ---- what he logged in the training app (training-data, read only): the session at the time he trained, and sport
const trRepo = () => cfg.trRepo || "training-data";
let training = null;   // { date, day: {workout, sport} } for today
const SESSION_NAMES = { "upper-horiz":"Upper · horizontal", "upper-vert":"Upper · vertical", "lower-strength":"Lower · strength", "lower-power":"Lower · power", "lower-post":"Lower · posterior", "lower-posterior":"Lower · posterior" };
const SPORT_NAMES = { bvb:"Beach volley", padel:"Padel", squash:"Squash", other:"Sport" }, SPORT_MATCH = { bvb:/beach|volley/i, padel:/padel/i, squash:/squash/i, gravel:/gravel|cykeltur/i };
SPORT_NAMES.gravel = "Gravel ride";
function trainingDay(st, plan, date){
  // The session's time is its first to its last logged set, to the nearest 5 minutes; sport ends when it was logged.
  if(!st) return null;
  const hm5=(ms,up)=>{ const d=new Date(ms); let m=d.getHours()*60+d.getMinutes(); m=Math.min(up?Math.ceil(m/5)*5:Math.floor(m/5)*5, 23*60+59); return `${String(Math.floor(m/60)).padStart(2,"0")}:${String(m%60).padStart(2,"0")}`; };
  const out={ workout:null, sport:[] }, id=(st.sessions||{})[date];
  if(id){
    const t=[]; Object.values(st.logs||{}).forEach(list=>(Array.isArray(list)?list:[]).forEach(e=>{ if(e&&e.ts&&ymd(new Date(e.ts))===date) t.push(e.ts); }));
    const pd=((plan||{}).days||[]).find(d=>d.date===date&&d.session&&/^logged/i.test(d.reason||""));
    const name=(pd&&pd.session)||SESSION_NAMES[id]||id;
    if(t.length) out.workout={ name, start:hm5(Math.min(...t)), end:hm5(Math.max(...t),true) };
  }
  (st.acts||[]).filter(a=>a.date===date&&a.ts&&a.min).forEach(a=>out.sport.push({ type:a.type, name:SPORT_NAMES[a.type]||String(a.type), start:hm5(a.ts-a.min*60000), end:hm5(a.ts,true) }));
  return out;
}
function withTraining(day, date){
  // The planned workout moves to when he trained; with none planned the session gets its own row. A planned sport row
  // takes the logged time; other sport gets a row. These rows carry fromTraining so they are logged done once.
  const tr=training&&training.date===date?training.day:(training&&training.prev&&training.prev.date===date?training.prev.day:null); if(!tr) return day;
  const words=((template&&template.planning&&template.planning.workouts)||["Gym","Træning","Upper","Lower"]).map(w=>w.toLowerCase());
  const first=e=>String(e.name||"").split(/[\s:·]+/)[0].toLowerCase();
  const evs=(day.events||[]).slice();
  if(tr.workout){
    const w=tr.workout, i=evs.findIndex(e=>(e.kind==="body"||e.kind==="sport")&&words.includes(first(e)));
    if(i>=0) evs[i]={ ...evs[i], start:w.start, end:w.end, session:w.name, source:`logged in the training app · planned ${evs[i].start}`, fromTraining:true };
    else evs.push({ name:`Træning ${w.name}`, kind:"body", start:w.start, end:w.end, source:"logged in the training app", fromTraining:true });
  }
  tr.sport.forEach(sp=>{
    const re=SPORT_MATCH[sp.type], i=re?evs.findIndex(e=>!e.fromTraining&&e.kind==="sport"&&re.test(e.name)):-1;
    if(i>=0) evs[i]={ ...evs[i], source:"logged in the training app", fromTraining:true };   // the calendar keeps the time: a game logged later has no clock of its own (1 Dec)
    else evs.push({ name:sp.name, kind:"sport", start:sp.start, end:sp.end, source:"logged in the training app", fromTraining:true });
  });
  return { ...day, events:evs };
}
// Workouts and sport are logged in the training app only (his wish of 30 Nov): their rows here carry no Done or Partly,
// they show done once the training app has it, and keep Skipped (with why) for a session that did not happen.
function isTrainingRow(e){
  if(!e || !(e.kind==="sport"||e.kind==="body")) return false; if(e.fromTraining) return true;
  const words=((template&&template.planning&&template.planning.workouts)||["Gym","Træning","Upper","Lower"]).map(w=>w.toLowerCase());
  return words.includes(String(e.name||"").split(/[\s:·]+/)[0].toLowerCase()) || Object.values(SPORT_MATCH).some(re=>re.test(e.name||""));
}
// Reading or journaling counts for the row it belongs to (his wish of 30 Nov): the evening Læsning row is done once he has
// logged a book (not the paper) that day, at any hour (8 Dec); the weekend Tankebænken once he has journaled, read or
// worked an idea that day. A row he logged himself is left alone. Returns true when it logged something.
function practiceOn(date){
  const newsId=(tbList("books").find(b=>b.kind==="news")||{}).id, local=iso=>iso?ymd(new Date(iso)):"";
  return tbReadings().some(r=>r.date===date&&+r.minutes>0&&tbId(r.bookId)!==newsId)
    || (tb.entries||[]).some(e=>e.date===date) || (tb.journal||[]).some(e=>!e.id&&local(e.createdAt)===date)
    || tbList("quarry").some(q=>q.status!=="moved"&&local(q.updatedAt||q.createdAt)===date);
}
function logPractice(){
  const date=ymd(now()), n=now(), nm=n.getHours()*60+n.getMinutes(), d=todayCard||templateDay(n)||{events:[]}; let changed=false;
  const newsId=(tbList("books").find(b=>b.kind==="news")||{}).id;
  (d.events||[]).forEach(e=>{
    if(toMin(e.start)>nm) return; const cur=(logBook.days[date]||{})[logKey(e)];
    if(/^læsning/i.test(e.name)){
      if(cur) return;
      // any book read that day counts, earlier in the day too (his answer of 8 Dec; until then only from two hours before)
      const mine=tbReadings().filter(r=>r.date===date&&+r.minutes>0&&tbId(r.bookId)!==newsId);
      if(mine.length){ setLog(date, e, { status:"done", from:"reading", note:`${mine.reduce((a,r)=>a+(+r.minutes),0)} min read` }); changed=true; }
    } else if(e.kind==="block" && /^tankebænken/i.test(e.name) && (!cur||cur.from==="practice"||!cur.status) && practiceOn(date)){
      const before=JSON.stringify(cur||null); logAgenda(date, e); const after=(logBook.days[date]||{})[logKey(e)];
      if(JSON.stringify(after||null)!==before){ if(after&&after.status==="done"&&!(cur&&cur.status)) after.from="practice"; changed=true; }
    }
  });
  return changed;
}
function logTraining(){   // a row from the training app counts as done, unless he logged it himself
  const date=ymd(now()), d=withTraining(todayCard||templateDay(now())||{events:[]}, date);
  (d.events||[]).filter(e=>e.fromTraining).forEach(e=>{ const cur=(logBook.days[date]||{})[logKey(e)]; if(!cur) setLog(date,e,{ status:"done", from:"training" }); });   // any entry, a cleared one too, is his
  const yd=addDays(date,-1), yc=dayFor(yd,true);   // yesterday's game is often logged the morning after (10 Dec)
  if(yc) (withTraining(yc,yd).events||[]).filter(e=>e.fromTraining).forEach(e=>{ if(!(logBook.days[yd]||{})[logKey(e)]) setLog(yd,e,{ status:"done", from:"training" }); });
  // Ill, injured or away in the training app (its off-period log): a workout that has started and is not logged is skipped,
  // with that reason (his wish of 6 Dec)
  const off=offToday(), nm=now().getHours()*60+now().getMinutes();
  if(off) (d.events||[]).filter(e=>isTrainingRow(e)&&!e.fromTraining&&toMin(e.start)<=nm).forEach(e=>{ if(!(logBook.days[date]||{})[logKey(e)]) setLog(date,e,{ status:"skipped", why:offWhy(off), from:"off" }); });
}
// The training app's off periods (state.off: {kind: ill|injured|away, from, to|null}), read only.
function offOn(st, date){ const l=((st&&st.off)||[]).filter(o=>o&&o.from&&o.from<=date&&(!o.to||o.to>=date)&&["ill","injured","away"].includes(o.kind)); return l.sort((a,b)=>(b.ts||0)-(a.ts||0))[0]||null; }
const offToday = () => training&&training.date===ymd(now())&&training.off ? training.off : null;
const offWhy = o => o.kind==="away" ? "plans" : "ill";
const OFF_NAME = { ill:"Ill", injured:"Injured", away:"Away" };
let offUndo=null;   // {date, at, prev: {key: entry or null}} after "Skip the rest of today"
function dayRows(date){ return (withTraining(todayCard||templateDay(now())||{events:[]}, date).events||[]); }
function renderOff(day, date){
  const el=document.getElementById("t-off"), off=offToday(), log=logBook.days[date]||{};
  if(offUndo && offUndo.date===date && now()-new Date(offUndo.at)<10*60000){ const n=Object.keys(offUndo.prev).length;
    el.hidden=false; el.innerHTML=`<span>Skipped ${n} row${n===1?"":"s"} not logged: ${esc((OFF_NAME[offUndo.kind]||"Ill").toLowerCase())}</span><button type="button" class="link" id="off-undo">Undo</button>`; return; }
  const open=(day.events||[]).filter(e=>!(log[logKey(e)]||{}).status);
  if(!off || !open.length){ el.hidden=true; el.innerHTML=""; return; }
  el.hidden=false;
  el.innerHTML=`<span><b>${esc(OFF_NAME[off.kind]||"Ill")} today</b>, from the training app${off.from<date?` (since ${esc(evLabel({date:off.from}))})`:""}. Workouts are skipped.</span>`
    + `<button type="button" class="pick" id="off-skip">Skip the rest of today (${open.length})</button>`;
}
document.querySelector(".wrap").addEventListener("click",ev=>{
  if(ev.target.closest("#off-skip")){ const date=ymd(now()), off=offToday()||{kind:"ill"}, d=logBook.days[date]=logBook.days[date]||{}, prev={};
    dayRows(date).filter(e=>!(d[logKey(e)]||{}).status).forEach(e=>{ prev[logKey(e)]=d[logKey(e)]?{...d[logKey(e)]}:null; setLog(date,e,{ status:"skipped", why:offWhy(off), from:"off" }); });
    offUndo={ date, at:new Date().toISOString(), prev, kind:off.kind }; render(); sync("log"); return; }
  if(ev.target.closest("#off-undo") && offUndo){ const d=logBook.days[offUndo.date]||{}, at=new Date().toISOString();
    Object.entries(offUndo.prev).forEach(([k,v])=>{ d[k]=v?{ ...v, at }:{ ...(d[k]||{}), status:null, why:null, from:null, at }; });
    logBook.dirty=true; ls.set(LS.log,logBook); offUndo=null; render(); sync("log"); }
});
// A row logged under one time keeps its log when the plan moves it (8 Dec: a row logged at the template's time before the
// morning card arrived showed again at the card's time and was logged twice). The entry follows the row when it is the only one of that name.
function rekeyLog(date, day){
  const d=logBook.days[date]; if(!d) return false; let changed=false;
  const keys=new Set((day.events||[]).map(logKey));
  (day.events||[]).filter(e=>!isTrainingRow(e)).forEach(e=>{ const k=logKey(e); if((d[k]||{}).status) return;
    const orphans=Object.entries(d).filter(([k2,r])=>!k2.startsWith("_")&&!keys.has(k2)&&r&&r.status&&!r.added&&r.name===e.name&&r.start&&Math.abs(toMin(r.start)-toMin(e.start))<=180);
    if(orphans.length!==1) return; const [k2,r]=orphans[0], at=new Date().toISOString();
    d[k]={ ...r, start:e.start, end:e.end, at }; d[k2]={ cleared:true, at }; changed=true; });
  if(changed){ logBook.dirty=true; ls.set(LS.log,logBook); }
  return changed;
}
const tbSave = () => ls.set(LS.tb, tb);
const isoNow = () => new Date().toISOString();
const monthOf = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
const tmpId = k => `tmp-${k}-${uid()}`;
function tbList(kind){   // what the app shows: the last synced state with local changes on top
  const base=((tb.state||{})[kind])||[], m=new Map(base.map(x=>[x.id,x]));
  (tb.pend[kind]||[]).forEach(x=>m.set(x.id,x)); return [...m.values()];
}
function tbPut(kind, obj){ const l=tb.pend[kind]; const i=l.findIndex(x=>x.id===obj.id); if(i>=0) l[i]=obj; else l.push(obj); tb.dirty=true; tbSave(); }
function tbAddIdea(text, source, fromJournal){
  tbPut("quarry", { id:tmpId("q"), createdAt:isoNow(), updatedAt:isoNow(), text, source:source||"", parentStoneId:null, status:"open", benchedAsStoneId:null, ...(fromJournal?{fromJournal}:{}) });
}
function tbIdeaStatus(id, status){ const q=tbList("quarry").find(x=>x.id===id); if(q) tbPut("quarry", { ...q, status, updatedAt:isoNow() }); }
function tbAddBook(title, author, kind, status, owned){
  const b={ id:tmpId("b"), title, author, kind:kind==="easy"?"easy":"thinking", status, earnedBy:null, owned:!!owned, addedAt:isoNow(), updatedAt:isoNow() };
  tbPut("books", b); return b;
}
// Newspaper reading (wish of 21 Nov): logged like a book, against one library entry of kind "news" made on first use.
// The old app shows an unknown kind as "thinking" and leaves it off its lists, so both apps keep working on one store.
function tbNewsId(){ const b=tbList("books").find(x=>x.kind==="news"); if(b) return b.id;
  const n={ id:tmpId("b"), title:"Newspaper", author:"", kind:"news", status:"reading", earnedBy:null, owned:false, addedAt:isoNow(), updatedAt:isoNow() }; tbPut("books", n); return n.id; }
// Reading back in time (wish of 7 Dec: "today's reading was done around 15:30"): `at` is when he started, set only when he
// picked a time; without it the log time stands for it, as before. `date` is the day he read.
function tbLogReading(bookId, minutes, at){ bookId=(tb.idmap||{})[bookId]||bookId; const r={ id:tmpId("r"), date:at?ymd(new Date(at)):ymd(now()), bookId, minutes, updatedAt:isoNow() };
  if(at) r.at=new Date(at).toISOString(); tbPut("readingLog", r); return r; }
const readAt = r => r.at||r.updatedAt;   // when a session was read: the time he gave, else when he logged it
// Reading sessions (wish of 28 Nov). A removed session stays in state.json as a tombstone (minutes 0, deleted true, a newer
// stamp), because both apps merge per id and the newest stamp wins: a plain delete would come back from the other copy.
// One not synced yet is simply dropped. Deleted sessions are left out of every list and count here.
const tbId = id => (tb.idmap||{})[id]||id;
function tbReadings(){ return tbList("readingLog").filter(r=>r&&!r.deleted); }
let tbRmLater=[];
function tbRemoveReading(id){
  if(tbBusy&&String(id).startsWith("tmp-")){ const x=tb.pend.readingLog.find(r=>r.id===id); if(x){ tb.pend.readingLog.splice(tb.pend.readingLog.indexOf(x),1); tbRmLater.push(id); tbSave(); return; } }
  const p=tb.pend.readingLog.findIndex(x=>x.id===id&&String(id).startsWith("tmp-"));
  if(p>=0){ tb.pend.readingLog.splice(p,1); tb.dirty=true; tbSave(); return; }
  const r=tbList("readingLog").find(x=>x.id===tbId(id)); if(r) tbPut("readingLog", { ...r, minutes:0, deleted:true, updatedAt:isoNow() });
}
function tbDefaultMinutes(book){   // what he logged last for this book, 10 for the paper, else 30
  if(!book) return 30; const id=book==="news"?(tbList("books").find(b=>b.kind==="news")||{}).id:tbId(book);
  const last=tbReadings().filter(r=>tbId(r.bookId)===id&&+r.minutes>0).sort((a,b)=>String(b.updatedAt||b.date).localeCompare(String(a.updatedAt||a.date)))[0];
  return last ? Math.min(180, Math.max(5, Math.round(+last.minutes/5)*5)) : book==="news" ? 10 : 30;
}
const minLabel = m => m<60 ? `${m} min` : `${Math.floor(m/60)} h${m%60?" "+(m%60)+" min":""}`;
function tbMerge(local, remote){   // the old app's mergeLists: per id, the newer stamp wins
  const stamp=o=>(o&&(o.updatedAt||o.createdAt||o.addedAt||o.date))||"", m=new Map();
  (remote||[]).forEach(x=>x&&x.id&&m.set(x.id,x));
  (local||[]).forEach(x=>{ if(!x||!x.id) return; const r=m.get(x.id); if(!r||String(stamp(x))>=String(stamp(r))) m.set(x.id,x); });
  return [...m.values()].sort((a,b)=>String(stamp(b)).localeCompare(String(stamp(a)))||String(b.id).localeCompare(String(a.id)));
}
function journalBlockTb(e){   // the old app's journal format, byte for byte
  const d=new Date(e.createdAt), z=n=>String(n).padStart(2,"0");
  return `## ${ymd(d)} ${z(d.getHours())}:${z(d.getMinutes())} · ${e.id}\n\n` + (e.where?`*${e.where}*\n\n`:"") + String(e.text).trim() + "\n";
}
function parseJournalTb(md){   // headings "## YYYY-MM-DD HH:MM · j-NNNN", text until the next heading
  const out=[]; let cur=null;
  String(md||"").split("\n").forEach(line=>{ const h=line.match(/^##\s+(\d{4}-\d{2}-\d{2})\s+(\d{2}):(\d{2})\s+·\s+(j-\d{4})\s*$/);
    if(h){ if(cur) out.push(cur); cur={ id:h[4], date:h[1], time:`${h[2]}:${h[3]}`, lines:[] }; } else if(cur) cur.lines.push(line); });
  if(cur) out.push(cur);
  return out.map(e=>({ id:e.id, date:e.date, time:e.time, text:e.lines.join("\n").replace(/^\s*\*[^*\n]*\*\s*\n/,"").trim() })).filter(e=>e.text);
}
let tbBusy=false, tbAgain=false;
async function tbSync(){
  if(!configured()) return; if(tbBusy){ tbAgain=true; return; } tbBusy=true;
  try{
    // 1. journal: append what is waiting to this month's file, numbering from the highest id in it
    const month=monthOf(now()), jpath=`journal/${month}.md`;
    for(let attempt=0; attempt<3; attempt++){
      const f=await ghGet(jpath, tbRepo()); const text=f.missing?null:f.text;
      tb.entries=text!==null?parseJournalTb(text):[]; tb.month=month;   // a month with no file yet has no entries
      const wait=tb.journal.filter(e=>!e.id); if(!wait.length) break;
      let n=Math.max(0, ...(String(text||"").match(/j-(\d{4})/g)||[]).map(x=>+x.slice(2)), ((tb.state||{}).counters||{}).journal||0);
      const ready=wait.map(e=>({ ...e, id:`j-${String(++n).padStart(4,"0")}` }));
      const body=(text===null?`# ${month}\n`:text).replace(/\s*$/,"")+"\n\n"+ready.map(journalBlockTb).join("\n");
      const put=await ghPut(jpath, body.endsWith("\n")?body:body+"\n", f.missing?null:f.sha, `journal: ${ready.length} ${ready.length===1?"entry":"entries"} (Overblik)`, tbRepo());
      if(put.conflict) continue;
      tb.journal=tb.journal.filter(e=>e.id); tb.counters_j=n; tb.entries=parseJournalTb(body); tb.month=month; tbSave(); break;
    }
    // 2. state.json: merge the waiting items in, giving new ones their ids from the counters
    for(let attempt=0; attempt<3; attempt++){
      const f=await ghGet("state.json", tbRepo()); let remote=null; if(!f.missing){ try{ remote=JSON.parse(f.text); }catch(e){} }
      if(!remote) break;   // never create or overwrite a state.json that cannot be read; the last good copy stays on screen
      const pending=tb.pend.quarry.length+tb.pend.books.length+tb.pend.readingLog.length;
      if(!pending && !(tb.counters_j>((remote.counters||{}).journal||0))){ tb.state=remote; tb.dirty=false; break; }
      const st=JSON.parse(JSON.stringify(remote)); st.counters={ stone:0, quarry:0, book:0, reading:0, journal:0, ...(st.counters||{}) };
      if(tb.counters_j) st.counters.journal=Math.max(st.counters.journal, tb.counters_j);
      const map={...(tb.idmap||{})}, pre={ quarry:["q","quarry"], books:["b","book"], readingLog:["r","reading"] };
      ["books","quarry","readingLog"].forEach(k=>tb.pend[k].forEach(x=>{ if(String(x.id).startsWith("tmp-")){ const [p,c]=pre[k]; st.counters[c]++; map[x.id]=`${p}-${String(st.counters[c]).padStart(4,"0")}`; } }));
      const fix=x=>({ ...x, id:map[x.id]||x.id, ...(x.bookId?{bookId:map[x.bookId]||x.bookId}:{}) });
      const sent={}; ["books","quarry","readingLog"].forEach(k=>{ sent[k]=new Set(tb.pend[k]); st[k]=tbMerge(tb.pend[k].map(fix), st[k]||[]); });
      const put=await ghPut("state.json", JSON.stringify(st,null,2), f.sha, "state (Overblik)", tbRepo());
      if(put.conflict) continue;
      tb.idmap=Object.fromEntries(Object.entries(map).slice(-200));   // a log made before its book's id came back still finds it
      // Only what was sent leaves the queue: a tap made while this sync was on its way stays, its ids mapped (28 Nov; before,
      // the whole queue was emptied and such a tap was lost).
      ["books","quarry","readingLog"].forEach(k=>{ tb.pend[k]=tb.pend[k].filter(x=>!sent[k].has(x)).map(fix); });
      tb.state=st; tb.dirty=["books","quarry","readingLog"].some(k=>tb.pend[k].length); if(tb.dirty) tbAgain=true; break;
    }
    tb.synced=isoNow(); tbSave();
    try{ await writePractice(); }catch(e){ console.warn(e); }
  }catch(e){ console.warn(e); }
  finally{ tbBusy=false;
    if(tbRmLater.length){ tbRmLater.splice(0).forEach(id=>tbRemoveReading(tbId(id))); tbAgain=true; }   // removed while it was being sent
    render(); if(tbAgain){ tbAgain=false; tbSync(); } }
}
async function writePractice(){
  // practice.json in the hub: journal entries, reading minutes and ideas per day, for the weekly line. Counts only, no text.
  const days={}, add=(d,k,v)=>{ if(!d) return; days[d]=days[d]||{ journal:0, reading_min:0, reading_sessions:0, ideas:0, news_min:0 }; days[d][k]+=v; };
  (tb.entries||[]).forEach(e=>add(e.date,"journal",1));
  const news=new Set(tbList("books").filter(b=>b.kind==="news").map(b=>b.id));
  tbReadings().forEach(r=>{ add(r.date,"reading_min",+r.minutes||0); add(r.date,"reading_sessions",1); if(news.has(r.bookId)) add(r.date,"news_min",+r.minutes||0); });
  tbList("readingLog").forEach(r=>{ if(r&&r.deleted) add(r.date,"reading_min",0); });   // a day whose sessions were all removed is recounted to 0
  tbList("quarry").filter(q=>q.status!=="moved").forEach(q=>add(String(q.createdAt||"").slice(0,10),"ideas",1));
  await rewriteFile("practice.json", j=>{ const old=(j&&j.days)||{}, mine=JSON.parse(JSON.stringify(days));
    // Only this month's journal file is loaded, so a day in another month keeps the journal count it was written with;
    // reading and ideas come from the whole state and are recounted for every day.
    Object.keys(mine).forEach(d=>{ if(d.slice(0,7)!==tb.month) mine[d].journal=(old[d]||{}).journal||0; });
    const merged={...old, ...mine};
    return JSON.stringify(merged)===JSON.stringify(old) ? null : { updated:isoNow(), days:merged }; }, "overblik: practice");
}
function renderTb(n){
  const sec=document.getElementById("tb-sec"); if(!sec) return;
  // R4: on the desk the editor sits in the writing pane, so Write leaves the chips and the page opens on Read
  const desk=deskOn(), tab=desk&&tbTab==="journal"?"read":tbTab;
  ["journal","read","ideas"].forEach(t=>{ document.getElementById("tb-"+t).hidden = t==="journal"&&desk ? false : t!==tab; });
  document.querySelectorAll(".tb-tabs .chip").forEach(c=>{ c.setAttribute("aria-pressed",String(c.dataset.tb===tab)); c.hidden = desk&&c.dataset.tb==="journal"; });
  const week0=new Date(n); week0.setDate(n.getDate()-((n.getDay()+6)%7)); const from=ymd(week0);
  const entries=(tb.entries||[]).concat(tb.journal.filter(e=>!e.id).map(e=>({ date:ymd(new Date(e.createdAt)), time:"", text:e.text, waiting:true })));
  const allBooks=tbList("books"), books=allBooks.filter(b=>b.kind!=="news"), logs=tbReadings(), ideas=tbList("quarry");
  const wkJ=entries.filter(e=>e.date>=from).length, wkMin=logs.filter(r=>r.date>=from).reduce((a,r)=>a+(+r.minutes||0),0);
  document.getElementById("tb-count").textContent = `this week: ${wkJ} journal · ${wkMin} min read`;
  // journal: the last entries of this month, newest first, each with a way to the ideas
  const promoted=new Set(ideas.map(q=>q.fromJournal).filter(Boolean));
  document.getElementById("tb-j-list").innerHTML = entries.slice().sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time)).slice(0,5).map(e=>
    `<li><small>${esc(e.date)} ${esc(e.time||"")}${e.waiting?" · not synced":""}</small><span>${esc(e.text.length>220?e.text.slice(0,220)+"…":e.text)}</span>`
    + (e.id && !promoted.has(e.id) ? `<span class="acts"><button type="button" data-tbpromote="${esc(e.id)}">→ idea</button></span>` : "") + `</li>`).join("") || '<li><small>Nothing this month yet.</small></li>';
  // reading: books to pick, minutes as one tap, the recent sessions
  const sel=document.getElementById("tb-r-book"), keep=sel.value, byTitle=(a,b)=>a.title.localeCompare(b.title);
  const opts=(label,list)=>list.length?`<optgroup label="${label}">${list.sort(byTitle).map(b=>`<option value="${esc(b.id)}">${esc(b.title)}${b.status==="reading"?" (reading)":""}</option>`).join("")}</optgroup>`:"";
  sel.innerHTML='<option value="">which book?</option><option value="news">Newspaper / news</option>'+opts("Reading now",books.filter(b=>b.status==="reading"))+opts("On the shelf",books.filter(b=>b.status==="shelf"))+opts("Read",books.filter(b=>b.status==="done"));
  if(keep) sel.value=(tb.idmap||{})[keep]||keep;   // a book picked while its id came back from the sync stays picked
  const title=id=>(allBooks.find(b=>b.id===id)||{}).title||"a book";
  // the dial, the log button, the line that says it worked, and the recent sessions, newest first, each removable (28 Nov)
  if(tbMinutes==null) tbMinutes=tbDefaultMinutes(sel.value);
  document.getElementById("tb-r-min").value=String(tbMinutes); document.getElementById("tb-r-val").textContent=minLabel(tbMinutes);
  const waiting=r=>tb.pend.readingLog.some(x=>x.id===r.id);
  const when=r=>{ const t=readAt(r)?new Date(readAt(r)):null; const d=r.date===ymd(n)?"Today":r.date===ymd(new Date(n.getFullYear(),n.getMonth(),n.getDate()-1))?"Yesterday":new Date(r.date+"T12:00:00").toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short"});
    return d+(t&&ymd(t)===r.date?" "+clock(readAt(r)):""); };
  const last=tbLast&&logs.find(r=>r.id===tbId(tbLast)), done=document.getElementById("tb-r-done"), again=tbAgainKey&&logs.find(r=>r.id===tbAgainKey.id);
  done.className="tb-done"+(again?" warn":"");
  done.innerHTML = again ? `<b>Already logged</b><span>${esc(minLabel(+again.minutes))} of ${esc(title(again.bookId))} at ${esc(clock(again.updatedAt))}. Tap again to log another session.</span>`
    : last ? `<b>Logged</b><span>${esc(minLabel(+last.minutes))} of ${esc(title(last.bookId))} ${last.at?esc(when(last).replace(/^Today /,"today from ").replace(/^Yesterday /,"yesterday from ")):"at "+esc(clock(last.updatedAt))} · ${waiting(last)?"waiting to sync":"saved"}</span><button type="button" data-tbrdel="${esc(last.id)}">Undo</button>`
      + oneThingHTML(last) : "";   // R6: one optional line from the reading, kept on the session
  document.getElementById("tb-r-log").textContent = (again?"Log again: ":"Log ")+minLabel(tbMinutes);
  document.getElementById("tb-r-list").innerHTML = logs.slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))||String(readAt(b)||"").localeCompare(String(readAt(a)||""))).slice(0,5).map(r=>
    `<li><small>${esc(when(r))}${waiting(r)?" · waiting to sync":""}</small><span><span data-tbpage="${esc(tbId(r.bookId))}">${esc(title(r.bookId))}</span>: ${esc(minLabel(+r.minutes))}${r.note?` · <i>${esc(r.note)}</i>`:""}</span><span class="acts"><button type="button" data-tbrdel="${esc(r.id)}" aria-label="Remove this session">Remove</button></span></li>`).join("");
  const nextSt={ shelf:"reading", reading:"done", done:"shelf" }, stName={ shelf:"on the shelf", reading:"reading", done:"read" };
  const bookActs=b=>`<span class="acts"><select data-tbstatus="${esc(b.id)}" aria-label="Status of ${esc(b.title)}">${["shelf","reading","done"].map(st=>`<option value="${st}"${b.status===st?" selected":""}>${stName[st]}</option>`).join("")}</select><button type="button" data-tbbook="${esc(b.id)}" data-f="kind">${b.kind==="easy"?"fiction":"thinking"}</button>${b.owned?"<small>owned</small>":""}</span>`;
  const group=(h,list,open)=>list.length?`<details${open?" open":""}><summary class="tb-lib-h">${h} (${list.length})</summary><ul class="tb-list">${list.sort((a,b)=>a.title.localeCompare(b.title)).map(b=>`<li><span><span data-tbpage="${esc(b.id)}">${esc(b.title)}</span>${b.author?` <small>${esc(b.author)}</small>`:""}</span>`
    + bookActs(b) + `</li>`).join("")}</ul></details>`:"";
  const q=normKey(document.getElementById("tb-lib-q").value);
  if(q){ const hits=books.filter(b=>normKey(b.title+" "+b.author).includes(q)).sort((a,b)=>a.title.localeCompare(b.title));
    document.getElementById("tb-lib").innerHTML = hits.length ? `<ul class="tb-list">${hits.slice(0,40).map(b=>`<li><span><span data-tbpage="${esc(b.id)}">${esc(b.title)}</span>${b.author?` <small>${esc(b.author)}</small>`:""}</span>${bookActs(b)}</li>`).join("")}</ul>` + (hits.length>40?`<div class="tb-note">${hits.length-40} more; type more of the title</div>`:"")
      : `<div class="tb-note">Not in the library. Add it above.</div>`; }
  else document.getElementById("tb-lib").innerHTML = group("Reading now", books.filter(b=>b.status==="reading"), true) + group("On the shelf", books.filter(b=>b.status==="shelf")) + group("Read", books.filter(b=>b.status==="done"));
  tbNext = nextSt;
  // ideas: open first; discuss one with Claude in one tap, keep it for later, or mark it worked
  const order={ open:0, kept:1, worked:2 };
  document.getElementById("tb-i-list").innerHTML = ideas.filter(q=>q.status!=="benched"&&q.status!=="moved").sort((a,b)=>(order[a.status]??3)-(order[b.status]??3)||String(b.createdAt).localeCompare(String(a.createdAt))).slice(0,ideasAll?1e4:12).map(q=>
    `<li><span>${esc(q.text)}</span><small>${esc(String(q.createdAt||"").slice(0,10))}${q.source?" · "+esc(q.source):""}${q.status&&q.status!=="open"?" · "+esc(q.status):""}</small>`
    + (q.outcome&&outcomeFor!==q.id?`<div class="tb-out">${esc(q.outcome)}</div>`:"") + (outcomeFor===q.id?outcomeFormHTML(q):"")
    + `<span class="acts">${desk&&q.status!=="worked"?`<button type="button" data-tbwork="${esc(q.id)}">Work on it</button>`:""}<a href="${esc(claudeLink(q))}" target="_blank" rel="noopener" data-tbdisc="${esc(q.id)}">Discuss with Claude</a>`
    + (outcomeFor!==q.id&&(q.discussed||q.outcome)?`<button type="button" data-tbout="${esc(q.id)}">${q.outcome?"Edit outcome":"Paste outcome"}</button>`:"")
    + (q.status!=="kept"?`<button type="button" data-tbidea="${esc(q.id)}" data-st="kept">Keep for later</button>`:"")
    + (q.status!=="worked"?`<button type="button" data-tbidea="${esc(q.id)}" data-st="worked">Worked</button>`:`<button type="button" data-tbidea="${esc(q.id)}" data-st="open">Reopen</button>`)
    + (q.status==="open"&&looksLikeApp(q.text)?`<button type="button" data-tbtoapp="${esc(q.id)}">Move to App ideas</button>`:"")
    + `</span></li>`).join("") || '<li><small>No ideas yet. Type one above and pick Idea, or file a note as one.</small></li>';
  renderR6(n);   // R6: the mentor card at the top of Ideas, the book page in Read
  document.getElementById("tb-src").textContent = (tb.dirty||tb.journal.some(e=>!e.id)) ? "changes waiting to sync to tankebaenken-data" : tb.synced ? `synced ${clock(tb.synced)} with ${tbRepo()}` : "";
}
let tbNext={};
document.querySelector(".wrap").addEventListener("click",ev=>{   // an idea that is app feedback moves to App ideas (10 Dec); the idea is kept as moved
  const b=ev.target.closest("button[data-tbtoapp]"); if(!b) return; const q=tbList("quarry").find(x=>x.id===b.dataset.tbtoapp); if(!q) return;
  const ts=new Date().toISOString(), day=String(q.createdAt||"").slice(0,10)||ymd(now());
  items.push({ id:uid(), text:q.text, block:"app", created:day, updated:ts, done:null, from_idea:q.id }); meta.dirty=true; saveLocal();
  tbPut("quarry", { ...q, status:"moved", movedTo:"overblik-app", updatedAt:isoNow() });
  appsOpen=true; ls.set("overblik.appsOpen",true); render(); sync("add"); tbSync();
});
function parseCsv(text){   // RFC 4180: quoted fields, doubled quotes, newlines inside quotes
  const rows=[]; let row=[], f="", q=false;
  for(let i=0;i<text.length;i++){ const c=text[i];
    if(q){ if(c==='"'){ if(text[i+1]==='"'){ f+='"'; i++; } else q=false; } else f+=c; }
    else if(c==='"') q=true; else if(c===","){ row.push(f); f=""; } else if(c==="\n"||c==="\r"){ if(c==="\r"&&text[i+1]==="\n") i++; row.push(f); rows.push(row); row=[]; f=""; } else f+=c; }
  if(f!==""||row.length){ row.push(f); rows.push(row); }
  const head=(rows.shift()||[]).map(h=>h.trim().replace(/^\uFEFF/,""));
  return rows.filter(r=>r.some(x=>x.trim())).map(r=>Object.fromEntries(head.map((h,i)=>[h,(r[i]||"").trim()])));
}
const normKey = s => String(s||"").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/ø/g,"o").replace(/æ/g,"ae").replace(/[^a-z0-9]+/g," ").trim();
const lastName = a => normKey(String(a||"").split(",")[0]).split(" ").pop()||"";
const bookKey = (title, author) => normKey(String(title).replace(/\s*\([^)]*\)\s*$/,"")) + "|" + lastName(author);
const shortKey = (title, author) => normKey(String(title).replace(/\s*\([^)]*\)\s*$/,"").split(/[:.]/)[0]) + "|" + lastName(author);
function keyIndex(list, title, author){   // full title first; the part before a colon only when it names one book ("Lila" for "Lila: An Inquiry Into Morals")
  const full=new Map(), short=new Map();
  list.forEach(x=>{ full.set(bookKey(title(x),author(x)),x); const k=shortKey(title(x),author(x)); short.set(k, short.has(k)?null:x); });
  const cut=t=>/[:.]/.test(String(t).replace(/\s*\([^)]*\)\s*$/,""));   // two subtitled titles ("…: Las dos torres") are different books
  return (t,a)=>{ const f=full.get(bookKey(t,a)); if(f) return f; const x=short.get(shortKey(t,a)); return x && !(cut(t)&&cut(title(x))) ? x : null; };
}
function tbImport(files){
  // Goodreads rows (with a Book Id) give the status; rows on the shelf "kat", from any file, are the books he owns.
  const all=files.flat(), shelves=r=>String(r["Bookshelves"]||"").split(",").map(x=>x.trim());
  const status=r=>({ "read":"done", "currently-reading":"reading" })[r["Exclusive Shelf"]]||"shelf";
  const grFind=keyIndex(all.filter(r=>r["Book Id"]), r=>r.Title, r=>r.Author);
  const lib=tbList("books"); let haveFind=keyIndex(lib, b=>b.title, b=>b.author);
  let added=0, updated=0, same=0;
  all.filter(r=>r.Title && shelves(r).includes("kat")).forEach(r=>{
    const src=grFind(r.Title,r.Author)||r, b=haveFind(r.Title,r.Author);
    if(b){ if(!b.owned){ tbPut("books",{ ...b, owned:true, updatedAt:isoNow() }); updated++; } else same++; return; }
    const title=String(r.Title).replace(/\s*\([^)]*#[^)]*\)\s*$/,"");   // "(Series, #2)" goes
    const nb=tbAddBook(title, r.Author||"", r.Kind==="easy"?"easy":"thinking", status(src), true);
    if(src["Book Id"]) tbPut("books",{ ...nb, goodreads:src["Book Id"] });
    lib.push(nb); haveFind=keyIndex(lib, b=>b.title, b=>b.author); added++;
  });
  return { added, updated, same };
}
function claudeLink(q){   // one tap from an idea to a mentoring conversation, the prompt already written
  // R6: the conversation ends in an outcome of three lines he pastes back on the idea; an earlier outcome is where it starts
  const prompt = `Be my mentor on an idea I noted down. Do not do the thinking for me: ask, push back, point me to good reading, and steer me away from weak sources. When I say we are done, write an outcome I can paste back into my notes: three short lines, no heading, no bullets. Line 1: what the idea is now, in my terms. Line 2: whether it is worth keeping for later investigation, and why. Line 3: the next question.\n\nThe idea (${String(q.createdAt||"").slice(0,10)}${q.source?", "+q.source:""}):\n${q.text}`
    + (q.outcome ? `\n\nWhere we got to last time (${String(q.outcomeAt||"").slice(0,10)}):\n${q.outcome}` : "");
  return "https://claude.ai/new?q=" + encodeURIComponent(prompt);
}
