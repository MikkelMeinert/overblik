// ---- R8 of the roadmap (12 Dec): trends on the Week page, and People.
// Trends: under the groups table, from weekly_log.jsonl (one line a week, the Action) and log.json (this app):
//  - hours per group (Work, Sport, People, Upkeep, Mind, Rest): twelve weeks as six small multiples on ONE scale, the target
//    as a dashed line where one is set;
//  - themes against their budget (Upkeep, Fremtid): two small multiples on one scale, the budget dashed;
//  - to-dos in and done per week: two columns a week;
//  - skips by weekday over the same twelve weeks, stacked by the reason he gave.
// Inline SVG, no library. Axes labelled with units, direct labels (the last week, the target), a legend only where two or
// more series share a plot, a colour-blind safe palette validated for light and dark (app.css, --s1 to --s4), the exact value
// on tap, hover or keyboard focus in the line under each chart, and a table of every number. W47, the build week, is drawn
// faint and left out of every average (his decision of 22 Nov). With fewer than four ordinary weeks a chart is a sentence
// with the numbers instead of a trend.
// People: people.json (this app writes; a name, the words that mean the person in his calendar titles, lines to bring up),
// people_seen.json (the Action's morning run: per person the last date seen and the dates in the last eight weeks). Shown
// as a folded People section on the Week page, one folded line in Plan the week ("Not seen in 4+ weeks"), and the lines to
// bring up under a matching row on Today and Tomorrow. No push, no badge, no score. Real names live in the private hub only.
const TREND_WEEKS=12, TREND_MIN=4, NOT_SEEN_DAYS=28, NEXT_SOON_DAYS=14;
const SKIP_WHY=[["tired","Tired","s1"],["forgot","Forgot","s2"],["plans","Other plans","s3"],["ill","Sick","s4"],["","No reason","s0"]];
const TR_DAYS=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
let trRead={};   // the value last tapped in each chart, kept through re-renders: { card: {key, text} }

const r1 = v => Math.round(v*10)/10, f1 = v => r1(v).toFixed(1);
const niceInt = v => { const m=Math.max(2,niceMax(v)); return m%2?m+1:m; };   // counts: whole numbers on every tick
function niceMax(v){ if(!(v>0)) return 1; const p=Math.pow(10,Math.floor(Math.log10(v))); for(const m of [1,2,3,4,5,6,8,10]) if(m*p>=v) return m*p; return 10*p; }
const tickText = (v, unit, top) => `${Number.isInteger(v)?v:r1(v)}${top&&unit?" "+unit:""}`;
const wkLabel = key => "W"+key.slice(-2);
const notBase = key => NOT_BASELINE.includes(key);

// The twelve ISO weeks ending with the newest weekly line, each with its line (or null).
function trendWeeks(){
  const lines=(weekly||[]).filter(w=>w&&w.week&&w.from); if(!lines.length) return [];
  const last=lines[lines.length-1], out=[];
  for(let k=TREND_WEEKS-1;k>=0;k--){ const from=addDays(last.from,-7*k), key=isoWeekKey(new Date(from+"T12:00:00"));
    out.push({ key, from, line:lines.find(l=>l.week===key)||null }); }
  return out;
}

// One column chart: slots along x, each with parts drawn side by side (grouped) or on top of each other (stack). The scale
// max comes from the caller, so small multiples share it. Every slot is one tap target over its whole band.
function colSVG(o){
  const ticks=[0,o.max/2,o.max], tl=Math.max(...ticks.map((t,i)=>tickText(t,o.unit,i===2).length));
  const W=Math.max(120,Math.round(o.w)), H=o.h, ml=Math.ceil(tl*6.2)+7, mr=6, mt=12, mb=18, pw=W-ml-mr, ph=H-mt-mb, base=mt+ph;
  const y=v=>base-(v/o.max)*ph, band=pw/o.slots.length;
  let s=`<svg class="trs" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(o.label)}">`;
  ticks.forEach((t,i)=>{ const yy=Math.round(y(t))+.5; s+=`<line class="${i?"grid":"axis"}" x1="${ml}" x2="${W-mr}" y1="${yy}" y2="${yy}"/>`
    + `<text class="tk" x="${ml-4}" y="${yy+3}" text-anchor="end">${tickText(t,o.unit,i===2)}</text>`; });
  o.slots.forEach((sl,i)=>{ const x0=ml+i*band, cx=x0+band/2, n=sl.parts.length;
    if(o.stack){ const bw=Math.min(24,Math.max(3,band*.6)); let cum=0; const vis=sl.parts.filter(p=>p.v>0);
      vis.forEach((p,j)=>{ const top=y(cum+p.v), bot=y(cum)-(j?2:0); cum+=p.v; if(bot-top<1) return;
        s+=trBar(cx-bw/2, top, bw, bot-top, j===vis.length-1, `var(--${p.c})`, p.dim); }); }
    else { const inner=band*.74, bw=Math.min(24,Math.max(3,(inner-2*(n-1))/n)), gw=n*bw+2*(n-1);
      sl.parts.forEach((p,j)=>{ if(!(p.v>0)) return; const x=cx-gw/2+j*(bw+2), top=y(p.v); s+=trBar(x, top, bw, base-top, true, `var(--${p.c})`, p.dim); }); }
    if(sl.top!=null) s+=`<text class="vl" x="${cx}" y="${Math.max(9,y(sl.topV)-3)}" text-anchor="middle">${esc(sl.top)}</text>`;   // a direct label
    if(sl.xl) s+=`<text class="tk" x="${cx}" y="${H-5}" text-anchor="middle">${esc(sl.xl)}</text>`;
    const on=trRead[o.card]&&trRead[o.card].key===sl.key;
    s+=`<rect class="tr-hit${on?" on":""}" x="${x0}" y="${mt-6}" width="${band}" height="${ph+6}" tabindex="0" role="button" data-card="${esc(o.card)}" data-key="${esc(sl.key)}" data-read="${esc(sl.read)}" aria-label="${esc(sl.read)}"><title>${esc(sl.read)}</title></rect>`; });
  if(o.ref&&o.ref.v>0){ const yy=Math.round(y(o.ref.v))+.5;
    s+=`<line class="ref" x1="${ml}" x2="${W-mr}" y1="${yy}" y2="${yy}"/><text class="rt" x="${W-mr}" y="${yy-3}" text-anchor="end">${esc(o.ref.label)}</text>`; }
  return s+"</svg>";
}
function trBar(x, top, w, h, round, fill, dim){   // a 3px rounded data end, square at the baseline
  const r=round?Math.min(3,w/2,h):0, b=top+h;
  const d=r?`M${x},${b}V${top+r}Q${x},${top} ${x+r},${top}H${x+w-r}Q${x+w},${top} ${x+w},${top+r}V${b}Z`:`M${x},${b}V${top}H${x+w}V${b}Z`;
  return `<path class="bar${dim?" dim":""}" d="${d}" style="fill:${fill}"/>`;
}
function trendWidth(){
  const sec=document.getElementById("wk-sec"), w=sec&&sec.clientWidth;
  if(w>0) return w;
  const vw=window.innerWidth||390; return Math.min(vw>=DESK_MIN?1560:520, vw-32);   // the Week page is hidden: the width it will have
}
const cardInner = w => w-26;   // .tr-card: 12 px padding and a 1 px border each side

function trCard(id, title, sub, body, legend){
  const r=trRead[id];
  return `<div class="tr-card" id="tr-${id}"><div class="tr-h"><b>${esc(title)}</b><span>${esc(sub)}</span></div>`
    + (legend?`<div class="tr-lg">${legend.map(([l,c])=>`<span><i style="background:var(--${c})"></i>${esc(l)}</span>`).join("")}</div>`:"")
    + body + (body.includes("<svg")?`<div class="tr-read mono" aria-live="polite">${esc(r?r.text:"Tap a bar for the exact value.")}</div>`:"") + `</div>`;
}
const sentence = t => `<p class="tr-few">${esc(t)}</p>`;

function renderTrends(){
  const el=document.getElementById("wk-tr"); if(!el) return;
  const weeks=trendWeeks();
  if(!weeks.length){ el.innerHTML=""; return; }
  const W=trendWidth(), desk=W>=700, lines=weeks.filter(w=>w.line), ord=lines.filter(w=>!notBase(w.key));
  const tg=(targets&&targets.targets)||{}, ph=desk?118:104;
  const xl=(i,key)=>i===0||i===weeks.length-1||i===Math.floor((weeks.length-1)/2)?wkLabel(key):"";   // first, middle and last week
  const out=[];

  // hours per group: small multiples on one scale
  { const G=Object.keys(GROUPS), val=(w,k)=>w.line?(groupsOf(w.line)[k]||{}).done||0:null;
    const avg=k=>{ const b=ord.filter(w=>w.line); return b.length?b.reduce((t,w)=>t+val(w,k),0)/b.length:null; };
    let body;
    if(ord.length<TREND_MIN){ const last=lines[lines.length-1];
      body=sentence(`${ord.length} ordinary week${ord.length===1?"":"s"} so far${lines.some(w=>notBase(w.key))?" (W47, the build week, is not counted)":""}; the trend starts at ${TREND_MIN}. `
        + `${wkLabel(last.key)}: ${G.map(k=>`${k} ${f1(val(last,k))} h${tg[k]?` of ${tg[k]}`:""}`).join(", ")}.`); }
    else { const max=niceMax(Math.max(...G.map(k=>Math.max(tg[k]||0,...weeks.map(w=>val(w,k)||0))))), cols=W>=1100?6:W>=560?3:2;
      const pw=(cardInner(W)-(cols-1)*12)/cols;
      body=`<div class="tr-grid" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${G.map(k=>{ const last=lines[lines.length-1], a=avg(k);
        return `<div class="tr-p"><div class="tr-pt"><span>${esc(k)}</span><span class="mono">${f1(val(last,k))} h${a!=null?` · avg ${f1(a)}`:""}</span></div>`
          + colSVG({ card:"g", w:pw, h:ph, max, unit:"h", label:`${k}, hours done per week, last ${weeks.length} weeks`, ref:tg[k]?{v:tg[k],label:`target ${tg[k]}`}:null,
              slots:weeks.map((w,i)=>{ const v=val(w,k); return { key:k+"|"+w.key, xl:xl(i,w.key), parts:[{v:v||0,c:"s1",dim:notBase(w.key)}],
                read:`${wkLabel(w.key)} · ${k} · ${v==null?"no line":f1(v)+" h"}${tg[k]?` · target ${tg[k]} h`:""}${notBase(w.key)?" · build week, not in averages":""}` }; }) }) + `</div>`; }).join("")}</div>`; }
    out.push(trCard("g","Hours per group", ord.length<TREND_MIN?"done per week":`done per week, h · ${weeks.length} weeks · one scale${Object.keys(tg).length?" · dashed: target":""}`, body)); }

  // themes against budget
  { const TH=Object.keys(THEMES), bud=budgets(), have=lines.filter(w=>w.line.themes), hord=have.filter(w=>!notBase(w.key));
    const val=(w,t)=>w.line&&w.line.themes&&w.line.themes[t]?w.line.themes[t].hours||0:null, bfor=(w,t)=>(w&&w.line&&w.line.themes&&w.line.themes[t]&&w.line.themes[t].budget)||bud[t]||0;
    let body;
    if(!have.length) body=sentence("Themes are in the weekly line from W49; nothing logged yet.");
    else if(hord.length<TREND_MIN){ const last=have[have.length-1];
      body=sentence(`Themes are counted from ${wkLabel(have[0].key)}: ${hord.length} week${hord.length===1?"":"s"} so far; the trend starts at ${TREND_MIN}. `
        + `${wkLabel(last.key)}: ${TH.map(t=>`${THEMES[t].name} ${f1(val(last,t))} of ${f1(bfor(last,t))} h`).join(", ")}.`); }
    else { const max=niceMax(Math.max(...TH.map(t=>Math.max(bud[t]||0,...weeks.map(w=>val(w,t)||0))))), iw=cardInner(W), pw=(iw-12)/2;
      body=`<div class="tr-grid" style="grid-template-columns:repeat(2,minmax(0,1fr))">${TH.map(t=>{ const last=have[have.length-1], b=bfor(last,t);
        return `<div class="tr-p"><div class="tr-pt"><span>${esc(THEMES[t].name)}</span><span class="mono">${f1(val(last,t))} of ${f1(b)} h</span></div>`
          + colSVG({ card:"t", w:pw, h:ph, max, unit:"h", label:`${THEMES[t].name}, hours per week against a budget of ${f1(b)}`, ref:b?{v:b,label:`budget ${f1(b)}`}:null,
              slots:weeks.map((w,i)=>{ const v=val(w,t); return { key:t+"|"+w.key, xl:xl(i,w.key), parts:[{v:v||0,c:"s1",dim:notBase(w.key)}],
                read:`${wkLabel(w.key)} · ${THEMES[t].name} · ${v==null?"not counted yet":f1(v)+" h of "+f1(bfor(w,t))}` }; }) }) + `</div>`; }).join("")}</div>`; }
    out.push(trCard("t","Themes against budget", hord.length<TREND_MIN?"hours per week":"hours per week, h · one scale · dashed: budget", body)); }

  // to-dos in and done
  { const val=w=>w.line&&w.line.inbox?{ i:w.line.inbox.captured||0, d:w.line.inbox.done||0 }:null, have=lines.filter(w=>w.line.inbox), hord=have.filter(w=>!notBase(w.key));
    let body, legend=null;
    if(!have.length) body=sentence("No week logged yet.");
    else if(hord.length<TREND_MIN) body=sentence(`${have.map(w=>{ const v=val(w); return `${wkLabel(w.key)} ${v.i} in, ${v.d} done`; }).join("; ")}. The trend starts at ${TREND_MIN} ordinary weeks.`);
    else { legend=[["In","s1"],["Done","s2"]]; const max=niceInt(Math.max(...weeks.map(w=>{ const v=val(w); return v?Math.max(v.i,v.d):0; })));
      const lastKey=have[have.length-1].key;
      body=colSVG({ card:"d", w:desk?cardInner((W-12)/2):cardInner(W), h:ph+22, max, unit:"", label:"To-dos captured and done per week",
        slots:weeks.map((w,i)=>{ const v=val(w)||{i:0,d:0}; return { key:w.key, xl:xl(i,w.key), parts:[{v:v.i,c:"s1",dim:notBase(w.key)},{v:v.d,c:"s2",dim:notBase(w.key)}],
          ...(w.key===lastKey?{ top:`${v.i} / ${v.d}`, topV:Math.max(v.i,v.d) }:{}),
          read:`${wkLabel(w.key)} · ${val(w)?`${v.i} in, ${v.d} done`:"no line"}${notBase(w.key)?" · build week":""}` }; }) }); }
    out.push(trCard("d","To-dos in and done", hord.length<TREND_MIN?"per week":"per week, count · notes not counted", body, legend)); }

  // skips by weekday, by the reason he gave
  { const from=weeks[0].from, today=ymd(now()), cnt=TR_DAYS.map(()=>({})), dayWeeks=new Set(); let total=0, first=null;
    Object.entries(logBook.days||{}).forEach(([d,rows])=>{ if(d<from||d>today) return; let any=false;
      Object.values(rows||{}).forEach(r=>{ if(!r||r.cleared||r.added||!r.status) return; any=true; if(r.status!=="skipped") return;
        const wd=(new Date(d+"T12:00:00").getDay()+6)%7, why=SKIP_WHY.some(([k])=>k&&k===r.why)?r.why:""; cnt[wd][why]=(cnt[wd][why]||0)+1; total++; });
      if(any){ const k=isoWeekKey(new Date(d+"T12:00:00")); if(!notBase(k)) dayWeeks.add(k); if(!first||d<first) first=d; } });
    const per=k=>cnt.reduce((t,c)=>t+(c[k]||0),0), dayTot=i=>Object.values(cnt[i]).reduce((a,b)=>a+b,0);
    const most=TR_DAYS.map((_,i)=>i).sort((a,b)=>dayTot(b)-dayTot(a))[0];
    let body, legend=null;
    if(!first) body=sentence("Nothing logged on Today yet.");
    else if(dayWeeks.size<TREND_MIN) body=sentence(`Since ${evLabel({date:first})}: ${total} row${total===1?"":"s"} skipped${total?` (${SKIP_WHY.filter(([k])=>per(k)).map(([k,l])=>`${l.toLowerCase()} ${per(k)}`).join(", ")})`:""}`
      + `${total?`, most on ${TR_DAYS[most]} (${dayTot(most)})`:""}. By weekday from ${TREND_MIN} weeks of logging.`);
    else { legend=SKIP_WHY.filter(([k])=>per(k)).map(([,l,c])=>[l,c]); const max=niceInt(Math.max(1,...TR_DAYS.map((_,i)=>dayTot(i))));
      body=colSVG({ card:"s", w:desk?cardInner((W-12)/2):cardInner(W), h:ph+22, max, unit:"", stack:true, label:`Rows skipped by weekday since ${first}, by reason`,
        slots:TR_DAYS.map((wd,i)=>({ key:wd, xl:wd, parts:SKIP_WHY.map(([k,,c])=>({v:cnt[i][k]||0,c})), top:dayTot(i)?String(dayTot(i)):null, topV:dayTot(i),
          read:`${wd} · ${dayTot(i)} skipped${dayTot(i)?": "+SKIP_WHY.filter(([k])=>cnt[i][k]).map(([k,l])=>`${l.toLowerCase()} ${cnt[i][k]}`).join(", "):""}` })) }); }
    out.push(trCard("s","Skipped, by weekday", dayWeeks.size<TREND_MIN?"rows on Today":`rows on Today since ${evLabel({date:first})}, count`, body, legend)); }

  // every number as a table (the charts' second way in)
  const G=Object.keys(GROUPS), TH=Object.keys(THEMES);
  const table=lines.length?`<details class="built tr-tab"><summary>Numbers as a table</summary><div class="tr-scroll"><table class="wk"><thead><tr><th>week</th>${G.map(k=>`<th>${esc(k)}</th>`).join("")}${TH.map(t=>`<th>${esc(THEMES[t].name)}</th>`).join("")}<th>in</th><th>done</th></tr></thead><tbody>`
    + lines.map(w=>{ const g=groupsOf(w.line), th=w.line.themes||{}, ib=w.line.inbox||{};
      return `<tr class="${notBase(w.key)?"x":""}"><td>${wkLabel(w.key)}</td>${G.map(k=>`<td>${f1((g[k]||{}).done||0)}</td>`).join("")}${TH.map(t=>`<td>${th[t]?f1(th[t].hours||0):"·"}</td>`).join("")}<td>${ib.captured??"·"}</td><td>${ib.done??"·"}</td></tr>`; }).join("")
    + `</tbody></table></div><div class="src">Hours: done per group and per theme; to-dos: captured and done that week. W47 is the build week, kept out of every average.</div></details>`:"";
  const wasOpen=!!el.querySelector(".tr-tab[open]");
  el.className="tr"+(desk?" tr-wide":"");
  el.innerHTML=`<div class="tr-main">${out[0]}</div><div class="tr-row">${out.slice(1).join("")}</div>`+table;
  if(wasOpen){ const t=el.querySelector(".tr-tab"); if(t) t.open=true; }
}
function trPick(t){ const c=t.dataset.card; trRead[c]={ key:t.dataset.key, text:t.dataset.read };
  const cd=document.getElementById("tr-"+c); if(!cd) return;
  cd.querySelectorAll(".tr-hit.on").forEach(x=>x.classList.remove("on")); t.classList.add("on");
  const r=cd.querySelector(".tr-read"); if(r) r.textContent=t.dataset.read; }
document.addEventListener("click",ev=>{ const t=ev.target.closest&&ev.target.closest(".tr-hit"); if(t) trPick(t); });
document.addEventListener("focusin",ev=>{ const t=ev.target.closest&&ev.target.closest(".tr-hit"); if(t) trPick(t); });
document.addEventListener("mouseover",ev=>{ const t=ev.target.closest&&ev.target.closest(".tr-hit"); if(t) trPick(t); });
document.addEventListener("keydown",ev=>{ const t=ev.target.closest&&ev.target.closest(".tr-hit"); if(t&&(ev.key==="Enter"||ev.key===" ")){ ev.preventDefault(); trPick(t); } });
let trW=0; window.addEventListener("resize",()=>{ clearTimeout(trW); trW=setTimeout(()=>{ if(!typing()) renderTrends(); },150); });

// ---- People
var people = ls.get("overblik.people", { items:[], dirty:false });
let peopleSeen = ls.get("overblik.peopleSeen", null);
let ppEditing=null, ppMsg="";
// The same matching as planner/people.py: case and accents ignored, but å, æ and ø kept; a word also with an s after it; a
// phrase matches its words in a row. His name stands for the words when he gave none.
const ppFold = s => String(s||"").toLowerCase().normalize("NFD").replace(/[̀-̉̋-ͯ]/g,"").normalize("NFC");
const ppWords = s => ppFold(s).match(/[\p{L}\p{N}]+/gu)||[];
const ppTerms = p => ((p.words&&p.words.length)?p.words:[p.name]).map(ppWords).filter(t=>t.length);
function ppMatch(title, p){ const ws=ppWords(title);
  return ppTerms(p).some(t=>{ for(let i=0;i+t.length<=ws.length;i++) if(t.every((w,k)=>ws[i+k]===w||(k===t.length-1&&ws[i+k]===w+"s"))) return true; return false; }); }
const ppAll = () => ((people&&people.items)||[]).filter(p=>!p.removed).sort((x,y)=>x.name.localeCompare(y.name,"da"));
const ppSeen = p => peopleSeen&&peopleSeen.people?peopleSeen.people[p.id]||null:null;
function ppSave(p, why){ p.updated=new Date().toISOString(); people.dirty=true; ls.set("overblik.people",people); render(); sync(why||"people"); }
function ppParse(line){   // "Peter" or "Peter: peter, pete" (the words in his calendar titles, after a colon)
  const m=String(line||"").match(/^([^:]+)(?::(.*))?$/); if(!m) return null; const name=m[1].trim(); if(!name) return null;
  const words=(m[2]||"").split(",").map(w=>w.trim()).filter(Boolean); return { name, words };
}
function ppSeenText(p, n){ const s=ppSeen(p);
  if(!s) return "seen: after the next morning run";
  const parts=[s.last?`seen ${evLabel({date:s.last})}`:"not seen in the calendar", `${s.count||0} in 8 weeks`];
  if(s.next&&s.next>=ymd(n)) parts.push(`next ${dayWord(new Date(s.next+"T12:00:00"),n)}`);
  return parts.join(" · "); }
function notSeen(n){ const cut=addDays(ymd(n),-NOT_SEEN_DAYS), soon=addDays(ymd(n),NEXT_SOON_DAYS);
  return ppAll().filter(p=>{ const s=ppSeen(p); return s && (!s.last||s.last<cut); })
    .map(p=>{ const s=ppSeen(p); return { p, s, soon:s.next&&s.next>=ymd(n)&&s.next<=soon?s.next:null }; }); }
// One folded line in Plan the week (R5's flow): who he has not seen in four weeks or more. Nothing when everyone is seen.
function peopleLineHTML(n){ const l=notSeen(n); if(!l.length) return "";
  const name=x=>`${esc(x.p.name)}${x.soon?` (next ${esc(dayWord(new Date(x.soon+"T12:00:00"),n))})`:""}`;
  return `<details class="pw-people"><summary>Not seen in 4+ weeks: ${l.map(name).join(", ")}</summary><ul>${l.map(x=>`<li><b>${esc(x.p.name)}</b> <span class="mono">${x.s.last?"last "+esc(evLabel({date:x.s.last})):"not in the calendar this year"}</span>`
    + ((x.p.bring||[]).length?`<div class="meta">To bring up: ${(x.p.bring||[]).map(b=>esc(b.text)).join(" · ")}</div>`:"")+`</li>`).join("")}</ul></details>`; }
// Under a row on Today or Tomorrow whose title names a person with lines to bring up. Gone once the row has ended.
function bringHTML(e, date, nowMin){
  if(!e||!e.name||e.kind==="work"||(nowMin!=null&&toMin(e.end)<=nowMin)) return "";
  const hit=ppAll().filter(p=>(p.bring||[]).length&&ppMatch(e.name,p)); if(!hit.length) return "";
  return `<div class="bring">${hit.map(p=>`<div><span class="bh">Bring up with ${esc(p.name)}</span>${p.bring.map(b=>`<span class="bl"><button type="button" class="tick" data-ppdone="${esc(p.id+"|"+b.id)}" aria-label="Brought up: remove">✓</button>${esc(b.text)}</span>`).join("")}</div>`).join("")}</div>`; }
function renderPeople(n){
  const el=document.getElementById("pp"); if(!el) return; const all=ppAll();
  document.getElementById("pp-count").textContent=all.length?`${all.length}`:"";
  const ns=notSeen(n).length;
  document.getElementById("pp-sum").textContent=all.length?`${all.length} ${all.length===1?"person":"people"}${ns?` · ${ns} not seen in 4+ weeks`:""}`:"Add the people you want to keep in touch with";
  const form=p=>`<form class="pp-f" data-ppform="${esc(p?p.id:"new")}"><input class="pp" id="pp-name" value="${esc(p?p.name:"")}" placeholder="Name" aria-label="Name" autocomplete="off">`
    + `<input class="pp" id="pp-words" value="${esc(p?(p.words||[]).join(", "):"")}" placeholder="Words in your calendar titles, comma between (the name if empty)" aria-label="Words in calendar titles" autocomplete="off">`
    + `<span class="acts"><button class="pick" type="submit">Save</button>${p?`<button class="pick" type="button" data-ppremove="${esc(p.id)}">Remove</button>`:""}<button class="pick" type="button" data-ppcancel>Cancel</button></span></form>`;
  el.innerHTML=`<ul class="pp-l">${all.map(p=>ppEditing===p.id?`<li>${form(p)}</li>`:`<li class="pp-p"><div class="pp-h"><button type="button" class="fc-name" data-ppedit="${esc(p.id)}">${esc(p.name)}</button><span class="mono">${esc(ppSeenText(p,n))}</span></div>`
      + ((p.bring||[]).length?`<div class="bring">${p.bring.map(b=>`<span class="bl"><button type="button" class="tick" data-ppdone="${esc(p.id+"|"+b.id)}" aria-label="Brought up: remove">✓</button>${esc(b.text)}</span>`).join("")}</div>`:"")
      + `<form class="pp-add" data-ppbring="${esc(p.id)}"><input class="pp" placeholder="To bring up with ${esc(p.name)}" aria-label="To bring up with ${esc(p.name)}" autocomplete="off"></form></li>`).join("")}</ul>`
    + (ppEditing==="new"?form(null):`<form class="pp-add" data-ppnew><input class="pp" id="pp-new" placeholder="Add a person: Name, or Name: words in your calendar" aria-label="Add a person" autocomplete="off"></form>`)
    + `<div class="src">${esc(ppMsg||"Last seen is read from S&M, Transport and timed Hjem entries each morning; reminders in Hjem do not count. Names stay in your private hub.")}</div>`;
}
document.querySelector(".wrap").addEventListener("click",ev=>{
  const t=ev.target;
  const ed=t.closest("[data-ppedit]"); if(ed){ ppEditing=ed.dataset.ppedit; ppMsg=""; render(); afterRender(()=>{ const x=document.getElementById("pp-name"); if(x) x.focus(); }); return; }
  if(t.closest("[data-ppcancel]")){ ppEditing=null; leaveField(); render(); return; }
  const rm=t.closest("[data-ppremove]"); if(rm){ const p=people.items.find(x=>x.id===rm.dataset.ppremove); if(!p) return; p.removed=true; ppEditing=null; ppMsg=`Removed ${p.name}.`; leaveField(); ppSave(p,"people"); return; }
  const dn=t.closest("[data-ppdone]"); if(dn){ const [pid,bid]=dn.dataset.ppdone.split("|"), p=people.items.find(x=>x.id===pid); if(!p) return;
    p.bring=(p.bring||[]).filter(b=>b.id!==bid); ppSave(p,"people"); return; }
});
document.querySelector(".wrap").addEventListener("submit",ev=>{
  const f=ev.target; if(!f.matches||!f.matches(".pp-add, .pp-f")) return; ev.preventDefault();
  if(f.dataset.ppbring){ const p=people.items.find(x=>x.id===f.dataset.ppbring), v=(f.querySelector("input").value||"").trim(); if(!p||!v) return;
    p.bring=(p.bring||[]).concat([{ id:uid(), text:v.slice(0,200), at:new Date().toISOString() }]); leaveField(); ppSave(p,"people"); return; }
  if(f.dataset.ppnew!==undefined){ const x=ppParse(f.querySelector("input").value); if(!x) return;
    const twin=ppAll().find(p=>ppFold(p.name)===ppFold(x.name)); if(twin){ ppMsg=`${twin.name} is already on the list.`; leaveField(); render(); return; }
    const p={ id:"pp-"+uid(), name:x.name.slice(0,60), words:x.words, bring:[], created:ymd(now()) }; people.items.push(p);
    ppMsg=`Added ${p.name}. Last seen shows after the next morning run.`; leaveField(); ppSave(p,"people"); return; }
  if(f.dataset.ppform){ const name=(document.getElementById("pp-name").value||"").trim(); if(!name) return;
    const words=(document.getElementById("pp-words").value||"").split(",").map(w=>w.trim()).filter(Boolean);
    const p=people.items.find(x=>x.id===f.dataset.ppform); if(!p) return; p.name=name.slice(0,60); p.words=words; ppEditing=null; ppMsg=""; leaveField(); ppSave(p,"people"); }
});
TAPS.unshift(["[data-ppedit], [data-ppdone], [data-ppremove], .pp-add input","people"],[".tr-hit","trend"],[".pw-people summary","notseen"]);
// HUB_FILES row: people.json (this app writes; merged by id, the newest `updated` wins; `removed` travels as a flag)
HUB_FILES.people = { path:"people.json", field:"items", store:"overblik.people", get:()=>people, set:v=>{ people=v; },
  keep:l=>[...l].sort((x,y)=>(x.created||"").localeCompare(y.created||"")||x.id.localeCompare(y.id)),
  shape:(items,ts)=>({ version:1, updated:ts, items }), message:()=>"overblik: people" };
async function loadPeopleSeen(){ try{ const r=await ghGet("people_seen.json"); peopleSeen=r.missing?null:JSON.parse(r.text); ls.set("overblik.peopleSeen",peopleSeen); }catch(e){ /* offline: keep the last copy */ } }
