// =====================================================================
// Groceries and food prep (18 Dec 2026; his app ideas of 14 Dec). One list he adds to at any time ("Køb mælk og æg"), filled
// every Wednesday with his staples and, in a food prep week, the recipe's ingredients. The work itself is two ordinary to-dos,
// so blocks, planner, calendar notes and logging need nothing new: "Handle ind" (in Hus, or in Praktisk the days before when
// Hus is food prep) and "Food prep: <recipe>" (the whole Hus block). Both carry `top`: first in their block.
// groceries.json, this app is its only writer, one collection merged by id:
//   item   { text, got, from?, week? }        staple { text }        recipe { name, order, portions, protein, keeps, ingredients, steps }
//   prep   { first, every }  the rhythm       pick   { id:"pick-<Sunday>", recipe | skip }  his change for one Sunday
// What is filled in has ids made of the Sunday it is for and a stamp older than any tap, so two devices make the same items
// once and never undo a tick. It is filled only after a sync has read the file. The list is in Danish, as in the shop.
// =====================================================================
let groc = ls.get("overblik.groceries", { items:[], dirty:false }), grocRead=false;
let grOpen = ls.get("overblik.grOpen", { list:true, staples:false, recipes:false }), grRecipe=null;
const grLive = kind => (groc.items||[]).filter(x=>x.kind===kind&&!x.removed);
const grToBuy = () => grLive("item").filter(x=>!x.got);
const GR_CATS = [
  ["Frugt og grønt","æble æbler banan bananer pære pærer appelsin appelsiner citron citroner lime bær blåbær hindbær jordbær druer mango avocado avocadoer tomat tomater agurk agurker salat spinat broccoli blomkål gulerod gulerødder løg rødløg forårsløg hvidløg ingefær peberfrugt peberfrugter kartoffel kartofler champignon champignoner squash aubergine kål grønkål porre porrer selleri chili koriander persille basilikum frugt grønt grøntsager apples bananas berries tomatoes cucumber onions garlic carrots potatoes lettuce spinach fruit vegetables lemon"],
  ["Brød","brød rugbrød boller toast tortilla tortillas pita pitabrød wraps bagels bread buns"],
  ["Køl","mælk havremælk sojamælk skyr yoghurt ost osten hytteost feta mozzarella parmesan smør fløde piskefløde cremefraiche æg hummus tofu tempeh pesto milk cheese butter cream eggs yogurt"],
  ["Kolonial","pasta spaghetti ris nudler bulgur couscous quinoa havregryn mysli müsli linser bønner kikærter sojagranulat majs tun tomatpuré passata kokosmælk karrypasta bouillon olie olivenolie eddike soja sojasauce salt peber krydderier spidskommen paprika mel sukker gær honning marmelade peanutbutter nødder mandler rosiner chokolade chips slik kiks proteinbarer ketchup sennep mayonnaise rice lentils beans chickpeas tuna oats flour sugar nuts almonds chocolate honey oil spices pepper"],
  ["Frost","is isterninger frostbær frostgrønt pizza icecream"],
  ["Drikkevarer","kaffe kaffebønner te juice øl vin vand danskvand sodavand cola coffee tea beer wine water"],
  ["Husholdning","toiletpapir køkkenrulle opvasketabs opvaskemiddel vaskemiddel sæbe håndsæbe shampoo tandpasta affaldsposer skraldeposer bagepapir stanniol svampe batterier"],
];
const GR_WORD = new Map(GR_CATS.flatMap(([c,w])=>w.split(" ").map(x=>[x,c])));
const GR_SIDE = new Set("g gram kg l liter dl ml stk x en et to tre fire fem seks lidt flere nogle mere dåse dåser pose poser pakke pakker bakke bakker flaske flasker glas bundt bakke net fed laktosefri laktosefrit lactosefri lactosefree lactose free frossen frosne frosset frisk friske røde rød grønne grøn sorte hvide gule hakkede hakket øko økologisk økologiske fuldkorns fuldkorn fast naturel revet små store smoothie some more of a an the fresh frozen organic pack packs can cans bag bags bottle bottles and og".split(" "));
const grWords = t => String(t||"").toLowerCase().match(/[a-zæøåéü]+/g)||[];
function grFood(w){ if(GR_WORD.has(w)) return GR_WORD.get(w);
  for(const [k,c] of GR_WORD) if(k.length>=4 && w.length>k.length && w.endsWith(k)) return c;   // cherrytomater, kaffebønner
  return null; }
const grCat = t => { if(/\b(frossen|frosne|frosset|frozen)\b/i.test(t)) return "Frost"; if(/dåser?(?![a-zæøå])|\bcans?\b/i.test(t)) return "Kolonial"; for(const w of grWords(t)){ const c=grFood(w); if(c) return c; } return "Andet"; };
const GR_LEAD = /^\s*(?:husk(?:\s+at)?\s+)?(?:køb(?:e)?|buy|get|hent)\s+(?:ind\s*:?\s*|noget\s+|some\s+)?/i, GR_SAYS = /^\s*(?:indkøb(?:sliste(?:n)?)?|groceries|grocery(?:\s+list)?)\s*[:\-]?\s+|\s+(?:på|til|on|to)\s+(?:the\s+|my\s+)?(?:indkøbslisten|indkøbsliste|grocery list|groceries|shopping list)\s*$/i;
const grParts = t => t.replace(GR_SAYS," ").replace(GR_LEAD,"").split(/\s*[,;]\s*|\s+(?:og|and)\s+/i).map(x=>x.trim().replace(/[.!]+$/,"")).filter(Boolean);
function looksLikeGrocery(text){
  const t=String(text||"").trim(); if(!t) return false; if(GR_SAYS.test(t)) return true;
  const lead=GR_LEAD.test(t), parts=grParts(t); if(!parts.length) return false;
  if(!lead && VERBS.has(firstWord(t)) && grWords(t).length>1) return false;                      // "Vand planter" is not water
  const mine=new Set((groc.items||[]).filter(x=>x.kind==="staple"||(x.kind==="item"&&!x.from)).map(x=>x.text.toLowerCase()));
  return parts.every(p=>{ if(mine.has(p.toLowerCase())) return true; const w=grWords(p); return w.some(grFood) && w.every(x=>grFood(x)||GR_SIDE.has(x)); });
}
const grUp = s => s ? s[0].toUpperCase()+s.slice(1) : s;
function grSave(){ groc.dirty=true; ls.set("overblik.groceries",groc); }
function grPut(x){ x.updated=new Date().toISOString(); const i=groc.items.findIndex(y=>y.id===x.id); if(i>=0) groc.items[i]=x; else groc.items.push(x); grSave(); }
function grAdd(text){ const ts=new Date().toISOString(); let n=0;
  grParts(text).forEach(p=>{ if(grToBuy().some(x=>x.text.toLowerCase()===p.toLowerCase())) return; grPut({ id:uid(), kind:"item", text:grUp(p), created:ts, got:null }); n++; }); return n; }
// ---- the week: which Sunday the list is for, and what Hus holds then
const GR_FROM = 3;   // Wednesday: in time for Praktisk on Thursday
const sundayOf = d => addDays(d, (7-new Date(d+"T12:00").getDay())%7);
function recipeOn(sunday){   // the recipe of a Sunday, or null: every `every` days from `first`, his pick before the turn
  const c=grLive("prep")[0], rs=grLive("recipe").sort((a,b)=>a.order-b.order); if(!c||!rs.length||sunday<c.first) return null;
  const k=Math.round((new Date(sunday+"T12:00")-new Date(c.first+"T12:00"))/864e5); if(k%c.every) return null;
  const pick=grLive("pick").find(x=>x.id==="pick-"+sunday); if(pick&&pick.skip) return null;
  return (pick&&rs.find(r=>r.id===pick.recipe)) || rs[(k/c.every)%rs.length];
}
function nextPrep(from){ const c=grLive("prep")[0]; if(!c) return null; let s=sundayOf(from); for(let k=0;k<10;k++,s=addDays(s,7)){ const r=recipeOn(s); if(r) return { date:s, recipe:r }; } return null; }
function fillWeek(n){   // after a sync: this week's list and its to-dos, each once. Returns what changed
  const today=ymd(n), wd=n.getDay(), out={ list:false, todo:false }; if(!grocRead || (wd!==0&&wd<GR_FROM)) return out;
  const sun=sundayOf(today), stamp=addDays(sun,-4)+"T00:00:00.000Z", has=new Set((groc.items||[]).map(x=>x.id)), open=new Set(grToBuy().map(x=>x.from));
  const add=x=>{ if(has.has(x.id)) return; groc.items.push({ kind:"item", created:stamp, updated:stamp, got:null, week:sun, ...x }); out.list=true; };
  grLive("staple").forEach(s=>{ if(!open.has(s.id) && (s.created||"").slice(0,10)<=today) add({ id:`w-${sun}-${s.id}`, text:s.text, from:s.id }); });
  const r=recipeOn(sun); if(r) r.ingredients.forEach((t,i)=>add({ id:`w-${sun}-${r.id}-${i}`, text:t, from:r.id }));
  const known=new Set(allItems().map(i=>i.id)), todo=(id,x)=>{ if(known.has(id)) return;
    items.filter(i=>i.auto===x.auto&&!i.done).forEach(i=>{ i.done=i.updated=new Date().toISOString(); i.dropped=true; });   // last week's, never done
    items.push({ id, created:addDays(sun,-4), updated:stamp, done:null, by:sun, top:true, nosuggest:true, noremind:true, noproject:true, ...x }); out.todo=true; };
  if(grToBuy().length) todo("shop-"+sun, { auto:"shop", text:"Handle ind (30m)", block:r?"praktisk":"hus" });
  if(r) todo("prep-"+sun, { auto:"prep", text:`Food prep: ${r.name} (90m)`, block:"hus", recipe:r.id });
  if(out.list) grSave(); if(out.todo) saveLocal();
  return out;
}
function setPrep(sunday, recipe){   // another recipe for that Sunday, or none: the list and the to-do follow
  grPut({ id:"pick-"+sunday, kind:"pick", ...(recipe?{ recipe }:{ skip:true }) });
  const rs=new Set(grLive("recipe").map(r=>r.id)), ts=new Date().toISOString(), it=items.find(i=>i.id==="prep-"+sunday), r=recipeOn(sunday), filled=!!it;
  grLive("item").forEach(x=>{ if(x.week===sunday&&rs.has(x.from)&&(!r||x.from!==r.id)&&!x.got) grPut({ ...x, removed:true }); });
  if(r&&filled) r.ingredients.forEach((t,i)=>{ const id=`w-${sunday}-${r.id}-${i}`, old=groc.items.find(x=>x.id===id); if(!old||old.removed){ const x={ id, kind:"item", text:t, from:r.id, week:sunday, created:ts, got:null }; grPut(x); } });
  if(it){ if(r){ it.text=`Food prep: ${r.name} (90m)`; it.recipe=r.id; it.done=null; delete it.dropped; } else { it.done=ts; it.dropped=true; }
    it.updated=ts; meta.dirty=true; saveLocal(); }
}
function grGot(id){   // tick or untick; the last one ticks "Handle ind" too, and back
  const x=groc.items.find(y=>y.id===id); if(!x) return false; grPut({ ...x, got:x.got?null:new Date().toISOString() });
  const s=items.filter(i=>i.auto==="shop"&&!i.dropped).sort((a,b)=>b.id.localeCompare(a.id))[0], left=grToBuy().length, ts=new Date().toISOString();
  if(s && !left && !s.done){ s.done=s.updated=ts; s.byList=true; } else if(s && left && s.done && s.byList){ s.done=null; delete s.byList; s.updated=ts; } else return false;
  meta.dirty=true; saveLocal(); return true;
}
// ---- what he sees
const BOXI='<svg viewBox="0 0 12 12" fill="none" stroke-width="2"><path d="M2 6.5l2.5 2.5L10 3.5"/></svg>';
function grListHTML(){   // grouped as in the shop; what was got today stays at the end, struck through
  const today=ymd(now()), open=grToBuy(), got=grLive("item").filter(x=>x.got&&ymd(new Date(x.got))===today), order=GR_CATS.map(c=>c[0]).concat("Andet");
  const row=x=>`<li class="item${x.got?" done":""}"><button class="box" aria-label="${x.got?"Put back":"Got it"}" data-gr="${esc(x.id)}">${BOXI}</button><button class="txt" data-gr="${esc(x.id)}">${esc(x.text)}</button>${x.got?"":`<button class="link gr-x" type="button" data-grrm="${esc(x.id)}" aria-label="Remove ${esc(x.text)}">remove</button>`}</li>`;
  return order.map(c=>{ const l=open.filter(x=>grCat(x.text)===c).sort((a,b)=>a.text.localeCompare(b.text,"da")); return l.length?`<div class="gr-c">${c}</div><ul class="items">${l.map(row).join("")}</ul>`:""; }).join("")
    + (got.length?`<div class="gr-c">Got today</div><ul class="items">${got.map(row).join("")}</ul>`:"");
}
const recipeHTML = r => `<div class="gr-r"><div class="meta">${r.portions} portions · about ${r.protein} g protein each · ${esc(r.keeps)}</div><ul>${r.ingredients.map(t=>`<li>${esc(t)}</li>`).join("")}</ul><ol>${r.steps.map(t=>`<li>${esc(t)}</li>`).join("")}</ol></div>`;
function grInline(it){   // under "Handle ind" and "Food prep" in a block on Today
  if(it.auto==="shop"){ const l=grListHTML(); return l?`<li class="edit gr-in">${l}</li>`:""; }
  const r=it.auto==="prep"&&grLive("recipe").find(x=>x.id===it.recipe); return r?`<li class="edit gr-in">${recipeHTML(r)}</li>`:"";
}
function renderGroceries(n){
  const sec=document.getElementById("gr-sec"); if(!sec) return; const a=document.activeElement; if(a&&a.id==="gr-new") return;
  const any=(groc.items||[]).some(x=>!x.removed), open=grToBuy(), t=document.getElementById("t-gro"); sec.hidden=!any;
  t.hidden=!open.length; t.innerHTML=open.length?`<button type="button" class="link" id="gr-go">Groceries: ${open.length} to buy</button>`:""; if(!any) return;
  document.getElementById("gr-count").textContent=open.length?`${open.length} to buy`:"all bought";
  document.getElementById("gr-toggle").setAttribute("aria-expanded",String(!!grOpen.list));
  const st=grLive("staple").sort((x,y)=>x.text.localeCompare(y.text,"da")), rs=grLive("recipe").sort((x,y)=>x.order-y.order), np=nextPrep(ymd(n)), fold=(k,l)=>`<button class="fold" type="button" data-grfold="${k}" aria-expanded="${!!grOpen[k]}">${l}</button>`;
  document.getElementById("gr").innerHTML=!grOpen.list?"":(grListHTML()||'<div class="empty">Nothing to buy. Type “køb mælk” in the box above to add something.</div>')
    + (rs.length?`<div class="gr-n">${np?`Next food prep: <b>${esc(evLabel({date:np.date}))}</b> <select id="gr-pick" data-date="${np.date}" aria-label="Recipe for the next food prep">${rs.map(r=>`<option value="${esc(r.id)}"${r.id===np.recipe.id?" selected":""}>${esc(r.name)}</option>`).join("")}<option value="">Skip this one</option></select>`:"No food prep planned"}</div>`:"")
    + `<div class="gr-f">${fold("staples",`Every week (${st.length})`)}</div>` + (grOpen.staples?`<ul class="gr-s">${st.map(s=>`<li><span>${esc(s.text)}</span><button class="link" type="button" data-grrm="${esc(s.id)}" aria-label="Remove ${esc(s.text)}">remove</button></li>`).join("")}</ul><form class="pk-add" id="gr-form"><input id="gr-new" placeholder="Add something you always buy" aria-label="Add a weekly item" autocomplete="off"><button class="pick" type="submit">Add</button></form>`:"")
    + (rs.length?`<div class="gr-f">${fold("recipes",`Recipes (${rs.length})`)}</div>` + (grOpen.recipes?rs.map(r=>`<div class="gr-rr"><button class="link" type="button" data-grrec="${esc(r.id)}" aria-expanded="${grRecipe===r.id}">${esc(r.name)}</button>${grRecipe===r.id?recipeHTML(r):""}</div>`).join(""):""):"");
}
document.querySelector(".wrap").addEventListener("click",ev=>{
  const q=s=>ev.target.closest(s); let b;
  if(q("#gr-go")){ grOpen.list=true; ls.set("overblik.grOpen",grOpen); showPage("todos"); document.getElementById("gr-sec").scrollIntoView({block:"start"}); return; }
  if(q("#gr-toggle")||(b=q("button[data-grfold]"))){ const k=b?b.dataset.grfold:"list"; grOpen[k]=!grOpen[k]; ls.set("overblik.grOpen",grOpen); render(); return; }
  if((b=q("button[data-grrec]"))){ grRecipe=grRecipe===b.dataset.grrec?null:b.dataset.grrec; render(); return; }
  if((b=q("button[data-grrm]"))){ const x=groc.items.find(y=>y.id===b.dataset.grrm); if(!x) return; grPut({ ...x, removed:true }); render(); sync("groceries"); return; }
  if((b=q("button[data-gr]"))){ grGot(b.dataset.gr); render(); sync("groceries"); }
});
document.querySelector(".wrap").addEventListener("change",ev=>{ const s=ev.target.closest("#gr-pick"); if(!s) return; setPrep(s.dataset.date, s.value||null); s.blur(); render(); sync("groceries"); });
document.querySelector(".wrap").addEventListener("submit",ev=>{ if(!ev.target.closest("#gr-form")) return; ev.preventDefault();
  const i=document.getElementById("gr-new"), t=i.value.trim(); if(!t) return; const ts=new Date().toISOString(), today=ymd(now()), s={ id:uid(), kind:"staple", text:grUp(t), created:ts };
  grPut(s); if(!grToBuy().some(x=>x.text.toLowerCase()===t.toLowerCase())) grPut({ id:`w-${sundayOf(today)}-${s.id}`, kind:"item", text:s.text, from:s.id, week:sundayOf(today), created:ts, got:null });   // on this week's list too
  i.value=""; i.blur(); render(); sync("groceries"); });
HUB_FILES.groceries = { path:"groceries.json", field:"items", store:"overblik.groceries", get:()=>groc, set:v=>{ groc=v; }, done:()=>{ grocRead=true; },
  keep:l=>{ const cut=addDays(ymd(now()),-30); return l.filter(x=>!(x.kind==="item"&&(x.got||x.removed)&&String(x.got||x.updated).slice(0,10)<cut)&&!(x.kind==="pick"&&x.id.slice(5)<cut)); },
  shape:(items,ts)=>({ version:1, updated:ts, items:[...items].sort((a,b)=>a.kind.localeCompare(b.kind)||a.id.localeCompare(b.id)) }), message:l=>`overblik: groceries (${l.filter(x=>x.kind==="item"&&!x.got&&!x.removed).length} to buy)` };
