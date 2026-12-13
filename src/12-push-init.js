// =====================================================================
// 6. Offline shell and evening push. sw.js caches the shell; push.json in the data repo holds one subscription
//    per device (this app is its only writer) and planner/action.py sends to it. The public VAPID key is public
//    by design; its private half is an Actions secret in the data repo.
// =====================================================================
const VAPID_PUBLIC = "BA5-PP6hRj3PKSKwOBQNsg-MaLYWeps02eG4Eh0-Zk1mfaxYYjLKVQ6LIyLJEQhRCxrL8KYwVyf22XWI9LBYGDQ";
const swOK = "serviceWorker" in navigator && (location.protocol==="https:" || ["localhost","127.0.0.1"].includes(location.hostname));
if(swOK) navigator.serviceWorker.register("sw.js").catch(e=>console.warn(e));
const standalone = () => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone===true;
function deviceId(){ let d=ls.get(LS.device,null); if(!d){ d=uid(); ls.set(LS.device,d); } return d; }
function deviceName(){ const u=navigator.userAgent; return /iPhone/.test(u)?"iPhone":/iPad/.test(u)?"iPad":/Android/.test(u)?"Android":/Mac/.test(u)?"Mac":"browser"; }
function b64uBytes(s){ const b=atob((s+"=".repeat((4-s.length%4)%4)).replace(/-/g,"+").replace(/_/g,"/")); return Uint8Array.from(b,c=>c.charCodeAt(0)); }
async function pushFile(update){   // drop this device's entry, let update() add it back or not; rewriteFile re-reads on a conflict
  await rewriteFile("push.json", j=>{ let subs=[]; try{ subs=(j&&j.subscriptions)||[]; }catch(e){}
    const next=update(subs.filter(x=>x.device_id!==deviceId()));
    return { updated:new Date().toISOString(), subscriptions:next }; }, o=>`overblik: push (${o.subscriptions.length} device${o.subscriptions.length===1?"":"s"})`);
}
async function pushSub(){ const reg=await navigator.serviceWorker.ready; return { reg, sub: await reg.pushManager.getSubscription() }; }
let pushIsOn=false;   // as last read; lets a tap ask for permission before any await (Safari wants it inside the tap)
async function refreshPush(){
  const btn=document.getElementById("p-toggle"), msg=document.getElementById("p-msg");
  if(!swOK || !("PushManager" in window) || !("Notification" in window)){
    btn.disabled=true; msg.textContent = standalone() ? "not available in this browser" : "open Overblik from the Home Screen to use push"; return;
  }
  btn.disabled=false;
  try{ const { sub }=await pushSub(); pushIsOn=!!sub; btn.textContent = sub ? "Turn off evening push" : "Turn on evening push";
    msg.textContent = sub ? "on for this device" : (Notification.permission==="denied" ? "notifications are blocked for Overblik in Settings" : "off"); }
  catch(e){ msg.textContent="could not read the push state"; }
}
document.getElementById("p-toggle").addEventListener("click",async()=>{
  const msg=document.getElementById("p-msg");
  if(!configured()){ msg.textContent="set up the data repo first"; return; }
  try{
    const asked = pushIsOn ? null : Notification.requestPermission();
    const { reg, sub }=await pushSub();
    if(sub){ await sub.unsubscribe(); await pushFile(list=>list); }
    else{
      if(await (asked || Notification.requestPermission())!=="granted"){ msg.textContent="notifications were not allowed"; return; }
      const j=(await reg.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:b64uBytes(VAPID_PUBLIC) })).toJSON();
      await pushFile(list=>[...list,{ device_id:deviceId(), device:deviceName(), endpoint:j.endpoint, keys:j.keys, at:new Date().toISOString() }]);
    }
  }catch(e){ console.warn(e); msg.textContent="failed: "+e.message; return; }
  refreshPush();
});
document.querySelectorAll(".tb-tabs .chip").forEach(c=>c.addEventListener("click",()=>{ tbTab=c.dataset.tb; render(); }));
document.getElementById("tb-j-save").addEventListener("click",()=>{
  const t=document.getElementById("tb-j-text"), w=document.getElementById("tb-j-where"); if(!t.value.trim()) return;
  tb.journal.push({ createdAt:isoNow(), text:t.value.trim(), where:journalWhere(w.value.trim()) }); tbSave(); t.value=""; w.value=""; clearDraft(); render(); tbSync();   // R4: the draft goes, and on the desk an idea being worked names the entry
});
// Reading (wish of 28 Nov): one duration, set with the slider or by 5 minutes, then one Log button. The line under it says
// what was logged, when, and whether it is saved; the same book again within READ_AGAIN_MIN minutes needs a second tap.
const setMin=m=>{ tbMinutes=Math.min(180,Math.max(5,Math.round(m/5)*5));   // light: the slider fires on every step
  if(tbAgainKey){ tbAgainKey=null; render(); return; }
  document.getElementById("tb-r-min").value=String(tbMinutes); document.getElementById("tb-r-val").textContent=minLabel(tbMinutes);
  document.getElementById("tb-r-log").textContent="Log "+minLabel(tbMinutes); };
document.getElementById("tb-r-min").addEventListener("input",e=>setMin(+e.target.value));
document.getElementById("tb-r-dn").addEventListener("click",()=>setMin((tbMinutes||30)-5));
document.getElementById("tb-r-up").addEventListener("click",()=>setMin((tbMinutes||30)+5));
document.getElementById("tb-r-book").addEventListener("change",e=>{ tbMinutes=tbDefaultMinutes(e.target.value); tbAgainKey=null; tbLast=null; render(); });
// When (8 Dec): "Just now" as before; "Earlier today" and "Yesterday" ask for the start, suggested as now minus the minutes
// (today) or the evening Læsning (yesterday). It goes back to "Just now" after each log.
const rdHHMM=d=>`${String(d.getHours()).padStart(2,"0")}:${String(Math.floor(d.getMinutes()/5)*5).padStart(2,"0")}`;
function rdWhenUI(){ const w=document.getElementById("tb-r-when").value, at=document.getElementById("tb-r-at");
  at.hidden = w==="now"; if(w==="now") return;
  const n=now(), lae=((todayCard||templateDay(n)||{events:[]}).events||[]).find(e=>/^læsning/i.test(e.name));
  at.value = w==="yesterday" ? (lae?lae.start:"21:00") : rdHHMM(new Date(n.getTime()-(tbMinutes||30)*60000)); }
function rdWhen(){ const w=document.getElementById("tb-r-when").value, v=document.getElementById("tb-r-at").value;
  if(w==="now"||!/^\d{2}:\d{2}$/.test(v)) return null;
  const d=new Date(now()); if(w==="yesterday") d.setDate(d.getDate()-1); d.setHours(+v.slice(0,2), +v.slice(3,5), 0, 0);
  return d>now() ? null : d; }
document.getElementById("tb-r-when").addEventListener("change",rdWhenUI);
document.getElementById("tb-r-log").addEventListener("click",()=>{
  const sel=document.getElementById("tb-r-book"), book=sel.value; if(!book){ sel.focus(); return; }
  const id=book==="news"?tbNewsId():tbId(book), m=tbMinutes||30, at=rdWhen();
  const recent=tbReadings().filter(r=>tbId(r.bookId)===tbId(id)&&r.updatedAt&&(now()-new Date(r.updatedAt))<READ_AGAIN_MIN*60000)
    .sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
  if(recent && !(tbAgainKey&&tbAgainKey.id===recent.id)){ tbAgainKey={ id:recent.id }; render(); return; }
  tbAgainKey=null; tbLast=tbLogReading(id, m, at).id;
  document.getElementById("tb-r-when").value="now"; rdWhenUI(); render(); tbSync();
});
document.getElementById("tb-read").addEventListener("click",e=>{ const b=e.target.closest("[data-tbrdel]"); if(!b) return;
  const id=b.dataset.tbrdel; if(tbLast&&tbId(tbLast)===tbId(id)) tbLast=null; tbAgainKey=null; tbRemoveReading(id); render(); tbSync(); });
document.getElementById("tb-b-add").addEventListener("click",()=>{
  const t=document.getElementById("tb-b-title"); if(!t.value.trim()) return;
  tbAddBook(t.value.trim(), document.getElementById("tb-b-author").value.trim(), document.getElementById("tb-b-kind").value, document.getElementById("tb-b-status").value, document.getElementById("tb-b-owned").checked);
  t.value=""; document.getElementById("tb-b-author").value=""; render(); tbSync();
});
document.querySelector(".wrap").addEventListener("change",ev=>{
  const sel=ev.target.closest("select[data-tbstatus]"); if(!sel) return;
  const b=tbList("books").find(x=>x.id===sel.dataset.tbstatus); if(!b) return;
  tbPut("books",{ ...b, ...bookDates(b, sel.value), status:sel.value, updatedAt:isoNow() }); render(); tbSync();   // R6: started and finished
});
document.getElementById("tb-lib-q").addEventListener("input",()=>renderTb(now()));
document.getElementById("tb-imp-go").addEventListener("click",async()=>{
  const files=[...document.getElementById("tb-imp").files], msg=document.getElementById("tb-imp-msg"); if(!files.length){ msg.textContent="pick a file first"; return; }
  try{ const parsed=await Promise.all(files.map(f=>f.text().then(parseCsv)));
    const r=tbImport(parsed); msg.textContent=`${r.added} books added, ${r.updated} marked as owned, ${r.same} already there. Syncing…`;
    render(); await tbSync(); msg.textContent=`${r.added} books added, ${r.updated} marked as owned, ${r.same} already there.`; }
  catch(e){ msg.textContent="could not read the file: "+e.message; }
});
document.querySelector(".wrap").addEventListener("click",ev=>{
  const bk=ev.target.closest("button[data-tbbook]"); if(bk){ const b=tbList("books").find(x=>x.id===bk.dataset.tbbook); if(b){
    const ch = bk.dataset.f==="kind" ? { kind: b.kind==="easy"?"thinking":"easy" } : { ...bookDates(b, tbNext[b.status]||"shelf"), status: tbNext[b.status]||"shelf" };
    tbPut("books",{ ...b, ...ch, updatedAt:isoNow() }); render(); tbSync(); } return; }
  const pr=ev.target.closest("button[data-tbpromote]"); if(pr){ const e=(tb.entries||[]).find(x=>x.id===pr.dataset.tbpromote); if(e){ tbAddIdea(e.text, "Journal · "+e.date, e.id); render(); tbSync(); } return; }
  const id=ev.target.closest("button[data-tbidea]"); if(id){ tbIdeaStatus(id.dataset.tbidea, id.dataset.st); render(); tbSync(); return; }
  const go=ev.target.closest("button[data-tbgo]"); if(go){ tbTab=go.dataset.tbgo; showPage("tb"); }
});
window.addEventListener("online",()=>sync("online"));
document.addEventListener("visibilitychange",()=>{ if(!document.hidden){ countUse("open"); countUse("page",page); sync("resume"); } });
document.getElementById("tabs").addEventListener("scroll",e=>e.currentTarget.classList.toggle("at-end", e.currentTarget.scrollLeft+e.currentTarget.clientWidth>=e.currentTarget.scrollWidth-2),{passive:true});
document.querySelector(".wrap").addEventListener("submit",ev=>{ const f=ev.target.closest("#eod-f"); if(!f) return; ev.preventDefault();
  const inp=document.getElementById("eod"), text=inp.value.trim(); if(!text) return;
  tb.journal.push({ createdAt:isoNow(), text, where:dayQ?`End of day · ${dayQ.text}`:"End of day" });   // R3: the question goes with the answer
  tbSave(); inp.value=""; inp.blur(); render(); tbSync(); });
document.querySelector(".wrap").addEventListener("click",ev=>{ if(ev.target.closest("#tg-open")){ targetsOpen=true; render(); } });
document.querySelector(".wrap").addEventListener("change",ev=>{ const i=ev.target.closest("input[data-tg]"); if(!i) return;
  const v=parseFloat(i.value); if(isNaN(v)||v<=0) delete targets.targets[i.dataset.tg]; else targets.targets[i.dataset.tg]=Math.round(v*2)/2;
  targets.dirty=true; ls.set("overblik.targets",targets); render(); sync("targets"); });
document.getElementById("pk-toggle").addEventListener("click",()=>{ pkOpen=!pkOpen; ls.set("overblik.pkOpen",pkOpen); render(); });
document.getElementById("pk-go").addEventListener("click",e=>{ e.preventDefault(); pkOpen=true; ls.set("overblik.pkOpen",true); showPage("todos"); document.getElementById("pk-sec").scrollIntoView({block:"start"}); });
["pk-when","pk-on"].forEach(id=>document.getElementById(id).addEventListener("change",renderPacking));
document.getElementById("pk-form").addEventListener("submit",e=>{ e.preventDefault();
  const item=document.getElementById("pk-item").value.trim(); if(!item){ document.getElementById("pk-item").focus(); return; }
  const when=document.getElementById("pk-when").value, wd=document.getElementById("pk-on").value, ts=new Date().toISOString();
  const old=pkEditing&&packing.rules.find(x=>x.id===pkEditing);
  const r=old||{ id:uid(), created:ts }; r.item=item; r.for=document.getElementById("pk-for").value; r.updated=ts; delete r.on; delete r.every; delete r.from;
  if(when){ r.on=[wd]; if(when==="14"){ r.every=14; r.from=document.getElementById("pk-start").value||firstOn(ymd(now()),[wd]); } }
  if(!old) packing.rules.push(r); pkEditing=null; pkFill({item:"",for:r.for});  packing.dirty=true; ls.set("overblik.packing",packing); document.getElementById("pk-item").value=""; finishConvert(); render(); sync("packing"); });
document.getElementById("pk-cancel").addEventListener("click",()=>{ pkEditing=null; pkFill({item:""}); });
document.querySelector(".wrap").addEventListener("click",e=>{ const b=e.target.closest("button[data-pkedit]"); if(!b) return;
  const r=packing.rules.find(x=>x.id===b.dataset.pkedit); if(!r) return; pkEditing=r.id; pkFill(r); document.getElementById("pk-item").focus(); });
document.querySelector(".wrap").addEventListener("click",e=>{ const b=e.target.closest("button[data-pkdel]"); if(!b) return;
  const r=packing.rules.find(x=>x.id===b.dataset.pkdel); if(!r) return; r.removed=true; r.updated=new Date().toISOString(); packing.dirty=true; ls.set("overblik.packing",packing); render(); sync("packing"); });
document.getElementById("tabs").addEventListener("click",e=>{ const b=e.target.closest("button[data-tab]"); if(b) showPage(b.dataset.tab, true); });
window.addEventListener("hashchange",()=>{ const h=location.hash.slice(1); if(PAGES.includes(h)&&h!==page) showPage(h); });
// The page a push asks for (8 Dec). iOS brings the Home Screen app back where it was, so the service worker leaves the page in
// the cache "overblik-nav" and posts it to an open window; the app takes it on start and each time it comes to the front.
// A request older than 15 minutes is dropped, so an old tap never moves him later.
const NAV_CACHE="overblik-nav", NAV_KEY="./__nav", NAV_MAX_MS=15*60000;
async function takePendingPage(){
  try{ if(!("caches" in window)) return; const c=await caches.open(NAV_CACHE), r=await c.match(NAV_KEY); if(!r) return;
    let d=null; try{ d=await r.json(); }catch(e){} await c.delete(NAV_KEY);
    if(d && PAGES.includes(d.page) && Date.now()-(+d.at||0)<NAV_MAX_MS){ countUse("push"); showPage(d.page); }
  }catch(e){ /* no cache storage: the address still works */ }
}
if("serviceWorker" in navigator) navigator.serviceWorker.addEventListener("message",e=>{ const d=e.data||{};
  if(d.type==="open-page" && PAGES.includes(d.page)){ countUse("push"); showPage(d.page); try{ caches.open(NAV_CACHE).then(c=>c.delete(NAV_KEY)).catch(()=>{}); }catch(err){} } });
document.addEventListener("visibilitychange",()=>{ if(document.visibilityState==="visible") takePendingPage(); });
window.addEventListener("focus",takePendingPage);
takePendingPage();
setInterval(render, 60000);

showBlock(capGuess(""));   // R2: the box starts on the default kind (Note), the label says so
render();
countUse("open"); countUse("page",page);
if(configured()) sync("load"); else setStatus("not set up","warn");
window.addEventListener("load",()=>{ if(configured() && !(DESK_NO_AUTOFOCUS && deskOn())) try{ document.getElementById("cap").focus(); }catch(e){} });   // R4: not on the desk, so the keys work at once (n puts the cursor here)
