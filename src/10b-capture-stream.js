// =====================================================================
// 4b. One capture stream (R2, 12 Dec 2026)
// =====================================================================
// Everything he types is kept first; being a to-do, idea, event or app idea is a classification on top. A text with an
// action in it is a to-do as before, a text with a day and a time an event, anything else a note (`block: "note"` in
// inbox.json, never planned or counted as a to-do). One label under the box says the guess; a tap on it opens the choices.
// Claude's triage may say what a note really is; the app files it (to-do, idea, app idea) and shows Undo for a week.
// Why (roadmap R2): the three "ideas" captured from 17 Nov to 10 Dec were app feedback filed under Idé, and to-do inflow
// fell 17, 15, 7, 2 a week: having to decide the kind at the moment of capture is the habit that does not stick.
const NOTE_DEFAULT = true;    // his answer 2: no signal at all is a note (false: Praktisk, as before R2)
const AUTO_FILE = true;       // his answer 1: triage files a note without a tap, with Undo for a week (false: a suggestion he taps)
const FILED_DAYS = 7;         // how long "Filed as … · Undo" stays on a note Claude filed
// Words that say "do something" when they open the text: Danish imperatives and English verbs. His own past to-dos add theirs.
const VERBS = new Set(("køb bestil book ring skriv send mail sms find tjek check ret fix fiks lav få hent aflever betal opdater forny opsig meld "
  + "tilmeld afmeld planlæg spørg overvej besøg giv sælg byt returner reparer rens rengør vask ryd smør skift sæt saml mal hæng bor monter "
  + "print scan læs undersøg søg ansøg aftal inviter husk gør tag lån lej flyt pak sorter gem slet svar kontakt prøv start afslut ordne ordn "
  + "arranger forbered øv træn skaf gennemgå bestem beslut vælg kig hjælp fortæl del klip vand fej støvsug tøm fyld oplad installer opret "
  + "nulstil overfør tilføj fjern aflys udfyld underskriv indsend indberet anmeld bed tak ønsk prep opsæt indstil afbestil genbestil "
  + "buy order call phone text email write reply answer repair make get fetch pick pay update renew cancel sign register plan ask "
  + "consider visit give sell return clean wash tidy oil change replace set assemble paint hang put drill mount scan read watch research "
  + "look search apply arrange invite remember take borrow rent move pack sort save delete contact try start finish prepare practise "
  + "practice train decide choose help tell share cut water empty fill charge install create reset backup transfer add remove submit "
  + "file claim thank schedule review figure organise organize sort deal sign book").split(" "));
const STOP = new Set(("til med for den det der som har han hun jeg vil kan skal ikke men også eller efter over under ved fra hvad hvor når dem "
  + "din min mit sin sit vores være blev bliver have var nogle noget meget mere bare lige godt ting tænker måske hvis andre andet "
  + "the and with from that this was are you your his her its our into about over when what then than has had not but just also "
  + "some any all one two more very there their they them would could should maybe thing things think really like other others every "
  + "want need good point people time much many own").split(" "));
const capWords = t => words(t).filter(x=>!STOP.has(x));
// What his to-dos look like, learned from what he filed (done and archived ones too): the words they open with and their words.
const firstWord = t => (String(t||"").toLowerCase().match(/[a-zæøåéü]+/)||[""])[0];
const PRONOUN = new Set("i we you it my our the a an jeg vi du man det der den han hun min mit en et".split(" "));
function todoVocab(except){
  const first=new Set(), seen={}; allItems().forEach(i=>{ if(!BLOCKS.includes(i.block)||i.id===except) return;
    const f=firstWord(i.text); if(f.length>=2&&!PRONOUN.has(f)&&!STOP.has(f)) first.add(f);
    new Set(capWords(i.text).filter(x=>x.length>=4)).forEach(x=>{ seen[x]=(seen[x]||0)+1; }); });
  return { first, seen };
}
// A to-do. Strong signs, at any length: an action word first ("Køb", "Få lavet", "Put up"), "I need to", "jeg skal", his
// "(NNm)", a deadline, a repeat. Weak signs, only in a short text (at most WEAK_MAX words that are not filler): the word his
// own to-dos open with, a seed word of a block or a word from one of his past to-dos, also inside a compound ("skærmrengøring").
// Long texts are thoughts: measured on his real texts on 12 Dec, generic words ("want", "other", "idea") made 8 of his 16
// Tankebænken ideas look like to-dos when the weak signs counted at any length. HANDOVER has the numbers.
const WEAK_MAX = 12;
const inWord = (x,k) => x===k || (k.length>=5 && x.includes(k));
function hasAction(text, except){
  const t=String(text||""); if(/\(\d+\s*m\)/i.test(t)) return true;
  if(parseBy(t, ymd(now())) || parseRepeat(t)) return true;
  if(/^\s*(i|we|jeg|vi)\s+(need to|have to|must|should|skal|må|bør)\s/i.test(t)) return true;
  const first=firstWord(t); if(VERBS.has(first)) return true;
  const w=capWords(t); if(!w.length || w.length>WEAK_MAX) return false;
  const v=todoVocab(except), vocab=Object.keys(v.seen);
  if(v.first.has(first)) return true;
  if(w.some(x=>BLOCKS.some(b=>SEED[b] && SEED[b].split(" ").some(k=>inWord(x,k))))) return true;
  return w.some(x=>x.length>=4 && vocab.some(k=>inWord(x,k)));
}
// The guess while he types: "app", "event", "note" or a block. A + Prep under way is always a to-do for that event.
function capGuess(text, except){
  const t=String(text||"").trim();
  if(!t) return prepFor||stepFor ? "praktisk" : (NOTE_DEFAULT ? "note" : "praktisk");
  const ev=parseEvent(t); if(ev&&ev.dated) return "event";   // a day and a time first, as before R2
  if(!prepFor && !stepFor && looksLikeGrocery(t)) return "grocery";   // 18 Dec
  if(looksLikeApp(t)) return "app";
  if(prepFor || stepFor || hasAction(t, except) || !NOTE_DEFAULT) return guessBlock(t);
  return "note";
}
const KIND_LABEL = { praktisk:"To-do · Praktisk", hus:"To-do · Hus", fremtid:"To-do · Fremtid", note:"Note", idea:"Idea", app:"App idea", event:"Event", grocery:"Groceries" };
let capMenu=false;
function renderCapKind(){
  const l=document.getElementById("cap-kind"); if(!l) return;
  l.dataset.k=block; document.getElementById("cap-kind-l").textContent=KIND_LABEL[block]||block;
  l.setAttribute("aria-expanded",String(capMenu)); document.getElementById("cap-menu").hidden=!capMenu;
}

// ---- notes: loose notes newest first on the Tankebænken page, each with To-do, Idea, Journal, Drop (until R3's Days view)
const openNotes = () => items.filter(i=>i.block==="note"&&!i.done).sort((x,y)=>(y.updated||"").localeCompare(x.updated||"")||y.id.localeCompare(x.id));
const filedLately = () => items.filter(i=>i.filed&&i.filed.from==="note"&&!i.filed.undone&&now()-new Date(i.filed.at)<FILED_DAYS*864e5)
  .sort((x,y)=>y.filed.at.localeCompare(x.filed.at));
const FILED_AS = { todo:"To-do", idea:"Idea", app:"App idea", journal:"Journal", drop:"Dropped" };
const filedLabel = i => (FILED_AS[i.filed.kind]||i.filed.kind) + (i.filed.kind==="todo"&&BLOCKS.includes(i.block)?" · "+i.block[0].toUpperCase()+i.block.slice(1):"");
// File a note as something else. by: "you" (a tap in the Notes list) or "claude" (the triage, applied by the app).
function fileNote(it, kind, by, block){
  const ts=new Date().toISOString(); it.filed={ from:"note", kind, by, at:ts };
  if(kind==="todo"){ it.block=block&&BLOCKS.includes(block)?block:guessBlock(it.text); const b=dueWords(it.text, it.created); if(b&&!it.by) it.by=b; }
  else if(kind==="app") it.block="app";
  else if(kind==="idea"){
    const had=tbList("quarry").find(q=>q.fromNote===it.id);   // two devices filing the same note make one idea
    if(had) it.filed.idea=had.id;
    else { tbAddIdea(it.text, "Note in Overblik"); const q=tb.pend.quarry[tb.pend.quarry.length-1]; q.fromNote=it.id; tbSave(); it.filed.idea=q.id; }
    it.done=ts; it.moved="idea";
  }
  else if(kind==="journal"){ tb.journal.push({ createdAt:ts, text:it.text, where:"From a note" }); tbSave(); it.done=ts; it.moved="journal"; }
  else if(kind==="drop"){ it.done=ts; it.dropped=true; }
  it.updated=ts; meta.dirty=true; saveLocal();
}
function unfileNote(it){
  const f=it.filed, ts=new Date().toISOString(); if(!f) return;
  if(f.kind==="idea"&&f.idea){ const id=tbId(f.idea), p=tb.pend.quarry.findIndex(q=>q.id===f.idea&&String(q.id).startsWith("tmp-")&&!tbBusy);
    if(p>=0){ tb.pend.quarry.splice(p,1); tbSave(); }
    else { const q=tbList("quarry").find(x=>x.id===id); if(q) tbPut("quarry", { ...q, status:"moved", movedTo:"overblik-note", updatedAt:isoNow() }); } }
  it.block="note"; it.done=null; delete it.moved; delete it.dropped; delete it.filed; if(f.kind==="todo") delete it.by;
  it.nofile=true;   // Claude's word on this note is not applied again
  it.updated=ts; meta.dirty=true; saveLocal();
}
// Claude's triage of the open notes (triage.json `kind`), applied after each sync. Only notes: anything he filed as a to-do
// still needs his tap, as since 26 Nov. A packing rule or an event stays a note with a one-tap suggestion: it needs his fields.
const AUTO_KINDS = { todo:"todo", purchase:"todo", idea:"idea", wish:"app" };
function fileFromTriage(){
  if(!AUTO_FILE) return 0; let n=0;
  items.forEach(i=>{ if(i.block!=="note"||i.done||i.nofile||i.filed) return; const t=tri(i); const k=t&&AUTO_KINDS[t.kind]; if(!k) return;
    fileNote(i, k, "claude", t.block); n++; });
  if(n){ render(); if(items.some(i=>i.filed&&i.filed.kind==="idea"&&i.filed.by==="claude")) tbSync(); }
  return n;
}
function renderNotes(){
  const sec=document.getElementById("notes-sec"); if(!sec) return;
  const open=openNotes(), filed=filedLately();
  sec.hidden=!open.length&&!filed.length;
  document.getElementById("notes-count").textContent=open.length?`${open.length} loose`:"";
  const sug=i=>{ const t=tri(i); if(!t||i.nofile) return "";
    const k=AUTO_KINDS[t.kind];
    if(k&&!AUTO_FILE) return `<button class="pick" type="button" data-note="${esc(i.id)}" data-v="${k}${k==="todo"&&t.block?":"+esc(t.block):""}">Claude: ${k==="todo"?"a to-do":k==="idea"?"an idea":"an app idea"}</button>`;
    if(t.kind==="packing") return `<button class="pick" type="button" data-tri="${esc(i.id)}" data-v="pack">Claude: a packing rule</button>`;
    if(t.kind==="event") return `<button class="pick" type="button" data-tri="${esc(i.id)}" data-v="event">Claude: an event</button>`;
    return ""; };
  document.getElementById("notes").innerHTML=open.map(i=>`<li class="note"><div class="nt">${esc(i.text)}<small>${i.created===ymd(now())?"today":esc(evLabel({date:i.created}))}</small></div>
    <div class="acts"><button class="pick" type="button" data-note="${esc(i.id)}" data-v="todo">To-do · ${esc((b=>b[0].toUpperCase()+b.slice(1))(guessBlock(i.text)))}</button><button class="pick" type="button" data-note="${esc(i.id)}" data-v="idea">Idea</button><button class="pick" type="button" data-note="${esc(i.id)}" data-v="journal">Journal</button><button class="pick" type="button" data-note="${esc(i.id)}" data-v="drop">Drop</button>${sug(i)}</div></li>`).join("")
    || '<li class="empty"><small>No loose notes. What you type without an action in it lands here.</small></li>';
  document.getElementById("notes-filed").innerHTML=filed.length?`<details class="built"${filed.some(i=>i.filed.by==="claude")?" open":""}><summary>Filed this week (${filed.length})</summary><ul>${filed.map(i=>
    `<li><span>${i.filed.by==="claude"?"Claude filed as":"Filed as"} <b>${esc(filedLabel(i))}</b>: ${esc(i.text.replace(/\s*\(\d+\s*m\)/i,""))}</span>${i.filed.kind==="journal"?"":` <button type="button" class="link" data-unfile="${esc(i.id)}">Undo</button>`}</li>`).join("")}</ul></details>`:"";
}
document.querySelector(".wrap").addEventListener("click",ev=>{
  const u=ev.target.closest("button[data-unfile]");
  if(u){ const it=items.find(i=>i.id===u.dataset.unfile); if(!it) return; const idea=it.filed&&it.filed.kind==="idea"; unfileNote(it); render(); sync("unfile"); if(idea) tbSync(); return; }
  const b=ev.target.closest("button[data-note]"); if(!b) return; const it=items.find(i=>i.id===b.dataset.note); if(!it||it.block!=="note") return;
  const [v,blk]=b.dataset.v.split(":"); fileNote(it, v, "you", blk); render(); sync("note"); if(v==="idea"||v==="journal") tbSync();
});
