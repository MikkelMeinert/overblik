// =====================================================================
// 2. State: items (inbox.json), cards, settings
// =====================================================================
const LS = { items:"overblik.items", cfg:"overblik.cfg", meta:"overblik.meta", tpl:"overblik.tpl", choices:"overblik.choices", accepts:"overblik.accepts", pack:"overblik.pack", device:"overblik.device", log:"overblik.log", tb:"overblik.tb" };
const ls = { get(k,f){ try{ const v=localStorage.getItem(k); return v==null?f:JSON.parse(v);}catch(e){return f;} }, set(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} } };
let items = ls.get(LS.items, []);          // [{id,text,block,created,updated,done}]
// Done items older than ARCHIVE_DAYS live in inbox_archive.json (R1, 12 Dec). The device keeps a copy for the block guess and
// the Built list; `read` is the day it last read the file, `held` the ids (with `updated`) the file is known to hold.
const ARCHIVE_DAYS = 90;
let inboxArchive = ls.get("overblik.archive", { items:[], dirty:false, read:null, held:{} });
const allItems = () => { const ids=new Set(items.map(i=>i.id)); return items.concat((inboxArchive.items||[]).filter(i=>!ids.has(i.id))); };
let cfg   = ls.get(LS.cfg, {owner:"",repo:"overblik-data",branch:"main",token:""});
let meta  = ls.get(LS.meta, {sha:null,lastSync:null,dirty:false});
let template = ls.get(LS.tpl, null); if(!validTemplate(template)) template=null; // last good template.json, kept for offline use
let templateError=false;                   // true when the repo copy failed validation on the last sync
let todayCard=null, tomorrowCard=null, previewCard=null, eveningToday=null, todayFromEvening=false, block="praktisk";
let yesterdayCard=null, aheadCard=ls.get("overblik.ahead",null);   // yesterday.json and week_ahead.json from the Action (10 Dec)
let choices = ls.get(LS.choices, {options:{},dirty:false});   // options picked per date: {"YYYY-MM-DD|title":"yes"}; written to choices.json
let beachCard = null;   // beach.json from the hub, never stored on the device
let logBook = ls.get(LS.log, {days:{},dirty:false});        // block-by-block log: {"YYYY-MM-DD": {"HH:MM|name": entry}}; written to log.json
let accepts = ls.get(LS.accepts, {items:[],dirty:false});
let packing = ls.get("overblik.packing", {rules:[],dirty:false});   // his packing rules; written to packing.json, read by the evening plan (26 Nov)
let ooo = ls.get("overblik.ooo", {items:[],dirty:false});   // out of office to set in the work calendar (1 Dec); written to ooo.json, a Claude task sets it
let events = ls.get("overblik.events", {items:[],dirty:false});   // events he captured; written to events.json, created in the calendar by the Mac job      // proposals accepted with a tap; written to accepts.json, applied by the Mac job
// Packing ticks (12 Dec): synced across devices through pack_ticks.json. {days:{"YYYY-MM-DD":{"for|item":{on,at}}},dirty}.
// Per date and item the newest `at` wins, so an untick travels too. Ticks kept on the device before 12 Dec ({"date":{"k":true}})
// are carried over once with a time stamp older than any real tap, so a tap made on another device always wins over them.
const PACK_OLD_AT = "2000-01-01T00:00:00.000Z";
let packTicks = (()=>{ const v=ls.get(LS.pack, {});
  if(v && v.days) return { days:v.days, dirty:!!v.dirty };
  const days={}; let any=false;
  Object.entries(v||{}).forEach(([d,t])=>{ if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!t||typeof t!=="object") return;
    Object.entries(t).forEach(([k,on])=>{ if(on===true){ (days[d]=days[d]||{})[k]={ on:true, at:PACK_OLD_AT }; any=true; } }); });
  const out={ days, dirty:any }; ls.set(LS.pack,out); return out; })();
const packed = (date,k) => !!(((packTicks.days[date]||{})[k]||{}).on);
function prunePack(days){ const today=ymd(now()), out={}; Object.keys(days||{}).forEach(d=>{ if(d>=today) out[d]=days[d]; }); return out; }
const tomorrowOf = d => { const x=new Date(d); x.setDate(x.getDate()+1); return x; };
const now = ()=>new Date();
function ymd(d){ const z=n=>String(n).padStart(2,"0"); return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}`; }
const minutesOf = t => { const m=/\((\d+)\s*m\)/i.exec(t); return m?+m[1]:10; };
// Claude's triage (triage.json, since 26 Nov): an entry counts while the item's text is the one Claude read.
let triage = ls.get("overblik.triage", null), convertFrom = null;
const tri = i => { const t=triage&&triage.items&&triage.items[i.id]; return t&&t.text===i.text ? t : null; };
const itemMin = i => /\((\d+)\s*m\)/i.test(i.text) ? minutesOf(i.text) : ((tri(i)||{}).minutes || 10);   // his own "(20m)" wins
const imp = i => (tri(i)||{}).importance || 2;
const STALE_DAYS = 14;   // a low-importance to-do open this long is offered Drop or In 4 weeks (30 Nov)
// Deadlines (1 Dec): his own date (`by`, read once from his words or set in the edit form) or the triage's; a to-do due
// within a week goes first, soonest first. `noby` means he cleared it: the words are not read again.
const URGENT_DAYS = 7;
const byOf = i => i.by || (!i.noby && (tri(i)||{}).deadline) || null;
const urgent = i => { const b=byOf(i); return !!b && !i.done && b<=addDays(ymd(now()),URGENT_DAYS); };
let orderWeek = null;   // the ISO week the order is made for: a block next week goes by its own week, as in the planner (slotPlan)
const thisWeek = i => !!i.week && i.week===(orderWeek||isoWeekKey(now()));   // picked for this week in the Sunday sweep (10 Dec)
// Nothing is passed over for ever (27 Dec): a to-do that has waited two weeks (its block's turn has come twice) goes before
// importance, longest wait first. The wait counts from the day it was written, became due, or was last kept (`kept`).
// A repeating one goes first on its day and takes none of the block's three places, only its minutes.
const WAIT_DAYS = 14, ASK_DAYS = 28;   // from ASK_DAYS the calm view asks whether it still matters
const waitBase = i => [i.created,i.kept,i.due].filter(Boolean).map(String).sort().pop()||ymd(now());
const waited = i => !i.repeat && !i.top && waitBase(i)<=addDays(ymd(now()),-WAIT_DAYS);
const roomFor = (list, it) => !!it.repeat || list.filter(i=>!i.repeat).length<maxItems();
const byImportance = (x,y) => (!!y.top-!!x.top) || (urgent(y)-urgent(x)) || (urgent(x)&&urgent(y)&&byOf(x).localeCompare(byOf(y))) || (thisWeek(y)-thisWeek(x)) || (!!y.repeat-!!x.repeat) || (waited(y)-waited(x)) || (waited(x)&&waited(y)&&waitBase(x).localeCompare(waitBase(y))) || imp(y)-imp(x) || (isNextStep(y)-isNextStep(x)) || x.created.localeCompare(y.created) || x.id.localeCompare(y.id);   // R7: a project's next step first within its importance
function parseBy(text, from){
  // "til fredag", "inden lørdag", "by Friday", "d. 4. december", "4. dec", "4/12", "inden jul": the date it must be done by.
  // A weekday needs a word before it (til, inden, før, senest, by, before, until, on, på), so "fredagsbar" or a day in a
  // title does not count. A date before `from` is next year's.
  const t=" "+String(text||"").toLowerCase()+" ", f=from||ymd(now()), y=+f.slice(0,4);
  const mk=(d,m)=>{ if(d<1||d>31||m<0||m>11) return null; let s=`${y}-${String(m+1).padStart(2,"0")}-${String(d).padStart(2,"0")}`;
    if(new Date(s+"T12:00").getDate()!==d) return null; if(s<f) s=`${y+1}`+s.slice(4); return s; };
  let m=t.match(/(\d{1,2})\.?\s*(jan|feb|mar|apr|maj|may|jun|jul|aug|sep|okt|oct|nov|dec)[a-zæøå]*\b/); if(m&&MON[m[2]]!==undefined){ const r=mk(+m[1],MON[m[2]]); if(r) return r; }
  m=t.match(/(?:^|[^\d/.:])(\d{1,2})\/(\d{1,2})(?![\d/])/); if(m){ const r=mk(+m[1],+m[2]-1); if(r) return r; }
  m=t.match(new RegExp(`\\b(?:til|inden|før|senest|by|before|until|on|på)\\s+(?:på\\s+|next\\s+|næste\\s+)?(${WD})\\b`)); if(m){ const w=WDKEY[m[1]]; return firstOn(f,[w]); }
  if(/\b(?:jul|juleaften|christmas)\b/.test(t)) return mk(24,11);
  return null;
}
// "i dag", "tonight", "i morgen" (29 Dec) are dates too, read only as he types a to-do: not for older ones (byFromText), nor in parseBy, which also helps tell a to-do from a note
function dueWords(text, from){
  const b=parseBy(text,from); if(b) return b; const m=String(text||"").match(REL); if(!m) return null; const w=m[0].toLowerCase();
  return addDays(from, /overmorgen|day after/.test(w)?2:/morgen|tomorrow/.test(w)?1:0);
}
function byFromText(list){   // open to-dos get the date their words give, once (like repeats)
  let n=0; const ts=new Date().toISOString();
  list.forEach(i=>{ if(i.done||i.by||i.noby||i.repeat||!BLOCKS.includes(i.block)) return; const b=parseBy(i.text, i.created); if(!b) return; i.by=b; i.updated=ts; n++; });
  return n;
}   // his wish of 26 Nov: importance over dates
const uid = () => Date.now().toString(36)+Math.random().toString(36).slice(2,6);
function saveLocal(){ ls.set(LS.items, items); ls.set(LS.meta, meta); }

