// =====================================================================
// R6 (12 Dec 2026): the idea and reading loop. Ideas and reading leave a trace and come back at the one time set aside for
// them, the Saturday Tankebænken. Four parts, none of which asks for anything:
//  - the mentor card: mentor.json in the hub, written on Friday evening by the task "Mentorkort (hub)" (its only writer):
//    two questions, one link between two of his own ideas or notes, one book from his library, each naming the ids it
//    refers to. The app quotes his material itself from those ids, so what is quoted is his and correct; a reference it
//    cannot find is left out, and a link with a missing half is not shown. On the Saturday Tankebænken row and at the top of
//    Ideas, for eight days after it was written. An empty card shows nothing.
//  - an idea's outcome: "Discuss with Claude" leaves `discussed` on the idea, which then offers "Paste outcome"; the
//    conversation ends in three lines (the prompt asks for them), pasted into `outcome`, and an idea with an outcome is worked.
//  - one thing from a reading: after Log, one optional line, kept on the session as `note`; a note can become an idea.
//  - the book page: its sessions and notes, started and finished; currently reading on the evening Læsning row.
// Every new field sits on an item in tankebaenken-data (quarry, books, readingLog), never at the top of state.json: the old
// Tankebænken app keeps whole items per id and drops top-level keys it does not know (checked 12 Dec).
// =====================================================================
let outcomeFor=null, bookOpen=null;
const MENTOR_DAYS=8;   // a card is shown for eight days after it was written: Friday evening to the next Friday's card
const QUOTE_MAX=200;

// ---- the mentor card
function mentorRef(ref){
  if(!ref || !ref.id) return null; const id=String(ref.id), d=s=>shortDate(String(s||"").slice(0,10));
  if(ref.kind==="idea"){ const q=tbList("quarry").find(x=>x.id===tbId(id)&&x.status!=="moved"); return q ? { kind:"idea", id:q.id, label:"Idea, "+d(q.createdAt), text:q.text } : null; }
  if(ref.kind==="note"){ const i=allItems().find(x=>x.id===id); return i ? { kind:"note", id, label:"Note, "+d(i.created), text:i.text } : null; }
  if(ref.kind==="journal"){ const all=(tb.entries||[]).concat(...Object.values(jMonths||{})); const e=all.find(x=>x.id===id);
    return e ? { kind:"journal", id, label:"Journal, "+d(e.date), text:e.text } : null; }
  if(ref.kind==="reading"){ const r=tbReadings().find(x=>x.id===tbId(id)); if(!r) return null; const b=tbList("books").find(x=>x.id===tbId(r.bookId))||{};
    return { kind:"reading", id:r.id, label:(b.title||"a book")+", "+d(r.date), text:r.note||`${minLabel(+r.minutes||0)} of ${b.title||"a book"}` }; }
  if(ref.kind==="book"){ const b=tbList("books").find(x=>x.id===tbId(id)&&x.kind!=="news"); return b ? { kind:"book", id:b.id, label:"Book", text:b.title+(b.author?", "+b.author:"") } : null; }
  return null;
}
function mentorLive(){
  const c=mentorCard; if(!c || !c.generated || c.empty) return null;
  const age=now()-new Date(c.generated); if(!(age>-36e5 && age<MENTOR_DAYS*864e5)) return null;
  const qs=(c.questions||[]).filter(q=>q&&q.text).slice(0,2).map(q=>({ text:String(q.text), refs:(q.refs||[]).map(mentorRef).filter(Boolean) }));
  const lr=c.link&&c.link.text ? (c.link.refs||[]).map(mentorRef).filter(Boolean) : [];
  const link=lr.length===2 ? { text:String(c.link.text), refs:lr } : null;
  const bk=c.book&&c.book.id ? tbList("books").find(b=>b.id===tbId(c.book.id)&&b.kind!=="news") : null;
  const book=bk ? { b:bk, why:String(c.book.why||""), refs:(c.book.refs||[]).map(mentorRef).filter(Boolean) } : null;
  if(!qs.length && !link && !book) return null;
  return { c, qs, link, book };
}
const quote = t => { t=String(t||"").trim(); return t.length>QUOTE_MAX ? t.slice(0,QUOTE_MAX).replace(/\s+\S*$/,"")+"…" : t; };
const refQuote = r => `<p class="mt-q"><small>${esc(r.label)}</small> ${esc(quote(r.text))}</p>`;
function mentorInner(full){
  const m=mentorLive(); if(!m) return "";
  const when=new Date(m.c.generated).toLocaleDateString("en-GB",{ weekday:"short", day:"numeric", month:"short" });
  const parts=[`<div class="mt-h"><b>Mentor</b><small>${esc(when)}</small></div>`];
  m.qs.forEach((q,i)=>parts.push(`<div class="mt-i"><span>${esc(q.text)}</span>${full?q.refs.map(refQuote).join(""):""}<span class="acts"><button type="button" data-mtwrite="${i}">Write</button></span></div>`));
  if(m.link) parts.push(`<div class="mt-i"><span><b>A link</b> · ${esc(m.link.text)}</span>${full?m.link.refs.map(refQuote).join(""):""}<span class="acts"><a href="${esc(linkPrompt(m.link))}" target="_blank" rel="noopener" data-mtdisc="1">Discuss with Claude</a></span></div>`);
  if(m.book) parts.push(`<div class="mt-i"><span><b>Pick up</b> · <span data-tbpage="${esc(m.book.b.id)}">${esc(m.book.b.title)}</span>${m.book.b.author?` <small>${esc(m.book.b.author)}</small>`:""}${m.book.why?`: ${esc(m.book.why)}`:""}</span>${full?m.book.refs.map(refQuote).join(""):""}</div>`);
  return parts.join("");
}
// On the Saturday (or Sunday) Tankebænken row of Today: the card without the quotes; the quotes are in Ideas
function mentorRowHTML(){ const h=mentorInner(false); return h ? `<div class="lg"><div class="mentor">${h}</div></div>` : ""; }
function linkPrompt(link){
  const [a,b]=link.refs;
  return "https://claude.ai/new?q=" + encodeURIComponent(`Be my mentor on two things I noted down that may be connected. Do not do the thinking for me: ask, push back, and point me to good reading. When I say we are done, write an outcome I can paste back into my notes: three short lines, no heading, no bullets.\n\nWhy they might connect: ${link.text}\n\n1. ${a.label}:\n${a.text}\n\n2. ${b.label}:\n${b.text}`);
}

// ---- an idea's outcome
function outcomeFormHTML(q){
  return `<div class="tb-out-f"><textarea id="tb-out-text" rows="3" placeholder="Paste the three lines the conversation ended with">${esc(q.outcome||"")}</textarea>`
    + `<span class="acts"><button type="button" data-tboutsave="${esc(q.id)}">${q.outcome?"Save":"Save, worked"}</button><button type="button" data-tboutno="1">Cancel</button></span></div>`;
}

// ---- one thing from a reading (after Log; on the Læsning row after its one tap)
function oneThingHTML(r){
  if(!r) return "";
  if(r.note) return `<span>· <i>${esc(r.note)}</i></span>`;
  return `<form class="tb-one" data-one="${esc(r.id)}"><input class="one" type="text" maxlength="280" placeholder="One thing from this (optional)" aria-label="One thing from this reading" enterkeyhint="done"><button type="submit">Keep</button></form>`;
}

// ---- the book page
const ST_NAME = { shelf:"on the shelf", reading:"reading now", done:"read" };
function bookDates(b, st){   // started when it becomes reading, finished when it becomes read; set once
  return { ...(st==="reading"&&!b.started?{ started:ymd(now()) }:{}), ...(st==="done"&&!b.finished?{ finished:ymd(now()) }:{}) };
}
function bookPageHTML(b){
  const ses=tbReadings().filter(r=>tbId(r.bookId)===b.id).sort((x,y)=>String(readAt(y)||y.date).localeCompare(String(readAt(x)||x.date)));
  const dates=ses.map(r=>r.date).sort(), total=ses.reduce((a,r)=>a+(+r.minutes||0),0);
  const started=b.started||dates[0]||null, finished=b.finished||(b.status==="done"&&dates.length?dates[dates.length-1]:null);
  const ideaOf=new Map(tbList("quarry").filter(q=>q.fromReading&&q.status!=="moved").map(q=>[q.fromReading,q]));
  const meta=[b.author, ST_NAME[b.status]||b.status, started?"started "+shortDate(started):"", finished?"finished "+shortDate(finished):"",
    ses.length?`${ses.length} session${ses.length===1?"":"s"}, ${minLabel(total)}`:"no sessions yet"].filter(Boolean).join(" · ");
  return `<div class="bk-h"><b>${esc(b.title)}</b><button type="button" class="link" data-bkclose="1">Close</button></div><div class="bk-m">${esc(meta)}</div>`
    + `<div class="acts"><select data-tbstatus="${esc(b.id)}" aria-label="Status of ${esc(b.title)}">${["shelf","reading","done"].map(s=>`<option value="${s}"${b.status===s?" selected":""}>${ST_NAME[s]}</option>`).join("")}</select><button type="button" data-bklog="${esc(b.id)}">Log reading</button></div>`
    + (ses.length ? `<ul class="tb-list">${ses.map(r=>`<li><small>${esc(shortDate(r.date))} · ${esc(minLabel(+r.minutes||0))}</small>`
        + (r.note ? `<span>${esc(r.note)}</span><span class="acts">${ideaOf.has(r.id)||ideaOf.has(tbId(r.id))?"<small>made an idea</small>":`<button type="button" data-rdidea="${esc(r.id)}">Make it an idea</button>`}</span>` : "") + `</li>`).join("")}</ul>` : "");
}
function renderR6(){
  const mt=document.getElementById("tb-mentor"), h=mentorInner(true);
  mt.hidden=!h; mt.innerHTML=h;
  const bk=document.getElementById("tb-book"), b=bookOpen&&tbList("books").find(x=>x.id===tbId(bookOpen));
  bk.hidden=!b; bk.innerHTML=b?bookPageHTML(b):"";
}
function openBook(id){ bookOpen=tbId(id); tbTab="read"; showPage("tb"); afterRender(()=>flash(document.getElementById("tb-book"))); }

// ---- currently reading, on the evening Læsning row: once the row has started and is not logged, one tap logs the
// book being read for its usual minutes (as yesterday's catch-up does), Other opens Read. Before it starts, Log reading.
function readingNow(){
  const books=tbList("books").filter(b=>b.kind!=="news"), last=id=>tbReadings().filter(r=>tbId(r.bookId)===id&&+r.minutes>0).map(r=>String(readAt(r)||r.date)).sort().pop()||"";
  const reading=books.filter(b=>b.status==="reading").sort((a,b)=>last(b.id).localeCompare(last(a.id))||String(b.updatedAt||"").localeCompare(String(a.updatedAt||"")));
  const b=reading[0] || (()=>{ const lb=lastBook(); return lb&&lb.book.status!=="done" ? lb.book : null; })();
  return b ? { book:b, minutes:tbDefaultMinutes(b.id) } : null;
}
function readRowHTML(date, e, started){
  const r=(logBook.days[date]||{})[logKey(e)]||{}, rn=readingNow();
  if(started && r.status==="done" && r.from==="reading"){   // logged with the one tap: the line from the reading can follow
    const ses=tbLast&&tbReadings().find(x=>x.id===tbId(tbLast)&&x.date===date);
    return ses ? `<div class="lg">${oneThingHTML(ses)}</div>` : "";
  }
  if(!started || !rn || r.status) return `<div class="lg"><button type="button" data-tbgo="read">Log reading</button></div>`;
  return `<div class="lg"><button type="button" data-lsread="${esc(date+"/"+logKey(e))}">Read ${rn.minutes} min of ${esc(rn.book.title)}</button><button type="button" data-tbgo="read">Other</button></div>`;
}

// ---- taps
TAPS.unshift(["[data-lsread]","lsread"],["[data-mtwrite], [data-mtdisc]","mentor"],["[data-tbout], [data-tboutsave], [data-tbdisc]","outcome"],[".tb-one button","onething"],["[data-tbpage], [data-bklog], [data-rdidea]","bookpage"]);
document.addEventListener("mousedown",ev=>{ if(ev.target.closest(".tb-one button, .tb-out-f button")) ev.preventDefault(); });   // the field keeps focus, so the redraw on leaving it cannot swallow the tap
function leaveField(){ const a=document.activeElement; if(a&&a.blur) a.blur(); }
document.querySelector(".wrap").addEventListener("submit",ev=>{
  const f=ev.target.closest("form.tb-one"); if(!f) return; ev.preventDefault();
  const v=f.querySelector("input.one").value.trim().slice(0,280), id=f.dataset.one; leaveField(); if(!v){ render(); return; }
  const r=tbList("readingLog").find(x=>x.id===id||x.id===tbId(id)); if(r) tbPut("readingLog", { ...r, note:v, updatedAt:isoNow() });
  render(); tbSync();
});
document.querySelector(".wrap").addEventListener("click",ev=>{
  const t=ev.target;
  const disc=t.closest("a[data-tbdisc]"); if(disc){ const q=tbList("quarry").find(x=>x.id===disc.dataset.tbdisc);
    if(q && !q.discussed){ tbPut("quarry", { ...q, discussed:isoNow(), updatedAt:isoNow() }); setTimeout(()=>{ render(); tbSync(); }, 0); } return; }
  const out=t.closest("button[data-tbout]"); if(out){ outcomeFor=out.dataset.tbout; render(); afterRender(()=>{ const x=document.getElementById("tb-out-text"); if(x) x.focus(); }); return; }
  if(t.closest("button[data-tboutno]")){ outcomeFor=null; leaveField(); render(); return; }
  const sv=t.closest("button[data-tboutsave]"); if(sv){ const q=tbList("quarry").find(x=>x.id===sv.dataset.tboutsave), v=(document.getElementById("tb-out-text")||{}).value||"";
    outcomeFor=null; leaveField();
    if(q){ const text=v.replace(/\r/g,"").split("\n").map(l=>l.trim()).filter(Boolean).join("\n").slice(0,800);
      if(text) tbPut("quarry", { ...q, outcome:text, outcomeAt:isoNow(), status:"worked", updatedAt:isoNow() });
      else if(q.outcome){ const { outcome, outcomeAt, ...rest }=q; tbPut("quarry", { ...rest, updatedAt:isoNow() }); } }
    render(); tbSync(); return; }
  const ls_=t.closest("button[data-lsread]"); if(ls_){ const { date, e }=rowOf(ls_.dataset.lsread), rn=readingNow(); if(!e||!rn) return;
    const st=new Date(date+"T"+e.start+":00"), r=tbLogReading(rn.book.id, rn.minutes, st<now()?st.toISOString():null);
    tbLast=r.id; setLog(date, e, { status:"done", from:"reading", note:`${rn.minutes} min read` }); render(); sync("log"); tbSync(); return; }
  const mw=t.closest("button[data-mtwrite]"); if(mw){ const m=mentorLive(), q=m&&m.qs[+mw.dataset.mtwrite]; if(!q) return;
    const w=document.getElementById("tb-j-where"); w.value=`Mentor · ${q.text}`.slice(0,300); w.dispatchEvent(new Event("input",{ bubbles:true }));
    if(deskOn()){ if(!DESK_FULL.includes(page)) render(); else showPage(lastDeskPage||"today"); afterRender(writeFocus); }
    else { tbTab="journal"; showPage("tb"); afterRender(()=>{ const x=document.getElementById("tb-j-text"); x.focus(); flash(x); }); }
    return; }
  const pg=t.closest("[data-tbpage]"); if(pg){ openBook(pg.dataset.tbpage); return; }
  if(t.closest("button[data-bkclose]")){ bookOpen=null; render(); return; }
  const bl=t.closest("button[data-bklog]"); if(bl){ const sel=document.getElementById("tb-r-book"); sel.value=bl.dataset.bklog; tbMinutes=tbDefaultMinutes(sel.value); tbAgainKey=null; tbLast=null; bookOpen=null; render();
    afterRender(()=>flash(document.getElementById("tb-r-log"))); return; }
  const ri=t.closest("button[data-rdidea]"); if(ri){ const r=tbReadings().find(x=>x.id===tbId(ri.dataset.rdidea)); if(!r||!r.note) return;
    const b=tbList("books").find(x=>x.id===tbId(r.bookId))||{};
    tbPut("quarry", { id:tmpId("q"), createdAt:isoNow(), updatedAt:isoNow(), text:r.note, source:`Reading · ${b.title||"a book"}`, parentStoneId:null, status:"open", benchedAsStoneId:null, fromReading:r.id });
    render(); tbSync(); return; }
});
