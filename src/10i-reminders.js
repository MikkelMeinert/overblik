// =====================================================================
// Reminders (18 Dec 2026; his words: "if I log something I really need to do, it needs to be something I can trust to show
// up AND push a reminder to me", only for what is important). The bell is a flag on a to-do, never a kind of its own:
//   item.remind = { date, time, at }     time null: the day's `remind_at` in week_ahead.json (17:00, or after sport)
// Two systems act on it. The calendar writer makes an event in Info with an alert, so the phone itself goes off; unticked, it
// comes back the next day. The planner's evening runs push what is still open ten minutes after its time.
// reminders.json, written by the calendar writer alone, says what is really in the calendar; only that makes a reminder
// read "Set" here. An event he captures can carry the bell too (`alert`): the alert is at its start.
// =====================================================================
let remindCard = ls.get("overblik.reminders", null);
const REMIND_AT = "17:00", REMIND_MORNING = "07:30", REMIND_EVENING = "19:00";
async function loadReminders(){ try{ const r=await ghGet("reminders.json"); remindCard=r.missing?null:JSON.parse(r.text); ls.set("overblik.reminders",remindCard); }catch(e){ /* offline: keep the last */ } }
const remindDefault = date => { const d=((aheadCard&&aheadCard.days)||[]).find(x=>x.date===date); return d&&HHMM.test(d.remind_at||"") ? d.remind_at : REMIND_AT; };
const hasRemind = i => !!(i.remind && i.remind.date) && !i.done;
// What the calendar holds for this to-do: null until the writer has confirmed exactly this setting
function remindReal(i){ const c=remindCard&&remindCard.items&&remindCard.items[i.id]; return c&&c.for&&c.for.at===i.remind.at ? c : null; }
function remindWhen(i){ const c=remindReal(i); return c&&!c.gone ? { date:c.date, time:c.time } : { date:i.remind.date, time:i.remind.time||remindDefault(i.remind.date) }; }
const remindLabel = w => `${w.date===ymd(now())?"today":w.date===addDays(ymd(now()),1)?"tomorrow":evLabel(w)} ${w.time}`;
const isPast = w => new Date(`${w.date}T${w.time}:00`)<=now();
function remindState(i){
  const c=remindReal(i), w=remindWhen(i);
  if(c&&c.gone) return { cls:"bad", text:"You removed it from the calendar: no alert. Set it again to get one" };
  if(c) return isPast(w) ? { cls:"late", text:`Went off ${remindLabel(w)} · again tomorrow until you tick it` } : { cls:"ok", text:`Set · ${remindLabel(w)}` };
  const by=writerAt(i.remind.at||i.updated);
  if(now()<new Date(by.getTime()+15*60000)) return { cls:"wait", text:`${remindLabel(w)} · in your calendar by ${clock(by.toISOString())}` };
  return { cls:"bad", text:`${remindLabel(w)} · NOT confirmed in your calendar${navigator.onLine&&!meta.dirty?"":", this device is not synced"}. Set an alarm yourself if it matters` };
}
function setRemind(it, date, time){ const ts=new Date().toISOString();
  if(date){ it.remind={ date, time:time||null, at:ts }; delete it.noremind; } else { delete it.remind; it.noremind=true; }
  it.updated=ts; meta.dirty=true; saveLocal(); }
function remindFollow(it, ticked){   // a repeating to-do: its reminder goes to the next date with it, and back with an undo
  if(ticked && it.remind){ it.prevRemind=it.remind; it.remind={ date:it.due, time:it.remind.time||null, at:new Date().toISOString() }; }
  else if(!ticked && it.prevRemind){ it.remind={ ...it.prevRemind, at:new Date().toISOString() }; delete it.prevRemind; }
}
// ---- capture. The bell turns itself on for words that ask for it, and for something to do at a clock time on a day
// ("Ring til farmor i morgen kl 19"); a tap on it overrules the guess either way until the box is emptied.
let capBell=false, bellByHand=false, rmHand={};
const ASKS = /^\s*!|!!|!\s*$|\b(remind me|reminder|don'?t forget|must not forget|alarm)\b|(^|[^a-zæøå])(husk|påmind|påmindelse|glem ikke|må ikke glemme)(?![a-zæøå])/i;
const REL = /(^|[\s,])(?:i\s?overmorgen|day after tomorrow|i\s?morgen(?:\s+(?:tidlig|formiddag|eftermiddag|aften))?|tomorrow(?:\s+(?:morning|afternoon|evening|night))?|i\s?dag|i\s?aften|today|tonight|this evening)(?=$|[\s,.!])/i;
const CLOCK = /(^|[\s,])(?:kl\.?\s*|klokken\s+|at\s+)(\d{1,2})(?:[:.](\d{2}))?(?=$|[\s,.!])|(^|[\s,])(\d{1,2}):(\d{2})(?=$|[\s,.!])/i;
const WEIGHS = /(^|[^a-zæøå])(important|urgent|asap|vigtigt?|haster)(?![a-zæøå])/i;   // counts only on something to do: a thought may call things important too
const asksRemind = t => ASKS.test(t.replace(/[’]/g,"'")) || (WEIGHS.test(t) && capWords(t).length<=WEAK_MAX && hasAction(t.replace(WEIGHS," ").replace(/^[\s:,.-]+/,"")));
function oneTime(text){   // a verb first, a day and one clock time, not a span: something to do then, not a place to be
  const p=parseEvent(text); return !!(p && p.dated && VERBS.has(firstWord(text)) && !/\d\s*(?:-|–|til|to)\s*(?:kl\.?\s*)?\d/i.test(text)); }
const bellGuess = t => !looksLikeApp(t) && !(looksLikeGrocery(t) && !asksRemind(t)) && (asksRemind(t) || oneTime(t));
function rmParts(){   // the day and time the words give; a field he changed keeps his value
  const text=document.getElementById("cap").value, t=text.toLowerCase(), p=parseEventParts(text)||{}, rep=parseRepeat(text);
  let time=p.start||null;
  if(!time && /\b(morning|om morgenen|morgen tidlig|i morgen formiddag)\b/.test(t)) time=REMIND_MORNING;
  if(!time && /\b(i\s?aften|aften|tonight|evening)\b/.test(t)) time=REMIND_EVENING;
  let date=(p.dated||p.date?p.date:null) || (rep?firstOn(ymd(now()),rep.on):null) || parseBy(text, ymd(now())) || (prepFor?prepBy(prepFor.date):null);
  if(rmHand.date) date=rmHand.date; if(rmHand.time!==undefined) time=rmHand.time||null;
  if(!date || (date===ymd(now()) && !rmHand.date && !p.dated && isPast({ date, time:time||remindDefault(date) }))){ const d=ymd(now()); date=isPast({ date:d, time:time||remindDefault(d) })?addDays(d,1):d; }
  return { date, time };
}
const bellWhen = () => { const v=rmParts(); return { date:v.date, time:v.time||remindDefault(v.date) }; };
// "Move e bike tomorrow morning" would still say tomorrow when it goes off: the day and clock words live in the fields instead
const rmText = text => { const s=text.replace(/^\s*!+\s*/,"").replace(/\s*!+\s*$/,"").replace(REL,"$1").replace(CLOCK,"$1").replace(/\s+/g," ").replace(/\s+([,.])/g,"$1").replace(/^[\s,.]+|[\s,]+$/g,""); return s||text.trim(); };
function syncBell(text){   // called on each keystroke, after the kind was guessed
  if(!text.trim()){ capBell=false; bellByHand=false; rmHand={}; return; }
  if(!bellByHand){ capBell=bellGuess(text); if(capBell && !chipByHand && !BLOCKS.includes(block)) block=todoBlock(text); }
}
const todoBlock = t => { const b=guessBlock(t); return BLOCKS.includes(b)?b:"praktisk"; };
function renderBell(){
  const b=document.getElementById("cap-bell"), f=document.getElementById("rm-form"), prev=document.getElementById("ev-prev"); if(!b) return;
  b.setAttribute("aria-pressed",String(capBell)); const on=capBell && BLOCKS.includes(block); f.hidden=!on;
  if(capBell && block==="event" && !prev.classList.contains("miss") && document.getElementById("cap").value.trim()) prev.textContent+=" · alert at the start";
  if(!on) return; const v=rmParts(), w=bellWhen(), past=isPast(w), next=writerAt(now().toISOString());
  const de=document.getElementById("rm-date"), te=document.getElementById("rm-time"); if(document.activeElement!==de) de.value=w.date; if(document.activeElement!==te) te.value=w.time;
  const soon=!past && new Date(`${w.date}T${w.time}:00`)<next;
  prev.classList.toggle("miss", past||soon);
  prev.textContent = past ? "That time has passed" : soon ? `Too soon: the calendar takes it at ${clock(next.toISOString())}, so it goes off just after that`
    : `Alert ${remindLabel(w)}${!v.time&&w.time!==REMIND_AT?" (after sport)":""}, then daily until you tick it`;
}
document.getElementById("cap-bell").addEventListener("click",()=>{ bellByHand=true; capBell=!capBell; const inp=document.getElementById("cap");
  if(capBell && block!=="event" && !BLOCKS.includes(block)){ chipByHand=true; showBlock(todoBlock(inp.value)); } else { renderEvents(); syncCap(); }
  inp.focus(); });
["date","time"].forEach(k=>document.getElementById("rm-"+k).addEventListener("input",e=>{ rmHand[k]=e.target.value; renderEvents(); }));
// ---- on Today, above everything: what must be done today or is overdue, then the next ones in a line
function renderReminders(n){
  const el=document.getElementById("t-rem"); if(!el) return; const today=ymd(n);
  const all=items.filter(hasRemind).map(i=>({ i, w:remindWhen(i), s:remindState(i) })).sort((x,y)=>(x.w.date+x.w.time).localeCompare(y.w.date+y.w.time));
  const must=all.filter(x=>x.i.remind.date<=today||x.s.cls==="bad"), later=all.filter(x=>!must.includes(x));
  el.hidden=!all.length; if(!all.length){ el.innerHTML=""; return; }
  el.innerHTML=(must.length?`<div class="rm-h">Must be done</div><ul class="items">${must.map(({i,s})=>`<li class="item rem ${s.cls}"><button class="box" aria-label="Mark done" data-id="${esc(i.id)}"><svg viewBox="0 0 12 12" fill="none" stroke-width="2"><path d="M2 6.5l2.5 2.5L10 3.5"/></svg></button><button class="txt" data-edit="${esc(i.id)}" data-where="rem" aria-label="Edit">${esc(i.text.replace(/\s*\(\d+\s*m\)/i,""))}<small>${esc(s.text)}</small></button><button class="pick" type="button" data-rmto="${esc(i.id)}">Tomorrow</button></li>${editing===i.id&&editWhere==="rem"?editFormHTML(i):""}`).join("")}</ul>`:"")
    + (later.length?`<div class="rm-l"><b>Later</b> ${later.slice(0,3).map(({i,w,s})=>`<span class="${s.cls}">${esc(i.text.replace(/\s*\(\d+\s*m\)/i,"").slice(0,48))}, ${esc(remindLabel(w))}${s.cls==="ok"?"":" (not set yet)"}</span>`).join(" · ")}${later.length>3?` · ${later.length-3} more`:""}</div>`:"");
}
const remindTag = i => { if(!hasRemind(i)) return ""; const s=remindState(i); return `<span class="rep rm ${s.cls}" title="${esc(s.text)}">${BELL}${esc(remindLabel(remindWhen(i)))}</span> `; };
const BELL = '<svg class="bell-i" viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M8 2a4 4 0 0 0-4 4v3l-1.2 2.2h10.4L12 9V6a4 4 0 0 0-4-4zM6.5 13.2a1.6 1.6 0 0 0 3 0"/></svg>';
// A to-do with a date and no bell is offered one, in one tap
function remindOffer(it){
  if(it.done||it.auto||it.remind||it.noremind||it.repeat||!BLOCKS.includes(it.block)||!urgent(it)) return "";
  const t=ymd(now()), d=byOf(it)<t?(isPast({date:t,time:remindDefault(t)})?addDays(t,1):t):byOf(it), w={ date:d, time:remindDefault(d) }; if(isPast(w)) w.date=addDays(d,1), w.time=remindDefault(w.date);
  return `<li class="edit tri"><span>${byOf(it)<t?"Past its date":"Has a date"}, no reminder</span><span class="acts"><button class="pick" type="button" data-rmset="${esc(it.id)}" data-v="${w.date}">Remind me ${esc(remindLabel(w))}</button><button class="pick" type="button" data-rmset="${esc(it.id)}" data-v="">No</button></span></li>`;
}
document.querySelector(".wrap").addEventListener("click",ev=>{
  const b=ev.target.closest("button[data-rmset],button[data-rmto]"); if(!b) return; const it=items.find(i=>i.id===(b.dataset.rmset||b.dataset.rmto)); if(!it) return;
  if(b.dataset.rmto) setRemind(it, addDays(ymd(now()),1), it.remind&&it.remind.time); else setRemind(it, b.dataset.v, null);
  render(); sync("remind");
});
