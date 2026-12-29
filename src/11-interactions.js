// =====================================================================
// 5. Interactions
// =====================================================================
// Capture that sorts itself: the block is guessed while he types, from the words of what he filed before (his own items,
// done ones included) and a few seed words. A chip he taps wins until the item is saved. No signal: Praktisk.
const SEED = {
  hus: "reparer fiks skru mal maling vask rengør ryd oprydning hylde lampe pære have bor vindue dør køkken bad badeværelse sofa møbel saml cykel dæk kæde lim repair fix clean paint hang build mount drill shelf garden",
  fremtid: "overvej reflekter beslut idé ide mål karriere pension invester investering fremtid strategi drøm vision consider decide idea goal career future reflect strategy dream",
};
const words = t => (t.toLowerCase().replace(/\(\d+\s*m\)/g," ").match(/[a-zæøåéü]{3,}/g)||[]);
function guessBlock(text){
  const w=words(text); if(!w.length) return "praktisk";
  if(looksLikeApp(text)) return "app";   // ideas for Overblik itself: their own list
  const score={praktisk:0,hus:0,fremtid:0}, seen={praktisk:{},hus:{},fremtid:{}}, n={praktisk:0,hus:0,fremtid:0};
  allItems().forEach(i=>{ if(!seen[i.block]) return; n[i.block]++; new Set(words(i.text)).forEach(x=>{ seen[i.block][x]=(seen[i.block][x]||0)+1; }); });
  w.forEach(x=>{ BLOCKS.forEach(b=>{ if(seen[b][x]) score[b]+=seen[b][x]/(n[b]+1)*3;   // his own filing counts most
    if(SEED[b] && SEED[b].split(" ").some(k=>x===k||(k.length>=5&&x.startsWith(k)))) score[b]+=1; }); });
  const best=BLOCKS.reduce((a,b)=>score[b]>score[a]?b:a,"praktisk");
  return score[best]>score.praktisk ? best : "praktisk";
}
// App feedback (10 Dec): all three "ideas" captured from 17 Nov to 10 Dec were feedback on the app, filed under Idé. Besides the
// words app, feature and improvement, a sentence that reports or asks ("I tried to", "I would like to be able to", "should",
// "keeps", "can't") about a part of the app (tab, button, field, push, log, event, calendar, sync) is guessed as an App idea.
function looksLikeApp(text){
  const t=String(text||"").replace(/[’]/g,"'");
  if(/\b(app|appen|feature|features|improvement|overblik|bug)\b/i.test(t)) return true;
  return /\b(i tried|tried to|i want to be able|i need to be able|i would like to|i would like the|i'd like to|we need to|need to show|should be able|should be|should show|shouldn't|should just|it didn't|didn't look|doesn't|isn't|keeps|can't|cannot|no option|no way to|if i log)\b/i.test(t)
    && /\b(tab|tabs|button|push|field|screen|page|today|tomorrow|log|logged|logging|event|events|calendar|sync|synced|click|clicked|tap|tapped|deselect|plan|block|blocks|overview|week overview|courts|recurring|capture|packing list|schedule)\b/i.test(t);
}
let chipByHand=false;
// Backlog folded by default, remembered per device. Tapping an item's text edits it (words and block); the box marks it done.
let backlogOpen=ls.get("overblik.backlogOpen",false), appsOpen=ls.get("overblik.appsOpen",false), editing=null, editWhere="list";   // editWhere (13 Dec): "list" on the To-dos page, "day" under an agenda block on Today
document.getElementById("a-toggle").addEventListener("click",()=>{ appsOpen=!appsOpen; ls.set("overblik.appsOpen",appsOpen); render(); });
document.querySelector(".wrap").addEventListener("click",e=>{
  const c=e.target.closest("button[data-evcancel]"); if(!c) return;
  const ev=events.items.find(x=>x.id===c.dataset.evcancel); if(!ev) return;
  ev.cancelled=true; ev.updated=new Date().toISOString(); events.dirty=true; ls.set("overblik.events",events); if(prepFor&&prepFor.id===ev.id) prepFor=null; render(); sync("event");
});
document.getElementById("b-toggle").addEventListener("click",()=>{ backlogOpen=!backlogOpen; ls.set("overblik.backlogOpen",backlogOpen); render(); });
document.querySelector(".wrap").addEventListener("click",e=>{ if(!e.target.closest("#i-stale")) return;   // open the backlog at the first stale item
  backlogOpen=true; ls.set("overblik.backlogOpen",true); render(); const t=document.querySelector("#backlog li.tri, #groups li.tri"); if(t) t.scrollIntoView({block:"center"}); });
document.querySelector(".wrap").addEventListener("click",e=>{
  const ed=e.target.closest("button[data-edit]"); if(ed){ const w=ed.dataset.where||editPlace(ed.dataset.edit); if(editing===ed.dataset.edit&&editWhere===w){ editing=null; render(); return; } editing=ed.dataset.edit; editWhere=w; render(); const f=document.getElementById("e-text"); if(f) f.focus(); return; }
  if(e.target.closest("#e-cancel")){ editing=null; render(); return; }
  const rc=e.target.closest("button[data-rc]");
  if(rc){   // a repeating item that keeps not getting done: keep it, halve how often, or drop it
    const it=items.find(i=>i.id===rc.dataset.rc); if(!it) return; const ts=new Date().toISOString();
    if(rc.dataset.v==="less"){ it.repeat=it.repeat*2; it.due=ymd(now()); }
    else if(rc.dataset.v==="drop"){ delete it.repeat; delete it.due; it.done=ts; }
    else it.due=ymd(now());
    it.updated=ts; meta.dirty=true; saveLocal(); render(); sync(rc.dataset.v==="drop"?"done":"edit"); return;
  }
  if(e.target.closest("#e-save")){
    const it=items.find(i=>i.id===editing), text=document.getElementById("e-text").value.trim(), b=document.getElementById("e-block").value, rv=document.getElementById("e-repeat").value, ov=document.getElementById("e-on").value;
    const r=rv==="wd"?1:(+rv||null), on=rv==="wd"?WORKDAYS:((r===7||r===14)&&ov?[ov]:null), same=(x,y)=>JSON.stringify(x||null)===JSON.stringify(y||null);
    const pjEl=document.getElementById("e-project"), pv=pjEl?pjEl.value:((it&&it.project)||""), pjWas=(it&&it.project)||"";   // R7
    const bv=(document.getElementById("e-by")||{}).value||"", byWas=it?(it.by||((!it.noby&&(tri(it)||{}).deadline)||"")):"";
    const rd=(document.getElementById("e-rd")||{}).value||"", rt=(document.getElementById("e-rt")||{}).value||"", rWas=it&&it.remind?it.remind.date+"|"+(it.remind.time||""):"|", rNow=rd?rd+"|"+rt:"|";   // 18 Dec
    editing=null;
    if(it && text && (rNow!==rWas || text!==it.text || b!==it.block || r!==(it.repeat||null) || !same(on,it.on) || bv!==byWas || pv!==pjWas)){
      if(b!==it.block){ it.nosuggest=true; delete it.sorted; }   // his own choice of block stays (26 Dec)
      it.text=text; it.block=b; if(b==="note"){ delete it.repeat; delete it.due; delete it.on; delete it.by; }
      if(rNow!==rWas) setRemind(it, b==="note"||b==="app"?"":rd, rt); else if(it.remind && !BLOCKS.includes(b)) setRemind(it,"");
      if(pv!==pjWas){ if(pv){ it.project=pv; delete it.noproject; } else { delete it.project; it.noproject=true; } }
      if(bv!==byWas){ if(bv){ it.by=bv; delete it.noby; } else { delete it.by; it.noby=true; } }
      if(r!==(it.repeat||null) || !same(on,it.on)){ if(r){ it.repeat=r; if(on) it.on=on; else delete it.on; it.due=firstOn(it.due&&it.due>ymd(now())?it.due:ymd(now()),on); delete it.norepeat; } else { delete it.repeat; delete it.due; delete it.on; it.norepeat=true; } }
      it.updated=new Date().toISOString(); meta.dirty=true; saveLocal(); bookDue(now()); render(); sync("edit"); }
    else render();
  }
});
const showBlock = b => { block=b; document.querySelectorAll(".capture .chip").forEach(x=>x.setAttribute("aria-pressed",String(x.dataset.block===b))); renderCapKind(); renderEvents(); syncCap(); };
document.getElementById("cap").addEventListener("input",e=>{   // R2: to-do, event, app idea or note; an emptied box starts over
  if(!e.target.value.trim() && chipByHand && !convertFrom) chipByHand=false;
  if(!chipByHand) block=capGuess(e.target.value); syncBell(e.target.value); showBlock(block); });
Object.entries(EV_FIELDS).forEach(([k,id])=>document.getElementById(id).addEventListener("input",e=>{ evHand[k]=e.target.value||""; renderEvents(); }));
const capDone = () => { const inp=document.getElementById("cap"); inp.value=""; evHand={}; syncBell(""); document.getElementById("ev-cal").value="Transport"; chipByHand=false; capMenu=false; showBlock(capGuess("")); render(); inp.focus(); };
document.querySelector(".wrap").addEventListener("click",ev=>{   // + Prep: what he adds next is a to-do for that event, due the day before
  if(ev.target.closest("#prep-done")){ prepFor=null; renderEvents(); return; }
  const b=ev.target.closest("button[data-prep]"); if(!b) return; const e=events.items.find(x=>x.id===b.dataset.prep); if(!e) return;
  stepFor=null; prepFor={ id:e.id, title:e.title, date:e.date, until:new Date(now().getTime()+10*60000).toISOString() };
  if(!BLOCKS.includes(block)){ chipByHand=false; capMenu=false; showBlock(capGuess(document.getElementById("cap").value)); }
  window.scrollTo(0,0); renderEvents(); document.getElementById("cap").focus();
});
// Wishes of 26 and 28 Nov: on the iPhone the page jumped while he typed, first to the bottom, then (after a fix that scrolled
// the box back into view on every keyboard resize and keystroke, and so fought iOS's own scrolling) up and down. The app
// no longer scrolls by itself while he types; render() keeps the page from getting shorter and keeps the scroll position
// while a text field has focus, and html and body no longer have a fixed height.
document.querySelectorAll(".capture .chip").forEach(c=>c.addEventListener("click",()=>{ chipByHand=true; capMenu=false; showBlock(c.dataset.block); document.getElementById("cap").focus(); }));
// R2: the label under the box says the guess; a tap opens the choices the six chips offered before, a tap elsewhere closes them
document.getElementById("cap-kind").addEventListener("click",()=>{ capMenu=!capMenu; renderCapKind(); syncCap(); });
document.addEventListener("click",e=>{ if(capMenu && !e.target.closest(".capture")){ capMenu=false; renderCapKind(); syncCap(); } });
document.getElementById("cap-form").addEventListener("submit",e=>{
  e.preventDefault(); const inp=document.getElementById("cap"); const text=inp.value.trim(); if(!text) return;
  const ts=new Date().toISOString(), bell=capBell&&BLOCKS.includes(block)?rmParts():null;
  if(bell && isPast({ date:bell.date, time:bell.time||remindDefault(bell.date) })){ renderEvents(); document.getElementById("rm-time").focus(); return; }   // said in amber; the text stays
  if(block==="event"){
    const v=evParts(), miss=evMissing(v);
    if(miss){ renderEvents(); const f=EV_FIELDS[miss[0]]; if(f) document.getElementById(f).focus(); return; }   // the line says what is missing; the text stays
    const cal=document.getElementById("ev-cal");
    if(cal.value==="OOO"){ ooo.items.push({ id:uid(), date:v.date, start:v.start, end:v.end, why:v.title||null, created:ts, updated:ts }); ooo.dirty=true; ls.set("overblik.ooo",ooo);
      capDone(); sync("ooo"); return; }
    events.items.push({ id:uid(), title:v.title, calendar:cal.value, date:v.date, start:v.start, end:v.end, ...(v.until?{ until:v.until }:{}), ...(capBell?{ alert:true }:{}), created:ts, updated:ts }); events.dirty=true; ls.set("overblik.events",events); finishConvert();
    capDone(); sync("event"); return;
  }
  if(block==="idea"){ tbAddIdea(text, "Captured in Overblik"); inp.value=""; chipByHand=false; capMenu=false; showBlock(capGuess("")); render(); inp.focus(); capSaid("Kept as an idea, for Saturday's Tankebænken."); tbSync(); return; }
  if(block==="grocery"){ grAdd(text); inp.value=""; chipByHand=false; capMenu=false; showBlock(capGuess("")); render(); inp.focus(); capSaid("On the grocery list."); sync("groceries"); return; }
  if(block==="note"){   // R2: kept as it was typed; Claude's triage or a tap in Notes may file it later
    items.push({ id:uid(), text, block:"note", created:ymd(now()), updated:ts, done:null }); meta.dirty=true; saveLocal(); inp.value="";
    chipByHand=false; capMenu=false; showBlock(capGuess("")); render(); inp.focus(); capSaid("Kept as a note. Claude reads it this evening and files it if there is something to do."); sync("note"); return; }
  const every=parseRepeat(text), pf=prepFor&&BLOCKS.includes(block)&&now()<=new Date(prepFor.until)?prepFor:null;
  const sf=stepFor&&BLOCKS.includes(block)&&now()<=new Date(stepFor.until)&&projById(stepFor.id)?stepFor:null;   // R7: + Step
  const by=BLOCKS.includes(block)&&!every?((bell?parseBy:dueWords)(text, ymd(now()))||(pf?prepBy(pf.date):null)):null;
  const byHand=chipByHand;
  items.push({ id:uid(), ...(byHand&&CALM?{ hand:true }:{}), text:bell?rmText(text):text, ...(bell?{ remind:{ date:bell.date, time:bell.time, at:ts } }:{}), block, created:ymd(now()), updated:ts, done:null, ...(by?{by}:{}), ...(pf?{ prep:{ id:pf.id, title:pf.title, date:pf.date } }:{}), ...(sf?{ project:sf.id }:{}), ...(every?{ repeat:every.repeat, ...(every.on?{on:every.on}:{}), due:firstOn(ymd(now()),every.on) }:{}) }); meta.dirty=true; saveLocal(); inp.value=""; render();
  if(pf) prepFor.until=new Date(now().getTime()+10*60000).toISOString();
  if(sf) stepFor.until=new Date(now().getTime()+10*60000).toISOString();
  chipByHand=false; capMenu=false; syncBell(""); showBlock(capGuess("")); inp.focus();
  bookDue(now()); render(); saidTodo(items[items.length-1]);
  sync(bell?"reminder":"add");
});
document.querySelector(".wrap").addEventListener("click",e=>{
  const btn=e.target.closest("button[data-id]"); if(!btn) return;
  const it=items.find(i=>i.id===btn.dataset.id); if(!it) return;
  const ts=new Date().toISOString(), today=ymd(now());
  if(it.repeat && !it.done){
    if(it.last && it.last.slice(0,10)===today && it.prevDue!==undefined){ it.due=it.prevDue; it.last=it.prevLast||null; it.count=Math.max(0,(it.count||1)-1); delete it.prevDue; delete it.prevLast; remindFollow(it,false); }
    else { it.prevDue=it.due||today; it.prevLast=it.last||null; it.last=ts; it.count=(it.count||0)+1; it.due=nextDue(today,it.repeat,it.on); remindFollow(it,true); }
  } else it.done = it.done ? null : ts;
  it.updated=ts; meta.dirty=true; saveLocal();
  sessionTick(it, !!it.done || (it.repeat && it.last && it.last.slice(0,10)===today));   // a running session time-stamps the tick (5 Dec)
  const d=todayCard||templateDay(now()), nm=now().getHours()*60+now().getMinutes();   // an agenda block that has started logs its items
  ((d&&d.events)||[]).filter(x=>x.kind==="block"&&x.block===it.block&&(toMin(x.start)<=nm||logEarly.has(ymd(now())+"|"+logKey(x)))).forEach(x=>logAgenda(ymd(now()),x));   // or one opened early (13 Dec)
  render(); sync(it.done?"done":"undo");
});
document.querySelector(".wrap").addEventListener("click",ev=>{   // Log early (13 Dec): open or close a later row's log
  const b=ev.target.closest("button[data-early]"); if(!b) return; const k=b.dataset.early;
  if(logEarly.has(k)) logEarly.delete(k); else logEarly.add(k); render();
});
const rowOf = k => { const date=k.slice(0,10), key=k.slice(11), d=withTraining(dayFor(date)||{events:[]}, date); return { date, e:(d.events||[]).find(x=>logKey(x)===key) }; };
document.querySelector(".wrap").addEventListener("click",ev=>{   // log a block: Done, Partly or Skipped; the same tap again clears it
  const btn=ev.target.closest("button[data-log]"); if(!btn) return;
  const { date, e }=rowOf(btn.dataset.log); if(!e) return;
  const cur=((logBook.days[date]||{})[logKey(e)])||{}, st=btn.dataset.st;
  logEarly.add(date+"|"+logKey(e));   // a row later today stays open when its choice is cleared (13 Dec)
  if(cur.status===st){ setLog(date, e, { status:null, why:null }); if(e.kind==="block") logAgenda(date,e); }
  else setLog(date, e, { status:st, why: st==="skipped" ? (cur.why||null) : null });
  render(); sync("log");
});
document.querySelector(".wrap").addEventListener("click",ev=>{   // why it was skipped: one tap; the same tap again clears it, the three come back
  const btn=ev.target.closest("button[data-why]"); if(!btn) return;
  const { date, e }=rowOf(btn.dataset.why); if(!e) return;
  const cur=((logBook.days[date]||{})[logKey(e)])||{};
  setLog(date, e, { why: cur.why===btn.dataset.w ? null : btn.dataset.w }); render(); sync("log");
});
document.querySelector(".wrap").addEventListener("change",ev=>{   // the optional note, saved when he leaves the field
  const inp=ev.target.closest("input[data-lognote]"); if(!inp) return;
  const { date, e }=rowOf(inp.dataset.lognote); if(!e) return;
  setLog(date, e, { note: inp.value.trim()||null }); sync("log");
});
document.querySelector(".wrap").addEventListener("click",e=>{ const b=e.target.closest("button[data-ooocancel]"); if(!b) return;
  const o=ooo.items.find(x=>x.id===b.dataset.ooocancel); if(!o) return; o.cancelled=true; o.updated=new Date().toISOString(); ooo.dirty=true; ls.set("overblik.ooo",ooo); render(); sync("ooo"); });
document.querySelector(".wrap").addEventListener("click",e=>{   // set or take back an out of office for the work calendar
  const b=e.target.closest("button[data-ooo]"); if(!b) return; const [date,start,end]=b.dataset.ooo.split("|");
  const o=(((tomorrowCard||previewCard)&&(tomorrowCard||previewCard).ooo)||[]).find(x=>x.date===date&&x.start===start); oooToggle(date, start, end, o?(o.for||[]).join(", "):null);
});
document.querySelector(".wrap").addEventListener("click",e=>{   // pick or drop an option for its date
  const btn=e.target.closest("button[data-opt]"); if(!btn) return;
  const k=btn.dataset.opt; if(choices.options[k]) delete choices.options[k]; else choices.options[k]="yes";
  choices.dirty=true; ls.set(LS.choices,choices); render(); sync("choice");
});
document.querySelector(".wrap").addEventListener("click",ev=>{   // a tap on one of Claude's suggestions
  const b=ev.target.closest("button[data-tri]"); if(!b) return; const it=items.find(i=>i.id===b.dataset.tri); if(!it) return;
  const v=b.dataset.v, ts=new Date().toISOString(), t=tri(it)||{};
  if(v==="no") it.nosuggest=true;
  else if(v==="app") it.block="app";
  else if(v.startsWith("block:")) it.block=v.slice(6);
  else if(v==="merge"){ it.done=ts; it.merged=t.duplicate_of; }
  else if(v==="drop"){ it.done=ts; it.dropped=true; }
  else if(v==="later"){ const d=new Date(now()); d.setDate(d.getDate()+28); it.due=ymd(d); it.later=true; }
  else if(v==="pack"){ convertFrom=it.id; pkOpen=true; ls.set("overblik.pkOpen",true); showPage("todos"); renderPacking(); pkEditing=null; pkFill(packSuggest(it.text, [...document.getElementById("pk-for").options].map(o=>o.value))); document.getElementById("pk-sec").scrollIntoView({block:"start"}); document.getElementById("pk-item").focus(); return; }
  else if(v==="event"){ convertFrom=it.id; const c=document.getElementById("cap"); c.value=it.text; chipByHand=true; showBlock("event"); window.scrollTo(0,0); c.focus(); return; }
  it.updated=ts; meta.dirty=true; saveLocal(); render(); sync("triage");
});
// an item turned into a packing rule or an event is done once the rule or event is made
function finishConvert(){ if(!convertFrom) return; const it=items.find(i=>i.id===convertFrom); convertFrom=null; if(!it||it.done) return; it.done=new Date().toISOString(); it.updated=it.done; meta.dirty=true; saveLocal(); }
document.querySelector(".wrap").addEventListener("click",ev=>{   // a morning workout to the afternoon (his wish of 26 Nov); again takes it back
  const b=ev.target.closest("button[data-pm]"); if(!b) return; const [date,start,...nm]=b.dataset.pm.split("|"), name=nm.join("|");
  const card=[todayCard,tomorrowCard,previewCard].find(c=>c&&c.date===date); const e=card&&(card.events||[]).find(x=>x.start===start&&x.name===name); if(!e||!e.pm) return;
  const id=pmId(e,date), i=accepts.items.findIndex(x=>x.id===id);
  if(i>=0) accepts.items.splice(i,1);
  else accepts.items.push({ id, plan_id:"pm", calendar:e.pm.calendar, uid:e.pm.uid, title:e.name, date, from:e.pm.from, to:e.pm.to, at:new Date().toISOString() });
  accepts.dirty=true; ls.set(LS.accepts,accepts); render(); sync("accept");
});
document.querySelector(".wrap").addEventListener("click",ev=>{   // theme sessions (5 Dec)
  const st=ev.target.closest("button[data-sstart]");
  if(st){ if(activeSession()) return; putSession({ id:uid(), theme:st.dataset.sstart, start:new Date().toISOString(), end:null, ticks:[] }); sessMore=false; if(page!=="today") showPage("today"); else render(); sync("session"); window.scrollTo(0,0); return; }
  if(ev.target.closest("#s-stop")){ const x=activeSession(); if(!x) return; const ticks=x.ticks||[];
    if(!ticks.length && new Date()-new Date(x.start)<5*6e4) putSession({...x, deleted:true});   // started by mistake
    else putSession({...x, end:new Date().toISOString()});
    render(); sync("session"); return; }
  if(ev.target.closest("#s-more")){ sessMore=!sessMore; render(); return; }
  if(ev.target.closest("#s-logo")){ sessLogOpen=true; render(); return; }
  if(ev.target.closest("#s-logx")){ sessLogOpen=false; render(); return; }
});
document.querySelector(".wrap").addEventListener("submit",ev=>{ const f=ev.target.closest("#s-log"); if(!f) return; ev.preventDefault();
  const date=ymd(now()), theme=document.getElementById("s-theme").value, a=document.getElementById("s-from").value, b=document.getElementById("s-to").value;
  if(!HHMM.test(a)||!HHMM.test(b)||a>=b||!THEMES[theme]) return;
  const start=new Date(date+"T"+a+":00"), end=new Date(date+"T"+b+":00");
  const ticks=items.filter(i=>THEMES[theme].blocks.includes(i.block)&&i.done&&!i.dropped&&new Date(i.done)>=start&&new Date(i.done)<=new Date(end.getTime()+6e4))
    .map(i=>({id:i.id, at:i.done})).sort((x,y)=>x.at.localeCompare(y.at));
  putSession({ id:uid(), theme, start:start.toISOString(), end:end.toISOString(), ticks, manual:true }); sessLogOpen=false; document.activeElement&&document.activeElement.blur(); render(); sync("session"); });
document.querySelector(".wrap").addEventListener("click",ev=>{   // Move or drop later today (5 Dec)
  const t=ev.target.closest("button[data-mv],button[data-mvto],button[data-mvdrop],button[data-mvundo]"); if(!t) return;
  if(t.dataset.mv!==undefined){ moveOpen=t.dataset.mv||null; render(); return; }
  if(t.dataset.mvundo){ accepts.items=accepts.items.filter(x=>x.id!==t.dataset.mvundo); accepts.dirty=true; ls.set(LS.accepts,accepts); render(); sync("accept"); return; }
  const parts=(t.dataset.mvto||t.dataset.mvdrop).split("|"), date=parts[0], start=parts[1];
  const name=t.dataset.mvto?parts.slice(2,-2).join("|"):parts.slice(2).join("|");
  const card=[todayCard,eveningToday,tomorrowCard,previewCard].find(c=>c&&c.date===date&&(c.events||[]).some(x=>x.start===start&&x.name===name));
  const e=card&&card.events.find(x=>x.start===start&&x.name===name); if(!e||!e.uid||!e.at) return;
  const item={ id:todayMoveId(date,e), plan_id:"today", calendar:e.calendar, uid:e.uid, title:e.name, date, from:e.at, at:new Date().toISOString() };
  if(t.dataset.mvto) item.to={ date, start:parts[parts.length-2], end:parts[parts.length-1] }; else { item.drop=true; item.to=null; }
  accepts.items=accepts.items.filter(x=>x.id!==item.id).concat([item]); moveOpen=null;
  accepts.dirty=true; ls.set(LS.accepts,accepts); render(); sync("accept");
});
document.querySelector(".wrap").addEventListener("click",e=>{   // accept the suggested (first) slot of every open proposal in one tap
  if(!e.target.closest("#acc-all")||!tomorrowCard) return; const c=tomorrowCard, at=new Date().toISOString();
  (c.proposals||[]).forEach(p=>{ if(!(p.action==="move"&&p.uid&&(p.slots||[]).length)) return; const id=acceptId(c,p); if(accepts.items.some(x=>x.id===id)) return; const s=p.slots[0];
    accepts.items.push({ id, plan_id:c.plan_id, calendar:p.calendar, uid:p.uid, title:p.what, date:p.date, from:p.from, to:{date:s.date,start:s.start,end:s.end}, at }); });
  accepts.dirty=true; ls.set(LS.accepts,accepts); render(); sync("accept");
});
document.querySelector(".wrap").addEventListener("click",e=>{   // accept a slot of a proposal, or take it back
  const btn=e.target.closest("button[data-acc]"); if(!btn||!tomorrowCard) return;
  const [pi,si]=btn.dataset.acc.split("|").map(Number), c=tomorrowCard, p=(c.proposals||[])[pi], s=p&&p.slots[si]; if(!s) return;
  const id=acceptId(c,p), old=accepts.items.find(x=>x.id===id);
  accepts.items=accepts.items.filter(x=>x.id!==id);
  if(!(old && old.to.date===s.date && old.to.start===s.start))
    accepts.items.push({ id, plan_id:c.plan_id, calendar:p.calendar, uid:p.uid, title:p.what, date:p.date, from:p.from, to:{date:s.date,start:s.start,end:s.end}, at:new Date().toISOString() });
  accepts.dirty=true; ls.set(LS.accepts,accepts); render(); sync("accept");
});
document.querySelector(".wrap").addEventListener("submit",e=>{   // add a thing to bring on one date (1 Dec)
  const f=e.target.closest("form[data-pkadd]"); if(!f) return; e.preventDefault();
  const inp=f.querySelector("input"), item=inp.value.trim(); if(!item) return; const ts=new Date().toISOString();
  packing.rules.push({ id:uid(), item, for:"Extra", date:f.dataset.pkadd, created:ts, updated:ts }); packing.dirty=true; ls.set("overblik.packing",packing);
  inp.value=""; inp.blur(); render(); sync("packing");
});
document.querySelector(".wrap").addEventListener("click",e=>{   // tick a packed item; synced to every device (12 Dec)
  const btn=e.target.closest("button[data-pack]"); if(!btn) return;
  const date=btn.dataset.pack.slice(0,10), k=btn.dataset.pack.slice(11);   // "YYYY-MM-DD/for|item"
  const days=prunePack(packTicks.days); (days[date]=days[date]||{})[k]={ on:!packed(date,k), at:new Date().toISOString() };
  packTicks={ days, dirty:true }; ls.set(LS.pack,packTicks); render(); sync("pack");
});
// setup panel
const setup=document.getElementById("setup");
function openSetup(){ setup.hidden=false; document.getElementById("s-owner").value=cfg.owner; document.getElementById("s-repo").value=cfg.repo; document.getElementById("s-branch").value=cfg.branch; document.getElementById("s-token").value=cfg.token; document.getElementById("s-tbrepo").value=cfg.tbRepo||"tankebaenken-data"; document.getElementById("s-msg").textContent=""; refreshPush(); }
document.getElementById("status").addEventListener("click",openSetup);
document.getElementById("f-setup").addEventListener("click",openSetup);
document.getElementById("s-close").addEventListener("click",()=>{ setup.hidden=true; });
document.getElementById("s-save").addEventListener("click",async()=>{
  cfg={ owner:document.getElementById("s-owner").value.trim(), repo:document.getElementById("s-repo").value.trim()||"overblik-data", branch:document.getElementById("s-branch").value.trim()||"main", token:document.getElementById("s-token").value.trim(), tbRepo:document.getElementById("s-tbrepo").value.trim()||"tankebaenken-data" };
  ls.set(LS.cfg,cfg); const msg=document.getElementById("s-msg");
  if(!configured()){ msg.textContent="user, repo and token are all needed"; return; }
  msg.textContent="testing…"; await sync("setup");
  msg.textContent = meta.dirty ? "could not reach the repo (check token scope and repo name)" : "connected"; if(!meta.dirty) setTimeout(()=>{ setup.hidden=true; },600);
});
