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
const VARIANT_POOL=window.VARIANT_POOL||{};
const PLAYBOOKS=window.PLAYBOOKS||{};
const ROLE_UPGRADE_COSTS={1:25,2:45,3:75,4:110};
function upgradeCostFor(roleId,tier){return ROLE_UPGRADE_COSTS[tier]||110;}
function mergePlaybooks(){
 (window.ROLES||[]).forEach(r=>{const pb=PLAYBOOKS[r.id];if(pb&&pb.power){const i=pb.power.indexOf(": ");if(i>0){r.powerName=pb.power.slice(0,i);r.powerText=pb.power.slice(i+2);}else{r.powerText=pb.power;}}});
}
function currentStreakMult(){const c=state&&state.streak?state.streak.count||0:0;return c>=4?5:c===3?3:c===2?2:1;}
function isRoleUnlocked(roleId){
 if(!state||state.roleMode!=="progressive")return true;
 if(roleId==="Student")return true;
 return CELLS.some(c=>c.nativeRole===roleId&&cellState(c.id).owned);
}
function freshGuideActive(){return ownedCount()<=1&&(!state.stats||!state.stats.captures);}
const RIVAL_FACTIONS=[
 {name:"Ember Court",emblem:"▲"},
 {name:"Glass Parliament",emblem:"◆"},
 {name:"Thorn Syndicate",emblem:"✦"},
 {name:"Umbral Cartel",emblem:"●"},
 {name:"Gilded Horde",emblem:"⬢"},
 {name:"Pale Covenant",emblem:"❖"},
 {name:"Velvet Conspiracy",emblem:"✧"},
 {name:"Rust Baronate",emblem:"■"}
];
const RIVAL_LINES={
 pre:["Your counters are charming. They will not save this hex.","I guarded this cell long before your hive had a name.","Solve quietly. Loud thinking dislikes efficiency.","Another challenger. How refreshing.","We collect failed attempts here. Yours could shine.","Mind the perimeter. It minds you."],
 miss:["A crack. How predictable.","The seal laughs — politely.","Wrong. The hex keeps its secret.","You argue like a first draft.","Noted. Filed. Forgotten."],
 defeat:["The hex stands. Study hard, return sharper.","A clean miss. We applaud the effort.","Take the lesson. This cell will still be here."],
 win:["The hex yields. Unbelievable.","Fine. The cell changes hands.","Defeat, beautifully executed."]
};
function rivalFor(cell){return RIVAL_FACTIONS[hashSeed(cell.id+"|"+cell.nativeRole)%RIVAL_FACTIONS.length];}
function rivalLine(cell,mood,n){const arr=RIVAL_LINES[mood]||RIVAL_LINES.pre;return arr[Math.abs(hashSeed(cell.id+"|"+mood+"|"+(n||0)))%arr.length];}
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
 return {v:1,stars:40,focus:65,sound:true,selected:"0,0",cells:cells,roles:roles,vault:{},achievements:[],stats:{wins:0,captures:0,crossoverWins:0,questionsCorrect:0,starsEarned:0},streak:{count:0,best:0},borderCell:null,roleMode:"open",lastSeen:Date.now()};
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
 state.streak=Object.assign({count:0,best:0},parsed.streak||{});
 state.borderCell=parsed.borderCell&&CELL_BY_ID[parsed.borderCell]&&parsed.cells&&parsed.cells[parsed.borderCell]&&parsed.cells[parsed.borderCell].owned?parsed.borderCell:null;
 state.roleMode=parsed.roleMode==="progressive"?"progressive":"open";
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
 let pts=owned*3+golden*8+same*2;
 if(state.borderCell===cell.id)pts=Math.round(pts*1.5)+4;
 return {owned:owned,golden:golden,same:same,cross:cross,points:pts};
}
function hiveSynergy(){
 let pairs=0,same=0,goldenLinks=0;
 CELLS.forEach(c=>{if(!cellState(c.id).owned)return;c.neighbors.forEach(nid=>{if(c.id<nid&&cellState(nid).owned){pairs++;if(CELL_BY_ID[nid].sector===c.sector)same++;if(cellState(c.id).level>=10||cellState(nid).level>=10)goldenLinks++;}});});
 const bp=(state&&state.borderCell&&cellState(state.borderCell).owned)?3:0;
 return {pairs:pairs,same:same,goldenLinks:goldenLinks,points:pairs*2+same+goldenLinks*4+bp};
}
function focusGainPerTick(){const h=hiveSynergy();const golden=CELLS.filter(c=>cellState(c.id).owned&&cellState(c.id).level>=10).length;return Math.min(5,1+Math.floor(h.pairs/6)+golden+(state.borderCell?1:0));}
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
 if(!st.owned)return {stars:[0,12,20,30][cell.ring]||30,focus:cell.ring>=3?4:0};
 const tierFocus=target<=4?0:(target<=7?4:(target<=9?8:10));
 return {stars:Math.max(0,(target-1)*3),focus:tierFocus};
}
function costText(cost,target,cell,st){
 let parts=[];
 if(cost.stars)parts.push("Entry: "+cost.stars+" ⭐");
 if(cost.focus)parts.push("Entry Focus: "+cost.focus+" ⚡");
 if(!parts.length)parts.push("Free entry.");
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
  c.neighbors.forEach(nid=>{if(c.id<nid&&cellState(nid).owned){const n=CELL_BY_ID[nid];const same=n.sector===c.sector;const golden=cellState(c.id).level>=10||cellState(nid).level>=10;const line=svgEl("line",{x1:c.x,y1:c.y,x2:n.x,y2:n.y,stroke:golden?"#ffd35c":(same?"#ffb52e":"#38e1ff"),"stroke-width":golden?4:2.5,"stroke-dasharray":golden?"1 0":"7 7","stroke-linecap":"round",opacity:golden?.95:.62});if(!golden)line.setAttribute("class","synergy-pulse");links.appendChild(line);}});
 });
 svg.appendChild(links);
 const frontierSet={};CELLS.forEach(c=>{if(isFrontier(c))frontierSet[c.id]=true;});
 const freshGuide=freshGuideActive();
 CELLS.slice().sort((a,b)=>a.ring-b.ring).forEach(cell=>{
  const st=cellState(cell.id);const role=window.ROLE_BY_ID[cell.nativeRole];const color=window.SECTOR_COLORS[cell.sector]||"#ffb52e";
  const g=svgEl("g",{class:"hex-cell","data-id":cell.id,tabindex:"0",role:"button","aria-pressed":selectedCellId===cell.id?"true":"false","aria-label":cell.nativeRole+" cell "+cell.label});
  const golden=st.owned&&st.level>=10;
  const poly=svgEl("polygon",{points:hexPoints(cell.x,cell.y,HEX),"data-id":cell.id,fill:golden?"url(#goldGrad)":color,"fill-opacity":golden?1:(st.owned?.36:(frontierSet[cell.id]?.20:.09)),stroke:golden?"#fff2b0":color,"stroke-width":st.owned?3.2:(frontierSet[cell.id]?2.4:1.3),"stroke-dasharray":frontierSet[cell.id]?"7 5":"none",class:(frontierSet[cell.id]?"frontier-pulse ":"")+((freshGuide&&frontierSet[cell.id]&&cell.ring===1)?"next-step-ring ":"")+(golden?"golden-glow":""),"stroke-linejoin":"round"});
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
 const mult=currentStreakMult();const sp=$("streakPill");if(sp){sp.style.display=mult>1?"":"none";sp.classList.toggle("hot",mult>=2);const sv=$("streakVal");if(sv)sv.textContent="×"+mult+" • "+(state.streak?state.streak.count:0)+" clean";}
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
 if(freshGuideActive()&&frontier)$("prereqText").textContent="👉 This pulsing neighbor hex is your first step: press Challenge to scout Lv.1 and prove any role.";
 $("costText").textContent=costText(cost,target,cell,st);
 const proj=calculateReward(cell,target,cell.nativeRole,{tries:3,speed:0,mult:currentStreakMult(),preview:true});
 $("projText").innerHTML="Projected clear (first-try, native role): <b>≈"+proj.total+" ⭐</b> • +"+proj.focusReward+" ⚡ Focus on win • regen <b>+"+focusGainPerTick()+" / 5s</b>"+(currentStreakMult()>1?" • 🔥 streak ×"+currentStreakMult()+" boosts bonus stars":"")+".";
 const rv=rivalFor(cell);$("rivalText").innerHTML="<b>"+rv.emblem+" "+rv.name+"</b> guards this hex: “"+rivalLine(cell,"pre",0)+"”";
 const bb=$("borderBtn");const isBorder=state.borderCell===cell.id;
 if(!st.owned){bb.disabled=true;bb.textContent="🚩 Border Defense (capture a cell first)";}
 else if(isBorder){bb.disabled=false;bb.textContent="🚩 Border flagged here — synergy protected & boosted • tap to unflag";}
 else if(cell.ring===0){bb.disabled=true;bb.textContent="🚩 Border Defense needs an outer owned cell (Ring 1+)";}
 else{bb.disabled=false;bb.textContent="🚩 Flag this cell as Border Defense";}
 const rms=$("roleModeSel");if(rms&&rms.value!==state.roleMode)rms.value=state.roleMode;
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
  const matching=role.id===cell.nativeRole;const tier=roleTier(role.id);const upCost=upgradeCostFor(role.id,tier);const unlocked=isRoleUnlocked(role.id);
  const card=document.createElement("div");card.className="role-card"+(role.id===selectedRoleId?" selected":"")+(unlocked?"":" locked");
  card.innerHTML="<div class='role-top'><div class='role-idbox'><div class='role-icon'>"+role.icon+"</div><div class='role-idtext'><div class='role-name'>"+role.name+"</div><div class='small'>"+role.sector+"</div></div></div><span class='role-badge"+(!unlocked?" locked":(matching?"":" cross"))+"'>"+(!unlocked?"🔒 Locked":(matching?"Home-field":"Crossover"))+"</span></div><div class='role-spec'>"+role.spec+"</div><div class='role-power'><b>"+role.powerName+":</b> "+role.powerText+"</div><div class='role-foot'><span class='tier'>Power Tier "+tier+"/5</span><button class='upgrade-btn' data-upgrade='"+role.id+"' "+(tier>=5||!unlocked||state.stars<upCost?"disabled":"")+">"+(tier>=5?"MAX":(!unlocked?"Locked":"Upgrade "+upCost+"⭐"))+"</button></div>";
  card.addEventListener("click",()=>{if(!unlocked){toast("🔒 "+role.name+" is locked in Progressive Mode — capture a cell native to "+role.name+" to unlock it.");sound("wrong");return;}selectedRoleId=role.id;sound("click");renderRoles();});
  const up=card.querySelector("[data-upgrade]");
  if(up)up.addEventListener("click",e=>{e.stopPropagation();upgradeRole(role.id);});
  grid.appendChild(card);
 });
 updateRoleSummary();
}
function updateRoleSummary(){
 const cell=CELL_BY_ID[pendingCellId];if(!cell)return;const role=window.ROLE_BY_ID[selectedRoleId];const target=targetLevel(cell);const cost=entryCost(cell,target);const matching=role.id===cell.nativeRole;
 const proj=calculateReward(cell,target,role.id,{tries:3,speed:0,mult:currentStreakMult(),preview:true});
 $("selectedRoleInfo").innerHTML="<b>"+role.icon+" "+role.name+"</b> • "+(matching?'<span style="color:#8affc0">Home-field synergy bonus</span>':'<span style="color:#d6bdff">Crossover Strategy Bonus on clear</span>')+"<br>Power: <b>"+role.powerName+"</b> (Tier "+roleTier(role.id)+") • Entry: "+costText(cost,target,cell,cellState(cell.id))+"<br>Clear pays ≈<b>"+proj.total+" ⭐</b> and +"+proj.focusReward+" ⚡ Focus (first-try estimate"+(proj.streakMult>1?", incl. 🔥 streak ×"+proj.streakMult:"")+")"+(proj.borderBonus?" • 🚩 Border bonus +"+proj.borderBonus+" ⭐":"")+".";
 const unlocked=isRoleUnlocked(role.id);
 const can=unlocked&&state.stars>=cost.stars&&state.focus>=cost.focus;
 $("confirmRoleBtn").disabled=!can;
 $("confirmRoleBtn").textContent=!unlocked?"🔒 Role locked — capture its native cell first":(can?"Confirm & Enter Lv."+target:"Need "+(state.stars<cost.stars?cost.stars+" ⭐":"")+(state.stars<cost.stars&&state.focus<cost.focus?" and ":"")+(state.focus<cost.focus?cost.focus+" ⚡":""));
}
function upgradeRole(id){
 const tier=roleTier(id);if(tier>=5)return;const cost=upgradeCostFor(id,tier);
 if(state.stars<cost){toast("Need "+cost+" ⭐ to upgrade this role power.");return;}
 state.stars-=cost;state.roles[id]={tier:tier+1,wins:(state.roles[id]&&state.roles[id].wins)||0};save();sound("power");toast(window.ROLE_BY_ID[id].icon+" "+window.ROLE_BY_ID[id].name+" power upgraded to Tier "+(tier+1)+".");renderResources();renderRoles();
}
function openRoleSwitcher(cellId){pendingCellId=cellId;const cell=CELL_BY_ID[cellId];selectedRoleId=isRoleUnlocked(cell.nativeRole)?cell.nativeRole:"Student";roleFilter="All";document.querySelectorAll(".filter-btn").forEach(b=>b.classList.toggle("active",b.dataset.sector==="All"));renderRoles();openModal("roleModal");}
function normalizeSteps(roleId,target){const entry=(window.QB[roleId]||[])[target-1];if(!entry)return [];return Array.isArray(entry[0])?entry:[entry];}
function hashSeed(str){let h=2166136261;for(let i=0;i<str.length;i++){h^=str.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
function seededShuffle(arr,seedStr){let seed=hashSeed(seedStr);const a=arr.slice();for(let i=a.length-1;i>0;i--){seed=(Math.imul(seed,1664525)+1013904223)>>>0;const j=seed%(i+1);const t=a[i];a[i]=a[j];a[j]=t;}return a;}
function powerCostFor(roleId,target,matching){const tier=roleTier(roleId);return Math.max(4,8+target-(tier>=3?2:0)-(matching?2:0));}
function startArena(){
 const cell=CELL_BY_ID[pendingCellId];const target=targetLevel(cell);const cost=entryCost(cell,target);
 if(state.stars<cost.stars||state.focus<cost.focus){toast("Not enough resources to enter this challenge yet.");return;}
 state.stars-=cost.stars;state.focus-=cost.focus;save();renderResources();
 const steps=normalizeSteps(selectedRoleId,target);
 run={cellId:cell.id,target:target,roleId:selectedRoleId,steps:steps,stepIdx:0,tries:3,shields:0,powerUsed:false,eliminated:{},wrong:{},wrongLines:{},orderBuilt:[],missesTotal:0,hadFail:false,finished:false,failed:false,conceptOpen:false,stepVariants:steps.map(()=>0),speedBonusTotal:0,streakMult:currentStreakMult(),timeLeft:0,timerTotal:0,timerInt:null,timerPaused:false,kindNow:"text"};
 closeModal("roleModal");openModal("arenaModal");$("successBox").classList.remove("open");$("challengeArea").style.display="";
 $("arenaTitle").textContent=(cell.ring===0?"Core Cell":window.ROLE_BY_ID[cell.nativeRole].name+" Cell "+cell.label)+" — Lv."+target;
 $("arenaSub").textContent=cell.sector+" • Ring "+cell.ring+" • "+difficultyBand(target)+(state.borderCell===cell.id?" • 🚩 Border Defense":"")+" • "+rivalFor(cell).emblem+" "+rivalFor(cell).name+" guards this hex.";
 renderArenaStep(true);
 $("rivalLine").textContent="“"+rivalLine(cell,"pre",0)+"” — "+rivalFor(cell).name;
}
function specOf(t){return (t&&t[10]&&typeof t[10]==="object")?t[10]:{};}
function kindOf(t){const s=specOf(t);return s.kind||"text";}
function pickTuple(roleId,target,stepIdx,variantIdx){
 const base=normalizeSteps(roleId,target)[stepIdx];const pool=[base];
 const vp=VARIANT_POOL[roleId];const cellVp=vp&&vp[target]&&vp[target][stepIdx];
 if(cellVp)cellVp.forEach(v=>pool.push(v));
 if(variantIdx<pool.length)return pool[variantIdx];
 return probeTuple(roleId,target,stepIdx,variantIdx,base);
}
function probeTuple(roleId,target,stepIdx,seedN,base){
 const sens=String(base[8]||"").split(/\. +/).filter(Boolean);
 const firstSent=s=>(String(s||"").split(/\. +/).filter(Boolean)[0]||"").slice(0,170);
 const correct=(sens.length?sens[Math.abs(seedN)%sens.length]:firstSent(base[8]))||base[5];
 const others=[];for(let li=1;li<=10;li++){normalizeSteps(roleId,li).forEach(t=>{if(t!==base)others.push(t);});}
 const picks=seededShuffle(others,roleId+"|probe|"+seedN+"|"+stepIdx).slice(0,3).map(t=>firstSent(t[8])||t[5]);
 while(picks.length<3)picks.push("An unrelated claim that sounds confident but explains a different idea.");
 return ["Which statement correctly explains the concept behind this challenge? ("+base[5]+")",correct,picks[0],picks[1],picks[2],base[5],base[6],base[7],base[8],base[9]||"Concept Probe"];
}
function currentTuple(){return pickTuple(run.roleId,run.target,run.stepIdx,run.stepVariants[run.stepIdx]||0);}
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
 const t=currentTuple();const kindNow=kindOf(t);$("typeChip").textContent=kindNow==="bugline"?"🐛 Click the Bug":kindNow==="order"?"🔀 Order the Steps":kindNow==="entry"?"⌨ Numeric Entry":(specOf(t).timed?"⏱ Timed Pressure":"Challenge");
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
function shakeArena(){
 const qc=document.querySelector(".question-card");if(!qc)return;
 qc.classList.remove("shake","cracked");void qc.offsetWidth;qc.classList.add("shake","cracked");
 setTimeout(()=>qc.classList.remove("cracked"),650);
}
function setRivalLine(mood){
 const el=$("rivalLine");if(!el||!run)return;const cell=CELL_BY_ID[run.cellId];
 el.textContent="“"+rivalLine(cell,mood,run.missesTotal||0)+"” — "+rivalFor(cell).name;
}
function stopTimer(){
 if(run&&run.timerInt){clearInterval(run.timerInt);run.timerInt=null;}
 const w=$("timerWrap");if(w)w.hidden=true;
}
function startTimerFor(t){
 stopTimer();
 const secs=specOf(t).timed;
 if(!secs||!run||run.finished||run.failed)return;
 run.timeLeft=secs;run.timerTotal=secs;run.timerPaused=false;
 const w=$("timerWrap");w.hidden=false;w.classList.remove("low");
 $("timerBar").style.width="100%";$("timerText").textContent=Math.ceil(secs)+"s";
 run.timerInt=setInterval(()=>{
  if(!run||run.finished||run.failed){stopTimer();return;}
  if(run.timerPaused)return;
  run.timeLeft=Math.max(0,run.timeLeft-.25);
  const pct=run.timerTotal?Math.round(100*run.timeLeft/run.timerTotal):0;
  $("timerBar").style.width=pct+"%";
  $("timerText").textContent=Math.ceil(run.timeLeft)+"s";
  $("timerWrap").classList.toggle("low",run.timeLeft<=6);
  if(run.timeLeft<=0){stopTimer();registerMiss("⏰ Time expired on this step. ");renderArenaStep(false);}
 },250);
}
function renderBugLines(spec){
 const box=$("codeBox");box.innerHTML="";const lines=spec.lines||[];
 lines.forEach((ln,i)=>{
  const b=document.createElement("button");b.className="code-line";b.dataset.line=i;
  if(run.wrongLines[i])b.classList.add("wrong");
  const cand=run.bugCandidates&&run.bugCandidates.indexOf(i)>=0;
  if(cand)b.classList.add("candidate");
  if(run.bugCandidates&&!cand)b.classList.add("dimmed");
  b.disabled=!!run.wrongLines[i]||run.finished||run.failed||(run.bugCandidates&&!cand);
  b.innerHTML="<span class='ln'>"+(i+1)+"</span><span></span>";b.querySelector("span:last-child").textContent=ln===""?" ":ln;
  b.addEventListener("click",()=>answerBugLine(i,b));box.appendChild(b);
 });
}
function answerBugLine(i,btn){
 if(!run||run.finished||run.failed||run.wrongLines[i])return;
 if(i===specOf(currentTuple()).correctLine){btn.classList.add("correct");btn.classList.add("pop");stepCleared();}
 else{run.wrongLines[i]=true;btn.classList.add("wrong");shakeArena();registerMiss("That line behaves — the bug lives elsewhere. ");}
}
function parseEntryNumber(s){
 if(s==null)return null;
 const m=String(s).replace(/,/g,"").match(/-?\d+(?:\.\d+)?(?:\/\d+(?:\.\d+)?)?/);
 if(!m)return null;const tok=m[0];
 if(tok.indexOf("/")>=0){const p=tok.split("/");const d=parseFloat(p[1]);return d?parseFloat(p[0])/d:null;}
 return parseFloat(tok);
}
function submitEntry(){
 if(!run||run.finished||run.failed)return;
 const t=currentTuple();if(kindOf(t)!=="entry")return;
 const expected=parseEntryNumber(t[1]);const got=parseEntryNumber($("entryInput").value);
 if(got==null||expected==null){setFeedback("Type a number first — just the value, units are optional.","hint1");return;}
 const tol=Math.max(.02,Math.abs(expected)*.01);
 if(Math.abs(got-expected)<=tol){const eb=$("entryBox");eb.classList.remove("pop");void eb.offsetWidth;eb.classList.add("pop");stepCleared();}
 else{shakeArena();$("entryInput").value="";registerMiss("Not quite — recheck the working (units are optional). ");}
}
function orderPoolCards(spec,stepIdx){
 const key=run.roleId+"|"+run.target+"|"+stepIdx+"|"+(run.stepVariants[stepIdx]||0);
 if(run._orderPoolKey!==key){
  run._orderPoolKey=key;
  run._orderPool=seededShuffle((spec.steps||[]).map((s,i)=>i),"order|"+key).map(i=>({text:spec.steps[i],idx:i}));
 }
 return run._orderPool;
}
function renderOrderBox(spec){
 const built=$("orderBuilt");const pool=$("orderPool");built.innerHTML="";pool.innerHTML="";
 run.orderBuilt.forEach((card,pos)=>{
  const b=document.createElement("button");b.className="slot-chip";
  b.innerHTML="<span class='n'>"+(pos+1)+"</span><span></span>";b.querySelector("span:last-child").textContent=card.text;
  b.title="Tap to take this card back";b.disabled=run.finished||run.failed;
  b.addEventListener("click",()=>{run.orderBuilt.splice(pos,1);run._orderPool.push(card);renderOrderBox(spec);});
  built.appendChild(b);
 });
 if(!run.orderBuilt.length){const d=document.createElement("div");d.className="small";d.textContent="No cards placed yet — tap the first step below.";built.appendChild(d);}
 (run._orderPool||[]).forEach(card=>{
  const b=document.createElement("button");b.className="order-chip";b.textContent=card.text;b.disabled=run.finished||run.failed;
  b.addEventListener("click",()=>{const i=run._orderPool.indexOf(card);if(i>=0)run._orderPool.splice(i,1);run.orderBuilt.push(card);renderOrderBox(spec);});
  pool.appendChild(b);
 });
 $("orderCheckBtn").disabled=run.finished||run.failed||run.orderBuilt.length!==((spec.steps||[]).length);
}
function submitOrder(){
 if(!run||run.finished||run.failed)return;
 const t=currentTuple();const spec=specOf(t);if(kindOf(t)!=="order")return;
 if(run.orderBuilt.length!==((spec.steps||[]).length))return;
 const ok=run.orderBuilt.every((c,pos)=>c.idx===pos);
 if(ok){const ob=$("orderBox");ob.classList.remove("pop");void ob.offsetWidth;ob.classList.add("pop");stepCleared();}
 else{shakeArena();registerMiss("Sequence not quite right — find the first step that breaks the chain. ");}
}
function renderArenaStep(resetFeedback){
 if(!run)return;clearTimeout(arenaTimer);
 const t=currentTuple();const kind=kindOf(t);run.kindNow=kind;const spec=specOf(t);
 $("questionText").textContent=t[0];
 $("explainBox").classList.remove("open");
 if(resetFeedback){setFeedback("","");setPowerEffect("");run.wrong={};run.eliminated={};run.wrongLines={};run.orderBuilt=[];run.bugCandidates=null;const ei=$("entryInput");if(ei)ei.value="";}
 $("optionsBox").hidden=kind!=="text";$("codeBox").hidden=kind!=="bugline";$("entryBox").hidden=kind!=="entry";$("orderBox").hidden=kind!=="order";
 if(kind==="text"){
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
 }else if(kind==="bugline")renderBugLines(spec);
 else if(kind==="entry"){$("entryCheckBtn").disabled=run.finished||run.failed;$("entryInput").disabled=run.finished||run.failed;}
 else if(kind==="order"){orderPoolCards(spec,run.stepIdx);renderOrderBox(spec);}
 updateArenaHead();
 if(resetFeedback)startTimerFor(t);
}
function activatePower(){
 if(!run||run.powerUsed||run.finished||run.failed)return;
 const role=window.ROLE_BY_ID[run.roleId];const cell=CELL_BY_ID[run.cellId];const matching=run.roleId===cell.nativeRole;const cost=powerCostFor(run.roleId,run.target,matching);
 if(state.focus<cost){toast("Not enough Focus for role power ("+cost+" ⚡ needed). Focus regenerates from your hive.");return;}
 state.focus-=cost;run.powerUsed=true;sound("power");save();
 const tier=roleTier(run.roleId);const t=currentTuple();const kind=kindOf(t);const id=run.roleId;
 const pb=PLAYBOOKS[id]||{};const head=role.icon+" "+role.powerName+": ";
 const w1h=pb.w1?pb.w1[1]:"";const w2h=pb.w2?pb.w2[1]:"";
 const firstSent=s=>{const p=String(s||"").split(/\. +/).filter(Boolean);return p[0]||"";};
 const elim=count=>{
  if(kind!=="text"||!run.options)return 0;let n=0;
  for(let i=0;i<run.options.length&&n<count;i++){if(!run.options[i].correct&&!run.wrong[i]&&!run.eliminated[i]){run.eliminated[i]=true;n++;}}
  return n;
 };
 const shieldUp=count=>{run.shields=(run.shields||0)+count;};
 let msg="";let rerenderText=false;
 if(id==="Physicist"&&specOf(t).timed&&run.timeLeft>0){
  if(tier>=3){run.timerPaused=true;const tw=$("timerText");if(tw)tw.textContent=Math.ceil(run.timeLeft)+"s ⏸ paused";}
  else{run.timeLeft=Math.min(run.timerTotal||99,run.timeLeft+8);}
  msg=head+(tier>=3?"the pressure clock is paused while you think (it resumes on your next answer).":"the clock gains +8 seconds.");
 }
 else if(id==="Debugger"&&kind==="bugline"){
  const spec=specOf(t);run.bugCandidates=[spec.correctLine];
  if((spec.lines||[]).length>1){let other=spec.correctLine;let guard=0;while(other===spec.correctLine&&guard++<20)other=Math.floor(Math.random()*spec.lines.length);if(other!==spec.correctLine)run.bugCandidates.push(other);}
  msg=head+"Bug-Line Scanner narrowed the snippet to "+run.bugCandidates.length+" candidate lines (others dimmed).";
  renderBugLines(spec);
 }
 else if(id==="Debugger"){
  const n=elim(tier>=3?2:1);rerenderText=n>0;
  msg=head+(n?("eliminated "+n+" wrong option"+(n===1?"":"s")+" by tracing the failing path."):(w1h||"trace the failing path step by step."));
 }
 else if(["CExpert","JavaExpert","PythonExpert","CppExpert","JSExpert","SQLExpert","DSA"].indexOf(id)>=0){
  msg=head+(w1h||"snapshot the working state (variables / indexes / intermediate rows) before you commit.")+(tier>=4&&w2h?(" "+w2h):"");
 }
 else if(["Mathematician","Developer","Student"].indexOf(id)>=0){
  if(tier>=4)msg=head+(w1h||"work in stages.")+" "+firstSent(pb.w1?pb.w1[2]:"")+" "+firstSent(pb.w2?pb.w2[2]:"");
  else msg=head+(w1h||"work through the method in stages.");
 }
 else if(["Chemist","CybersecurityExpert","AerospaceRobotics","OSNetworkExpert","AIMLExpert"].indexOf(id)>=0){
  const n=elim(tier>=3?2:1);rerenderText=n>0;
  msg=head+(n?("eliminated "+n+" wrong option"+(n===1?"":"s")+" with disciplined evidence. "):"")+(w1h||"");
 }
 else if(id==="ChemicalEngineer"){
  msg=head+"Constraint Card: "+(w1h||"compare the two operating points against the binding constraint.")+(tier>=4&&pb.w2?(" "+pb.w2[2]):"");
 }
 else if(["ElectricalEngineer","CivilEngineer","CloudDevOps","Architect"].indexOf(id)>=0){
  const n=tier>=4?2:1;shieldUp(n);
  msg=head+((id==="Architect"||id==="CloudDevOps")?"Rollback Shield raised — ":"a protective field absorbs ")+n+" miss"+(n===1?"":"es")+" without cracking the seal.";
 }
 else if(id==="Biologist"||id==="MechanicalEngineer"){
  if(run.tries<3){run.tries++;msg=head+"restored one try. "+"●".repeat(run.tries)+(w1h?(" Note: "+w1h):"");}
  else{shieldUp(1);msg=head+"tries are full, so it raises a shield for the next miss. "+(w1h||"");}
 }
 else if(role.powerKind==="eliminate"){
  const n=elim(tier>=3?2:1);rerenderText=n>0;
  msg=head+(n?("eliminated "+n+" wrong option"+(n===1?"":"s")+"."):(w1h||"evidence eliminates a wrong path."));
 }
 else if(role.powerKind==="shield"){shieldUp(tier>=4?2:1);msg=head+"a protective field absorbs the next miss without cracking the seal.";}
 else if(role.powerKind==="restore"){
  if(run.tries<3){run.tries++;msg=head+"restored one try. "+"●".repeat(run.tries);}
  else{shieldUp(1);msg=head+"creates a shield for the next miss.";}
 }
 else{msg=head+(w1h||"the "+role.name+" method steadies your working (the free hint is never repeated).");}
 if(rerenderText)renderArenaStep(false);
 setPowerEffect(msg);renderResources();updateArenaHead();
}
function addConcept(cellId,roleId,level,stepIdx,concept){
 const key=roleId+":"+level+":"+stepIdx+":"+concept;state.vault[cellId]=state.vault[cellId]||[];
 if(!state.vault[cellId].some(v=>v.key===key))state.vault[cellId].push({key:key,roleId:roleId,level:level,concept:concept});
}
function answerOption(idx,btn){
 if(!run||run.finished||run.failed)return;const opt=run.options[idx];if(!opt||run.wrong[idx]||run.eliminated[idx])return;
 if(opt.correct){btn.classList.add("correct");btn.classList.add("pop");stepCleared();return;}
 run.wrong[idx]=true;btn.classList.remove("correct");btn.classList.add("wrong");btn.disabled=true;shakeArena();
 registerMiss("");
}
function registerMiss(prefix){
 if(!run||run.finished||run.failed)return;
 const t=currentTuple();run.missesTotal=(run.missesTotal||0)+1;
 if(run.timerPaused){run.timerPaused=false;const tw=$("timerText");if(tw&&run.timeLeft>0)tw.textContent=Math.ceil(run.timeLeft)+"s";}
 if((run.shields||0)>0){
  run.shields--;sound("power");save();
  setFeedback("🛡️ Your role shield absorbed that miss — no try was lost. Re-read the evidence and try again.","hint1");
  setRivalLine("miss");updateArenaHead();renderResources();return;
 }
 run.tries--;sound("wrong");
 if(run.tries===2)setFeedback(prefix+"Miss 1 used. Hint: "+t[6],"hint1");
 else if(run.tries===1)setFeedback(prefix+"Miss 2 used. Stronger clue: "+t[7],"hint2");
 setRivalLine("miss");
 updateArenaHead();
 if(run.tries<=0)failStep();
}
function stepCleared(){
 if(!run||run.finished||run.failed)return;
 if(run.timerPaused)run.timerPaused=false;
 const spec=specOf(currentTuple());
 if(spec.timed&&run.timeLeft>0)run.speedBonusTotal=(run.speedBonusTotal||0)+Math.min(8,Math.ceil(run.timeLeft*.4));
 stopTimer();
 state.stats.questionsCorrect++;save();sound("correct");
 if(run.stepIdx<run.steps.length-1){
  setFeedback("✓ Insight unlocked. That step is solved — the next chained step now uses what you discovered.","good");
  run.finished=true;updateArenaHead();
  arenaTimer=setTimeout(()=>{
   if(!run)return;
   run.stepIdx++;run.wrong={};run.eliminated={};run.wrongLines={};run.orderBuilt=[];run._orderPool=null;run._orderPoolKey=null;run.bugCandidates=null;run.finished=false;
   setFeedback("","");renderArenaStep(true);
  },780);
 }else{
  run.finished=true;updateArenaHead();arenaTimer=setTimeout(winChallenge,450);
 }
}
function failStep(){
 run.failed=true;stopTimer();const t=currentTuple();addConcept(run.cellId,run.roleId,run.target,run.stepIdx,t[5]);
 if(!state.streak)state.streak={count:0,best:0};
 state.streak.count=0;save();
 const cell=CELL_BY_ID[run.cellId];
 $("explainText").textContent=t[8]+" Key concept: "+t[5]+" "+rivalFor(cell).name+" says: “"+rivalLine(cell,"defeat",1)+"”";
 $("explainBox").classList.add("open");setFeedback("All 3 tries used (○ ○ ○). Study the full explanation, then restart this level — a fresh variant is waiting, no shame, only learning.","hint2");
 document.querySelectorAll(".option-btn,.code-line,#entryCheckBtn,#orderCheckBtn").forEach(b=>b.disabled=true);updateArenaHead();renderResources();
}
function restartLevel(){
 if(!run)return;stopTimer();
 run.stepVariants=run.stepVariants.map(v=>(v||0)+1);
 run.stepIdx=0;run.tries=3;run.shields=0;run.powerUsed=false;run.eliminated={};run.wrong={};run.wrongLines={};run.orderBuilt=[];run._orderPool=null;run._orderPoolKey=null;run.bugCandidates=null;run.finished=false;run.failed=false;run.conceptOpen=false;run.hadFail=true;run.missesTotal=0;run.speedBonusTotal=0;run.timerPaused=false;
 $("explainBox").classList.remove("open");setFeedback("","");setPowerEffect("");sound("click");renderArenaStep(true);
 const cell=CELL_BY_ID[run.cellId];$("rivalLine").textContent="“"+rivalLine(cell,"pre",run.stepVariants[0]||0)+"” — "+rivalFor(cell).name;
 toast("Fresh variant served — same concept, new numbers, code and angles. ● ● ● tries restored.");
}
function calculateReward(cell,target,roleId,opts){
 opts=opts||{};const st=cellState(cell.id);const syn=synergyInfo(cell);const matching=roleId===cell.nativeRole;
 const triesLeft=opts.tries!=null?opts.tries:(run?run.tries:3);
 const speedBonus=opts.speed!=null?opts.speed:(run?run.speedBonusTotal||0:0);
 const mult=opts.mult!=null?opts.mult:(run?run.streakMult:currentStreakMult());
 const base=4+target*2;
 const captureBonus=!st.owned?([0,6,12,18][cell.ring]||18):0;
 const synergyStars=Math.min(24,syn.points);
 const triesBonus=Math.max(0,triesLeft-1)*3;
 const crossoverBonus=matching?0:8;
 const tierBonus=(roleTier(roleId)-1)*3;
 const streakPool=triesBonus+speedBonus+crossoverBonus;
 const streakBonus=Math.round(streakPool*Math.max(0,mult-1));
 const borderBonus=state.borderCell===cell.id?15:0;
 const subtotal=base+captureBonus+synergyStars+triesBonus+speedBonus+crossoverBonus+tierBonus+streakBonus+borderBonus;
 const roleBonus=Math.round(subtotal*(matching?.15:.08));
 const total=subtotal+roleBonus;
 const focusReward=3+target+syn.golden;
 return {base:base,captureBonus:captureBonus,triesBonus:triesBonus,speedBonus:speedBonus,crossoverBonus:crossoverBonus,tierBonus:tierBonus,streakBonus:streakBonus,streakMult:mult,borderBonus:borderBonus,synergy:synergyStars,roleBonus:roleBonus,matching:matching,total:total,focusReward:focusReward};
}
function spawnBurst(golden){
 const box=$("burstBox");if(!box)return;box.innerHTML="";
 const n=golden?22:14;
 for(let i=0;i<n;i++){
  const p=document.createElement("span");p.className="particle";
  const ang=(Math.PI*2*i)/n+Math.random()*.4;const dist=70+Math.random()*115;
  p.style.setProperty("--dx",(Math.cos(ang)*dist).toFixed(0)+"px");
  p.style.setProperty("--dy",(Math.sin(ang)*dist-20).toFixed(0)+"px");
  if(golden)p.style.background="#ffe98a";
  box.appendChild(p);
 }
 if(golden){const w=document.createElement("span");w.className="gold-shockwave";box.appendChild(w);}
 setTimeout(()=>{box.innerHTML="";},1000);
}
function winChallenge(){
 const cell=CELL_BY_ID[run.cellId];const role=window.ROLE_BY_ID[run.roleId];const target=run.target;const wasOwned=cellState(cell.id).owned;const prevLevel=cellState(cell.id).level;
 const reward=calculateReward(cell,target,run.roleId);
 state.stars+=reward.total;state.focus=Math.min(100,state.focus+reward.focusReward);state.stats.wins++;state.stats.starsEarned+=reward.total;
 const cleanWin=(run.missesTotal||0)===0&&!run.hadFail;
 if(!state.streak)state.streak={count:0,best:0};
 if(cleanWin){state.streak.count=(state.streak.count||0)+1;state.streak.best=Math.max(state.streak.best||0,state.streak.count);}
 else{state.streak.count=0;}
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
 $("successText").textContent+=" "+rivalFor(cell).emblem+" "+rivalFor(cell).name+" concedes: “"+rivalLine(cell,"win",1)+"”"+(cleanWin?" 🔥 Clean-clear streak ×"+currentStreakMult()+" now boosts your bonus stars.":"");
 $("rewardLines").innerHTML="";
 const chipData=[["⭐","+"+reward.total+" Knowledge Stars"],["⚡","+"+reward.focusReward+" Focus"],["⬡","Lv."+st.level],["🎒","Concept saved to Vault"]];
 if(reward.streakBonus>0)chipData.push(["🔥","Streak bonus +"+reward.streakBonus+" ⭐ (×"+reward.streakMult+")"]);
 if(reward.speedBonus>0)chipData.push(["⏱","Speed bonus +"+reward.speedBonus+" ⭐"]);
 if(reward.borderBonus>0)chipData.push(["🚩","Border Defense +"+reward.borderBonus+" ⭐"]);
 if(reward.crossoverBonus>0)chipData.push(["🦊","Crossover +"+reward.crossoverBonus+" ⭐"]);
 chipData.forEach(x=>{const s=document.createElement("span");s.className="chip";s.textContent=x[0]+" "+x[1];$("rewardLines").appendChild(s);});
 const next=$("nextUpgradeBtn");
 if(st.level>=10){next.disabled=true;next.textContent="🏆 Golden Mastered";}else{next.disabled=false;next.textContent="Upgrade to Lv."+(st.level+1)+" →";}
 selectedCellId=cell.id;renderAll();checkAchievements();spawnBurst(becameGolden);
}
function exitArena(){clearTimeout(arenaTimer);if(run)stopTimer();run=null;closeModal("arenaModal");$("challengeArea").style.display="";$("successBox").classList.remove("open");renderAll();}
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
 $("entryCheckBtn").addEventListener("click",submitEntry);
 $("entryInput").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();submitEntry();}});
 $("orderCheckBtn").addEventListener("click",submitOrder);
 $("borderBtn").addEventListener("click",()=>{
  const cell=CELL_BY_ID[selectedCellId];if(!cell)return;const st=cellState(cell.id);
  if(!st.owned||cell.ring===0)return;
  state.borderCell=state.borderCell===cell.id?null:cell.id;save();sound("power");
  toast(state.borderCell?("🚩 "+cell.label+" flagged as Border Defense — its synergy is protected and boosted. Rival cells cannot dislodge it."):"Border Defense flag cleared. (No progress lost.)");
  renderAll();
 });
 $("roleModeSel").addEventListener("change",e=>{
  state.roleMode=e.target.value==="progressive"?"progressive":"open";save();sound("click");
  toast(state.roleMode==="progressive"?"Progressive Unlock: capture a cell native to a role to unlock that role for any cell. Student is always open.":"All Roles Open: every role can be used anywhere.");
 });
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
  const tag=(e.target&&e.target.tagName)||"";if(/INPUT|SELECT|TEXTAREA/.test(tag))return;
  if(arenaOpen&&run&&run.kindNow==="text"&&["1","2","3","4"].indexOf(e.key)>=0){const idx=Number(e.key)-1;const btn=document.querySelector("[data-idx='"+idx+"']");if(btn&&!btn.disabled)btn.click();}
 });
 document.querySelectorAll(".modal-overlay").forEach(ov=>{ov.addEventListener("click",e=>{if(e.target===ov){if(ov.id==="arenaModal")exitArena();else closeModal(ov.id);}});});
}
function init(){
 buildCells();loadState();applyPassive(true);
 mergePlaybooks();attachEvents();renderAll();positionToastBox();save();
 setInterval(()=>{state.focus=Math.min(100,state.focus+focusGainPerTick());state.lastSeen=Date.now();save();renderResources();if(run)updateArenaHead();},5000);
 if(freshHive)setTimeout(()=>toast("Welcome to MindIsles! Tap the glowing Core Cell, scout a neighbor, then prove a role."),350);
 checkAchievements();
}
document.addEventListener("DOMContentLoaded",init);
})();
