const $ = (id) => document.getElementById(id);
const STORE_BASE = "fileguard_web_baseline_v1";
const STORE_HISTORY = "fileguard_web_history_v1";
let selectedHandle = null, currentResults = [], currentRoot = "", activeFilter = "All";
let activityChart = null, statusChart = null;

const readStore = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const writeStore = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const baselineStore = () => readStore(STORE_BASE, {});
const historyStore = () => readStore(STORE_HISTORY, []);
function toast(message){ const el=$("toast"); el.textContent=message; el.classList.add("show"); setTimeout(()=>el.classList.remove("show"),2800); }
function setBusy(show, text="Calculating SHA-256 fingerprints…"){ $("busy").classList.toggle("show",show); $("busy-text").textContent=text; }
function formatSize(bytes){ if(bytes<1024)return `${bytes} B`; const units=["KB","MB","GB","TB"]; let n=bytes/1024,i=0; while(n>=1024&&i<units.length-1){n/=1024;i++} return `${n.toFixed(1)} ${units[i]}`; }
function shortHash(hash){return hash ? hash.slice(0,18)+"…" : "—";}
function setFolder(handle){selectedHandle=handle; currentRoot=handle.name; $("folder-name").textContent=handle.name; $("folder-path").textContent="Folder access is granted by your browser when you select it."; $("folder-status").textContent="Folder selected"; $("folder-status").style.color="#168c68";}
async function hashFile(file){const data=await file.arrayBuffer();const digest=await crypto.subtle.digest("SHA-256",data);return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,"0")).join("");}
async function walkDirectory(dir, prefix="", out=[]){for await(const [name,handle] of dir.entries()){const rel=prefix?`${prefix}/${name}`:name;if(handle.kind==="file"){const file=await handle.getFile();out.push({path:rel,name,size:file.size,hash:await hashFile(file)});}else if(handle.kind==="directory"){await walkDirectory(handle,rel,out);}}return out;}
async function chooseAndScan(){if(!window.showDirectoryPicker){toast("Folder scanning needs a Chromium-based browser such as Chrome or Edge.");return;}try{const handle=await window.showDirectoryPicker({mode:"read"});setFolder(handle);await runScan();}catch(e){if(e.name!=="AbortError")toast("Folder access was not available: "+e.message);}}
async function runScan(){if(!selectedHandle){toast("Please choose a folder first.");return;}try{setBusy(true);const files=await walkDirectory(selectedHandle);const oldAll=baselineStore();const old=oldAll[currentRoot]||{};const now={};const results=[];for(const f of files){now[f.path]=f;const prior=old[f.path];let status=!prior?"New":prior.hash===f.hash?"Unchanged":"Modified";results.push({...f,status});}
for(const [p,record] of Object.entries(old)){if(!now[p])results.push({...record,status:"Deleted"});}
currentResults=results;const counts=countStatuses(results);renderResults();renderStats(counts,files.length);$("last-scan").textContent="SCANNED "+new Date().toLocaleTimeString();$("export-csv").disabled=false;$("rescan-btn").disabled=false;for(const b of document.querySelectorAll("[data-approve]"))b.disabled=!counts[b.dataset.approve];const history=historyStore();history.unshift({date:new Date().toISOString(),root:currentRoot,total:files.length,...counts});writeStore(STORE_HISTORY,history.slice(0,30));renderHistory();updateCharts(historyStore(),counts);toast(`Scan complete — ${files.length} files checked.`);}catch(e){toast("Scan failed: "+e.message);}finally{setBusy(false);}}
function countStatuses(rows){return {New:rows.filter(x=>x.status==="New").length,Modified:rows.filter(x=>x.status==="Modified").length,Deleted:rows.filter(x=>x.status==="Deleted").length,Unchanged:rows.filter(x=>x.status==="Unchanged").length};}
function renderStats(c,total){$("stat-total").textContent=total;$("stat-new").textContent=c.New;$("stat-modified").textContent=c.Modified;$("stat-deleted").textContent=c.Deleted;$("stat-unchanged").textContent=c.Unchanged;$("donut-total").textContent=total;for(const k of ["All","New","Modified","Deleted","Unchanged"]){const id="filter-"+k.toLowerCase();$(id).textContent=k==="All"?currentResults.length:c[k];}}
function renderResults(){const rows=activeFilter==="All"?currentResults:currentResults.filter(r=>r.status===activeFilter);$("results-body").innerHTML=rows.length?rows.map(r=>`<tr><td>${escapeHtml(r.path)}</td><td><span class="status-badge status-${r.status}">${r.status}</span></td><td class="hash" title="${r.hash||""}">${shortHash(r.hash)}</td><td>${r.size==null?"—":formatSize(r.size)}</td></tr>`).join(""):`<tr><td colspan="4" class="table-empty">${currentResults.length?"No files in this category.":"Choose a folder and run your first scan. Results will appear here."}</td></tr>`;}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function approve(category){const all=baselineStore();all[currentRoot]=all[currentRoot]||{};const base=all[currentRoot];for(const row of currentResults){if(row.status===category){if(category==="Deleted")delete base[row.path];else base[row.path]={path:row.path,name:row.name,size:row.size,hash:row.hash};}}writeStore(STORE_BASE,all);toast(`${category} changes approved in this browser's baseline.`);runScan();}
function renderHistory(){const rows=historyStore();$("history-body").innerHTML=rows.length?rows.map(h=>`<tr><td>${new Date(h.date).toLocaleString()}</td><td>${escapeHtml(h.root)}</td><td>${h.total}</td><td>${h.New||0}</td><td>${h.Modified||0}</td><td>${h.Deleted||0}</td><td>${h.Unchanged||0}</td></tr>`).join(""):`<tr><td colspan="7" class="table-empty">No scan history yet.</td></tr>`;}
function updateCharts(history,counts){const emptyA=$("activity-empty"),emptyS=$("status-empty");emptyA.style.display=history.length?"none":"grid";emptyS.style.display=currentResults.length?"none":"grid";if(activityChart)activityChart.destroy();if(statusChart)statusChart.destroy();const recent=history.slice(0,8).reverse();activityChart=new Chart($("activity-chart"),{type:"line",data:{labels:recent.map(x=>new Date(x.date).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})),datasets:[{label:"New",data:recent.map(x=>x.New||0),borderColor:"#8566e8",backgroundColor:"#8566e81c",tension:.38,fill:true},{label:"Modified",data:recent.map(x=>x.Modified||0),borderColor:"#e6a02d",backgroundColor:"#e6a02d18",tension:.38,fill:true},{label:"Deleted",data:recent.map(x=>x.Deleted||0),borderColor:"#e36b82",backgroundColor:"#e36b8218",tension:.38,fill:true}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"bottom",labels:{usePointStyle:true,boxWidth:6,font:{size:10}}}},scales:{x:{grid:{display:false},ticks:{font:{size:9},color:"#9aa5b6"}},y:{beginAtZero:true,ticks:{precision:0,font:{size:9},color:"#9aa5b6"},grid:{color:"#f0f2f6"}}}}});
statusChart=new Chart($("status-chart"),{type:"doughnut",data:{labels:["New","Modified","Deleted","Unchanged"],datasets:[{data:[counts.New,counts.Modified,counts.Deleted,counts.Unchanged],backgroundColor:["#8b6de8","#e8a333","#e56a82","#21b487"],borderWidth:0,hoverOffset:5}]},options:{cutout:"76%",responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{enabled:currentResults.length>0}}}});}
function exportCSV(){const header=["File path","Status","SHA-256","Size (bytes)"];const lines=[header,...currentResults.map(r=>[r.path,r.status,r.hash||"",r.size??""])].map(row=>row.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(",")).join("\r\n");const blob=new Blob([lines],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="fileguard-scan-report.csv";a.click();URL.revokeObjectURL(url);}
function switchView(view){document.querySelectorAll(".view").forEach(v=>v.classList.remove("active-view"));$(view+"-view").classList.add("active-view");document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.view===view));$("page-title").textContent=view==="overview"?"Overview":"Scan history";}
$("choose-folder").addEventListener("click",chooseAndScan);$("rescan-btn").addEventListener("click",runScan);$("export-csv").addEventListener("click",exportCSV);document.querySelectorAll("[data-approve]").forEach(b=>b.addEventListener("click",()=>approve(b.dataset.approve)));document.querySelectorAll(".filter").forEach(b=>b.addEventListener("click",()=>{activeFilter=b.dataset.filter;document.querySelectorAll(".filter").forEach(x=>x.classList.toggle("active",x===b));renderResults();}));document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>switchView(b.dataset.view)));$("clear-history").addEventListener("click",()=>{if(confirm("Clear scan history stored in this browser?")){writeStore(STORE_HISTORY,[]);renderHistory();
const demoRows = [
  {path:"Documents/Project-Report.pdf",name:"Project-Report.pdf",size:248320,hash:"a81f4d9c7b2e6a10f3d5c8b1a9e7d4f6",status:"Unchanged"},
  {path:"Documents/Research-Notes.docx",name:"Research-Notes.docx",size:86400,hash:"c32a91e8f4b76d205a9c3e1f8b64d720",status:"Modified"},
  {path:"Images/Logo-Concept.png",name:"Logo-Concept.png",size:512000,hash:"f19b8d3e6a2c4701b5d9e8f3a6c2d410",status:"New"},
  {path:"Reports/Old-Summary.txt",name:"Old-Summary.txt",size:2048,hash:"—",status:"Deleted"},
  {path:"Data/Inventory.csv",name:"Inventory.csv",size:18320,hash:"d72e4a91c8f3056b2e7a9d1c4f8b6305",status:"Unchanged"},
  {path:"Scripts/backup_check.py",name:"backup_check.py",size:6420,hash:"9a4c1e7d3b8f2056c1d9a7e4f2b63085",status:"Modified"},
  {path:"Media/Presentation.jpg",name:"Presentation.jpg",size:734003,hash:"b6e2f8a1c9d43705e3b7a6f2c1d8904e",status:"Unchanged"}
];
currentResults = demoRows;
const demoCounts = countStatuses(demoRows);
renderResults();
renderStats(demoCounts, demoRows.length);
$("last-scan").textContent = "ILLUSTRATIVE PREVIEW";
for (const b of document.querySelectorAll("[data-approve]")) b.disabled = true;
$("export-csv").disabled = true;
$("rescan-btn").disabled = true;
const demoHistory = [
  {date:new Date(Date.now()-6*86400000).toISOString(),root:"Sample Project",total:18,New:4,Modified:2,Deleted:1,Unchanged:11},
  {date:new Date(Date.now()-5*86400000).toISOString(),root:"Sample Project",total:19,New:2,Modified:3,Deleted:0,Unchanged:14},
  {date:new Date(Date.now()-4*86400000).toISOString(),root:"Sample Project",total:20,New:1,Modified:4,Deleted:1,Unchanged:14},
  {date:new Date(Date.now()-3*86400000).toISOString(),root:"Sample Project",total:20,New:0,Modified:2,Deleted:0,Unchanged:18},
  {date:new Date(Date.now()-2*86400000).toISOString(),root:"Sample Project",total:21,New:3,Modified:1,Deleted:2,Unchanged:15},
  {date:new Date(Date.now()-86400000).toISOString(),root:"Sample Project",total:21,New:1,Modified:2,Deleted:1,Unchanged:17},
  {date:new Date().toISOString(),root:"Sample Project",total:demoRows.length,...demoCounts}
];
updateCharts(demoHistory,demoCounts);toast("Scan history cleared.");}});renderHistory();
const demoRows = [
  {path:"Documents/Project-Report.pdf",name:"Project-Report.pdf",size:248320,hash:"a81f4d9c7b2e6a10f3d5c8b1a9e7d4f6",status:"Unchanged"},
  {path:"Documents/Research-Notes.docx",name:"Research-Notes.docx",size:86400,hash:"c32a91e8f4b76d205a9c3e1f8b64d720",status:"Modified"},
  {path:"Images/Logo-Concept.png",name:"Logo-Concept.png",size:512000,hash:"f19b8d3e6a2c4701b5d9e8f3a6c2d410",status:"New"},
  {path:"Reports/Old-Summary.txt",name:"Old-Summary.txt",size:2048,hash:"—",status:"Deleted"},
  {path:"Data/Inventory.csv",name:"Inventory.csv",size:18320,hash:"d72e4a91c8f3056b2e7a9d1c4f8b6305",status:"Unchanged"},
  {path:"Scripts/backup_check.py",name:"backup_check.py",size:6420,hash:"9a4c1e7d3b8f2056c1d9a7e4f2b63085",status:"Modified"},
  {path:"Media/Presentation.jpg",name:"Presentation.jpg",size:734003,hash:"b6e2f8a1c9d43705e3b7a6f2c1d8904e",status:"Unchanged"}
];
currentResults = demoRows;
const demoCounts = countStatuses(demoRows);
renderResults();
renderStats(demoCounts, demoRows.length);
$("last-scan").textContent = "ILLUSTRATIVE PREVIEW";
for (const b of document.querySelectorAll("[data-approve]")) b.disabled = true;
$("export-csv").disabled = true;
$("rescan-btn").disabled = true;
const demoHistory = [
  {date:new Date(Date.now()-6*86400000).toISOString(),root:"Sample Project",total:18,New:4,Modified:2,Deleted:1,Unchanged:11},
  {date:new Date(Date.now()-5*86400000).toISOString(),root:"Sample Project",total:19,New:2,Modified:3,Deleted:0,Unchanged:14},
  {date:new Date(Date.now()-4*86400000).toISOString(),root:"Sample Project",total:20,New:1,Modified:4,Deleted:1,Unchanged:14},
  {date:new Date(Date.now()-3*86400000).toISOString(),root:"Sample Project",total:20,New:0,Modified:2,Deleted:0,Unchanged:18},
  {date:new Date(Date.now()-2*86400000).toISOString(),root:"Sample Project",total:21,New:3,Modified:1,Deleted:2,Unchanged:15},
  {date:new Date(Date.now()-86400000).toISOString(),root:"Sample Project",total:21,New:1,Modified:2,Deleted:1,Unchanged:17},
  {date:new Date().toISOString(),root:"Sample Project",total:demoRows.length,...demoCounts}
];
updateCharts(demoHistory,demoCounts);