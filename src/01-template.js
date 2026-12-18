"use strict";
// =====================================================================
// 1. Template week. Read from template.json in the data repo and cached in
//    this browser; the shell holds no schedule of its own. Used for Today
//    when no today.json card exists for today, and for block lengths.
// =====================================================================
const DAY = ["sun","mon","tue","wed","thu","fri","sat"];
const BLOCKS = ["praktisk","hus","fremtid"];
const DEFAULT_BLOCK_MIN = 60; // only until a template or a planner card says otherwise
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMin = s => { const [h,m]=s.split(":").map(Number); return h*60+m; };
function validTemplate(t){
  return !!t && Array.isArray(t.events)
    && (t.anchor_a_monday==null || /^\d{4}-\d{2}-\d{2}$/.test(t.anchor_a_monday))
    && t.events.every(r => r && typeof r.name==="string" && HHMM.test(r.start) && HHMM.test(r.end)
      && Array.isArray(r.days) && r.days.every(d=>DAY.includes(d)) && (r.weeks==null || r.weeks==="A" || r.weeks==="B"));
}
function weekLetter(date){ // "A" or "B", counted in whole weeks from the template's anchor Monday; null without an anchor
  if(!template || !template.anchor_a_monday) return null;
  const [y,m,d]=template.anchor_a_monday.split("-").map(Number);
  const mon=new Date(date); mon.setHours(0,0,0,0); mon.setDate(mon.getDate()-((mon.getDay()+6)%7));
  const w=Math.round((mon-new Date(y,m-1,d))/864e5/7); return ((w%2)+2)%2===0 ? "A" : "B";
}
function isoWeekKey(d){ const x=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())); const n=x.getUTCDay()||7; x.setUTCDate(x.getUTCDate()+4-n);
  const y=new Date(Date.UTC(x.getUTCFullYear(),0,1)); return `${x.getUTCFullYear()}-W${String(Math.ceil(((x-y)/864e5+1)/7)).padStart(2,"0")}`; }
function isoWeek(d){ const x=new Date(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())); const n=x.getUTCDay()||7; x.setUTCDate(x.getUTCDate()+4-n); const y=new Date(Date.UTC(x.getUTCFullYear(),0,1)); return Math.ceil(((x-y)/864e5+1)/7); }
function rulesFor(date){ // template rules that apply on this date: weekday matches, and the A/B week if the rule names one
  if(!template) return [];
  const d=DAY[date.getDay()], wk=weekLetter(date), on=ymd(date);
  return template.events.filter(r => r.days.includes(d) && (!r.weeks || r.weeks===wk) && ruleOn(r,on));
}
const ruleOn = (r, date) => (!r.from || r.from<=date) && (!r.until || date<=r.until);   // a rule may start and end on a date (18 Dec)
function templateDay(date){
  if(!template) return null;
  const ev=rulesFor(date).map(r=>{ const e={start:r.start,end:r.end,name:r.name,kind:r.kind||"quiet",source:r.source||""}; if(r.block) e.block=r.block; return e; });
  ev.sort((x,y)=>x.start.localeCompare(y.start));
  return { date: ymd(date), week: weekLetter(date), events: ev, info: [], source: "template" };
}
function templateNext(block, from){ // next occurrence of a block in the template, looking two weeks ahead so A/B-only blocks are found
  const nowMin=from.getHours()*60+from.getMinutes();
  for(let i=0;i<15;i++){ const dt=new Date(from); dt.setDate(dt.getDate()+i);
    const slots=rulesFor(dt).filter(r=>r.kind==="block"&&r.block===block).sort((x,y)=>x.start.localeCompare(y.start));
    for(const r of slots){ if(i===0 && nowMin>=toMin(r.end)) continue;
      const day = i===0?"Today":i===1?"Tomorrow":dt.toLocaleDateString("en-GB", i<=7?{weekday:"short"}:{weekday:"short",day:"numeric",month:"short"});
      return { label:day+" "+r.start, minutes:toMin(r.end)-toMin(r.start) }; } }
  return null;
}
function dayWord(date, from){ // "Today", "Tomorrow", "Sat", or "Sat 17 Jan" beyond a week
  const a=new Date(from); a.setHours(0,0,0,0); const b=new Date(date); b.setHours(0,0,0,0); const i=Math.round((b-a)/864e5);
  return i===0?"Today":i===1?"Tomorrow":b.toLocaleDateString("en-GB", i<=7?{weekday:"short"}:{weekday:"short",day:"numeric",month:"short"});
}
function nextBlock(block, from, card, later){
  // Prefer the planner's forward view: today's card, and last evening's plan for tomorrow where it is newer. Else the template.
  // An occurrence with ISO times is dropped once it has ended, and its label is built here so it is right at any hour.
  const tpl=templateNext(block, from), mins=n=>n.minutes||(tpl&&tpl.minutes)||DEFAULT_BLOCK_MIN;
  const of=c=>(c&&Array.isArray(c.next)?c.next:[]).filter(x=>x.block===block);
  const dated=x=>x.start&&x.end&&!Number.isNaN(Date.parse(x.start))&&!Number.isNaN(Date.parse(x.end));
  let cand=[...of(later).filter(dated).map(x=>({...x,later:true})), ...of(card).filter(dated)];
  const laterDays=new Set(cand.filter(x=>x.later).map(x=>x.start.slice(0,10)));
  cand=cand.filter(x=>(x.later||!laterDays.has(x.start.slice(0,10))) && new Date(x.end)>from).sort((x,y)=>new Date(x.start)-new Date(y.start));
  if(cand.length){ const n=cand[0], st=new Date(n.start); return { label:dayWord(st,from)+" "+clock(n.start), minutes:mins(n) }; }
  const plain=of(card).find(x=>!dated(x)); if(plain) return { label:plain.label, minutes:mins(plain) };
  return tpl;
}

