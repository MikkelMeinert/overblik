// ---- events captured in the box: "i morgen 10-21 forældre", "fredag kl 14 tandlæge", "22/1 18.30-20 middag"
const DOW = { søndag:0, sunday:0, mandag:1, monday:1, tirsdag:2, tuesday:2, onsdag:3, wednesday:3, torsdag:4, thursday:4, fredag:5, friday:5, lørdag:6, saturday:6 };
const MON = { jan:0, feb:1, mar:2, apr:3, maj:4, may:4, jun:5, jul:6, aug:7, sep:8, okt:9, oct:9, nov:10, dec:11 };
function parseEvent(text, ref){ const p=parseEventParts(text, ref); return p&&p.start&&p.end&&p.date ? { ...p, title:p.title||"Event" } : null; }
const MONRE="(?:jan(?:uar|uary)?|feb(?:ruar|ruary)?|mar(?:ts|ch)?|apr(?:il)?|maj|may|jun(?:i|e)?|jul(?:i|y)?|aug(?:ust)?|sep(?:t|tember)?|okt(?:ober)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?![a-zæøå])";   // a month, not julefrokost
// Several days (26 Dec): "skovtur 3-9 maj", "fra 28. december til 2. januar", "3/5 til 9/5". Returns the parts with `until`, the last day; an all-day event from date to until.
function parseSpan(text, ref){
  const D="(\\d{1,2})", Y="(?:\\s+(\\d{4}))?", TO="\\s*(?:-|til|to|until)\\s*(?:den\\s+|d\\.\\s*)?", PRE="\\s(?:fra\\s+|from\\s+)?(?:den\\s+|d\\.\\s*)?", END="(?=[\\s,.;!?])";
  const t=" "+String(text||"").replace(/[–—]/g,"-")+" ", mon=s=>MON[String(s).toLowerCase().slice(0,3)];
  let m, a;
  if((m=t.match(new RegExp(`${PRE}${D}\\.?(?:\\s*(${MONRE})\\.?${Y})?${TO}${D}\\.?\\s*(${MONRE})\\.?${Y}${END}`,"i")))) a=[+m[1], m[2]?mon(m[2]):mon(m[5]), m[3], +m[4], mon(m[5]), m[6]];
  else if((m=t.match(new RegExp(`${PRE}${D}/(\\d{1,2})(?:/(\\d{4}))?${TO}${D}/(\\d{1,2})(?:/(\\d{4}))?${END}`,"i")))) a=[+m[1], m[2]-1, m[3], +m[4], m[5]-1, m[6]];
  else return null;
  const [d1,m1,y1,d2,m2,y2]=a, make=(y,mo,d)=>{ const x=new Date(y,mo,d,12); return x.getMonth()===mo?x:null; };
  let ye=y2?+y2:y1?+y1+(m2<m1?1:0):ref.getFullYear(), e=make(ye,m2,d2), s=make(y1?+y1:m1>m2?ye-1:ye,m1,d1); if(!e||!s) return null;
  if(!y1&&!y2&&ymd(e)<ymd(ref)){ e=make(ye+1,m2,d2); s=make(s.getFullYear()+1,m1,d1); if(!e||!s) return null; }
  if(ymd(e)<=ymd(s) || (e-s)/864e5>60) return null;
  const title=t.replace(m[0]," ").replace(/\s+/g," ").trim().replace(/^[,.:;\-\s]+|[,.:;\-\s]+$/g,"").trim();
  return { date:ymd(s), until:ymd(e), start:"00:00", end:"23:59", title:title?title[0].toUpperCase()+title.slice(1):"", dated:true };
}
function parseEventParts(text, ref){
  // Returns {date, start, end, title, dated} with any part it could not read left null, or null for empty text.
  // A time needs a word before it (kl, kl., klokken, fra, from, at) unless it is HH:MM or a range; one time alone lasts an
  // hour. Without a day the event is today if its start is still ahead, otherwise tomorrow; a weekday is the next one, today
  // included while the start is ahead. Nothing past midnight. Since 10 Dec (his wish of 8 Dec: an event written with "klokken"
  // and a comma was not read): "klokken", a time followed by a comma or a full stop, "fra 13" alone, "den"/"d." before a
  // date, "i aften", a number before a month is never a time, and "på <Place>" goes to the end of the title.
  ref=ref||now(); if(!String(text||"").trim()) return null;
  const span=parseSpan(text, ref); if(span) return span;
  let t=" "+String(text).replace(/[–—]/g,"-").replace(/[’]/g,"'")+" ";
  const take=re=>{ const m=t.match(re); if(m) t=t.replace(m[0]," "); return m; };
  const END=`(?![./]?\\s*${MONRE})(?=[\\s,;!?]|\\.(?:\\s))`, PRE="(?:kl\\.?\\s*|klokken\\s+)";
  const H="(\\d{1,2})(?:[:.](\\d{2}))?", hm=(h,m)=>(+h<24&&+(m||0)<60)?`${String(+h).padStart(2,"0")}:${m||"00"}`:null;
  let start=null, end=null, m;
  if((m=take(new RegExp(`\\s(?:${PRE}|fra\\s+${PRE}?|from\\s+)?${H}\\s*(?:-|til|to)\\s*${PRE}?${H}${END}`,"i")))){ start=hm(m[1],m[2]); end=hm(m[3],m[4]); if(!start||!end||end<=start){ start=end=null; } }
  else if((m=take(new RegExp(`\\s(?:${PRE}|fra\\s+${PRE}?|from\\s+|at\\s+)${H}${END}`,"i"))) || (m=take(new RegExp(`\\s(\\d{1,2})[:](\\d{2})${END}`)))){
    start=hm(m[1],m[2]); if(start){ const e=Math.min(toMin(start)+60, 23*60+59); end=`${String(Math.floor(e/60)).padStart(2,"0")}:${String(e%60).padStart(2,"0")}`; } }
  const day=n=>{ const d=new Date(ref); d.setHours(12,0,0,0); d.setDate(d.getDate()+n); return d; };
  const nowMin=ref.getHours()*60+ref.getMinutes(), ahead=start?toMin(start)>nowMin:true;
  let date=null;
  if(take(/\s(?:i\s?overmorgen|day after tomorrow)(?=[\s,.;])/i)) date=day(2);
  else if(take(/\s(?:i\s?morgen|tomorrow)(?=[\s,.;])/i)) date=day(1);
  else if(take(/\s(?:i\s?dag|i\s?aften|today|tonight)(?=[\s,.;])/i)) date=day(0);
  else if((m=take(/\s(?:den\s+|d\.\s*)?(\d{1,2})[./](\d{1,2})(?:[./](\d{2,4}))?(?=[\s,;])/i))||(m=take(new RegExp(`\\s(?:den\\s+|d\\.\\s*)?(\\d{1,2})\\.?\\s(${MONRE})\\.?(?=[\\s,;])`,"i")))){
    const mo=isNaN(+m[2])?MON[m[2].toLowerCase().slice(0,3)]:+m[2]-1, y=m[3]?(+m[3]<100?2000+ +m[3]:+m[3]):ref.getFullYear();
    let d=new Date(y,mo,+m[1],12); if(d.getMonth()!==mo) return null;
    if(!m[3] && ymd(d)<ymd(ref)) d=new Date(y+1,mo,+m[1],12);
    date=d;
  }
  else if((m=take(/\s(?:på\s|on\s|næste\s|next\s)?(søndag|mandag|tirsdag|onsdag|torsdag|fredag|lørdag|sunday|monday|tuesday|wednesday|thursday|friday|saturday)(?=[\s,.;])/i))){
    let n=(DOW[m[1].toLowerCase()]-ref.getDay()+7)%7; if(n===0&&!ahead) n=7; date=day(n);
  }
  const dated=!!date; if(!date && start) date=day(ahead?0:1);
  const place=take(/\s(?:på|at)\s+([A-ZÆØÅ][\wæøåÆØÅ'-]*(?:\s+[A-ZÆØÅ][\wæøåÆØÅ'-]*)*)/);
  let title=t.replace(/\s(?:kl\.?|klokken|fra|from|på|on|at|den|d\.)(?=\s)/gi," ").replace(/\s*[,;]\s*/g,", ").replace(/(?:,\s*){2,}/g,", ").replace(/\s+/g," ").trim()
    .replace(/^[,.:;\-\s]+|[,.:;\-\s]+$/g,"").trim();
  if(place) title=(title?title+" · ":"")+place[1];
  title=title?title[0].toUpperCase()+title.slice(1):"";
  return { date:date?ymd(date):null, start, end, title, dated };
}
// ---- repeating to-dos: "hver weekend", "every other week", "hver anden søndag", "hver måned", and since 26 Nov
// "hver hverdag / every workday", "hver dag / daily", "every monday", "every other monday". The model: `repeat` is the
// interval in days, `on` (optional) the weekdays it may fall on ("mon".."sun"). Weekend means once, from Saturday.
const WD = "mandag|tirsdag|onsdag|torsdag|fredag|lørdag|søndag|monday|tuesday|wednesday|thursday|friday|saturday|sunday";
const WDKEY = { mandag:"mon", monday:"mon", tirsdag:"tue", tuesday:"tue", onsdag:"wed", wednesday:"wed", torsdag:"thu", thursday:"thu", fredag:"fri", friday:"fri", lørdag:"sat", saturday:"sat", søndag:"sun", sunday:"sun", weekend:"sat" };
const WEEKDAYS = ["sun","mon","tue","wed","thu","fri","sat"], WORKDAYS = ["mon","tue","wed","thu","fri"];
function parseRepeat(text){
  const t=String(text||"").toLowerCase(); let m;
  if(/(hver|alle|every|all)\s+(hverdag|hverdage|arbejdsdag|arbejdsdage|workday|workdays|weekday|weekdays|work\s+day)/.test(t)) return { repeat:1, on:WORKDAYS };
  if(/(hver|every)\s+(dag|day)\b|\b(dagligt|daily)\b/.test(t)) return { repeat:1 };
  if((m=t.match(new RegExp(`(hver|every)\\s+(anden|andet|other|2\\.?)\\s+(uge|weekend|week|${WD})`))) || /every\s+2\s+weeks|biweekly|hver\s+14\.?\s+dag/.test(t))
    return { repeat:14, ...(m&&WDKEY[m[3]]?{ on:[WDKEY[m[3]]] }:{}) };
  if((m=t.match(new RegExp(`(hver|every)\\s+(uge|weekend|week|${WD})`))) || /\b(weekly|ugentlig)/.test(t))
    return { repeat:7, ...(m&&WDKEY[m[2]]?{ on:[WDKEY[m[2]]] }:{}) };
  if(/(hver|every)\s+(måned|month)|\b(monthly|månedlig)/.test(t)) return { repeat:30 };
  return null;
}
// the first date on or after `from` that the repeat may fall on
function firstOn(from, on){ if(!on||!on.length) return from; let d=from; for(let k=0;k<8;k++){ if(on.includes(WEEKDAYS[new Date(d+"T12:00").getDay()])) return d; d=addDays(d,1); } return from; }
// the next date after a done on `from`: a week (or two) on, to its weekday; every workday: the next workday
function nextDue(from, repeat, on){ if(!on||!on.length) return addDays(from, repeat); return firstOn(addDays(from, repeat>=7 ? repeat-6 : 1), on); }
const repeatLabel = i => !i.repeat ? "" : i.repeat===1 ? (i.on&&i.on.length===5?"every workday":"every day")
  : (i.repeat===7?"every ":i.repeat===14?"every other ":`every ${i.repeat} days`) + (i.repeat===7||i.repeat===14 ? (i.on&&i.on.length===1 ? ({mon:"Monday",tue:"Tuesday",wed:"Wednesday",thu:"Thursday",fri:"Friday",sat:"weekend",sun:"Sunday"})[i.on[0]] : "week") : "");
const addDays = (date, n) => { const d=new Date(date+"T12:00"); d.setDate(d.getDate()+n); return ymd(d); };
const daysSince = date => Math.round((new Date(ymd(now())+"T12:00")-new Date(date+"T12:00"))/86400000);
const isDue = i => !i.done && (!i.due || i.due<=ymd(now()));   // a repeating item waits until its next date
const doneOn = (i, date) => (i.done && !i.dropped && i.done.slice(0,10)===date) || (i.repeat && i.last && i.last.slice(0,10)===date);
const evLabel = e => `${new Date(e.date+"T12:00").toLocaleDateString("en-GB",{weekday:"short",day:"numeric",month:"short"}).replace(",","")}`;
// ---- the event form (10 Dec, his wishes of 6 and 8 Dec): with the Event chip on, Day, From and To sit under the box, filled
// from his words as he types; a field he changed by hand keeps his value until the event is saved. What is missing is
// said in amber and Add puts the cursor there. A sent event stays under the box only until the calendar writer has run
// (or five minutes), so it does not linger: the To-dos page lists what is coming up, with its prep.
let evHand = {}, prepFor = null;   // fields set by hand; the event to-dos are being added for {id,title,date,until}
const EV_FIELDS = { date:"ev-date", start:"ev-start", end:"ev-end", until:"ev-until" };
function evParts(){
  const text=document.getElementById("cap").value, p=parseEventParts(text)||{ date:null, start:null, end:null, title:"", dated:false };
  const v={ date:p.date, start:p.start, end:p.end, title:p.title, until:p.until||null };
  Object.keys(EV_FIELDS).forEach(k=>{ if(evHand[k]!==undefined) v[k]=evHand[k]||null; });
  if(v.start && !v.end && evHand.end===undefined){ const e=Math.min(toMin(v.start)+60,23*60+59); v.end=hhmm(e); }
  if(v.until && v.date && v.until<=v.date) v.until=null;
  if(v.until){ v.start="00:00"; v.end="23:59"; }   // several days: all day
  if(v.start && !v.date){ v.date=toMin(v.start)>now().getHours()*60+now().getMinutes()?ymd(now()):ymd(tomorrowOf(now())); }
  return v;
}
function evMissing(v){
  if(!v.title) return ["title","Add what it is"];
  if(!v.date) return ["date","Add a day"];
  if(!v.start) return ["start","Add a time, like “fredag 18.30-20” or the From field"];
  if(!v.end || v.end<=v.start) return ["end","The end must be after the start"];
  if(v.date<ymd(now())) return ["date","That day has passed"];
  return null;
}
// The calendar writer runs at :32 from 06 to 23 (cron-job.org; hourly since 26 Dec, an extra run at :02 does no harm); the work-calendar task at 04:31
// and 16:31. An item counts as sent until the run after it was saved has had a few minutes.
function nextRun(fromIso, slots){   // the first run after fromIso, plus a few minutes for the run itself
  const t=new Date(fromIso), d=new Date(t); d.setSeconds(0,0); d.setMinutes(d.getMinutes()+1);
  for(let k=0;k<2*24*60;k++){ if(slots(d.getHours(),d.getMinutes())) return new Date(d.getTime()+3*60000); d.setMinutes(d.getMinutes()+1); }
  return new Date(t.getTime()+60*60000);
}
const writerAt = iso => nextRun(iso, (h,m)=>h>=6&&h<=23&&m===32);
const workTaskAt = iso => nextRun(iso, (h,m)=>(h===4||h===16)&&m===31);
const justSent = (x, at) => !x.cancelled && now() < new Date(Math.min(at(x.created||x.updated).getTime(), new Date(x.created||x.updated).getTime()+5*60000));
const prepBy = date => { const d=addDays(date,-1); return d<ymd(now())?ymd(now()):d; };
const evWhen = e => e.until ? `to ${evLabel({date:e.until})}, all day` : `${e.start} to ${e.end}`;
function renderEvents(){
  const form=document.getElementById("ev-form"), sel=document.getElementById("ev-cal"), prev=document.getElementById("ev-prev"), text=document.getElementById("cap").value;
  const on=block==="event"; form.hidden=!on; sel.hidden=!on; prev.classList.remove("miss");
  if(on){
    const v=evParts(), miss=text.trim()?evMissing(v):null;
    Object.entries(EV_FIELDS).forEach(([k,id])=>{ const el=document.getElementById(id); if(document.activeElement!==el) el.value=v[k]||""; el.classList.toggle("miss", !!miss&&miss[0]===k); });
    if(!text.trim()) prev.textContent="A day and a time, like “i morgen 10-21 forældre”";
    else if(miss){ prev.textContent=miss[1]; prev.classList.add("miss"); }
    else prev.textContent=`${evLabel(v)} ${v.until?"":"· "}${evWhen(v)} · ${v.title}`;
  } else prev.textContent="";
  renderBell();   // 18 Dec: the reminder's day and time, and what will happen
  const bar=document.getElementById("prep-bar");
  if(prepFor && now()>new Date(prepFor.until)) prepFor=null;
  if(stepFor && now()>new Date(stepFor.until)) stepFor=null;   // R7: + Step on a project
  bar.hidden=!prepFor&&!stepFor;
  if(stepFor&&!prepFor) bar.innerHTML=`<span><b>Step for ${esc(stepFor.name)}</b>: what you add now is a to-do of this project</span><button type="button" id="step-done">Done</button>`;
  if(prepFor) bar.innerHTML=`<span><b>Prep for ${esc(prepFor.title)}</b> · ${esc(evLabel(prepFor))}: what you add now is due ${esc(evLabel({date:prepBy(prepFor.date)}))}</span><button type="button" id="prep-done">Done</button>`;
  const sent=(events.items||[]).filter(e=>!e.theme&&justSent(e,writerAt)).map(e=>({ key:e.date+e.start, html:`<li><span>Sent: ${esc(evLabel(e))} ${esc(evWhen(e))} ${esc(e.title)} · ${esc(e.calendar)}, in your calendar by ${esc(clock(writerAt(e.created).toISOString()))}</span><span class="acts"><button type="button" class="link" data-prep="${esc(e.id)}">+ Prep</button><button type="button" class="link" data-evcancel="${esc(e.id)}">Cancel</button></span></li>` }))
    .concat((ooo.items||[]).filter(o=>justSent(o,workTaskAt)).map(o=>({ key:o.date+o.start, html:`<li><span>Sent: ${esc(evLabel(o))} ${esc(o.start)} to ${esc(o.end)} out of office · work calendar</span><span class="acts"><button type="button" class="link" data-ooocancel="${esc(o.id)}">Cancel</button></span></li>` })));
  document.getElementById("ev-list").innerHTML=sent.sort((x,y)=>x.key.localeCompare(y.key)).map(x=>x.html).join("");
}
// Coming up (To-dos page): the events he captured, from today on, with the to-dos he added to prepare for them.
function comingUp(){
  const today=ymd(now());
  const ev=(events.items||[]).filter(e=>!e.theme&&!e.cancelled&&e.date>=today)   // a booked session (R5) is not an event he captured
.map(e=>({ ...e, kind:"event" }))
    .concat((ooo.items||[]).filter(o=>!o.cancelled&&o.date>=today).map(o=>({ ...o, title:"Out of office"+(o.why?` (${o.why})`:""), kind:"ooo" })));
  return ev.sort((x,y)=>(x.date+x.start).localeCompare(y.date+y.start));
}
function renderComingUp(){
  const el=document.getElementById("cu"), list=comingUp(); document.getElementById("cu-sec").hidden=!list.length; if(!list.length){ el.innerHTML=""; return; }
  document.getElementById("cu-count").textContent=`${list.length}`;
  el.innerHTML=list.map(e=>{
    const prep=items.filter(i=>i.prep&&i.prep.id===e.id), open=prep.filter(i=>!i.done), pend=e.kind==="event"?justSent(e,writerAt)||now()<writerAt(e.created):now()<workTaskAt(e.created);
    return `<li><div class="cu-h"><b>${esc(e.title)}</b><span class="mono">${esc(evLabel(e))} ${esc(e.until?"to "+evLabel({date:e.until}):e.start)}${e.date.slice(0,4)===ymd(now()).slice(0,4)?"":" "+esc(e.date.slice(0,4))}</span></div>`
      + `<div class="cu-m"><span>${e.kind==="ooo"?"work calendar":esc(e.calendar)}${pend?" · on its way to the calendar":""}</span>`
      + (e.kind==="event"?`<button type="button" class="link" data-prep="${esc(e.id)}">+ Prep to-do</button>`:"")
      + (pend?`<button type="button" class="link" data-${e.kind==="ooo"?"ooocancel":"evcancel"}="${esc(e.id)}">Cancel</button>`:"") + `</div>`
      + (prep.length?`<ul class="items">${prep.sort((x,y)=>(!!x.done-!!y.done)||x.created.localeCompare(y.created)).map(it=>`<li class="item${it.done?" done":""}"><button class="box" aria-label="Mark done" data-id="${esc(it.id)}"><svg viewBox="0 0 12 12" fill="none" stroke-width="2"><path d="M2 6.5l2.5 2.5L10 3.5"/></svg></button><button class="txt" data-edit="${esc(it.id)}">${esc(it.text.replace(/\s*\(\d+\s*m\)/i,""))}</button><span class="min">${it.done?"done":`by ${esc(evLabel({date:byOf(it)||prepBy(e.date)}))}`}</span></li>`).join("")}</ul>`:"")
      + `</li>`; }).join("");
}
