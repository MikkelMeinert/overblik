// mentor.json (R6, 12 Dec): the weekly mentor card, written by the task "Mentorkort (hub)" on Friday evening, read only here
let mentorCard=ls.get("overblik.mentor",null);
async function loadCards(){
  await Promise.all([
    // today.json: written by the planner each morning. Used only if it is for today.
    // tomorrow.json: written each evening for the next day. Shown as Tomorrow, and as Today after midnight until the morning run has written today.json.
    (async()=>{ let t=null, m=null;
      try{ const r=await ghGet("today.json"); if(!r.missing){ const c=JSON.parse(r.text); if(c && c.date===ymd(now())) t=c; } }catch(e){}
      try{ const r=await ghGet("tomorrow.json"); if(!r.missing) m=JSON.parse(r.text); }catch(e){}
      todayFromEvening = !t && !!m && m.date===ymd(now());
      eveningToday = (m && m.date===ymd(now())) ? m : null;   // last evening's plan for today: it holds today's packing list
      todayCard = todayFromEvening ? m : t;
      if(todayCard){ const kept=ls.get("overblik.dayCards",{}); kept[todayCard.date]=todayCard; Object.keys(kept).sort().slice(0,-3).forEach(k=>delete kept[k]); ls.set("overblik.dayCards",kept); }
      tomorrowCard = (m && m.date===ymd(tomorrowOf(now()))) ? m : null; })(),
    // yesterday.json and week_ahead.json (10 Dec): yesterday from the calendar for the morning catch-up, and the next seven days
    (async()=>{ try{ const r=await ghGet("yesterday.json"); const c=r.missing?null:JSON.parse(r.text); yesterdayCard=(c&&c.date===ymd(new Date(now().getTime()-864e5)))?c:null; }catch(e){} })(),
    (async()=>{ try{ const r=await ghGet("week_ahead.json"); if(!r.missing){ aheadCard=JSON.parse(r.text); ls.set("overblik.ahead",aheadCard); } }catch(e){} })(),
    // preview.json (8 Dec): the morning run's draft of tomorrow, so the Tomorrow page is there all day. The evening plan wins.
    (async()=>{ try{ const r=await ghGet("preview.json"); const c=r.missing?null:JSON.parse(r.text); previewCard=(c && c.date===ymd(tomorrowOf(now()))) ? c : null; }catch(e){} })(),
    // training-data: state.json and plan.json of the training app, read only. Needs read access in the token; without it nothing shows.
    (async()=>{ try{ const date=ymd(now()), r=await ghGet("state.json", trRepo()); if(r.missing){ training=null; return; }
      let plan=null; try{ const pr=await ghGet("plan.json", trRepo()); if(!pr.missing) plan=JSON.parse(pr.text); }catch(e){}
      const st=JSON.parse(r.text), yd=addDays(date,-1);
      training={ date, day:trainingDay(st, plan, date), off:offOn(st, date), prev:{ date:yd, day:trainingDay(st, plan, yd) } }; }catch(e){ /* no access or offline: keep what we had */ } })(),
    // beach.json: written by the cphbeach Action. Optional; the Beach card shows only when it exists and reads.
    (async()=>{ try{ const r=await ghGet("triage.json"); if(!r.missing){ triage=JSON.parse(r.text); ls.set("overblik.triage",triage); } }catch(e){} })(),
    loadReminders(),   // 18 Dec: what the calendar really holds
    loadPeopleSeen(),   // R8: people_seen.json from the morning run
    (async()=>{ try{ const r=await ghGet("mentor.json"); mentorCard=r.missing?null:JSON.parse(r.text); ls.set("overblik.mentor",mentorCard); }catch(e){ /* offline or unreadable: keep the last card */ } })(),
    (async()=>{ try{ const r=await ghGet("beach.json"); beachCard = r.missing? null : JSON.parse(r.text); }catch(e){ beachCard=null; } })(),
    // weekly_log.jsonl: one line per ISO week from the Action (Sunday evening), with hours per area. In shadow mode it is under shadow/.
    (async()=>{ for(const f of ["weekly_log.jsonl","shadow/weekly_log.jsonl"]){ try{ const r=await ghGet(f); if(r.missing) continue;
      weekly=r.text.split("\n").filter(l=>l.trim()).map(l=>{ try{ return JSON.parse(l); }catch(e){ return null; } }).filter(x=>x&&x.week); weeklyFrom=f; ls.set("overblik.weekly",weekly); return; }catch(e){ return; } } })(),

    // template.json: the template week, edited by hand. A copy that fails validation never replaces the last good one.
    (async()=>{ try{ const r=await ghGet("template.json"); if(r.missing) return; let t=null; try{ t=JSON.parse(r.text); }catch(e){}
      if(validTemplate(t)){ template=t; templateError=false; ls.set(LS.tpl,t); } else templateError=true; }catch(e){ /* unreachable: keep the cached copy */ } })(),
  ]);
}
const clock = iso => iso ? new Date(iso).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"}) : "";
function setStatus(text, cls){ const s=document.getElementById("status"); s.textContent=text; s.className="status "+(cls||""); }

