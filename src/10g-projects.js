// =====================================================================
// R7 (12 Dec 2026): horizons. Projects and focus, a level above the week.
//  - projects.json (this app writes, through the sync layer): id, name, outcome in one line, optional `by`, status active,
//    someday or done; `dropped` takes one away. At most MAX_ACTIVE active; a sixth asks which one goes to Someday.
//  - An inbox item may carry `project`. A project's next step is its first open to-do in the usual order (due within a week,
//    this week, importance, oldest); it goes before the other items of the same importance everywhere (byImportance), as
//    the planner does with the same rule (planner.py apply_projects).
//  - Focus at the top of the To-dos page: each active project with its next step, its count and its date, or "No next step"
//    (a plain rule, his answer 3); an event he captured with prep is shown as a project of its own kind, read from events.json
//    and the prep items, never copied; Someday and Done folded under it.
//  - + Step on a project: what he types next is a to-do of that project (like + Prep). A new to-do with no project is offered
//    one at once when its words match a project (PROJECT_GUESS, his answer 4), and in the evening from Claude's triage.
//  - Quarter review: packs the quarter's numbers into a prompt and opens Claude; the outcome he pastes back is written to
//    tuning/YYYY-QN-review.md (this app is its only writer).
// =====================================================================
// `var`, not `let`: byImportance (02) reads it, and a sort may run before this part of the script has been reached
var projects = ls.get("overblik.projects", { items:[], dirty:false });
const MAX_ACTIVE = 5;
const PROJECT_GUESS = true;   // his answer 4 (12 Dec): offer a project at once from the words, before the evening triage
let projEditing=null, projAsk=null, stepFor=null, quarterOpen=false, quarterNote=ls.get("overblik.quarter", null);
const projAll = () => ((projects&&projects.items)||[]).filter(p=>!p.dropped);
const projById = id => projAll().find(p=>p.id===id) || null;
const projOrder = (x,y) => (x.by||"9999").localeCompare(y.by||"9999") || (x.created||"").localeCompare(y.created||"") || x.id.localeCompare(y.id);
const projActive = () => projAll().filter(p=>p.status==="active").sort(projOrder);
const projOpen = p => items.filter(i=>i.project===p.id && BLOCKS.includes(i.block) && !i.done);
function projSave(p, why){ p.updated=new Date().toISOString(); projects.dirty=true; ls.set("overblik.projects",projects); render(); sync(why||"project"); }
function projStatus(p, st){   // keeps the moves, so the quarter review can say what moved
  if(p.status===st) return; const at=new Date().toISOString();
  p.moves=(p.moves||[]).concat({ to:st, at }); p.status=st; if(st==="done") p.doneAt=at; else delete p.doneAt;
}

// ---- the next step (shared with byImportance in 02)
const byBase = (x,y) => (urgent(y)-urgent(x)) || (urgent(x)&&urgent(y)&&byOf(x).localeCompare(byOf(y))) || (thisWeek(y)-thisWeek(x)) || imp(y)-imp(x) || x.created.localeCompare(y.created) || x.id.localeCompare(y.id);
let nextMemo={ key:null, ids:new Set(), of:{} };
function nextSteps(){
  const act=new Set(((projects&&projects.items)||[]).filter(p=>p.status==="active"&&!p.dropped).map(p=>p.id));
  if(!act.size) return nextMemo={ key:"", ids:new Set(), of:{} };
  const key=[ymd(now()), [...act].join(), items.length, items.reduce((m,i)=>(i.updated||"")>m?i.updated:m,""), (triage&&triage.generated)||""].join("|");
  if(nextMemo.key===key) return nextMemo;
  const of={}; items.filter(i=>i.project&&act.has(i.project)&&BLOCKS.includes(i.block)&&isDue(i)).sort(byBase).forEach(i=>{ if(!of[i.project]) of[i.project]=i; });
  return nextMemo={ key, ids:new Set(Object.values(of).map(i=>i.id)), of };
}
function isNextStep(i){ return !!(i && i.project && nextSteps().ids.has(i.id)); }

// ---- on a to-do row: its project, and a project offered (Claude's triage, or his words matching a project)
function projTag(it){ const p=it.project&&projById(it.project); return p?` · ${esc(p.name)}${isNextStep(it)?" (next)":""}`:""; }
function projGuess(it){
  // a word of the project's name (its own word or the start of a compound: "jul" in "julepapir") counts 2, a word of its
  // outcome 1, a word of a to-do already in it 1 (5 letters or more, also inside a compound); 2 or more and no tie offers it
  if(!PROJECT_GUESS) return null; const w=capWords(it.text); if(!w.length) return null;
  let best=null, top=0, tie=false;
  projAll().filter(p=>p.status!=="done").forEach(p=>{
    const name=capWords(p.name), out=capWords(p.outcome||"").filter(x=>x.length>=5);
    const theirs=allItems().filter(i=>i.project===p.id&&i.id!==it.id).flatMap(i=>capWords(i.text)).filter(x=>x.length>=5);
    let s=0; w.forEach(x=>{ if(name.some(k=>x===k||x.startsWith(k))) s+=2; else if(out.some(k=>inWord(x,k))||theirs.some(k=>inWord(x,k))) s+=1; });
    if(s>top){ top=s; best=p; tie=false; } else if(s&&s===top) tie=true; });
  return top>=2 && !tie ? best : null;
}
function projSuggest(it){
  if(it.done||it.project||it.noproject||!BLOCKS.includes(it.block)) return "";
  const t=tri(it), tp=t&&t.project&&projById(t.project), p=tp&&tp.status!=="done" ? tp : projGuess(it); if(!p) return "";
  return `<li class="edit tri"><span>${tp?"Claude: part of":"Part of"} ${esc(p.name)}?</span><span class="acts"><button class="pick" type="button" data-projsug="${esc(it.id)}" data-v="${esc(p.id)}">Add</button><button class="pick" type="button" data-projsug="${esc(it.id)}" data-v="no">Not part of it</button></span></li>`;
}
function projSelect(it){
  const list=projAll().filter(p=>p.status!=="done"||p.id===it.project).sort(projOrder);
  if(!list.length && !it.project) return "";
  return `<select id="e-project" aria-label="Project"><option value="">No project</option>${list.map(p=>`<option value="${esc(p.id)}"${it.project===p.id?" selected":""}>${esc(p.name)}${p.status==="someday"?" (someday)":""}</option>`).join("")}</select>`;
}

// ---- Focus
const tickBox = id => `<button class="box" aria-label="Mark done" data-id="${esc(id)}"><svg viewBox="0 0 12 12" fill="none" stroke-width="2"><path d="M2 6.5l2.5 2.5L10 3.5"/></svg></button>`;
const plain = t => t.replace(/\s*\(\d+\s*m\)/i,"");
function projFormHTML(p){
  const v=p||{};
  return `<li class="fc-f"><input id="pj-name" value="${esc(v.name||"")}" placeholder="Project, like Jul 2026" aria-label="Project" autocomplete="off">`
    + `<input id="pj-out" value="${esc(v.outcome||"")}" placeholder="Done when … (one line)" aria-label="Outcome" autocomplete="off">`
    + `<label class="e-by">by <input id="pj-by" type="date" value="${esc(v.by||"")}" aria-label="By"></label>`
    + `<span class="acts"><button class="pick" type="button" id="pj-save">Save</button><button class="pick" type="button" id="pj-cancel">Cancel</button>`
    + (p ? (p.status==="active"?`<button class="pick" type="button" data-pst="someday">Someday</button>`:`<button class="pick" type="button" data-pst="active">Make active</button>`)
      + (p.status!=="done"?`<button class="pick" type="button" data-pst="done">Done</button>`:"") + `<button class="pick" type="button" data-pst="drop">Drop</button>` : "")
    + `</span></li>`;
}
function projLI(p){
  if(projEditing===p.id) return projFormHTML(p);
  const open=projOpen(p), nx=nextSteps().of[p.id], later=!nx&&open.filter(i=>i.due&&i.due>ymd(now())).sort((x,y)=>x.due.localeCompare(y.due))[0];
  const meta=[p.by?`by ${evLabel({date:p.by})}`:"", `${open.length} open`].filter(Boolean).join(" · ");
  return `<li class="fc-p${nx?"":" none"}"><div class="fc-h"><button type="button" class="fc-name" data-pedit="${esc(p.id)}">${esc(p.name)}</button><span class="mono${p.by&&p.by<ymd(now())?" late":""}">${esc(meta)}</span></div>`
    + (p.outcome?`<div class="fc-o">${esc(p.outcome)}</div>`:"")
    + (nx ? `<div class="item fc-n">${tickBox(nx.id)}<span class="txt">${esc(plain(nx.text))}<small>Next step · ${esc(nx.block[0].toUpperCase()+nx.block.slice(1))}${byOf(nx)?` · by ${esc(evLabel({date:byOf(nx)}))}`:""}</small></span></div>`
      : later ? `<div class="fc-none">Next step from ${esc(evLabel({date:later.due}))}: ${esc(plain(later.text))}</div>` : `<div class="fc-none">No next step</div>`)
    + `<div class="fc-a"><button type="button" class="link" data-pstep="${esc(p.id)}">+ Step</button></div></li>`;
}
function eventProjects(){   // an event with prep is a project of its own kind: read from events.json and the prep items, never copied
  return comingUp().filter(e=>e.kind==="event").map(e=>({ e, prep:items.filter(i=>i.prep&&i.prep.id===e.id) })).filter(x=>x.prep.length);
}
function renderFocus(){
  const el=document.getElementById("fc"); if(!el) return;
  const act=projActive(), some=projAll().filter(p=>p.status==="someday").sort(projOrder), done=projAll().filter(p=>p.status==="done").sort((x,y)=>(y.doneAt||"").localeCompare(x.doneAt||"")), evs=eventProjects();
  document.getElementById("fc-count").textContent=`${act.length}/${MAX_ACTIVE} active`;
  const ask=projAsk&&projById(projAsk);
  el.innerHTML=(projEditing==="new"?projFormHTML(null):"")
    + (ask?`<li class="fc-ask"><span>Five is the most. Which goes to Someday for “${esc(ask.name)}”?</span><span class="acts">${act.map(p=>`<button class="pick" type="button" data-pswap="${esc(p.id)}">${esc(p.name)}</button>`).join("")}<button class="pick" type="button" data-pswap="">Keep ${esc(ask.name)} in Someday</button></span></li>`:"")
    + act.map(projLI).join("")
    + evs.map(({e,prep})=>{ const open=prep.filter(i=>!i.done).sort(byBase), nx=open[0];
        return `<li class="fc-p fc-ev"><div class="fc-h"><b>${esc(e.title)}</b><span class="mono">${esc(evLabel(e))} ${esc(e.start)} · event · ${open.length} open</span></div>`
          + (nx?`<div class="item fc-n">${tickBox(nx.id)}<span class="txt">${esc(plain(nx.text))}<small>Next prep · by ${esc(evLabel({date:byOf(nx)||prepBy(e.date)}))}</small></span></div>`:`<div class="fc-o">All prep done</div>`)
          + `<div class="fc-a"><button type="button" class="link" data-prep="${esc(e.id)}">+ Prep</button></div></li>`; }).join("")
    + (!act.length&&projEditing!=="new"?`<li class="empty">No projects yet: the few things you are working towards over weeks, each with its next step.</li>`:"");
  const fold=(cls,title,list,btn)=>list.length?`<details class="fc-some ${cls}"${list.some(p=>p.id===projEditing)?" open":""}><summary>${title} (${list.length})</summary><ul>${list.map(p=>projEditing===p.id?projFormHTML(p):`<li><button type="button" class="fc-name" data-pedit="${esc(p.id)}">${esc(p.name)}</button>${p.outcome?` <small>${esc(p.outcome)}</small>`:""}${btn(p)}</li>`).join("")}</ul></details>`:"";
  document.getElementById("fc-more").innerHTML=fold("some","Someday",some,p=>` <button class="pick" type="button" data-pact="${esc(p.id)}">Make active</button>`)
    + fold("done","Done",done,p=>` <small class="mono">${esc((p.doneAt||"").slice(0,10))}</small>`);
  const q=quarterOf(now());
  document.getElementById("fc-foot").innerHTML=`<button type="button" class="link" id="pj-new">+ Project</button><button type="button" class="link" id="pj-quarter">Quarter review</button>`
    + (quarterOpen?`<div class="fc-q"><div class="src">Opened Claude with ${esc(q.key)} so far. When you are done, paste the outcome here; it is kept in the hub under tuning/${esc(q.key)}-review.md.</div><textarea id="pq-text" rows="5" placeholder="Paste the outcome of the review"></textarea><span class="acts"><button class="pick" type="button" id="pq-save">Save</button><button class="pick" type="button" id="pq-cancel">Cancel</button></span></div>`
      : quarterNote ? `<div class="src">${esc(quarterNote.key)} review ${quarterNote.pending?"waiting to sync":"saved"} ${esc((quarterNote.at||"").slice(0,10))}</div>` : "");
}

// ---- the quarter review
function quarterOf(d){   // the first three weeks of a quarter review the one before it
  const x=new Date(d); x.setDate(x.getDate()-21); const y=x.getFullYear(), q=Math.floor(x.getMonth()/3);
  const from=`${y}-${String(q*3+1).padStart(2,"0")}-01`, end=new Date(y, q*3+3, 0);
  return { key:`${y}-Q${q+1}`, from, to:ymd(end) };
}
function quarterPrompt(d){
  const q=quarterOf(d), inQ=s=>!!s&&s.slice(0,10)>=q.from&&s.slice(0,10)<=q.to, lines=[];
  const weeks=(weekly||[]).filter(w=>w.from>=q.from&&w.from<=q.to);
  lines.push(`Weeks logged: ${weeks.length}${weeks.some(w=>w.week==="2026-W47")?" (week 47, the first, is listed but left out of the averages)":""}.`);
  weeks.forEach(w=>{ const g=groupsOf(w), th=w.themes||{}, ib=w.inbox||{};
    lines.push(`${w.week}: `+Object.entries(g).map(([k,v])=>`${k} ${v.done}${targets.targets&&targets.targets[k]!=null?`/${targets.targets[k]}`:""} h`).join(", ")
      + (Object.keys(th).length?`; themes `+Object.entries(th).map(([k,v])=>`${k} ${v.hours} of ${v.budget} h`).join(", "):"")
      + (ib.captured!=null?`; to-dos in ${ib.captured}, done ${ib.done}`:"")
      + (w.logged?`; rows logged ${w.logged.rows} (done ${w.logged.done}, partly ${w.logged.partly}, skipped ${w.logged.skipped})`:"")); });
  const avg=weeks.filter(w=>w.week!=="2026-W47");
  if(avg.length){ const sum={}; avg.forEach(w=>Object.entries(groupsOf(w)).forEach(([k,v])=>{ sum[k]=(sum[k]||0)+(v.done||0); }));
    lines.push(`Average per week (${avg.length} weeks): `+Object.entries(sum).map(([k,v])=>`${k} ${Math.round(v/avg.length*10)/10} h`).join(", ")+"."); }
  const all=allItems().filter(i=>BLOCKS.includes(i.block));
  const dropped=all.filter(i=>i.dropped&&inQ(i.done));
  lines.push(`To-dos: ${all.filter(i=>inQ(i.created)).length} in, ${all.filter(i=>i.done&&!i.dropped&&!i.moved&&inQ(i.done)).length} done, ${dropped.length} dropped, ${all.filter(i=>!i.done).length} open now.`);
  if(dropped.length) lines.push(`Dropped: ${dropped.map(i=>plain(i.text)).join("; ")}.`);
  const P=projAll(), moved=p=>(p.moves||[]).filter(m=>inQ(m.at));
  lines.push(`Projects active now: ${projActive().map(p=>`${p.name} (${p.outcome||"no outcome"}${p.by?`, by ${p.by}`:""}; ${projOpen(p).length} open, next: ${nextSteps().of[p.id]?plain(nextSteps().of[p.id].text):"none"})`).join("; ")||"none"}.`);
  const started=P.filter(p=>inQ(p.created)), fin=P.filter(p=>p.status==="done"&&inQ(p.doneAt)), parked=P.filter(p=>moved(p).some(m=>m.to==="someday"));
  lines.push(`Projects started: ${started.map(p=>p.name).join(", ")||"none"}. Finished: ${fin.map(p=>p.name).join(", ")||"none"}. Moved to someday: ${parked.map(p=>p.name).join(", ")||"none"}. Someday now: ${P.filter(p=>p.status==="someday").map(p=>p.name).join(", ")||"none"}.`);
  return "https://claude.ai/new?q=" + encodeURIComponent(`Be my reviewer for the quarter ${q.key} (${q.from} to ${q.to}). Below are the numbers from my planner. Ask me what the numbers do not show before you conclude anything, push back where my weeks and my projects do not match, and keep it short. When I say we are done, write an outcome I can paste back into my notes: at most six short lines, no heading, no bullets: what went well, what did not, which projects to keep, park, finish or start, and one change to my week.\n\n${lines.join("\n")}`);
}
async function flushQuarter(){   // the pasted outcome goes to tuning/YYYY-QN-review.md, appended under the date; offline it waits
  if(!quarterNote||!quarterNote.pending||!configured()) return;
  const path=`tuning/${quarterNote.key}-review.md`;
  for(let attempt=0; attempt<3; attempt++){
    const r=await ghGet(path);
    const head=r.missing?`# Quarter review ${quarterNote.key}\n\nWritten by the Overblik app: the outcome of the quarter review he pasted back, under the day he saved it.\n`:r.text.replace(/\n*$/,"\n");
    const put=await ghPut(path, `${head}\n## ${quarterNote.at.slice(0,10)}\n\n${quarterNote.text.trim()}\n`, r.missing?null:r.sha, `overblik: quarter review ${quarterNote.key}`);
    if(!put.conflict){ quarterNote={ ...quarterNote, pending:false }; ls.set("overblik.quarter",quarterNote); return; }
  }
  throw new Error(`${path}: could not write`);
}

// ---- taps
TAPS.unshift(["[data-pstep], [data-pedit], #pj-new, #pj-save, [data-pact], [data-pst], [data-pswap]","project"],["[data-projsug]","projsug"],["#pj-quarter, #pq-save","quarter"]);
function projAddActive(p){   // a sixth active one asks which goes to Someday; until he picks, the new one waits there
  if(projActive().filter(x=>x.id!==p.id).length>=MAX_ACTIVE){ projStatus(p,"someday"); projAsk=p.id; } else { projStatus(p,"active"); projAsk=null; }
}
document.querySelector(".wrap").addEventListener("click",ev=>{
  const t=ev.target;
  if(t.closest("#pj-new")){ projEditing="new"; projAsk=null; render(); afterRender(()=>{ const x=document.getElementById("pj-name"); if(x) x.focus(); }); return; }
  const ed=t.closest("button[data-pedit]"); if(ed){ projEditing=projEditing===ed.dataset.pedit?null:ed.dataset.pedit; render(); return; }
  if(t.closest("#pj-cancel")){ projEditing=null; leaveField(); render(); return; }
  if(t.closest("#pj-save")){
    const name=(document.getElementById("pj-name").value||"").trim(), outcome=(document.getElementById("pj-out").value||"").trim(), by=document.getElementById("pj-by").value||"";
    leaveField(); if(!name){ projEditing=null; render(); return; }
    if(projEditing==="new"){ const p={ id:"p-"+uid(), name, outcome, created:ymd(now()), status:null, ...(by?{by}:{}) }; projects.items.push(p); projAddActive(p); projEditing=null; projSave(p,"project"); return; }
    const p=projById(projEditing); projEditing=null; if(!p){ render(); return; }
    p.name=name; p.outcome=outcome; if(by) p.by=by; else delete p.by; projSave(p,"project"); return;
  }
  const st=t.closest("button[data-pst]"); if(st){ const p=projById(projEditing); projEditing=null; leaveField(); if(!p){ render(); return; }
    if(st.dataset.pst==="drop"){ p.dropped=true; if(projAsk===p.id) projAsk=null; } else if(st.dataset.pst==="active") projAddActive(p); else { projStatus(p, st.dataset.pst); if(projAsk===p.id) projAsk=null; }
    projSave(p,"project"); return; }
  const ac=t.closest("button[data-pact]"); if(ac){ const p=projById(ac.dataset.pact); if(p){ projAddActive(p); projSave(p,"project"); } return; }
  const sw=t.closest("button[data-pswap]"); if(sw){ const p=projById(projAsk); projAsk=null; if(!p){ render(); return; }
    if(sw.dataset.pswap){ const o=projById(sw.dataset.pswap); if(o){ projStatus(o,"someday"); o.updated=new Date().toISOString(); } projStatus(p,"active"); }
    projSave(p,"project"); return; }
  const sp=t.closest("button[data-pstep]"); if(sp){ const p=projById(sp.dataset.pstep); if(!p) return;
    stepFor={ id:p.id, name:p.name, until:new Date(now().getTime()+10*60000).toISOString() }; prepFor=null;
    if(!BLOCKS.includes(block)){ chipByHand=false; capMenu=false; showBlock(capGuess(document.getElementById("cap").value)); }
    window.scrollTo(0,0); renderEvents(); syncCap(); document.getElementById("cap").focus(); return; }
  if(t.closest("#step-done")){ stepFor=null; renderEvents(); syncCap(); return; }
  const sg=t.closest("button[data-projsug]"); if(sg){ const it=items.find(i=>i.id===sg.dataset.projsug); if(!it) return;
    if(sg.dataset.v==="no") it.noproject=true; else { it.project=sg.dataset.v; delete it.noproject; }
    it.updated=new Date().toISOString(); meta.dirty=true; saveLocal(); render(); sync("project"); return; }
  if(t.closest("#pj-quarter")){ quarterOpen=true; render(); window.open(quarterPrompt(now()), "_blank", "noopener"); afterRender(()=>{ const x=document.getElementById("pq-text"); if(x) x.focus(); }); return; }
  if(t.closest("#pq-cancel")){ quarterOpen=false; leaveField(); render(); return; }
  if(t.closest("#pq-save")){ const v=(document.getElementById("pq-text").value||"").trim(); quarterOpen=false; leaveField();
    if(v){ quarterNote={ key:quarterOf(now()).key, text:v, at:new Date().toISOString(), pending:true }; ls.set("overblik.quarter",quarterNote); sync("quarter"); }
    render(); return; }
});
// HUB_FILES row: projects.json (this app writes; merged by id, the newest `updated` wins; `dropped` travels as a flag)
HUB_FILES.projects = { path:"projects.json", field:"items", store:"overblik.projects", get:()=>projects, set:v=>{ projects=v; },
  keep:l=>[...l].sort((x,y)=>(x.created||"").localeCompare(y.created||"")||x.id.localeCompare(y.id)),
  shape:(items,ts)=>({ version:1, updated:ts, items }), message:()=>"overblik: project" };
