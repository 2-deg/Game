/* MindIsles engine: state, hex geometry, synergy, arena rules and UI. */
(function(){
"use strict";
const $=id=>document.getElementById(id);
const SAVE_KEY="mindisles_hive_v1";
const RADIUS=3;
const HEX=54;
const DIRS=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
const SECTOR_SHORT={"Foundation":"F","Pure Science":"A","Core Engineering":"B","Software, Coding & Tech":"C"};
const ROLE_SHORT={Student:"STU",Mathematician:"MAT",Physicist:"PHY",Chemist:"CHE",Biologist:"BIO",ChemicalEngineer:"CEN",MechanicalEngineer:"MEC",ElectricalEngineer:"ELE",CivilEngineer:"CIV",AerospaceRobotics:"AER",Developer:"DEV",Debugger:"DBG",DSA:"DSA",Architect:"ARC",CExpert:"C",JavaExpert:"JAVA",PythonExpert:"PY",CppExpert:"C++",JSExpert:"JS",SQLExpert:"SQL",OSNetworkExpert:"OS",CybersecurityExpert:"CYB",CloudDevOps:"CLOUD",AIMLExpert:"AI"};
const FACTION_STYLES=[
 "Evidence & contradiction: one hidden flaw breaks the rival's logic.",
 "Tight constraints: the obvious answer fails a limit, budget or boundary case.",
 "Multi-step synthesis: each answer unlocks the next insight.",
 "Lateral reframing: brute force is messy until the clean pattern appears.",
 "Judgment under trade-offs: choose the best decision and defend why.",
 "Edge-case patrol: boundary values and exceptions guard this cell."
];
const ACHIEVEMENTS=[
 {id:"first",icon:"🌱",title:"First Capture",desc:"Capture your first rival cell.",test:s=>ownedCount(s)>1},
 {id:"explorer",icon:"🧭",title:"Beehive Explorer",desc:"Own at least 7 cells.",test:s=>ownedCount(s)>=7},
 {id:"network",icon:"🔗",title:"Synergy Weaver",desc:"Own 10 cells connected as one network.",test:s=>ownedCount(s)>=10},
 {id:"crossover",icon:"🦊",title:"Crossover Thinker",desc:"Win a cell using a role different from its native role.",test:s=>s.stats.crossoverWins>=1},
 {id:"golden",icon:"🏆",title:"Golden Master",desc:"Master any cell to Lv.10.",test:s=>Object.values(s.cells).some(c=>c.level>=10)},
 {id:"scholar",icon:"🎒",title:"Vault Scholar",desc:"Store 10 concepts in the Knowledge Vault.",test:s=>vaultCount(s)>=10},
 {id:"persistent",icon:"💪",title:"Persistent Mind",desc:"Win 10 challenges.",test:s=>s.stats.wins>=10},
 {id:"rich",icon:"⭐",title:"Star Keeper",desc:"Earn 500 Knowledge Stars in total.",test:s=>s.stats.starsEarned>=500}
];
let CELLS=[]; let CELL_BY_ID={}; let BOUNDS={x:-340,y:-340,w:680,h:680};
let state=null; let selectedCellId="0,0";
let pendingCellId=null; let selectedRoleId="Student"; let roleFilter="All";
let run=null; let arenaTimer=null; let vaultFilterCell=null;
let view={cx:0,cy:0,scale:1}; let drag=null; let suppressClick=false;
let freshHive=false; let lastPointerSelect={id:null,at:0}; let suppressClickForId=null;
let audioCtx=null;

function keyOf(q,r){return q+","+r;}
function axialDistance(a,b){return (Math.abs(a.q-b.q)+Math.abs(a.r-b.r)+Math.abs(a.q+a.r-b.q-b.r))/2;}
function pixelFor(q,r){return {x:HEX*Math.sqrt(3)*(q+r/2),y:HEX*1.5*r};}
function hexPoints(cx,cy,size){let pts=[];for(let i=0;i<6;i++){const a=(Math.PI/180)*(60*i-30);pts.push((cx+size*Math.cos(a)).toFixed(1)+","+(cy+size*Math.sin(a)).toFixed(1));}return pts.join(" ");}
function normalizeDeg(x,y){let d=Math.atan2(y,x)*180/Math.PI;return (d+360)%360;}
function sectorFor(cell){
 if(cell.ring===0)return "Foundation";
 const d=cell.angleDeg;
 if(d>=310||d<50)return "Pure Science";
 if(d>=50&&d<170)return "Core Engineering";
 return "Software, Coding & Tech";
}
function sectorSortKey(cell){
 const d=cell.angleDeg;
 if(cell.sector==="Pure Science")return (d-310+360)%360;
 if(cell.sector==="Core Engineering")return d-50;
 if(cell.sector==="Software, Coding & Tech")return d-170;
 return 0;
}
const NATIVE_POOLS={
 "1|Pure Science":["Mathematician"],
 "1|Core Engineering":["ChemicalEngineer","MechanicalEngineer"],
 "1|Software, Coding & Tech":["Developer","Debugger","CExpert"],
 "2|Pure Science":["Physicist","Chemist","Biologist"],
 "2|Core Engineering":["ElectricalEngineer","CivilEngineer","AerospaceRobotics","MechanicalEngineer"],
 "2|Software, Coding & Tech":["JavaExpert","PythonExpert","DSA","AIMLExpert","Developer"],
 "3|Pure Science":["Mathematician","Physicist","Chemist","Biologist","Mathematician"],
 "3|Core Engineering":["ChemicalEngineer","MechanicalEngineer","ElectricalEngineer","CivilEngineer","AerospaceRobotics","ChemicalEngineer"],
 "3|Software, Coding & Tech":["Architect","CppExpert","JSExpert","SQLExpert","OSNetworkExpert","CybersecurityExpert","CloudDevOps"]
};
function buildCells(){
 CELLS=[];CELL_BY_ID={};
 for(let q=-RADIUS;q<=RADIUS;q++)for(let r=-RADIUS;r<=RADIUS;r++){
  const s=-q-r; if(Math.abs(s)>RADIUS)continue;
  const p=pixelFor(q,r); const ring=Math.max(Math.abs(q),Math.abs(r),Math.abs(s));
  const cell={id:keyOf(q,r),q:q,r:r,s:s,ring:ring,x:p.x,y:p.y,angleDeg:ring===0?0:normalizeDeg(p.x,p.y),sector:"",nativeRole:"Student",label:"F1",seq:0};
  cell.sector=sectorFor(cell); CELLS.push(cell); CELL_BY_ID[cell.id]=cell;
 }
 const groups={};
 CELLS.forEach(c=>{const k=c.ring+"|"+c.sector;groups[k]=groups[k]||[];groups[k].push(c);});
 Object.keys(groups).forEach(k=>{
  const arr=groups[k].sort((a,b)=>sectorSortKey(a)-sectorSortKey(b));
  const pool=NATIVE_POOLS[k]||["Student"];
  arr.forEach((c,i)=>{c.seq=i+1;c.nativeRole=pool[i%pool.length];c.label=SECTOR_SHORT[c.sector]+c.ring+"-"+c.seq;});
 });
 CELLS.forEach(c=>{c.neighbors=DIRS.map(d=>keyOf(c.q+d[0],c.r+d[1])).filter(id=>CELL_BY_ID[id]);});
 const xs=CELLS.map(c=>c.x),ys=CELLS.map(c=>c.y);
 BOUNDS={x:Math.min.apply(null,xs)-105,y:Math.min.apply(null,ys)-105,w:(Math.max.apply(null,xs)-Math.min.apply(null,xs))+210,h:(Math.max.apply(null,ys)-Math.min.apply(null,ys))+210};
}
function defaultState(){
 const cells={};CELLS.forEach(c=>{cells[c.id]={owned:c.ring===0,level:1};}); 
 const roles={};window.ROLES.forEach(r=>roles[r.id]={tier:1,wins:0});
 return {v:1,stars:40,focus:65,sound:true,selected:"0,0",cells:cells,roles:roles,vault:{},achievements:[],stats:{wins:0,captures:0,crossoverWins:0,questionsCorrect:0,starsEarned:0},lastSeen:Date.now()};
}
function loadState(){
 let parsed=null;
 try{parsed=JSON.parse(localStorage.getItem(SAVE_KEY)||"null");}catch(e){parsed=null;}
 const def=defaultState();
 freshHive=!parsed||parsed.v!==1;
 if(freshHive){state=def;return;}
 state=Object.assign(def,parsed);
 state.cells=Object.assign(def.cells,parsed.cells||{});
 state.roles=Object.assign(def.roles,parsed.roles||{});
 state.vault=parsed.vault||{}; state.achievements=parsed.achievements||[];
 state.stats=Object.assign(def.stats,parsed.stats||{});
 if(!state.cells["0,0"])state.cells["0,0"]={owned:true,level:1};
 selectedCellId=CELL_BY_ID[state.selected]?state.selected:"0,0";
}
function save(){try{state.selected=selectedCellId;state.lastSeen=Date.now();localStorage.setItem(SAVE_KEY,JSON.stringify(state));}catch(e){}}
function cellState(id){return state.cells[id]||{owned:false,level:1};}
function ownedCount(s){s=s||state;return CELLS.filter(c=>s.cells[c.id]&&s.cells[c.id].owned).length;}
function vaultCount(s){s=s||state;return Object.values(s.vault).reduce((n,a)=>n+(Array.isArray(a)?a.length:0),0);}
function isFrontier(cell){const st=cellState(cell.id);return !st.owned&&cell.neighbors.some(n=>cellState(n).owned);}
function targetLevel(cell){const st=cellState(cell.id);if(!st.owned)return 1;return st.level>=10?10:st.level+1;}
function neighborsOf(cell){return cell.neighbors.map(id=>CELL_BY_ID[id]);}
function synergyInfo(cell){
 const ns=neighborsOf(cell);let owned=0,golden=0,same=0,cross=0;
 ns.forEach(n=>{const st=cellState(n.id);if(st.owned){owned++;if(st.level>=10)golden++;if(n.sector===cell.sector)same++;else cross++;}});
 return {owned:owned,golden:golden,same:same,cross:cross,points:owned*3+golden*8+same*2};
}
function hiveSynergy(){
 let pairs=0,same=0,goldenLinks=0;
 CELLS.forEach(c=>{if(!cellState(c.id).owned)return;c.neighbors.forEach(nid=>{if(c.id<nid&&cellState(nid).owned){pairs++;if(CELL_BY_ID[nid].sector===c.sector)same++;if(cellState(c.id).level>=10||cellState(nid).level>=10)goldenLinks++;}});});
 return {pairs:pairs,same:same,goldenLinks:goldenLinks,points:pairs*2+same+goldenLinks*4};
}
function focusGainPerTick(){const h=hiveSynergy();const golden=CELLS.filter(c=>cellState(c.id).owned&&cellState(c.id).level>=10).length;return Math.min(6,1+Math.floor(h.pairs/5)+golden);}
function applyPassive(initial){
 const now=Date.now();const elapsed=Math.max(0,now-(state.lastSeen||now));const ticks=Math.min(1440,Math.floor(elapsed/5000));
 if(ticks>0)state.focus=Math.min(100,state.focus+ticks*focusGainPerTick());
 if(initial)state.lastSeen=now;
}
function ensureAudio(){if(!state.sound)return null;try{if(!audioCtx)audioCtx=new (window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==="suspended")audioCtx.resume();return audioCtx;}catch(e){return null;}}
function tone(freq,dur,type,delay){const ctx=ensureAudio();if(!ctx)return;try{const o=ctx.createOscillator(),g=ctx.createGain();o.type=type||"sine";o.frequency.value=freq;g.gain.setValueAtTime(.0001,ctx.currentTime+(delay||0));g.gain.exponentialRampToValueAtTime(.14,ctx.currentTime+(delay||0)+.02);g.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime+(delay||0)+(dur||.15));o.connect(g);g.connect(ctx.destination);o.start(ctx.currentTime+(delay||0));o.stop(ctx.currentTime+(delay||0)+(dur||.15)+.03);}catch(e){}}
function sound(kind){if(kind==="click")tone(620,.07,"sine",0);else if(kind==="correct"){tone(660,.12,"sine",0);tone(880,.16,"sine",.09);}else if(kind==="wrong")tone(170,.22,"sawtooth",0);else if(kind==="power"){tone(440,.12,"triangle",0);tone(740,.18,"triangle",.08);}else if(kind==="win"){tone(523,.14,"triangle",0);tone(659,.14,"triangle",.1);tone(784,.16,"triangle",.2);tone(1046,.25,"triangle",.3);}else if(kind==="golden"){tone(784,.15,"triangle",0);tone(987,.15,"triangle",.1);tone(1318,.3,"triangle",.2);}}
function positionToastBox(){const box=$("toastBox");const bar=document.querySelector(".topbar");if(!box||!bar)return;let bottom=0;try{bottom=bar.getBoundingClientRect().bottom;}catch(e){bottom=0;}if(bottom>0)box.style.top=(bottom+10)+"px";}
function toast(msg){positionToastBox();const box=$("toastBox");const el=document.createElement("div");el.className="toast";el.textContent=msg;box.appendChild(el);setTimeout(()=>{el.style.opacity="0";setTimeout(()=>el.remove(),250);},3200);}
function checkAchievements(){
 const newly=[];
 ACHIEVEMENTS.forEach(a=>{if(state.achievements.indexOf(a.id)<0&&a.test(state)){state.achievements.push(a.id);newly.push(a);}});
 if(newly.length){save();newly.forEach((a,i)=>setTimeout(()=>{toast(a.icon+" Achievement unlocked: "+a.title);sound("golden");},250+i*350));}
 return newly;
}
function openModal(id){$(id).classList.add("open");document.body.classList.add("modal-open");}
function closeModal(id){$(id).classList.remove("open");if(!document.querySelector(".modal-overlay.open"))document.body.classList.remove("modal-open");}
function closeAllModals(){document.querySelectorAll(".modal-overlay.open").forEach(m=>m.classList.remove("open"));document.body.classList.remove("modal-open");}
function difficultyBand(level){if(level<=2)return "Foundations & basics";if(level<=4)return "Core principles & rules";if(level<=6)return "Applied multi-step problem solving";if(level<=8)return "Advanced edge cases & trade-offs";return "Mastery / synthesis";}
function articleFor(phrase){return /^[aeiou]/i.test(phrase)?"an ":"a ";}
function entryCost(cell,target){
 const st=cellState(cell.id);
 if(!st.owned)return {stars:[0,10,20,35][cell.ring]||35,focus:0};
 if(target>=8&&st.owned)return {stars:0,focus:(target-7)*8};
 if(st.owned&&st.level>=10)return {stars:0,focus:8};
 return {stars:0,focus:0};
}
function costText(cost,target,cell,st){
 let parts=[];
 if(cost.stars)parts.push("Expansion cost: "+cost.stars+" ⭐ Knowledge Stars");
 if(cost.focus)parts.push("High-tier attempt Focus cost: "+cost.focus+" ⚡");
 if(!parts.length)parts.push("No entry cost for this challenge.");
 const band=difficultyBand(target);
 return parts.join(" • ")+"  You will face "+articleFor(band)+band+" challenge at Lv."+target+".";
}
function arcPath(cx,cy,r,a0,a1){const p0=[cx+r*Math.cos(a0),cy+r*Math.sin(a0)],p1=[cx+r*Math.cos(a1),cy+r*Math.sin(a1)];const large=(a1-a0)>Math.PI?1:0;return "M "+p0[0].toFixed(1)+" "+p0[1].toFixed(1)+" A "+r+" "+r+" 0 "+large+" 1 "+p1[0].toFixed(1)+" "+p1[1].toFixed(1);}
function svgEl(tag,attrs){const el=document.createElementNS("http://www.w3.org/2000/svg",tag);Object.keys(attrs||{}).forEach(k=>el.setAttribute(k,attrs[k]));return el;}
function renderView(){const svg=$("mapSvg");const w=BOUNDS.w/view.scale,h=BOUNDS.h/view.scale;svg.setAttribute("viewBox",(view.cx-w/2)+" "+(view.cy-h/2)+" "+w+" "+h);}
function renderMap(){
 const svg=$("mapSvg");svg.innerHTML="";
 const defs=svgEl("defs",{});
 const gold=svgEl("linearGradient",{id:"goldGrad",x1:"0",y1:"0",x2:"1",y2:"1"});
 [["0%","#ffe98a"],["55%","#ffb52e"],["100%","#ff8a3d"]].forEach(s=>{const st=svgEl("stop",{offset:s[0]});st.setAttribute("stop-color",s[1]);gold.appendChild(st);});
 defs.appendChild(gold);svg.appendChild(defs);
 const links=svgEl("g",{});const cellsG=svgEl("g",{});
 CELLS.forEach(c=>{
  if(!cellState(c.id).owned)return;
  c.neighbors.forEach(nid=>{if(c.id<nid&&cellState(nid).owned){const n=CELL_BY_ID[nid];const same=n.sector===c.sector;const golden=cellState(c.id).level>=10||cellState(nid).level>=10;const line=svgEl("line",{x1:c.x,y1:c.y,x2:n.x,y2:n.y,stroke:golden?"#ffd35c":(same?"#ffb52e":"#38e1ff"),"stroke-width":golden?4:2.5,"stroke-dasharray":golden?"1 0":"7 7","stroke-linecap":"round",opacity:golden?.95:.62});links.appendChild(line);}});
 });
 svg.appendChild(links);
 const frontierSet={};CELLS.forEach(c=>{if(isFrontier(c))frontierSet[c.id]=true;});
 CELLS.slice().sort((a,b)=>a.ring-b.ring).forEach(cell=>{
  const st=cellState(cell.id);const role=window.ROLE_BY_ID[cell.nativeRole];const color=window.SECTOR_COLORS[cell.sector]||"#ffb52e";
  const g=svgEl("g",{class:"hex-cell","data-id":cell.id,tabindex:"0",role:"button","aria-pressed":selectedCellId===cell.id?"true":"false","aria-label":cell.nativeRole+" cell "+cell.label});
  const golden=st.owned&&st.level>=10;
  const poly=svgEl("polygon",{points:hexPoints(cell.x,cell.y,HEX),"data-id":cell.id,fill:golden?"url(#goldGrad)":color,"fill-opacity":golden?1:(st.owned?.36:(frontierSet[cell.id]?.20:.09)),stroke:golden?"#fff2b0":color,"stroke-width":st.owned?3.2:(frontierSet[cell.id]?2.4:1.3),"stroke-dasharray":frontierSet[cell.id]?"7 5":"none",class:(frontierSet[cell.id]?"frontier-pulse ":"")+(golden?"golden-glow":""),"stroke-linejoin":"round"});
  g.appendChild(poly);
  if(selectedCellId===cell.id){g.appendChild(svgEl("polygon",{points:hexPoints(cell.x,cell.y,HEX+6),fill:"none",stroke:"#ffffff","stroke-width":3,"stroke-linejoin":"round",opacity:.95}));}
  const displayLevel=st.owned?st.level:1;
  for(let i=0;i<10;i++){const a0=-Math.PI/2+i*(Math.PI*2/10)+.08,a1=a0+(Math.PI*2/10)-.16;const path=svgEl("path",{d:arcPath(cell.x,cell.y,HEX*.68,a0,a1),fill:"none",stroke:i<displayLevel?(golden?"#5b3a00":"#ffb52e"):"rgba(255,255,255,.16)","stroke-width":4,"stroke-linecap":"round"});g.appendChild(path);}
  const icon=svgEl("text",{x:cell.x,y:cell.y-3,"text-anchor":"middle",class:"hex-icon"});icon.textContent=st.owned?role.icon:(frontierSet[cell.id]?role.icon+"?":"🔒");g.appendChild(icon);
  const label=svgEl("text",{x:cell.x,y:cell.y+17,"text-anchor":"middle",class:"hex-small"});label.textContent=cell.label+" • "+(ROLE_SHORT[cell.nativeRole]||"");g.appendChild(label);
  const badge=svgEl("rect",{x:cell.x-23,y:cell.y+24,width:46,height:17,rx:8,fill:golden?"#5b3a00":"#ffb52e",stroke:"rgba(255,255,255,.5)","stroke-width":1});g.appendChild(badge);
  const bt=svgEl("text",{x:cell.x,y:cell.y+37,"text-anchor":"middle",class:"level-badge"});bt.textContent="Lv."+displayLevel;g.appendChild(bt);
  g.addEventListener("click",()=>{if(lastPointerSelect.id===cell.id&&Date.now()-lastPointerSelect.at<700)return;if(suppressClick&&(!suppressClickForId||suppressClickForId===cell.id))return;selectCell(cell.id);});
  g.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "||e.key==="Spacebar"){e.preventDefault();selectCell(cell.id);}});
  cellsG.appendChild(g);
 });
 svg.appendChild(cellsG);renderView();
}
function selectCell(id){selectedCellId=id;sound("click");const ae=document.activeElement;const hadHexFocus=!!(ae&&ae.classList&&ae.classList.contains("hex-cell"));renderMap();renderScout();save();if(hadHexFocus){const el=document.querySelector(".hex-cell[data-id=\""+id+"\"]");if(el&&el.focus){try{el.focus({preventScroll:true});}catch(e){el.focus();}}}}
function renderResources(){
 $("starsVal").textContent=Math.floor(state.stars);
 $("focusVal").textContent=Math.floor(state.focus);
 $("ownedVal").textContent=ownedCount();
 const h=hiveSynergy();$("synergyPill").textContent="Synergy +"+h.points;
 $("statOwned").textContent=ownedCount()+" / "+CELLS.length;
 $("statGolden").textContent=CELLS.filter(c=>cellState(c.id).owned&&cellState(c.id).level>=10).length;
 $("statRegen").textContent="+"+focusGainPerTick()+" / 5s";
 $("statConcepts").textContent=vaultCount();
 $("statWins").textContent=state.stats.wins;
 $("soundBtn").textContent=state.sound?"🔊":"🔇";
}
function renderScout(){
 const cell=CELL_BY_ID[selectedCellId];if(!cell)return;const st=cellState(cell.id);const target=targetLevel(cell);const role=window.ROLE_BY_ID[cell.nativeRole];
 const frontier=isFrontier(cell);const syn=synergyInfo(cell);const cost=entryCost(cell,target);
 $("cellTitle").textContent=cell.ring===0?"Core Cell":role.name+" Cell "+cell.label;
 $("cellSub").textContent=cell.sector+" • Ring "+cell.ring+" • Sector "+SECTOR_SHORT[cell.sector];
 $("cellStatus").textContent=st.owned?(st.level>=10?"Golden Mastered":"Owned"):(frontier?"Rival guarded — challengeable":"Locked frontier");
 $("cellLevel").textContent="Lv."+st.level;
 $("cellRole").textContent=role.icon+" "+role.name;
 $("cellTarget").textContent=st.owned&&st.level>=10?"Replay Lv.10":"Lv."+target;
 $("cellStyle").textContent=st.owned?"Your mastered hive cell. Replay/upgrade challenges still prove the chosen role at the target level.":FACTION_STYLES[(cell.q*7+cell.r*3+cell.ring*11+40)%FACTION_STYLES.length];
 const list=$("neighborList");list.innerHTML="";
 neighborsOf(cell).forEach(n=>{const nst=cellState(n.id);const nr=window.ROLE_BY_ID[n.nativeRole];const b=document.createElement("button");b.className="neighbor-chip"+(nst.owned&&nst.level>=10?" golden":"")+(nst.owned?"":" locked");b.textContent=nr.icon+" "+n.label+" Lv."+nst.level+(nst.owned&&nst.level>=10?" 🏆":"");b.title=n.nativeRole+" cell";b.addEventListener("click",()=>selectCell(n.id));list.appendChild(b);});
 $("synergyText").innerHTML="Owned neighbors: <b>"+syn.owned+"</b> • Same-sector: <b>"+syn.same+"</b> • Golden neighbors: <b>"+syn.golden+"</b><br>Winning here would earn about <b>+"+syn.points+" synergy ⭐</b>. Golden neighbors give a major aura bonus to all touching cells.";
 if(st.owned)$("prereqText").textContent="Connected to your hive. You can deepen this cell toward Golden Lv.10.";
 else if(frontier)$("prereqText").textContent="Prerequisite met: at least one touching owned neighbor opens this frontier cell.";
 else $("prereqText").textContent="Locked: capture a touching neighbor first, then this cell becomes scoutable/challengeable.";
 $("costText").textContent=costText(cost,target,cell,st);
 const btn=$("enterBtn");
 if(!st.owned&&!frontier){btn.disabled=true;btn.textContent="🔒 Capture a Neighbor First";}
 else if(st.owned&&st.level>=10){btn.disabled=false;btn.textContent="🏆 Replay Mastery Lv.10";}
 else if(!st.owned){btn.disabled=false;btn.textContent="⚔️ Challenge & Capture Lv.1";}
 else{btn.disabled=false;btn.textContent="⬆ Enter Upgrade to Lv."+target;}
 btn.onclick=()=>openRoleSwitcher(cell.id);
 $("vaultCellBtn").onclick=()=>{vaultFilterCell=cell.id;renderVault();openModal("vaultModal");};
}
function renderAll(){renderResources();renderMap();renderScout();}
function roleTier(id){return (state.roles[id]&&state.roles[id].tier)||1;}
function renderRoles(){
 const cell=CELL_BY_ID[pendingCellId];const target=targetLevel(cell);const grid=$("roleGrid");grid.innerHTML="";
 $("roleTargetInfo").textContent="Target: "+(cell.ring===0?"Core Cell":window.ROLE_BY_ID[cell.nativeRole].name+" Cell "+cell.label)+" • Lv."+target+" • "+difficultyBand(target)+".";
 $("roleWarn").textContent="Warning: whichever role you choose, you must answer that exact role's Lv."+target+" "+difficultyBand(target).toLowerCase()+" challenge.";
 window.ROLES.filter(r=>roleFilter==="All"||r.sector===roleFilter).forEach(role=>{
  const matching=role.id===cell.nativeRole;const tier=roleTier(role.id);const upCost=20*tier;
  const card=document.createElement("div");card.className="role-card"+(role.id===selectedRoleId?" selected":"");
  card.innerHTML="<div class='role-top'><div class='role-idbox'><div class='role-icon'>"+role.icon+"</div><div class='role-idtext'><div class='role-name'>"+role.name+"</div><div class='small'>"+role.sector+"</div></div></div><span class='role-badge"+(matching?"":" cross")+"'>"+(matching?"Home-field":"Crossover")+"</span></div><div class='role-spec'>"+role.spec+"</div><div class='role-power'><b>"+role.powerName+":</b> "+role.powerText+"</div><div class='role-foot'><span class='tier'>Power Tier "+tier+"/5</span><button class='upgrade-btn' data-upgrade='"+role.id+"' "+(tier>=5||state.stars<upCost?"disabled":"")+">"+(tier>=5?"MAX":"Upgrade "+upCost+"⭐")+"</button></div>";
  card.addEventListener("click",()=>{selectedRoleId=role.id;sound("click");renderRoles();});
  const up=card.querySelector("[data-upgrade]");
  if(up)up.addEventListener("click",e=>{e.stopPropagation();upgradeRole(role.id);});
  grid.appendChild(card);
 });
 updateRoleSummary();
}
function updateRoleSummary(){
 const cell=CELL_BY_ID[pendingCellId];if(!cell)return;const role=window.ROLE_BY_ID[selectedRoleId];const target=targetLevel(cell);const cost=entryCost(cell,target);const matching=role.id===cell.nativeRole;
 $("selectedRoleInfo").innerHTML="<b>"+role.icon+" "+role.name+"</b> • "+(matching?'<span style="color:#8affc0">Home-field synergy bonus</span>':'<span style="color:#d6bdff">Crossover Strategy Bonus on clear</span>')+"<br>Power: <b>"+role.powerName+"</b> (Tier "+roleTier(role.id)+") • Entry: "+costText(cost,target,cell,cellState(cell.id));
 const can=state.stars>=cost.stars&&state.focus>=cost.focus;
 $("confirmRoleBtn").disabled=!can;
 $("confirmRoleBtn").textContent=can?"Confirm & Enter Lv."+target:"Need "+(state.stars<cost.stars?cost.stars+" ⭐":"")+(state.stars<cost.stars&&state.focus<cost.focus?" and ":"")+(state.focus<cost.focus?cost.focus+" ⚡":"");
}
function upgradeRole(id){
 const tier=roleTier(id);if(tier>=5)return;const cost=20*tier;
 if(state.stars<cost){toast("Need "+cost+" ⭐ to upgrade this role power.");return;}
 state.stars-=cost;state.roles[id]={tier:tier+1,wins:(state.roles[id]&&state.roles[id].wins)||0};save();sound("power");toast(window.ROLE_BY_ID[id].icon+" "+window.ROLE_BY_ID[id].name+" power upgraded to Tier "+(tier+1)+".");renderResources();renderRoles();
}
function openRoleSwitcher(cellId){pendingCellId=cellId;const cell=CELL_BY_ID[cellId];selectedRoleId=cell.nativeRole;roleFilter="All";document.querySelectorAll(".filter-btn").forEach(b=>b.classList.toggle("active",b.dataset.sector==="All"));renderRoles();openModal("roleModal");}
function normalizeSteps(roleId,target){const entry=(window.QB[roleId]||[])[target-1];if(!entry)return [];return Array.isArray(entry[0])?entry:[entry];}
function hashSeed(str){let h=2166136261;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
function seededShuffle(arr,seedStr){let seed=hashSeed(seedStr);const a=arr.slice();for(let i=a.length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const j=seed%(i+1);const t=a[i];a[i]=a[j];a[j]=t;}return a;}
function powerCostFor(roleId,target,matching){const tier=roleTier(roleId);return Math.max(3,7+target-(tier>=3?2:0)-(matching?2:0));}
function startArena(){
 const cell=CELL_BY_ID[pendingCellId];const target=targetLevel(cell);const cost=entryCost(cell,target);
 if(state.stars<cost.stars||state.focus<cost.focus){toast("Not enough resources to enter this challenge yet.");return;}
 state.stars-=cost.stars;state.focus-=cost.focus;save();renderResources();
 const steps=normalizeSteps(selectedRoleId,target);
 run={cellId:cell.id,target:target,roleId:selectedRoleId,steps:steps,stepIdx:0,tries:3,shield:false,powerUsed:false,eliminated:{},wrong:{},finished:false,failed:false,conceptOpen:false};
 closeModal("roleModal");openModal("arenaModal");$("successBox").classList.remove("open");$("challengeArea").style.display="";
 $("arenaTitle").textContent=(cell.ring===0?"Core Cell":window.ROLE_BY_ID[cell.nativeRole].name+" Cell "+cell.label)+" — Lv."+target;
 $("arenaSub").textContent=cell.sector+" • Ring "+cell.ring+" • "+difficultyBand(target);
 renderArenaStep(true);
}
function currentTuple(){return run.steps[run.stepIdx];}
function currentOptions(){
 const t=currentTuple();const raw=[{text:t[1],correct:true},{text:t[2]},{text:t[3]},{text:t[4]}];
 return seededShuffle(raw,run.cellId+"|"+run.roleId+"|"+run.target+"|"+run.stepIdx+"|"+t[0]);
}
function updateArenaHead(){
 const cell=CELL_BY_ID[run.cellId];const role=window.ROLE_BY_ID[run.roleId];const matching=run.roleId===cell.nativeRole;
 $("tryDots").innerHTML=Array.from({length:3},(_,i)=>i<run.tries?"●":"<span class='lost'>○</span>").join(" ");
 $("arenaFocus").textContent="⚡ Focus "+Math.floor(state.focus)+" • ⭐ "+Math.floor(state.stars);
 $("cellChip").textContent="⬡ "+(cell.ring===0?"Core":cell.label);
 $("roleChip").textContent=role.icon+" "+role.name;
 $("levelChip").textContent="Lv."+run.target;
 const t=currentTuple();$("typeChip").textContent=t[9]||"Challenge";
 $("matchChip").textContent=matching?"🏠 Home-field synergy":"🦊 Crossover strategy";
 $("matchChip").style.borderColor=matching?"rgba(69,224,139,.45)":"rgba(183,140,255,.5)";
 $("conceptCard").textContent="Concept Card — "+t[5];
 $("conceptCard").classList.toggle("open",!!run.conceptOpen);
 $("conceptBtn").setAttribute("aria-pressed",run.conceptOpen?"true":"false");
 const pcost=powerCostFor(run.roleId,run.target,matching);
 const pb=$("powerBtn");pb.textContent=run.powerUsed?"✨ "+role.powerName+" used":"✨ "+role.powerName+" ("+pcost+" ⚡)";
 pb.disabled=run.powerUsed||state.focus<pcost||run.finished||run.failed;
 $("stepLabel").textContent=run.steps.length>1?("Chain step "+(run.stepIdx+1)+" / "+run.steps.length+" • solving it unlocks the next insight"):"One decisive challenge • 3 misses restart the level";
}
function setFeedback(text,cls){const f=$("feedbackBox");if(!text){f.className="feedback";f.textContent="";return;}f.className="feedback open "+(cls||"");f.textContent=text;}
function setPowerEffect(text){const e=$("powerEffect");if(!text){e.className="effect-banner";e.textContent="";return;}e.className="effect-banner open";e.textContent=text;}
function renderArenaStep(resetFeedback){
 if(!run)return;clearTimeout(arenaTimer);
 const t=currentTuple();$("questionText").textContent=t[0];
 $("explainBox").classList.remove("open");
 if(resetFeedback){setFeedback("","");setPowerEffect("");run.wrong={};run.eliminated={};}
 run.options=currentOptions();
 const box=$("optionsBox");box.innerHTML="";
 run.options.forEach((opt,i)=>{
  const b=document.createElement("button");b.className="option-btn";b.dataset.idx=i;
  if(run.wrong[i])b.classList.add("wrong");
  if(run.eliminated[i])b.classList.add("eliminated");
  b.disabled=!!run.wrong[i]||!!run.eliminated[i]||run.finished||run.failed;
  b.innerHTML="<span class='opt-key'>"+(i+1)+"</span><span></span>";b.querySelector("span:last-child").textContent=opt.text;
  b.addEventListener("click",()=>answerOption(i,b));box.appendChild(b);
 });
 updateArenaHead();
}
function activatePower(){
 if(!run||run.powerUsed||run.finished||run.failed)return;
 const role=window.ROLE_BY_ID[run.roleId];const cell=CELL_BY_ID[run.cellId];const matching=run.roleId===cell.nativeRole;const cost=powerCostFor(run.roleId,run.target,matching);
 if(state.focus<cost){toast("Not enough Focus for role power ("+cost+" ⚡ needed). Focus regenerates from your hive.");return;}
 state.focus-=cost;run.powerUsed=true;sound("power");save();
 const tier=roleTier(run.roleId);const t=currentTuple();let msg="";
 if(role.powerKind==="steps")msg=role.icon+" "+role.powerName+": "+(tier>=4?(t[6]+" "+t[7]):(t[6]+" Key principle: "+t[5]));
 else if(role.powerKind==="shield"){run.shield=true;msg=role.icon+" "+role.powerName+": a protective field now absorbs the next miss without losing a try.";}
 else if(role.powerKind==="restore"){if(run.tries<3){run.tries++;msg=role.icon+" "+role.powerName+": restored one try. ●".repeat(run.tries);}else{run.shield=true;msg=role.icon+" "+role.powerName+": tries are full, so it creates a shield for the next miss.";}}
 else if(role.powerKind==="eliminate"){const count=role.id==="Debugger"?2:(tier>=3?2:1);let n=0;for(let i=0;i<run.options.length&&n<count;i++){if(!run.options[i].correct&&!run.wrong[i]&&!run.eliminated[i]){run.eliminated[i]=true;n++;}}msg=role.icon+" "+role.powerName+": eliminated "+n+" wrong option"+(n===1?"":"s")+" using disciplined evidence.";}
 else msg=role.icon+" "+role.powerName+" activated.";
 setPowerEffect(msg);renderArenaStep(false);setPowerEffect(msg);renderResources();
}
function addConcept(cellId,roleId,level,stepIdx,concept){
 const key=roleId+":"+level+":"+stepIdx+":"+concept;state.vault[cellId]=state.vault[cellId]||[];
 if(!state.vault[cellId].some(v=>v.key===key))state.vault[cellId].push({key:key,roleId:roleId,level:level,concept:concept});
}
function answerOption(idx,btn){
 if(!run||run.finished||run.failed)return;const opt=run.options[idx];if(!opt||run.wrong[idx]||run.eliminated[idx])return;
 const t=currentTuple();
 if(opt.correct){
  state.stats.questionsCorrect++;btn.classList.add("correct");sound("correct");save();
  if(run.stepIdx<run.steps.length-1){setFeedback("✓ Insight unlocked. That step is solved — the next chained step now uses what you discovered.","good");run.finished=true;updateArenaHead();arenaTimer=setTimeout(()=>{run.stepIdx++;run.wrong={};run.eliminated={};run.finished=false;setFeedback("","");renderArenaStep(true);},780);}
  else{run.finished=true;setTimeout(winChallenge,450);}
  return;
 }
 run.wrong[idx]=true;btn.classList.remove("correct");btn.classList.add("wrong");btn.disabled=true;
 if(run.shield){run.shield=false;sound("power");setFeedback("🛡️ Your role shield absorbed that miss — no try was lost. Re-read the evidence and try again.","hint1");updateArenaHead();return;}
 run.tries--;sound("wrong");
 if(run.tries===2){setFeedback("Miss 1 used. Hint: "+t[6],"hint1");}
 else if(run.tries===1){setFeedback("Miss 2 used. Stronger clue: "+t[7],"hint2");}
 updateArenaHead();
 if(run.tries<=0)failStep();
}
function failStep(){
 run.failed=true;const t=currentTuple();addConcept(run.cellId,run.roleId,run.target,run.stepIdx,t[5]);save();
 $("explainText").textContent=t[8]+" Key concept: "+t[5];
 $("explainBox").classList.add("open");setFeedback("All 3 tries used (○ ○ ○). Study the full explanation, then restart this level — no shame, only learning.","hint2");
 document.querySelectorAll(".option-btn").forEach(b=>b.disabled=true);updateArenaHead();renderResources();
}
function restartLevel(){
 if(!run)return;run.stepIdx=0;run.tries=3;run.shield=false;run.powerUsed=false;run.eliminated={};run.wrong={};run.finished=false;run.failed=false;run.conceptOpen=false;
 $("explainBox").classList.remove("open");setFeedback("","");setPowerEffect("");sound("click");renderArenaStep(true);toast("Level restarted with ● ● ● tries. Choose the same role or leave and switch roles.");
}
function calculateReward(cell,target,roleId){
 const st=cellState(cell.id);const syn=synergyInfo(cell);const matching=roleId===cell.nativeRole;
 let base=12+target*6;
 const captureBonus=!st.owned?([0,14,24,38][cell.ring]||38):0;
 const triesBonus=Math.max(0,run?run.tries:1)*3;
 const tierBonus=(roleTier(roleId)-1)*2;
 let subtotal=base+captureBonus+triesBonus+tierBonus+syn.points;
 const roleBonus=Math.round(subtotal*(matching?.20:.10));
 const total=subtotal+roleBonus;
 const focusReward=5+target+syn.golden*2;
 return {base:base,captureBonus:captureBonus,triesBonus:triesBonus,tierBonus:tierBonus,synergy:syn.points,roleBonus:roleBonus,matching:matching,total:total,focusReward:focusReward};
}
function winChallenge(){
 const cell=CELL_BY_ID[run.cellId];const role=window.ROLE_BY_ID[run.roleId];const target=run.target;const wasOwned=cellState(cell.id).owned;const prevLevel=cellState(cell.id).level;
 const reward=calculateReward(cell,target,run.roleId);
 state.stars+=reward.total;state.focus=Math.min(100,state.focus+reward.focusReward);state.stats.wins++;state.stats.starsEarned+=reward.total;
 if(!reward.matching)state.stats.crossoverWins++;
 if(state.roles[run.roleId])state.roles[run.roleId].wins=(state.roles[run.roleId].wins||0)+1;
 run.steps.forEach((s,i)=>addConcept(cell.id,run.roleId,target,i,s[5]));
 const st=cellState(cell.id);
 if(!wasOwned){st.owned=true;st.level=1;state.stats.captures++;}
 else if(target>st.level){st.level=target;}
 const becameGolden=wasOwned&&prevLevel<10&&st.level>=10;
 save();sound(becameGolden?"golden":"win");
 $("challengeArea").style.display="none";$("successBox").classList.add("open");
 $("successTitle").textContent=becameGolden?"🏆 Golden Mastered Cell!":(!wasOwned?"Cell Captured!":"Cell Upgraded to Lv."+target+"!");
 $("successText").textContent=(becameGolden?"Your hex is now a Golden Mastered Cell. Its aura strengthens all 6 neighbors.":(!wasOwned?"This rival cell now belongs to your beehive. Expand from it or deepen it to Lv.10.":"Your "+role.name+" proof strengthened this cell. The next level will demand deeper knowledge."))+" "+(reward.matching?"Home-field synergy applied.":"Crossover Strategy Bonus earned for proving a different role.");
 $("rewardLines").innerHTML="";
 [["⭐","+"+reward.total+" Knowledge Stars"],["⚡","+"+reward.focusReward+" Focus"],["⬡","Lv."+st.level],["🎒","Concept saved to Vault"]].forEach(x=>{const s=document.createElement("span");s.className="chip";s.textContent=x[0]+" "+x[1];$("rewardLines").appendChild(s);});
 const next=$("nextUpgradeBtn");
 if(st.level>=10){next.disabled=true;next.textContent="🏆 Golden Mastered";}else{next.disabled=false;next.textContent="Upgrade to Lv."+(st.level+1)+" →";}
 selectedCellId=cell.id;renderAll();checkAchievements();
}
function exitArena(){clearTimeout(arenaTimer);run=null;closeModal("arenaModal");$("challengeArea").style.display="";$("successBox").classList.remove("open");renderAll();}
function renderVault(){
 const list=$("vaultList");const ach=$("achList");list.innerHTML="";ach.innerHTML="";
 ACHIEVEMENTS.forEach(a=>{const un=state.achievements.indexOf(a.id)>=0;const d=document.createElement("div");d.className="ach"+(un?" unlocked":"");d.innerHTML="<div style='font-size:24px'>"+(un?a.icon:"🔒")+"</div><b>"+a.title+"</b><span>"+a.desc+"</span>";ach.appendChild(d);});
 if(vaultFilterCell){const cell=CELL_BY_ID[vaultFilterCell];const note=document.createElement("div");note.className="note";note.innerHTML="Showing concepts for <b>"+(cell?cell.label+" "+window.ROLE_BY_ID[cell.nativeRole].name:"this cell")+"</b>. <button class='upgrade-btn' id='clearVaultFilter'>Show all</button>";list.appendChild(note);const cb=note.querySelector("#clearVaultFilter");if(cb)cb.addEventListener("click",()=>{vaultFilterCell=null;renderVault();});}
 let items=[];
 Object.keys(state.vault).forEach(cellId=>{(state.vault[cellId]||[]).forEach(v=>items.push({cellId:cellId,v:v}));});
 if(vaultFilterCell)items=items.filter(x=>x.cellId===vaultFilterCell);
 items.sort((a,b)=>{const ca=CELL_BY_ID[a.cellId],cb=CELL_BY_ID[b.cellId];if((ca?ca.label:"")<(cb?cb.label:""))return-1;return a.v.level-b.v.level;});
 if(!items.length){const d=document.createElement("div");d.className="note";d.textContent=vaultFilterCell?"No concepts saved for this cell yet. Win or fully learn a challenge here to fill its vault.":"No concepts yet. Concept Cards save automatically when you win a level or learn from a full explanation.";list.appendChild(d);return;}
 items.forEach(item=>{const cell=CELL_BY_ID[item.cellId];const role=window.ROLE_BY_ID[item.v.roleId];const d=document.createElement("div");d.className="vault-item";d.innerHTML="<b>"+(cell?cell.label:"Cell")+" • Lv."+item.v.level+" • "+item.v.roleId+"</b><p></p>";d.querySelector("p").textContent=item.v.concept;list.appendChild(d);});
}
function setZoom(f){view.scale=Math.max(.55,Math.min(3.2,view.scale*f));renderView();}
function resetView(){view={cx:0,cy:0,scale:1};renderView();}
function attachEvents(){
 window.addEventListener("resize",positionToastBox);
 $("enterBtn").addEventListener("click",()=>openRoleSwitcher(selectedCellId));
 $("vaultBtn").addEventListener("click",()=>{vaultFilterCell=null;renderVault();openModal("vaultModal");});
 $("helpBtn").addEventListener("click",()=>openModal("helpModal"));
 $("closeHelpBtn").addEventListener("click",()=>closeModal("helpModal"));
 $("closeHelpBtn2").addEventListener("click",()=>closeModal("helpModal"));
 $("closeVaultBtn").addEventListener("click",()=>closeModal("vaultModal"));
 $("soundBtn").addEventListener("click",()=>{state.sound=!state.sound;save();renderResources();toast(state.sound?"Sound on 🔊":"Sound muted 🔇");if(state.sound)sound("click");});
 $("resetBtn").addEventListener("click",()=>{if(window.confirm("Reset all MindIsles progress? This clears cells, stars, vault and achievements.")){try{localStorage.removeItem(SAVE_KEY);}catch(e){}state=defaultState();selectedCellId="0,0";vaultFilterCell=null;closeAllModals();renderAll();save();toast("A fresh hive begins at the Core Cell.");}});
 document.querySelectorAll(".filter-btn").forEach(b=>b.addEventListener("click",()=>{roleFilter=b.dataset.sector;document.querySelectorAll(".filter-btn").forEach(x=>x.classList.toggle("active",x===b));sound("click");renderRoles();}));
 $("cancelRoleBtn").addEventListener("click",()=>closeModal("roleModal"));
 $("cancelRoleBtn2").addEventListener("click",()=>closeModal("roleModal"));
 $("confirmRoleBtn").addEventListener("click",startArena);
 $("powerBtn").addEventListener("click",activatePower);
 $("conceptBtn").addEventListener("click",()=>{if(!run)return;run.conceptOpen=!run.conceptOpen;sound("click");updateArenaHead();});
 $("restartLevelBtn").addEventListener("click",restartLevel);
 $("exitArenaBtn").addEventListener("click",exitArena);
 $("backHiveBtn").addEventListener("click",exitArena);
 $("nextUpgradeBtn").addEventListener("click",()=>{const id=run?run.cellId:selectedCellId;exitArena();openRoleSwitcher(id);});
 $("zoomInBtn").addEventListener("click",()=>setZoom(1.22));
 $("zoomOutBtn").addEventListener("click",()=>setZoom(.82));
 $("zoomResetBtn").addEventListener("click",resetView);
 const svg=$("mapSvg");svg.setAttribute("tabindex","0");
 svg.addEventListener("wheel",e=>{e.preventDefault();setZoom(e.deltaY<0?1.12:.89);},{passive:false});
 function cellIdFromRectTarget(e){const t=e.target;if(!t||!t.closest)return null;const g=t.closest("[data-id]");return g?g.getAttribute("data-id"):null;}
 svg.addEventListener("pointerdown",e=>{
   if(e.pointerType==="mouse"&&e.button!==undefined&&e.button!==0)return;
   drag={x:e.clientX,y:e.clientY,cx:view.cx,cy:view.cy,moved:false,pointerId:e.pointerId,cellId:cellIdFromRectTarget(e)};
 });
 svg.addEventListener("pointermove",e=>{
   if(!drag)return;
   if(drag.pointerId!==undefined&&e.pointerId!==undefined&&e.pointerId!==drag.pointerId)return;
   const rect=svg.getBoundingClientRect();const w=BOUNDS.w/view.scale,h=BOUNDS.h/view.scale;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(!drag.moved&&Math.hypot(dx,dy)>6){drag.moved=true;try{svg.setPointerCapture(e.pointerId);}catch(err){}}
   if(drag.moved){view.cx=drag.cx-dx*(w/rect.width);view.cy=drag.cy-dy*(h/rect.height);renderView();}
 });
 function endDrag(isCancel){
   if(!drag)return;
   const d=drag;drag=null;
   if(isCancel)return;
   if(d.moved){suppressClick=true;suppressClickForId=d.cellId;setTimeout(()=>{suppressClick=false;suppressClickForId=null;},150);return;}
   if(d.cellId){lastPointerSelect={id:d.cellId,at:Date.now()};suppressClick=true;suppressClickForId=d.cellId;setTimeout(()=>{suppressClick=false;suppressClickForId=null;},150);selectCell(d.cellId);}
 }
 svg.addEventListener("pointerup",()=>endDrag(false));svg.addEventListener("pointercancel",()=>endDrag(true));
 svg.addEventListener("keydown",e=>{const step=35;if(e.key==="ArrowLeft"){view.cx-=step;renderView();e.preventDefault();}else if(e.key==="ArrowRight"){view.cx+=step;renderView();e.preventDefault();}else if(e.key==="ArrowUp"){view.cy-=step;renderView();e.preventDefault();}else if(e.key==="ArrowDown"){view.cy+=step;renderView();e.preventDefault();}else if(e.key==="+"||e.key==="="){setZoom(1.15);}else if(e.key==="-"){setZoom(.87);}});
 document.addEventListener("keydown",e=>{
  const arenaOpen=$("arenaModal").classList.contains("open");
  if(e.key==="Escape"){if(arenaOpen)exitArena();else closeAllModals();return;}
  if(arenaOpen&&run&&["1","2","3","4"].indexOf(e.key)>=0){const idx=Number(e.key)-1;const btn=document.querySelector("[data-idx='"+idx+"']");if(btn&&!btn.disabled)btn.click();}
 });
 document.querySelectorAll(".modal-overlay").forEach(ov=>{ov.addEventListener("click",e=>{if(e.target===ov){if(ov.id==="arenaModal")exitArena();else closeModal(ov.id);}});});
}
function init(){
 buildCells();loadState();applyPassive(true);
 attachEvents();renderAll();positionToastBox();save();
 setInterval(()=>{state.focus=Math.min(100,state.focus+focusGainPerTick());state.lastSeen=Date.now();save();renderResources();if(run)updateArenaHead();},5000);
 if(freshHive)setTimeout(()=>toast("Welcome to MindIsles! Tap the glowing Core Cell, scout a neighbor, then prove a role."),350);
 checkAchievements();
}
document.addEventListener("DOMContentLoaded",init);
})();
