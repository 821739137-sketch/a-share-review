"use strict";
const $ = (selector) => document.querySelector(selector);
const h = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const chinaDate = () => new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai"}).format(new Date());
const today = chinaDate();
const demoDay = "2026-11-27";
const key = "review-desk-v1";
const desktop = globalThis.reviewDeskDesktop;
const recordStore = desktop?.records || localStorage;
const blank = () => ({version:1,plans:[],trades:[],reviews:{},market:{},positions:[],reminders:[],notes:[],cases:[],training:"",weeklyTraining:{},templates:[],trends:[],demo:false});
const uid = () => globalThis.crypto?.randomUUID?.() ?? String(Date.now()) + Math.random().toString(36).slice(2);
const ruleText = [];
const pages = {
  today:["今日工作台","M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z"],
  trades:["计划与实盘","M7 3h10v3h3v15H4V6h3z M8 11h8 M8 15h8"],
  review:["我的市场复盘","M4 4h14a2 2 0 012 2v15H6a2 2 0 01-2-2z M8 9h8 M8 13h8 M8 17h5"],
  market:["每日行情简报","M3 3v18h18 M7 15l4-5 4 2 5-6"],
  news:["市场消息","M4 4h16v16H4z M8 8h8 M8 12h8 M8 16h5"],
  positions:["持仓快照","M3 8h18v12H3z M8 8V4h8v4 M3 12h18 M10 12v3h4v-3"],
  discipline:["纪律与心得","M12 2l8 4v6c0 5-4 8-8 10-4-2-8-5-8-10V6z M8 12l3 3 5-6"],
  calendar:["走势日历","M3 5h18v16H3z M7 3v4 M17 3v4 M3 10h18 M6 17l4-3 3 2 4-3"]
};
const trial = null;
if(trial){
  Object.assign(pages,trial.pages);
  delete pages.today;
}
const pageOrder=trial?["news","auction","market","capital","review","positions","trades","calendar","discipline"]:Object.keys(pages);
const plansStatus = ["待复核","完整完成","部分完成","已触发未执行","已触发但无法成交","未触发","情绪操作","未触发临时操作","证据待核"];
const validationStatus = ["待验证","成立","部分成立","失效","证据不足"];
const deviations = ["未归类","按计划执行","提前操作","延误操作","方向相反","数量偏差","合理调整","执行受限"];
const actions = ["买入","卖出","减仓","加仓","回补","继续持有","观察","不操作"];
const sourceHint = "在「录入行情」中填入核实过的行情或导入 JSON 快照。";
function sample() {
  const s=blank(); s.demo=true;
  s.plans.push({id:"p1",day:demoDay,symbol:"示例核心股",strategy:"趋势",price:"20",stop:"19.4",qty:"200",budget:"150",fee:"10",basis:"事前计划",created:"示例 · 盘前",clauses:[
    {condition:"回踩 5 日线失去支撑",action:"减仓",timing:"10:30 前，按 5 分钟收线确认",invalid:"重新收回 5 日线",mode:"必须执行",status:"完整完成",evidence:"示例 10:10，收线后减仓"},
    {condition:"回踩后收复关键价且板块扩散",action:"加仓",timing:"午前",invalid:"板块广度持续收缩",mode:"允许操作",status:"未触发",evidence:""}
  ],deviation:"提前操作",improve:"先核对 5 分钟收线，再决定是否减仓。"});
  s.trades.push({id:"t1",day:demoDay,plan:"p1",symbol:"示例核心股",time:"10:10",side:"卖出",qty:"100",price:"19.80",fee:"5",pnl:"",settlement:"待交割",reason:"示例 · 复核 5 日线",reflection:"记录下单时看到的证据。"});
  s.reviews[demoDay]={style:"科技权重和题材轮动",theme:"半导体、光通信",phase:"修复",sectorPhase:"局部分歧",age:"第 2 天",leaders:"观察龙头与中军能否同步",yesterday:"昨日强势方向分化",high:"高位换手增加",observation:"指数走强，题材内部强度有差别。",expect:"指数修复延续，题材扩散仍需验证。",signal:"10:30 记录上涨家数，以及领涨板块红盘成分占比。",invalid:"指数上行但上涨家数收缩，核心股同步转弱。",target:"2026-11-30",discovery:"比较指数修复与题材扩散出现的先后。"};
  s.market[demoDay]={source:"内置演示 · 非真实行情",updated:"示例收盘",up:3275,flat:95,down:1978,turnover:1.72,change:8.4,touched:71,indices:[["上证指数",0.84],["深证成指",1.16],["创业板指",1.85],["科创50",2.36]],sectors:[["半导体",3.42,19,0,180,"示例芯片股"],["光通信",2.76,12,0,68,"示例通信股"],["自动化设备",1.95,8,1,116,"示例设备股"],["食品加工",-1.82,0,2,94,"示例食品股"]],pool:[
    ["示例芯片股","半导体","涨停","09:42",3,"龙头"],["示例通信股","光通信","涨停","10:13",2,"中军"],["示例设备股","自动化设备","涨停","13:20",1,""],["示例食品股","食品加工","跌停","09:38",2,"中军"],["示例消费股","食品加工","跌停","10:21",1,""],["示例制造股","自动化设备","跌停","10:28",1,""],["示例零售股","零售","触及跌停后打开","13:07",0,"情绪高标"]
  ],marketUp:58,marketDown:6,ladder:[[1,42],[2,9],[3,5],[4,1],[5,1]]};
  s.reminders.push({id:"r1",text:"减仓前，先确认事前约定的失效条件。",scene:"回踩关键均线",action:"看收线和预先选定的确认信号",threshold:6,events:[],pinned:true});
  s.positions.push({id:"x1",day:demoDay,symbol:"示例核心股",qty:"100",weight:"18",note:"盘后示例快照"});
  s.trends=["2026-11-25","2026-11-26","2026-11-27"].flatMap((date,i)=>["09:30","09:45","10:00","10:30","11:30","13:00","13:30","14:00","14:30","15:00"].map((time,j)=>({day:date,time,symbol:"示例指数（非真实行情）",previous:100,price:100+Math.sin((j+i)*.93)+(i-1)*j/8,source:"内置演示"})));
  s.market[demoDay].pool=s.market[demoDay].pool.map((row,i)=>[...row.slice(0,6),i%3]);
  return s;
}
function read() {
  try { const raw=recordStore.getItem(key); return raw ? JSON.parse(raw) : desktop ? blank() : sample(); }
  catch { return sample(); }
}
function migrate(s) {
  Object.assign(s,{weeklyTraining:s.weeklyTraining||{},templates:s.templates||[],trends:s.trends||[]});
  if(!Array.isArray(s.rules)){
    s.rules=ruleText.map(text=>({text,note:""}));
    if(s.ruleNotes){
      const keep=[];
      for(const line of s.ruleNotes.split(/\r?\n/)){
        const x=line.match(/^\s*第\s*(?:十五|十六|十七|十八|十九|二十|1[5-9]|2\d)\s*条\s*[：:、.．\-]?\s*(.+)$/)||line.match(/^\s*(?:1[5-9]|2\d)\s*[：:、.．\-]\s*(.+)$/);
        if(x)s.rules.push({text:x[1],note:""});else keep.push(line);
      }
      s.ruleNotes=keep.join("\n").trim();
    }
  }
  return s;
}
let state=migrate(read());
const savedDates=(s)=>[...Object.keys(s.market),...Object.keys(s.publicMarket||{}),...Object.keys(s.reviews),...Object.keys(s.brokerSnapshots||{}),...s.trades.map(x=>x.day),...s.positions.map(x=>x.day)];
function latestWeekday(d){
  let date=d;
  while([0,6].includes(new Date(date+"T00:00:00Z").getUTCDay()))date=shiftDay(date,-1);
  return date;
}
let day=state.demo ? demoDay : latestWeekday(today);
let page="today", poolMode="up", poolSector="", poolQuery="", poolStreak=0, editing=null, timer;
let positionReturnDay="";
let positionLinkedPlan="";
const marketSortKey="review-desk-market-sort";
const marketSort=(()=>{
  try{return new Map(Object.entries(JSON.parse(recordStore.getItem(marketSortKey)||"{}")));}
  catch{return new Map();}
})();
let reviewView="day", chartMonth="", chartSymbol="", pendingImages=[], connectedFile=null, lastSync="", syncing=false;
const brokerAutoKey="review-desk-broker-sync";
const brokerModernAutoKey="review-desk-broker-modern-trades";
const brokerClientKey="review-desk-broker-client";
const brokerClients=desktop?.platform==="windows"?{generic:"选择交易窗口",copy:"粘贴交易表格"}:
  {classic:"东方财富经典版",modern:"东方财富新版",generic:"其他交易软件",copy:"粘贴交易表格"};
const savedBrokerClient=desktop?.records.getItem(brokerClientKey);
let brokerTarget="";
const verifiedBrokerNames=new Map();
const brokerNameRequests=new Map(), brokerNameRetryAt=new Map();
let checkingStoredBrokerNames=false;
let brokerClient=Object.hasOwn(brokerClients,savedBrokerClient)?savedBrokerClient:Object.keys(brokerClients)[0];
let brokerAuto=desktop?.records.getItem(brokerAutoKey)==="on", brokerSyncing=false, brokerSavePending=false, brokerStatus="";
let brokerModernAuto=desktop?.records.getItem(brokerModernAutoKey)==="on";
const brokerAutoEnabled=()=>brokerClient==="classic"&&brokerAuto||brokerClient==="modern"&&brokerModernAuto;
let brokerPreview=null, brokerStatusKind="notice";
let newsCategory="", newsQuery="", newsOnlySaved=false;
const newsLoading=new Set(), newsIssues=new Map();
const impactLoading=new Set(), impactIssues=new Map();
let newsDigestObserver;
const marketTasks=new Map(), marketIssues=new Map(), barTasks=new Map(), barCache=new Map(), barIssues=new Map();
const historicalPoolChecks=new Set();
let sectorCatalogTask=null;
const sectorSearchResults=new WeakMap(), sectorSearchTimers=new WeakMap();
const holdingsAdviceTasks=new Set(), holdingsAdviceIssues=new Map(), holdingsAdviceAttempts=new Map();
const holdingRankAttempts=new Map();
let marketStrengthPeriod=1;
const maxSelectedSectors=12;
const watchlist=()=>state.watchlist||[publicQuotes.baseWatch];
const marketFor=(d)=>state.publicMarket?.[d]||state.market[d];
function marketWatchDate(date){
  return Object.keys(state.marketWatchByDate||{}).filter(d=>d<=date).sort().at(-1);
}
const marketWatch=(date=day)=>state.marketWatchByDate?.[marketWatchDate(date)]??state.marketWatch??[];
const marketBoardSelection=(date=day)=>state.marketBoardsByDate?.[date]||[];
const percent = (n) => n === null || n === undefined || n === "" || !Number.isFinite(Number(n)) ? "—" : (Number(n)>0?"+":"")+Number(n).toFixed(2)+"%";
const val = (n) => n === undefined || n === null || n === "" ? "—" : h(n);
const pctClass = (n) => n>0?"up":n<0?"down":"";
const pill = (text, style="") => '<span class="pill '+style+'">'+h(text)+'</span>';
const meta = (text) => '<span class="meta">'+h(text)+'</span>';
const icon = (path) => '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
function button(label, act, id="", css="") {return '<button type="button" class="'+css+'" data-act="'+act+'" data-id="'+h(id)+'">'+h(label)+'</button>';}
function title(name, sub, side="") {return '<div class="page-title"><div><h1>'+name+'</h1><p>'+sub+'</p></div>'+side+'</div>';}
function card(name, body, side="", cls="") {return '<section class="card '+cls+'"><div class="head"><h2>'+name+'</h2>'+side+'</div>'+body+'</section>';}
function empty(message) {return '<div class="empty">'+h(message)+'</div>';}
function table(head, rows) {
  if(!rows.length) return empty("暂无记录");
  return '<div class="table-wrap"><table><thead><tr>'+head.map(x=>'<th scope="col">'+h(x)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join("")+'</tr>').join("")+'</tbody></table></div>';
}
const marketCollator=new Intl.Collator("zh-CN",{numeric:true});
const hasSortValue=(v)=>v!=null&&(typeof v==="number"?Number.isFinite(v):String(v).trim()!=="");
function activeMarketSort(group,columns,defaults) {
  const saved=marketSort.get(group);
  return saved&&columns.some(c=>c.id===saved.id)&&["asc","desc"].includes(saved.dir)?saved:defaults;
}
function sortMarketRows(rows,column,dir) {
  const values=rows.map(row=>{
    const raw=column.value(row);
    return {row,value:hasSortValue(raw)?(column.type==="number"?Number(raw):String(raw)):null};
  });
  return values.sort((a,b)=>{
    if(!hasSortValue(a.value)||!hasSortValue(b.value))return Number(!hasSortValue(a.value))-Number(!hasSortValue(b.value));
    const order=column.type==="number"?a.value-b.value:marketCollator.compare(a.value,b.value);
    return dir==="asc"?order:-order;
  }).map(x=>x.row);
}
function sortableMarketTable(group,columns,rows,defaults) {
  const sort=activeMarketSort(group,columns,defaults);
  const col=columns.find(c=>c.id===sort.id);
  const ordered=sortMarketRows(rows,col,sort.dir);
  const header=columns.map(c=>{
    const active=c.id===sort.id, id=group+":"+c.id;
    return '<th scope="col" class="sortable-th"'+(active?' aria-sort="'+(sort.dir==="asc"?"ascending":"descending")+'"':"")+'>'+
      button(c.label,"market-sort",id,"market-sort-button")+'<span class="market-sort-mark" aria-hidden="true"></span></th>';
  }).join("");
  const body=ordered.length?ordered.map(row=>'<tr>'+columns.map(c=>'<td>'+(c.display?c.display(row):val(c.value(row)))+'</td>').join("")+'</tr>').join(""):
    '<tr><td colspan="'+columns.length+'"><span class="meta">暂无符合条件的记录</span></td></tr>';
  return '<div class="table-wrap" data-sort-table="'+group+'"><table><thead><tr>'+header+'</tr></thead><tbody>'+body+'</tbody></table></div>';
}
const numericColumn=(id,label,value,display)=>({id,label,value,display,type:"number",dir:"desc"});
const textColumn=(id,label,value,display)=>({id,label,value,display,type:"text",dir:"asc"});
const oneHundredMillion=(n)=>hasSortValue(n)&&Number.isFinite(Number(n))?(Number(n)/1e8).toLocaleString("zh-CN",{minimumFractionDigits:2,maximumFractionDigits:2}):"—";
const marketPct=(n)=>'<span class="'+pctClass(n)+'">'+percent(n)+'</span>';
const sectorColumns=[
  textColumn("sector","板块",r=>r[0]),
  numericColumn("pct","涨跌幅",r=>r[1],r=>marketPct(r[1])),
  numericColumn("advancers","收盘涨跌",r=>[r[8],r[9]].every(hasSortValue)?Number(r[8])-Number(r[9]):null,
    r=>'<span class="up" title="上涨家数">'+val(r[8])+'</span> / <span class="down" title="下跌家数">'+val(r[9])+'</span>'),
  numericColumn("advancerRate","收盘上涨占比",r=>upShare(r),r=>marketPct(upShare(r)).replace("+","")),
  numericColumn("up","收盘涨停",r=>r[2]),
  numericColumn("down","收盘跌停",r=>r[3]),
  numericColumn("three","近三日涨幅",r=>r.three,r=>marketPct(r.three)),
  numericColumn("amount","成交额（亿）",r=>r[7],r=>oneHundredMillion(r[7])),
  textColumn("leader","领涨股",r=>r[5])
];
function upShare(row){
  if(![row[4],row[8]].every(hasSortValue)||Number(row[4])<=0||Number(row[8])>Number(row[4]))return null;
  return Number(row[8])/Number(row[4])*100;
}
const poolModes={up:"涨停",down:"跌停",opened:"触及跌停后打开",broken:"触及涨停后打开"};
const labelsForRole=["龙头","中军","第一梯队","跟随","情绪高标","杂毛"];
const roleKey=(row)=>String(row[7]||row[0]);
function poolRole(row){
  const tags=state.poolRoles?.[day];
  return tags&&Object.hasOwn(tags,roleKey(row))?tags[roleKey(row)]:row[5]||"";
}
const clockSeconds=(raw)=>{
  const m=String(raw??"").match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  return m?Number(m[1])*3600+Number(m[2])*60+Number(m[3]||0):null;
};
function poolColumns(mode) {
  const columns=[
    textColumn("stock","个股",r=>r[0],r=>h(r[0])+(r[7]?" <small>"+h(r[7])+"</small>":"")),
    textColumn("sector","板块",r=>r[1]),
    textColumn("status","状态",r=>r[2],r=>pill(r[2],r[2].includes("涨停")?"warn":"good")),
    numericColumn("pct","涨跌幅",r=>r[8],r=>marketPct(r[8])),
    numericColumn("close","收盘价",r=>r[9]),
    numericColumn("amount","成交额（亿）",r=>r[10],r=>oneHundredMillion(r[10])),
    {...numericColumn("first",mode==="up"||mode==="broken"?"首次涨停":mode==="down"||mode==="opened"?"首次跌停":"首次触板",r=>clockSeconds(r[3]),
      r=>val(r[3])+(r[11]?'<small title="按分钟最低价核实">（分钟）</small>':"")),dir:"asc"},
    numericColumn("opens","开板次数",r=>r[6]),
    numericColumn("streak",mode==="up"?"连续涨停":mode==="down"?"连续跌停":"连续天数",r=>r[4]),
    textColumn("role","自标角色",poolRole,r=>button(poolRole(r)||"标注","pool-role",roleKey(r),"link role-label"))
  ];
  return trial?trial.poolColumns(columns):columns;
}
const defaultSectorSort={id:"pct",dir:"desc"};
const defaultPoolSort=(mode)=>mode==="down"?{id:"streak",dir:"desc"}:{id:"first",dir:"asc"};
function marketPoolPart(m) {
  const raw=m?.pool||[];
  return poolMode==="all"?raw:raw.filter(x=>x[2]===poolModes[poolMode]);
}
function marketPoolTable(m) {
  const query=poolQuery.trim().toLowerCase();
  const rows=(trial?trial.poolRows(m):marketPoolPart(m)).filter(x=>(!trial||trial.filterTopic(x))&&(!poolSector||x[1]===poolSector)&&
    (!query||[x[0],x[7],x.groupName].some(v=>String(v||"").toLowerCase().includes(query)))&&
    (!poolStreak||Number(x[4])>=poolStreak));
  return sortableMarketTable("pool-"+poolMode,poolColumns(poolMode),rows,defaultPoolSort(poolMode));
}
function poolRoleForm(id){
  const row=marketPoolPart(marketFor(day)).find(x=>roleKey(x)===id);
  if(!row)return;
  const role=poolRole(row), known=labelsForRole.includes(role);
  const choices=[["","未标注"],...labelsForRole,["custom","自定义"]];
  openModal("标注角色 · "+row[0],"pool-role",'<p class="hint full">'+h(day)+' · 这条标签只用于你的复盘。</p>'+
    select("role","当日角色",known?role:role?"custom":"",choices,{full:true})+
    field("customRole","自定义角色",role&&!known?role:"",{full:true,attrs:'maxlength="24" placeholder="选自定义后填写"'}),id);
}
function changeMarketSort(id,trigger) {
  const [group,columnId]=id.split(":");
  const board=group==="sectors";
  if(!board&&group!=="pool-"+poolMode)return;
  const columns=board?sectorColumns:poolColumns(poolMode);
  const col=columns.find(c=>c.id===columnId);
  if(!col)return;
  const current=activeMarketSort(group,columns,board?defaultSectorSort:defaultPoolSort(poolMode));
  const dir=current.id===columnId?(current.dir==="asc"?"desc":"asc"):col.dir;
  marketSort.set(group,{id:columnId,dir});
  Promise.resolve().then(()=>recordStore.setItem(marketSortKey,JSON.stringify(Object.fromEntries(marketSort)))).catch(()=>toast("无法保存排序设置。"));
  const wasFocused=document.activeElement===trigger;
  const scroll=trigger.closest(".table-wrap")?.scrollLeft||0;
  render();
  const next=Array.from(document.querySelectorAll('[data-act="market-sort"]')).find(b=>b.dataset.id===id);
  if(next){
    next.closest(".table-wrap").scrollLeft=scroll;
    if(wasFocused)next.focus({preventScroll:true});
  }
}
function toast(message,kind="notice") {
  $("#toast").classList.remove("show");
  const inline=$("#dialog").open?$("#dialog-message"):null;
  const el=inline||$("#toast");
  el.textContent=message;
  el.dataset.kind=kind;
  el.classList.add("show");
  if(inline)inline.scrollIntoView({block:"nearest"});
  clearTimeout(timer);
  timer=setTimeout(()=>el.classList.remove("show"),kind==="error"?3000:2000);
}
const storeState = () => recordStore.setItem(key,JSON.stringify(state));
function save(message="已保存") {
  const failed=()=>toast("无法保存。请到备份与恢复导出当前记录。");
  try {const saved=storeState();if(saved)void saved.then(()=>toast(message),failed);else toast(message);}
  catch {failed();}
  render();
}
const onDay = (items) => items.filter(x=>x.day===day);
const activePlans=()=>state.plans.filter(p=>!p.archivedAt);
function positionsOn(date){
  const verified=state.brokerSnapshots?.[date];
  const byDay=state.positions.filter(p=>p.day===date);
  return verified?byDay.filter(p=>(verified.checkedIds??verified.ids).includes(p.id)):byDay;
}
function days() {
  if(page==="news")return [...new Set([...newsEditions(),currentNewsEdition(),marketNewsFeed.edition(chinaDate())])].sort();
  return [...new Set([...savedDates(state),...Object.values(state.reviews).map(x=>x.target).filter(Boolean),...state.plans.map(x=>x.day),...(trial?.dates()||[]),day])].sort();
}
function score(p) {
  if(p.basis==="计划缺失") return {text:"计划缺失",done:0,total:0,final:false};
  const list=p.clauses ?? [];
  if(!list.length) return {text:"计划缺失",done:0,total:0,final:false};
  if(list.some(c=>c.status==="待复核" || c.status==="证据待核")) return {text:"证据待核",done:0,total:0,final:false};
  const counts=list.filter(c=>c.mode!=="允许操作" && c.status!=="未触发");
  const done=counts.filter(c=>c.status==="完整完成").length;
  return {text:counts.length ? (100*done/counts.length).toLocaleString("zh-CN",{maximumFractionDigits:2})+"%" : list.some(c=>c.status!=="未触发")?"仅许可条款":"未触发",done,total:counts.length,final:counts.length>0};
}
function streak(r) {
  let count=0;
  for(const e of r.events) {if(e.result==="再犯") count=0; if(e.result==="正确处理") count++;}
  return count;
}
function reminderBanner() {
  const pinned=state.reminders.filter(r=>r.pinned);
  if(!pinned.length) return "";
  return card("反思",pinned.map(r=>'<div class="reminder-compact"><div><strong>'+h(r.text)+'</strong><div>'+meta([r.scene,r.action].filter(Boolean).join(" ★ "))+'</div></div><div class="reminder-controls">'+pill(streak(r)+" / "+r.threshold+" 次","warn")+button("记录一次复核","rem-event",r.id,"link")+'</div></div>').join(""),"","notice compact-notice");
}
const breadthLabels=["上涨","平盘","下跌"];
const breadthClasses=["up","flat","down"];
function breadthNumbers(m) {
  return [m.up,m.flat,m.down].map((n,i)=>'<span class="breadth-number '+breadthClasses[i]+'" title="'+breadthLabels[i]+'">'+val(n)+'</span>').join(" / ");
}
function summary(m,includeLadder=true) {
  if(!m) return "";
  return [["上涨 / 平盘 / 下跌",breadthNumbers(m),"市场广度",""],["涨停 / 跌停",val(m.marketUp)+" / "+val(m.marketDown),"收盘封板",""],["成交额",m.turnover===""||m.turnover==null?"—":val(m.turnover)+" 万亿","较上一交易日 "+percent(m.change),pctClass(m.change),m.turnoverPriorDay],["最高连板",(m.ladder||[]).length?Math.max(...m.ladder.map(x=>Number(x[0])))+" 板":m.highest?val(m.highest)+" 板":"—","连续收盘涨停",""]]
    .slice(0,includeLadder?4:3)
    .map(([label,value,desc,style,prior])=>'<div class="card metric"><span>'+label+'</span><strong>'+value+'</strong><span class="'+style+'"'+(prior?' title="'+h(prior)+'"':"")+'>'+desc+'</span></div>').join("");
}
function marketSource(m) {return meta((m?.source||"来源待补")+(m?.updated?" · "+m.updated:""));}
function breadth(m) {
  const nums=[m.up,m.flat,m.down].map(x=>x===""||x==null?NaN:Number(x)); const total=nums.reduce((a,b)=>a+b,0);
  if(!(total>0&&nums.every(x=>Number.isFinite(x)&&x>=0)))return "";
  const labels=nums.map((n,i)=>breadthLabels[i]+" "+n+" 家");
  return '<div class="chart" role="img" aria-label="'+h(labels.join("、"))+'">'+nums.map((n,i)=>'<span class="breadth-segment '+breadthClasses[i]+'" style="width:'+100*n/total+'%"></span>').join("")+'</div>'+
    '<div class="breadth-legend">'+labels.map((label,i)=>'<span class="'+breadthClasses[i]+'">'+h(label)+'</span>').join("")+'</div>';
}
function dashboard() {
  const m=marketFor(day), p=onDay(activePlans()), r=state.reviews[day];
  const waiting=Object.entries(state.reviews).filter(([,x])=>x.target===day&&x.expect&&(!x.result||x.result==="待验证")).length;
  const training=weekTraining();
  return title("今日工作台","交易计划、实盘复核与市场情绪",button("＋ 新建计划","plan","","primary"))+
    '<div class="stack">'+(state.demo?'<div class="actions">'+pill("演示数据","blue")+meta("当前记录为内置示例。开始使用可清空示例。")+button("开始正式记录","clear-demo","","link")+'</div>':'<div class="actions">'+button("备份与恢复","backup","","link")+'</div>')+reminderBanner()+
    '<section class="card hero"><div class="meta">本周训练 · '+h(weekLabel(day))+'</div><h2>'+h(training.title)+'</h2>'+
    (training.detail?'<div class="training-detail"><span>练习重点</span><p class="pre">'+h(training.detail)+'</p></div>':"")+
    '<div class="actions">'+button("编辑本周训练","training","","primary")+button(training.route==="review"?"进入市场复盘":"进入计划复核","goto",training.route)+'</div></section>'+
    '<div class="grid">'+card("计划与实盘",'<p>'+p.length+' 份计划 · '+onDay(state.trades).length+' 笔实盘</p><p>选一笔值得回看的操作，写下次只改的一件事。</p>',button("查看计划","goto","trades","link"))+
    card("我的市场复盘",'<p>'+(r?"已记录当日市场观察":"今天的市场观察待填写")+' · '+waiting+' 项昨日预期待验证</p><p>记录赚钱效应、板块扩散和次日改判条件。</p>',button("写市场复盘","goto","review","link"))+'</div>'+
    (m?'<div class="grid metrics">'+summary(m)+'</div><div class="grid wide-left">'+card("市场广度",breadth(m)+marketSource(m),button("打开行情简报","goto","market","link"))+
      card("涨跌停观察",'<div class="actions">'+button("涨停股池 · "+(m.marketUp??"—"),"open-pool","up")+button("跌停股池 · "+(m.marketDown??"—"),"open-pool","down")+'</div>')+'</div>':
      card("每日行情简报",empty("打开简报可直接读取所选交易日的公开行情。"),button("打开行情简报","goto","market","link")))+"</div>";
}
const recordedExecution={
  "已触发未执行":"记录触发时刻、盘口或截图，并区分没下单与下单后未成交。",
  "已触发但无法成交":"补充委托时间、价格和未成交原因，事前写清遇到这种情况的处理方式。",
  "部分完成":"补充实际执行的数量和剩余份额的处理条件。",
  "情绪操作":"记下当时促成下单的念头，下次按下单前核对触发信号的清单执行。",
  "未触发临时操作":"记录临时操作的盘面证据。下次若需要变更，先记下变更时间、依据和新的条件。",
  "证据待核":"补记触发时刻、当时的盘面信号和实际下单动作。"
};
function tradeExecutionReview(trade,plans){
  const stamp=trade.day+" "+String(trade.time||"").slice(0,5);
  const candidates=plans.filter(p=>planMatchesTrade(p,trade));
  const versions=candidates.flatMap(p=>[...(p.planHistory||[]),p].filter(v=>
    v.basis!=="计划缺失"&&v.day===trade.day&&planMatchesTrade(v,trade)&&v.created).map(version=>({
      plan:p,version,at:(version.editedAt||version.created).slice(0,16)
    })));
  if(!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(stamp)){
    return ["证据待核","缺少可比较的成交时间。先补齐成交时间，再核对事前版本。"];
  }
  const latest=new Map();
  for(const item of versions)if(item.at<stamp&&(!latest.has(item.plan.id)||latest.get(item.plan.id).at<=item.at))latest.set(item.plan.id,item);
  const selected=trade.plan?latest.get(trade.plan):latest.size===1?[...latest.values()][0]:null;
  if(versions.some(x=>x.at===stamp&&(!selected||x.plan.id===selected.plan.id))){
    return ["证据待核","有计划版本和成交发生在同一分钟，请核对当时先提交计划还是先成交。"];
  }
  if(!selected){
    if(latest.size)return ["待确认关联计划","发现成交前的计划，但这笔成交的对应计划版本待确认。请打开成交并选择当时执行的计划。"];
    return ["计划缺失",versions.length?"🔥A股复盘中的同标的事前计划晚于这笔成交。回看当时依据，下次在下单前写好触发条件。":
      "成交前没有查到同标的交易计划。补记当时的下单依据，并提前写清下次遇到同类情形的动作。"];
  }
  const {plan,version,at}=selected;
  const matching=(version.clauses||[]).filter(c=>
    (feeSides[c.action]==="buy"?"买入":feeSides[c.action]==="sell"?"卖出":"")===trade.side);
  const adjustment=(plan.revisions||[]).some(r=>r.recorded&&r.recorded.slice(0,16)<=stamp);
  const reference="对照 "+at+" 的计划。";
  if(!matching.length)return ["成交方向无对应条款",reference+"该版本没有「"+trade.side+"」条款。"+
    (adjustment?"有盘中调整记录，请核对调整内容和时间。":"补记当时的触发依据，确认是否为临时操作。")];
  if(matching.length!==1||adjustment)return ["条款待核",reference+(adjustment?"有盘中调整记录，请核对当时适用的条款。":"有多条同向条款，请补记这笔成交触发的是哪一条。")];
  const clause=matching[0], expectedPrice=Number(clause.orderPrice??(!version.perClausePrices?version.price:"")),
    expectedQty=Number(clause.orderQty??(!version.perClausePrices?version.qty:""));
  if(["未触发","已触发未执行","已触发但无法成交"].includes(clause.status)){
    return ["复核与成交待对照",reference+"同向条款标为「"+clause.status+"」，但有这笔成交。核对该成交是否对应别的条款或临时操作。"];
  }
  const values=[
    "触发条件「"+clause.condition+"」。",
    expectedPrice>0?"计划价 "+expectedPrice+" 元，成交价 "+trade.price+" 元。":"",
    expectedQty>0?"计划 "+expectedQty+" 股 / 份，本笔 "+trade.qty+" 股 / 份。":"",
    clause.timing?"确认方式「"+clause.timing+"」。":"",
    trade.reason?"用你记录的成交依据，核对下单前触发信号是否已确认。":"建议补记下单时的信号和确认时间。"
  ];
  const differs=expectedPrice>0&&Number(trade.price)>0&&expectedPrice!==Number(trade.price);
  const excess=expectedQty>0&&Number(trade.qty)>expectedQty;
  const verified=clause.status==="完整完成"&&Boolean(clause.evidence)&&!excess&&!differs;
  return [excess?"本笔超过计划数量":differs?"成交价与计划价不同":verified?"与已复核条款一致":"方向匹配 · 触发待核",reference+(verified?
    "方向和已填写的价格、数量上限相符。你的复核证据为「"+clause.evidence+"」。":values.join(""))+
    (excess?"核对是否有事前批准的数量调整。":differs?"核对价格差来自正常成交、执行偏差，还是临时调整。":"")];
}
function planQualityReview(plan){
  const clauses=plan.clauses||[];
  if(!clauses.length)return ["补齐触发条件、动作和下单前的确认方式。"];
  return planDraft(plan).flatMap((c,i)=>{
    const suggestions=[];
    if(!c.condition||/^(?:看盘|盘中再看|看情况|视情况(?:而定)?|择机|逢高|低吸|看强弱)[。！!\s]*$/.test(c.condition.trim()))suggestions.push("把触发条件写成能核对的价格、量能或板块信号");
    if(!c.timing)suggestions.push("写明何时观察、看到什么才算确认");
    if(feeSides[c.action]){
      if(!(Number(c.orderQty)>0))suggestions.push("写明计划数量或可执行的仓位上限");
      if(!(Number(c.orderPrice)>0))suggestions.push("写明可接受的执行价格或价格区间");
      if(feeSides[c.action]==="buy"&&!(Number(c.stopPrice)>0)&&!c.invalid)suggestions.push("补充入场后退出或触发前取消的条件");
    }
    return suggestions.length?["条款 "+(i+1)+"「"+c.action+"」"+suggestions.join("、")+"。"]:[];
  });
}
function executionReviewCard(plans,trades){
  const notes=plans.flatMap(p=>(p.clauses||[]).flatMap((c,i)=>{
    const suggestion=recordedExecution[c.status];
    if(!suggestion)return [];
    return [{p,title:"条款 "+(i+1)+" · "+c.status,content:[c.condition,c.evidence,suggestion].filter(Boolean).join(" · ")}];
  }));
  const gaps=plans.map(p=>({p,suggestions:planQualityReview(p)})).filter(x=>x.suggestions.length);
  const tradeRows=trades.slice().sort((a,b)=>a.time.localeCompare(b.time)).map(t=>{
    const [label,reason]=tradeExecutionReview(t,plans);
    return [h(t.time),h(t.symbol),h(t.side),pill(label,/缺失|无对应|超过|不同/.test(label)?"warn":""),h(reason),button("核对成交","trade-edit",t.id,"link")];
  });
  const deviations=notes.map(({p,title,content})=>'<div class="list-row"><strong>'+h(p.symbol+" · "+title)+'</strong><p class="pre">'+h(content)+'</p>'+
    button("查看逐条复核","plan-review",p.id,"link")+'</div>').join("");
  const improvements=gaps.map(({p,suggestions})=>'<div class="list-row"><strong>'+h(p.symbol)+'</strong><ul class="bullets">'+suggestions.map(x=>'<li>'+h(x)+'</li>').join("")+
    '</ul>'+button("查看计划","plan-view",p.id,"link")+'</div>').join("");
  const deviationsCount=tradeRows.filter(row=>row[3].includes('pill warn')).length;
  return card("盘后点评",'<p class="hint">按选定日期的本机记录核对。触发是否发生，以当时的盘面证据和你的逐条复核为准。</p>'+
    (trial?.execution(plans,trades)||"")+
    '<h3>执行偏差</h3>'+(deviations||empty("逐条复核里暂未记录执行偏差。"))+
    (tradeRows.length?'<details'+(tradeRows.length<=12?" open":"")+'><summary>逐笔对照（'+tradeRows.length+' 笔'+(deviationsCount?"，其中 "+deviationsCount+" 笔需优先复核":"")+'）</summary>'+
      '<div class="execution-comparison">'+table(["时间","标的","方向","复核提示","依据和改进",""],tradeRows)+'</div></details>':
      empty("当日暂无成交记录。读取实盘成交后会自动逐笔对照。"))+
    '<h3>计划改进</h3>'+(improvements||empty(plans.length?"已填写基本执行字段，仍可结合触发证据逐条复核。":"当日暂无计划可检查。")),"","execution-review");
}
function tradesPage() {
  const plans=onDay(activePlans()), archived=onDay(state.plans).filter(p=>p.archivedAt), trades=onDay(state.trades);
  const scored=plans.map(score).filter(x=>x.final);
  const total=scored.reduce((n,x)=>n+x.total,0), done=scored.reduce((n,x)=>n+x.done,0);
  const recentDates=days().filter(x=>x<=day).slice(-7);
  const reviewed=activePlans().filter(p=>recentDates.includes(p.day)&&p.deviation&&p.deviation!=="未归类");
  const mistakes=reviewed.filter(p=>["提前操作","延误操作","方向相反","数量偏差"].includes(p.deviation));
  const groups=new Map();
  for(const p of plans){
    const id=planSymbolCode(p.symbol,p.code)||planSymbolLabel(p.symbol);
    if(!groups.has(id))groups.set(id,[]);
    groups.get(id).push(p);
  }
  const rows=[...groups.values()].map(group=>card(h(group[0].symbol),group.slice().sort((a,b)=>String(a.created).localeCompare(String(b.created))).map(p=>{
    const s=score(p), riskLine=p.budget?"自定风险上限 ¥"+p.budget:"";
    return '<div class="list-row plan-submission"><div class="head"><strong>'+h([p.created,p.strategy].filter(Boolean).join(" · "))+'</strong>'+
      (p.editedAt?meta("修改于 "+p.editedAt):"")+meta(riskLine)+pill(s.text,s.final?"blue":"warn")+'</div>'+
      (p.clauses||[]).map(c=>'<div class="clause"><div class="head"><strong>'+h(c.condition)+'</strong>'+pill(c.status)+'</div><p>'+h([c.action,c.mode,c.timing,c.invalid&&"提前取消："+c.invalid].filter(Boolean).join(" · "))+'</p>'+planOrderSummary(c,p.budget)+(c.evidence?meta(c.evidence):"")+'</div>').join("")+
      (p.improve?'<p class="pre">'+h(p.improve)+'</p>':"")+(p.deviation&&p.deviation!=="未归类"?pill(p.deviation):"")+
    '<div class="actions">'+button("编辑计划","plan-edit",p.id)+button("逐条复核","plan-review",p.id)+button(p.planHistory?.length?"查看计划版本":"查看原计划","plan-view",p.id,"link")+button("追加盘中调整","plan-revision",p.id,"link")+button("记录成交","trade-new",p.id,"link")+button("删除计划","plan-archive",p.id,"link")+'</div>'+
    (p.revisions?.length?'<details><summary>盘中调整记录</summary>'+p.revisions.map(x=>'<div class="list-row"><strong>'+h(x.at)+'</strong><p class="pre">'+h(x.text)+'</p>'+meta(x.evidence)+'</div>').join("")+'</details>':"")+'</div>';
  }).join(""),group.length>1?meta(group.length+" 次提交"):""));
  return title("计划与实盘","新建计划可填写计划价、止损价、数量和预算",'<div class="actions">'+button("同步持仓","broker-open")+(desktop?button("读取实盘成交","broker-open","trade"):button("导入成交","import-trade"))+button("批量新建计划","plan-batch")+button("＋ 新建计划","plan","","primary")+'</div>')+
    '<div class="stack">'+reminderBanner()+card("执行训练",(trial?'<p><strong>'+h(weekTraining().title)+'</strong> '+h(weekTraining().detail||"")+'</p>':"")+"<p>当日计划完成 "+(total?done+" / "+total+" 条":"—")+"。最近 7 个有记录的日期内，已归类 "+reviewed.length+" 份计划，操作偏差 "+mistakes.length+" 次。</p>"+meta("只统计已完成核对的计划；每份计划可选一项主要偏差。"),trial?button("编辑本周训练","training","","link"):"")+
    executionReviewCard(plans,trades)+reviewStats.panel(day)+(rows.length?rows.join(""):card("事前计划",empty("这一天还没有计划。")))+
    (archived.length?'<details class="card"><summary>已删除计划（'+archived.length+'）</summary>'+archived.map(p=>'<div class="list-row head"><span>'+h(p.symbol+" · "+p.created)+'</span><div class="actions">'+button("查看原计划","plan-view",p.id,"link")+button("恢复计划","plan-restore",p.id,"link")+'</div></div>').join("")+'</details>':'')+
    card("成交记录",table(["时间","标的","动作","数量 / 成交价","费用 / 净盈亏","计划","交割",""],trades.slice().sort((a,b)=>a.time.localeCompare(b.time)).map(t=>{
      const plan=state.plans.find(p=>p.id===t.plan&&p.basis!=="计划缺失");
      return [h(t.time),h(t.symbol),h(t.side),val(t.qty)+" / "+val(t.price),val(t.fee)+" / "+val(t.pnl),plan?.archivedAt?pill("原计划已删除","warn"):plan?pill("已关联","blue"):pill("计划缺失","warn"),h(t.settlement),button(t.imported?"填写依据与反思":"查看 / 编辑","trade-edit",t.id,"link")];
    })),'<div class="actions">'+(desktop?button("从交易软件导入","broker-open","trade","link"):"")+button("手动记录成交","trade-new","","link")+'</div>')+"</div>";
}
function reviewPage() {
  const r=state.reviews[day];
  const queued=Object.entries(state.reviews).filter(([,x])=>x.target===day&&x.expect);
  const observations=r?[
    ["赚钱效应",r.style],["题材",r.theme],["市场情绪",r.phase],["板块情绪",r.sectorPhase],["持续阶段",r.age],["龙头 / 中军",r.leaders],["昨日题材",r.yesterday],["高标与连板",r.high],["我的观察",r.observation],["新发现",r.discovery]
  ].filter(x=>x[1]):[];
  const entries=(list)=>list.map(([label,value])=>'<div class="list-row"><strong>'+h(label)+'</strong><p class="pre">'+h(value)+'</p></div>').join("");
  const toolbar='<div class="segments"><button data-act="review-view" data-id="day" aria-pressed="'+(reviewView==="day")+'">单日</button><button data-act="review-view" data-id="week" aria-pressed="'+(reviewView==="week")+'">本周对照</button></div>';
  const styleReminder='<aside class="review-style-reminder"><strong>赚钱效应 / 风格</strong>'+
    (r?.stockFocus?'<span class="pre">'+h(r.stockFocus)+'</span>':'<span class="hint">记下你发现的选股方向</span>')+
    button(r?.stockFocus?"编辑提醒":"填写提醒","review-style","","link")+'</aside>';
  return title("我的市场复盘","记录判断的依据，在下一交易日验证",'<div class="actions">'+button("导入旧复盘","review-import")+button("同步持仓","broker-open")+button(r?"编辑当日观察":"＋ 写市场复盘","review-edit","","primary")+'</div>')+
    '<div class="stack"><div class="review-toolbar">'+toolbar+styleReminder+'</div>'+(reviewView==="week"?weeklyReview(): card("今日观察",(observations.length?observations.map(([label,value])=>'<div class="review-inline"><strong>'+h(label)+'</strong><span>'+h(value)+'</span></div>').join(""):empty("先记下赚钱效应、市场阶段和板块结构。"))+
    (r?.expect?'<details><summary>对照当日行情摘要</summary><p class="pre">'+h(snapshotText(marketFor(day))||"暂无行情快照")+'</p></details>':""))+
    '<div class="grid wide-left">'+card("下一交易日预期",(r?.expect?entries([["验证日期",r.target],["当前判断",r.expect],["确认信号",r.signal],["失效条件",r.invalid]])+(r.sealed?meta("已锁定 · "+r.sealed):button("锁定事前版本","review-seal")):empty("记录一个可以被证据推翻的判断。"))+reviewHistory(r),button(r?.expect?"编辑预期":"填写预期","review-expect","","link"))+
    card("今天待验证",queued.length?queued.map(([date,x])=>'<div class="list-row"><div class="head"><strong>'+h(date)+'</strong>'+pill(x.result||"待验证")+'</div><p class="pre">'+h(x.expect)+'</p>'+meta(x.signal)+(x.evidence?'<p class="pre">'+h(x.evidence)+'</p>':"")+button("记录验证","validate",date,"link")+'</div>').join(""):empty("没有关联到本日的市场预期。"))+'</div>')+
    (reviewView==="day"&&trial?trial.verification(day):"")+reviewStats.rotation(day)+
    (reviewView==="day"&&state.newsLinks?.[day]?.length?card("已纳入复盘的消息",state.newsLinks[day].map(x=>'<div class="list-row"><strong>'+h(x.title)+'</strong> '+newsSourceLink(x.url)+
      '<div>'+meta([x.day,x.time,x.source].filter(Boolean).join(" · "))+'</div>'+(x.note?'<p class="pre">'+h(x.note)+'</p>':"")+
      button("从复盘移除","news-unlink",x.id,"link")+'</div>').join(""),button("查看市场消息","goto","news","link")):"")+
    card("案例与待验证规律",state.cases.length?state.cases.map(c=>'<div class="list-row"><div class="head"><strong>'+h(c.title)+'</strong>'+pill(c.kind)+'</div><p class="pre">'+h(c.body)+'</p>'+meta("支持 "+(c.support||0)+" · 反例 "+(c.counter||0)+" · "+c.day)+' <span class="actions">'+button("编辑案例","case-edit",c.id,"link")+'</span></div>').join(""):empty("保存一个典型案例、一个反例，或一个值得继续验证的假设。"),button("＋ 保存案例","case-edit"))+"</div>";
}
function newsSourceLink(url,label="查看原文"){
  const path=marketNewsFeed.url(url);
  return path?'<a class="news-source" href="'+h(path)+'" target="_blank" rel="noopener noreferrer">'+h(label)+'</a>':"";
}
function allNews(){
  const unique=new Map();
  for(const row of [...(state.newsFeed||[]),...(state.newsNotes||[])]){
    const key=row.day+"|"+row.title;
    if(!unique.has(key)||row.manual)unique.set(key,row);
  }
  return [...unique.values()].sort((a,b)=>(b.at||0)-(a.at||0));
}
function newsList(){
  const date=currentNewsEdition(), covered=new Set(marketNewsFeed.editionDays(date)), key=newsQuery.trim().toLowerCase();
  const links=new Set(Object.values(state.newsLinks||{}).flat().map(x=>x.id));
  const rows=allNews().filter(x=>covered.has(x.day)&&(!newsOnlySaved||links.has(x.id)||x.manual)&&
    (!newsCategory||x.category===newsCategory)&&(!key||[x.title,x.note,x.source,x.category].some(v=>String(v||"").toLowerCase().includes(key))));
  if(!rows.length)return empty(newsOnlySaved?"还没有已记录或已纳入复盘的消息。":"这个日期或筛选条件下暂无消息。");
  return '<div class="grid news-groups">'+marketNewsFeed.labels.flatMap(label=>{
    const list=rows.filter(x=>x.category===label);
    return list.length?[card(h(label),list.map(x=>'<article class="list-row news-entry">'+meta([x.day,x.time,x.source].filter(Boolean).join(" · "))+ (x.needsCheck?" "+pill("待核实","warn"):"")+
      '<h3>'+h(x.title)+'</h3>'+(x.note?'<p class="pre">'+h(x.note)+'</p>':"")+
      '<div class="actions">'+newsSourceLink(x.url)+button(links.has(x.id)?"已纳入 · 再引用":"纳入复盘","news-link",x.id,"link")+
      (x.manual?button("编辑","news-edit",x.id,"link"):"")+'</div></article>').join(""),meta(list.length+" 条"))]:[];
  }).join("")+'</div>';
}
const currentNewsEdition=()=>marketNewsFeed.edition(day);
const newsEditions=()=>[...new Set([
  ...(state.newsFeed||[]).map(x=>x.day),...(state.newsNotes||[]).map(x=>x.day),
  ...Object.keys(state.newsImpacts||{}),...marketNewsFeed.reportDates,...marketNewsFeed.verifiedAlerts.map(x=>x.day)
].filter(d=>localData.dateKey(d)===d).map(marketNewsFeed.edition))].sort().reverse();
function newsAnnouncements(edition){
  const covered=new Set(marketNewsFeed.editionDays(edition)), result=new Map();
  for(const group of Object.values(state.newsImpacts||{})){
    for(const item of group.items||[])if(covered.has(item.day))result.set(item.id,item);
  }
  return [...result.values()].sort((a,b)=>b.day.localeCompare(a.day)||b.priority-a.priority);
}
function newsDigestEntry(x,held=false){
  return '<article class="list-row news-entry">'+meta([x.day,x.time,x.source].filter(Boolean).join(" · "))+
    (x.alert?" "+pill(x.alert,/^(停牌核查|监管|立案|处罚|实施风险)/.test(x.alert)?"warn":"blue"):"")+
    (held?" "+pill("持仓相关","blue"):"")+(x.stocks?.length?'<p class="impact-stocks">'+x.stocks.map(s=>pill(s.name+" "+s.code)).join(" ")+'</p>':"")+
    '<h3>'+h(x.title)+'</h3><p>'+h(x.reason)+'</p><div class="actions">'+newsSourceLink(x.url)+
    button("纳入复盘","news-link",x.id,"link")+'</div></article>';
}
function newsDigestCards(items,held){
  const section=(kind,label,color)=>{
    const entries=items.filter(x=>x.kind===kind);
    return entries.length?'<section class="impact-card" data-digest-kind="'+kind+'"><h3 class="'+color+'">'+label+'</h3>'+
      entries.map(x=>newsDigestEntry(x,x.stocks?.some(s=>held.has(s.code)))).join("")+'</section>':"";
  };
  return '<div id="news-digest" class="grid news-groups"><div class="stack" data-digest-column>'+section("positive","利好线索","up")+
    section("watch","待验证","")+'</div><div class="stack" data-digest-column>'+section("negative","利空与风险","down")+'</div></div>';
}
function arrangeNewsDigest(){
  const digest=$("#news-digest"), watch=digest?.querySelector('[data-digest-kind="watch"]');
  if(!watch)return;
  const columns=Array.from(digest.querySelectorAll("[data-digest-column]"));
  const bases=["positive","negative"].map(kind=>digest.querySelector('[data-digest-kind="'+kind+'"]'));
  const place=()=>{
    const [left,right]=bases.map(x=>x?.getBoundingClientRect().height??0);
    const shorter=columns[left<=right?0:1];
    if(watch.parentElement!==shorter)shorter.append(watch);
  };
  place();
  newsDigestObserver=new ResizeObserver(place);
  for(const base of bases)if(base)newsDigestObserver.observe(base);
}
function newsImpactCards(date){
  const group=state.newsImpacts?.[date];
  const verified=marketNewsFeed.verifiedReport(date);
  const dates=marketNewsFeed.editionDays(date), weekend=!marketNewsFeed.tradingDay(date);
  const held=new Set(planHoldings(date).map(p=>planSymbolCode(p.symbol,p.code)).filter(Boolean));
  const covered=new Set(dates);
  const broad=((verified?.items||[]).filter(x=>!x.stocks.length)).concat(
    allNews().filter(x=>covered.has(x.day)&&!x.manual).flatMap(x=>{const line=marketNewsFeed.marketImpact(x);return line?[line]:[];}).slice(0,5));
  const picked=(verified?.items||[]).filter(x=>x.stocks.length);
  const pickedKey=new Set(picked.flatMap(x=>x.stocks.map(s=>[x.day,x.kind,s.code].join("|"))));
  const verifiedAlerts=marketNewsFeed.verifiedAlerts.filter(x=>covered.has(x.day));
  const seeded=new Set(verifiedAlerts.map(x=>[x.day,x.alert,x.stocks[0].code].join("|")));
  const individual=[...verifiedAlerts,...picked,...newsAnnouncements(date).filter(x=>x.alert||!x.stocks.some(s=>pickedKey.has([x.day,x.kind,s.code].join("|"))))]
    .flatMap(x=>{
      const alert=x.alert||marketNewsFeed.securityAlert(x.title)?.alert;
      if(!alert)return [x];
      if(!verifiedAlerts.includes(x)&&x.stocks.every(s=>seeded.has([x.day,alert,s.code].join("|"))))return [];
      return [{...x,alert,kind:"negative"}];
    });
  individual.sort((a,b)=>Number(b.stocks.some(s=>held.has(s.code)))-Number(a.stocks.some(s=>held.has(s.code)))||
    Number(Boolean(b.alert&&b.alert!=="异常波动"))-Number(Boolean(a.alert&&a.alert!=="异常波动")));
  const status=impactLoading.has(date)?"正在核对公司公告…":impactIssues.get(date)||(group?.partial?"部分公告暂未取得。":"按公开公告筛选，点击原文可核对。");
  const coverage=weekend?dates[0]+" 至 "+date+" · "+marketNewsFeed.nextTradingDay(date)+" 开盘前参考":"发布日期 "+date;
  return card(weekend?"休市消息汇总":"市场影响与个股公告",meta(coverage)+
    (verified?'<p>'+h(verified.summary)+'</p>'+meta("重点消息核对于 "+verified.checked):"")+
    '<p class="hint" role="status">'+h(status)+'</p>'+
    (broad.length||individual.length?newsDigestCards([...broad,...individual],held):empty("本期暂无可归纳的线索。")));
}
function newsPage(){
  const date=currentNewsEdition();
  const dates=newsEditions(), lastBreak=dates.find(d=>d<date&&!marketNewsFeed.tradingDay(d));
  const fetched=state.newsFeedUpdates?.[date];
  const status=newsLoading.has(date)?"正在读取公开快讯…":newsIssues.get(date)||(fetched?"上次更新 "+new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai",dateStyle:"short",timeStyle:"short"}).format(fetched.at)+(fetched.partial?" · 快讯部分取得":""):"打开页面时自动读取公开快讯");
  return title("市场消息收集归纳","按主题整理盘前、盘中和盘后的消息",'<div class="actions">'+button("＋ 记录消息","news-edit")+button("刷新消息","news-refresh","","primary")+'</div>')+
    '<div class="stack">'+newsImpactCards(date)+card("消息筛选",'<div class="form-grid">'+field("news-day","汇总日期",date,{type:"date"})+
      select("news-category","消息类别",newsCategory,[["","全部类别"],...marketNewsFeed.labels])+field("news-query","搜索关键词",newsQuery,{attrs:'placeholder="例如：半导体、证监会"'})+
      '<div class="actions">'+button(newsOnlySaved?"看当日消息":"看已收藏与引用","news-saved")+
      (lastBreak?button("上次休市汇总","news-date",lastBreak,"link"):"")+
      (dates[0]>date?button("看最新一期","news-date",dates[0],"link"):"")+'</div></div>'+
      '<p class="hint">'+h(status)+' · '+newsSourceLink(marketNewsFeed.liveUrl,marketNewsFeed.source)+'。快讯按标题关键词归类，历史范围以已取得的记录为准。</p>')+
    '<div id="news-list">'+newsList()+'</div></div>';
}
async function refreshImpacts(force=false){
  const date=currentNewsEdition(), old=state.newsImpacts?.[date];
  const dates=marketNewsFeed.editionDays(date).filter(x=>x<=chinaDate());
  const watched=[...new Set(planHoldings(date).map(p=>planSymbolCode(p.symbol,p.code)).filter(Boolean))].sort();
  const key="alerts-v1|"+dates.join(",")+"|"+watched.join(",");
  if(!dates.length||impactLoading.has(date)||!force&&(impactIssues.has(date)||old?.key===key&&Date.now()-old.fetchedAt<12*60000))return;
  const original=state;
  impactLoading.add(date);impactIssues.delete(date);
  if(page==="news")render();
  try{
    const results=await Promise.allSettled(dates.map(d=>marketNewsFeed.loadImpacts(d,3,watched)));
    if(results.every(x=>x.status==="rejected"))throw results[0].reason;
    const partial=results.some(x=>x.status==="rejected"||x.value.partial);
    if(state!==original)return;
    const items=new Map(newsAnnouncements(date).map(x=>[x.id,x]));
    for(const result of results)if(result.status==="fulfilled")for(const item of result.value.items)items.set(item.id,item);
    const group={day:date,key,items:[...items.values()].sort((a,b)=>b.day.localeCompare(a.day)||b.priority-a.priority),partial};
    state.newsImpacts={...state.newsImpacts,[date]:{...group,fetchedAt:Date.now()}};
    try{await storeState();}catch{toast("公告已读取，但无法保存缓存。");}
  }catch(error){impactIssues.set(date,error.message||"暂时无法核对公司公告。");}
  finally{impactLoading.delete(date);if(page==="news"&&currentNewsEdition()===date)render();}
}
async function refreshNews(force=false){
  const date=currentNewsEdition(), covered=marketNewsFeed.editionDays(date).filter(x=>x<=chinaDate());
  const old=state.newsFeedUpdates?.[date], latest=covered.at(-1);
  if(!latest||newsLoading.has(date)||!force&&(newsIssues.has(date)||old?.through===latest&&Date.now()-old.at<5*60000))return;
  const original=state;
  newsLoading.add(date);newsIssues.delete(date);
  if(page==="news")render();
  try{
    const {items,partial}=await marketNewsFeed.load(covered[0],latest);
    if(state!==original)return;
    const merged=new Map((state.newsFeed||[]).map(x=>[x.day+"|"+x.id,x]));
    items.filter(x=>covered.includes(x.day)).forEach(x=>merged.set(x.day+"|"+x.id,x));
    state.newsFeed=[...merged.values()].sort((a,b)=>b.at-a.at);
    state.newsFeedUpdates={...state.newsFeedUpdates,[date]:{at:Date.now(),through:latest,partial}};
    try{await storeState();}catch{toast("消息已读取，但无法保存缓存。");}
    if(force)toast("市场消息已更新");
  }catch(error){newsIssues.set(date,error.message||"快讯暂不可用，历史记录仍可查看。");}
  finally{newsLoading.delete(date);if(page==="news"&&currentNewsEdition()===date)render();}
}
function editNews(id){
  const x=(state.newsNotes||[]).find(n=>n.id===id)||{};
  openModal(id?"编辑市场消息":"记录市场消息","news-edit",field("headline","消息标题",x.title,{required:true,full:true,attrs:'maxlength="170"'})+
    field("day","发布日期",x.day||currentNewsEdition(),{type:"date",required:true})+field("time","发布时间（选填）",x.time,{type:"time"})+
    select("category","主题",x.category||"",[["","自动归类"],...marketNewsFeed.labels])+field("source","来源",x.source,{attrs:'placeholder="例如：交易所公告"'})+
    field("url","原文链接（选填）",x.url,{type:"url",full:true})+area("note","我的归纳或需要核实的点",x.note),id);
}
function linkNews(id){
  const x=lookupNews(id);
  if(!x)return;
  openModal("纳入市场复盘","news-link",'<div class="full"><strong>'+h(x.title)+'</strong></div>'+
    field("target","复盘日期",day<x.day?x.day:day,{type:"date",required:true,full:true,attrs:'min="'+h(x.day)+'"'})+area("note","为什么值得跟踪 / 下次怎么验证",x.note),id,"纳入复盘");
}
function lookupNews(id){
  return marketNewsFeed.verifiedAlerts.find(n=>n.id===id)||marketNewsFeed.verifiedItems.find(n=>n.id===id)||allNews().find(n=>n.id===id)||
    Object.values(state.newsImpacts||{}).flatMap(group=>group.items).find(n=>n.id===id);
}
function ladderTable(m){
  const groups=new Map(), ladder=new Map((m.ladder||[]).map(([height,count])=>[Number(height),count]));
  for(const row of m.pool||[]){
    const height=Number(row[4]);
    if(row[2]!=="涨停"||!Number.isInteger(height)||height<1)continue;
    if(!groups.has(height))groups.set(height,new Map());
    groups.get(height).set(roleKey(row),row);
  }
  for(const [height,shares] of groups)if(!ladder.has(height))ladder.set(height,shares.size);
  return table(["连续板数","收盘封板家数","三板及以上个股"],[...ladder].sort((a,b)=>b[0]-a[0]).map(([height,count])=>{
    const names=[...(groups.get(height)?.values()||[])].sort((a,b)=>marketCollator.compare(a[0],b[0]));
    const detail=height<3?"—":names.length?'<div class="ladder-stocks">'+names.map(r=>button(r[0]+(r[7]?" "+r[7]:"")+(r[1]?" · "+r[1]:""),"ladder-stock",roleKey(r),"link")).join("")+'</div>'+
      (names.length<Number(count)?'<div class="meta">已取得 '+names.length+' / '+h(count)+' 只明细</div>':""):meta("暂无个股明细");
    return [h(height)+" 板",val(count),detail];
  }));
}
function marketPage() {
  if(trial)return trial.market(day);
  const m=marketFor(day), prevDate=[...Object.keys(state.market),...Object.keys(state.publicMarket||{})].filter(x=>x<day).sort().at(-1);
  const prev=marketFor(prevDate), raw=m?.pool||[], part=marketPoolPart(m);
  const sectors=[...new Set(part.map(x=>x[1]))].filter(Boolean).sort();
  const totalDown=raw.filter(x=>x[2]==="跌停"), consecutive=totalDown.filter(x=>x[4]>=2).length;
  const coverage=new Set(totalDown.map(x=>x[1]).filter(Boolean)).size;
  const modeLabels={up:"涨停股池",down:"跌停股池",broken:"涨停后打开",opened:"跌停后打开",all:"全部状态"};
  const seal=m?.touched>0&&m.marketUp!==""&&m.marketUp!=null&&Number(m.marketUp)<=Number(m.touched)?(100*Number(m.marketUp)/Number(m.touched)).toFixed(1)+"%":"—";
  const poolControl='<div class="segments">'+Object.entries(modeLabels).map(([id,label])=>'<button type="button" data-act="pool" data-id="'+id+'" aria-pressed="'+(id===poolMode)+'">'+label+'</button>').join("")+'</div>';
  const poolDates=[...new Set([day,...Object.keys(state.market),...Object.keys(state.publicMarket||{})])].filter(d=>d===day||marketFor(d)?.pool?.length).sort().reverse();
  const poolDatePicker='<select id="pool-date" aria-label="股池日期">'+poolDates.map(d=>'<option '+(d===day?"selected":"")+'>'+h(d)+'</option>').join("")+'</select>';
  const poolFilter='<div class="filters"><input id="pool-query" aria-label="搜索股票" placeholder="搜索股票" value="'+h(poolQuery)+'"><select id="pool-sector" aria-label="按板块筛选"><option value="">全部板块</option>'+sectors.map(x=>'<option '+(x===poolSector?"selected":"")+'>'+h(x)+'</option>').join("")+'</select><select id="pool-streak" aria-label="按连续天数筛选">'+[[0,"不限天数"],[2,"连续 2 天及以上"],[3,"连续 3 天及以上"]].map(([n,label])=>'<option value="'+n+'" '+(n===poolStreak?"selected":"")+'>'+label+'</option>').join("")+'</select></div>';
  const status=marketTasks.has(day)?"正在读取公开行情…":marketIssues.get(day)||"打开简报时自动读取公开行情";
  const selectedBoards=marketBoardSelection();
  const boardRows=selectedBoards.length?selectedBoards.map(x=>m?.customSectorRows?.[x.code]||[x.name,...Array(9).fill("")]):m?.sectors||[];
  const groups=(label,count,comparison,id)=>{
    const streak=id==="up"?"连板":"连跌", type=id==="up"?"涨停":"跌停";
    const strongest=raw.filter(x=>x[2]===type).slice().sort((a,b)=>Number(b[4])-Number(a[4])).slice(0,id==="up"?3:5);
    return card(label,'<div class="head"><strong class="pool-number '+(id==="up"?"up":"down")+'">'+val(count)+' 只</strong>'+meta(comparison)+'</div>'+
      (strongest.length?'<p>'+strongest.map(x=>h(x[0])+(x[4]!==""&&x[4]!=null?" "+h(x[4])+streak:"")).join('、')+'</p>':""),button("查看"+label,"pool",id,"link"));
  };
  return title("每日行情简报","指数广度、板块强弱与涨跌停股池",'<div class="actions">'+button("刷新行情","quotes-refresh","","primary")+'</div>')+
    (m?'<div class="stack"><div class="actions">'+marketSource(m)+meta(status)+'</div><div class="grid metrics briefing-metrics">'+summary(m,false)+'</div>'+marketTrendCards(m)+
    '<div class="grid">'+groups("涨停股池",m.marketUp,prev&&prev.source===m.source?"上次记录 "+(prev.marketUp??"—")+" 只":"收盘涨停","up")+
    groups("跌停股池",m.marketDown,prev&&prev.source===m.source?"上次记录 "+(prev.marketDown??"—")+" 只":"收盘跌停","down")+'</div>'+
    (m.warnings?.length?'<p class="hint">'+h(m.warnings.join("；"))+'。缺失字段以「—」显示。</p>':"")+
    '<div class="grid wide-left">'+
    card("指数和市场广度",breadth(m)+table(["指数","点位","当日涨跌幅"],indexRows(m))+
    (m.loadedAt?'<p class="hint">涨平跌家数及成交额按公开沪深行情汇总。涨跌停、开板和连板采用东方财富股池口径。</p>':"")+
    '<p>封板率 '+seal+' · 炸板 '+(seal==="—"?"—":Number(m.touched)-Number(m.marketUp))+' 只</p>')+
    card("连板梯队",ladderTable(m))+'</div>'+
    card("板块行情",(boardRows.length?sortableMarketTable("sectors",sectorColumns,boardRows.map(r=>Object.assign(r.slice(),{three:threeDay(r[0],day,r[6])})),defaultSectorSort):empty("行情源暂未返回这个交易日的板块数据。"))+
      '<p class="hint">'+(selectedBoards.length?'显示本日自选的 '+selectedBoards.length+' 个板块。':'按当日涨幅自动显示领涨板块。')+(boardRows.length?' 点击表头可排序。':'')+'</p>',button("自选板块","market-boards","","link"))+
    card("涨跌停股池",'<div class="actions">'+poolControl+poolDatePicker+'</div><p>收盘跌停 '+val(m.marketDown)+' 只'+(prev?" · 上一快照 "+h(prevDate)+" 为 "+val(prev.marketDown)+" 只":"")+'。已录股池覆盖 '+coverage+' 个跌停板块，其中连续跌停 '+consecutive+' 只。</p>'+
    (raw.some(r=>r[2]==="跌停"&&r[3])?'<p class="hint">首次跌停时间缺失时显示「—」。</p>':"")+
    '<p class="hint">角色是你选填的当日复盘标签，例如龙头、中军、第一梯队。点击「标注」可填写，行情源不提供角色。</p>'+
    (m.workbook&&!raw.length?'<p class="hint">历史快照暂无逐股股池及开板明细。</p>':"")+poolFilter+'<div id="pool-result">'+marketPoolTable(m)+'</div>',meta("点击表头排序"))+
    "</div>":
    '<div class="stack">'+card("当日行情",empty(status),button("设置关注板块","market-watch","","link")+button("自选板块","market-boards","","link"))+card("涨停与跌停股池",empty("有对应日期的公开行情后，两类股池会分别显示。"))+'</div>')+
    '<details class="card market-archive"><summary>查看或录入历史快照</summary><div class="actions">'+button("导入快照","market-import")+button("手动录入","market-edit")+'</div></details>';
}
function marketTrendCards(m){
  const dates=m.tradingDays||[];
  const rate=(x)=>{
    if(!x||![x.up,x.flat,x.down].every(hasSortValue))return null;
    const u=Number(x.up), d=Number(x.down), f=Number(x.flat), sum=u+d+f;
    return [u,d,f].every(v=>Number.isFinite(v)&&v>=0)&&sum>0?100*u/sum:null;
  };
  const breadth=dates.map(date=>{
    const x=date===day?m:state.publicMarket?.[date], r=rate(x);
    return [h(date.slice(5)),r===null?"—":'<span class="'+pctClass(r-50)+'">'+r.toFixed(1)+'%</span>',r===null?"—":breadthNumbers(x)];
  });
  const filled=breadth.filter(r=>r[1]!=="—").length;
  const trends=m.sectorTrends||[], own=marketWatch();
  const period=marketStrengthPeriod, name=period===1?"当日":"近 "+period+" 日";
  const windows='<div class="segments">'+[[1,"当日"],[3,"近 3 日"],[5,"近 5 日"]].map(([id,text])=>'<button type="button" data-act="strength-period" data-id="'+id+'" aria-pressed="'+(id===period)+'">'+text+'</button>').join("")+'</div>';
  const entries=(own.length?own.map(w=>trends.find(t=>t.code===w.code)||w):trends.slice(0,6)).map(x=>{
    const values=x.periods?.[period]||(period===5?x:{});
    const relative=hasSortValue(values.change)&&hasSortValue(values.benchmark)?values.change-values.benchmark:null;
    return {name:x.name,...values,relative};
  }).sort((a,b)=>(b.relative??-Infinity)-(a.relative??-Infinity));
  return '<div class="grid">'+card("近 5 日市场广度",table(["日期","上涨占比","上涨 / 平盘 / 下跌"],breadth)+
    '<p class="hint">同口径沪深数据，已核实 '+filled+' / '+dates.length+' 日。历史家数只有已取得的交易日才显示。</p>')+
    card("板块相对大盘强弱",windows+(entries.length?table(["板块","板块"+name,"上证"+name,"相对（百分点）"],entries.map(x=>
      [h(x.name),marketPct(x.change),marketPct(x.benchmark),x.relative===null?"—":'<span class="'+pctClass(x.relative)+'">'+(x.relative>0?"+":"")+x.relative.toFixed(2)+'</span>'])):empty("行情源暂未返回当日领涨板块。"))+
      '<p class="hint">'+(own.length?(marketWatchDate(day)?"关注板块自 "+marketWatchDate(day)+" 起生效。":"显示已设置的关注板块。"):"默认显示当日领涨板块。")+'相对强弱＝板块涨跌幅减去同期上证指数涨跌幅。</p>',button("设置关注板块","market-watch","","link"))+'</div>';
}
function marketSectorChoices(date){
  const choices=new Map();
  for(const board of [...(marketFor(date)?.sectorTrends||[]),...marketWatch(date),...marketBoardSelection(date),
    ...(state.sectorCatalog?.entries||[]),...publicQuotes.conceptExamples]){
    choices.set(board.code,{...choices.get(board.code),...board});
  }
  return new Map([...choices].sort((a,b)=>marketCollator.compare(a[1].name,b[1].name)));
}
function marketSectorOptions(entries,selected){
  return [...entries.values()].sort((a,b)=>Number(selected.has(b.code))-Number(selected.has(a.code))).map(x=>
    '<label class="sector-choice" data-type="'+h(x.type||"")+'" data-query="'+h((x.name+" "+x.code+" "+(x.type||"")).toLowerCase())+'"><input type="checkbox" name="boards" value="'+h(x.code)+'" '+(selected.has(x.code)?"checked":"")+'><span>'+h(x.name)+(x.type==="概念"?' <small class="meta">概念</small>':"")+'</span></label>').join("");
}
function updateSectorPicker(form){
  const filter=form.elements.sectorQuery.value.trim().toLowerCase(), type=form.elements.sectorType.value;
  const options=form.querySelectorAll(".sector-choice");
  for(const label of options)label.hidden=!label.dataset.query.includes(filter)||!!type&&label.dataset.type!==type;
  const count=form.querySelectorAll('input[name="boards"]:checked').length;
  form.querySelector("#selected-sector-count").textContent="已选 "+count+" / "+maxSelectedSectors;
}
function drawSectorOptions(form,date){
  const items=new Map([...marketSectorChoices(date),...(sectorSearchResults.get(form)||[])]);
  const selected=new Set(new FormData(form).getAll("boards"));
  form.querySelector("#sector-choices").innerHTML=marketSectorOptions(items,selected);
  updateSectorPicker(form);
  return items;
}
function searchSectorOptions(form,date){
  clearTimeout(sectorSearchTimers.get(form));
  const query=form.elements.sectorQuery.value.trim();
  if(query.length<2)return;
  sectorSearchTimers.set(form,setTimeout(async()=>{
    try{
      const rows=await publicQuotes.searchBoards(query);
      if(!form.isConnected||!$("#dialog").open||form.elements.sectorQuery.value.trim()!==query)return;
      const results=new Map([...(sectorSearchResults.get(form)||[]),...rows.map(x=>[x.code,x])]);
      sectorSearchResults.set(form,results);
      drawSectorOptions(form,date);
    }catch{/* The local catalog stays available. */}
  },350));
}
async function marketWatchForm(mode="market-watch"){
  const date=day, own=mode==="market-watch"?marketWatch(date):marketBoardSelection(date), entries=marketSectorChoices(date);
  const cached=state.sectorCatalog;
  const needsRefresh=!cached?.complete||!cached?.conceptComplete||Date.now()-cached.loadedAt>86400000;
  const help=mode==="market-watch"?"用于相对上证指数的强弱对照，从此日起沿用，直到下一次修改。":"用于下方板块行情表，可混选大板块和细分板块。";
  openModal(mode==="market-watch"?"设置关注板块":"自选板块",mode,'<p class="full hint">'+h(date)+" · "+help+'清空选择后恢复显示当日领涨板块。</p>'+
    '<p id="sector-catalog-status" class="full hint" role="status">'+(needsRefresh?"正在读取板块目录…":"可选板块 "+entries.size+" 个")+'</p>'+
    field("sectorQuery","搜索板块","",{attrs:'placeholder="输入板块名称或代码"'})+
    select("sectorType","板块类型","",[["","全部板块"],"行业","概念"])+
    '<p id="selected-sector-count" class="full hint" role="status"></p><div id="sector-choices" class="full sector-choices">'+marketSectorOptions(entries,new Set(own.map(x=>x.code)))+'</div>',date);
  const form=$("#editor");
  updateSectorPicker(form);
  if(!needsRefresh)return;
  const status=$("#sector-catalog-status"), current=state;
  sectorCatalogTask??=publicQuotes.sectorCatalog().finally(()=>{sectorCatalogTask=null;});
  try{
    const catalog=await sectorCatalogTask;
    if(state!==current)return;
    const oldCatalog=state.sectorCatalog;
    const merged=new Map([...(oldCatalog?.entries||[]),...catalog.entries].map(x=>[x.code,x]));
    state.sectorCatalog={entries:[...merged.values()],loadedAt:Date.now(),
      complete:catalog.complete||!!oldCatalog?.complete,conceptComplete:catalog.conceptComplete||!!oldCatalog?.conceptComplete};
    try{await storeState();}catch{toast("板块目录已读取，缓存暂未保存。");}
    if(!status.isConnected||!$("#dialog").open)return;
    const items=drawSectorOptions(form,date);
    const concepts=[...items.values()].filter(x=>x.type==="概念").length;
    status.textContent="可选板块 "+items.size+" 个 · 概念 "+concepts+" 个"+(catalog.conceptComplete?"":" · 概念目录部分取得");
  }catch{
    if(status.isConnected)status.textContent=entries.size?"板块目录暂未刷新，当前可选 "+entries.size+" 个。":"板块目录暂未读取，请稍后重新打开设置。";
  }
}
function positionsPage() {
  const items=positionsOn(day), verified=state.brokerSnapshots?.[day];
  const unchecked=verified?.checkedIds?state.positions.filter(p=>p.day===day&&verified.ids.includes(p.id)&&!verified.checkedIds.includes(p.id)):[];
  const planDay=marketNewsFeed.nextTradingDay(day);
  const plans=activePlans().filter(p=>p.day===planDay);
  const prior=latestPositionDay(day);
  const status=verified?meta(verified.source+" · 读取于 "+verified.label+(verified.carryoverFrom?" · 开盘前补录":"")+
    (verified.partial?" · 部分快照":"")):meta("当日尚无已核实的交易软件快照");
  return title("持仓快照","在市场复盘或交易复盘时可同步持仓",'<div class="actions">'+button("查看次日建议","holdings-advice-jump")+button("读取交易软件","broker-open","","primary")+button("导入券商文件","import-position")+button("手动添加","position")+'</div>')+'<div class="stack">'+
    card("当日持仓",(verified&&!items.length?empty("交易软件已确认没有持仓。"):table(["标的","数量","仓位","下一交易日计划","说明",""],items.map(p=>{
      const matches=plans.filter(plan=>planMatchesTrade(plan,p));
      return [h(p.symbol),val(p.qty),p.weight===""?"待核":h(p.weight)+"% "+(p.weightFromPrior?meta("上次核实"):"")+(Number(p.weight)>30?pill("超过 30%","warn"):""),
        (matches.length?button("查看 "+matches.length+" 份","position-linked-plan",matches[0].id,"link"):"—")+" "+meta(planDay),
        val(p.note||p.source),button("新建计划","position-plan",p.id,"link")+" "+button("编辑","position",p.id,"link")];
    })))+
    (unchecked.length?'<details><summary>本次未核对的旧记录（'+unchecked.length+' 项）</summary><p class="hint">这些标的未在本次读取中出现，可能已清仓，也可能未显示在交易窗口。</p>'+
      table(["标的","上次股数 / 份额"],unchecked.map(p=>[h(p.symbol),val(p.qty)]))+'</details>':"")+
    (!verified&&!items.length&&prior&&prior!==day?button("查看 "+prior+" 持仓快照","positions-day",prior,"link"):"")+
    (desktop&&items.length?'<p class="hint">仓位可按同币种持仓市值 ÷ 账户总资产计算。</p>':"")+
    (items.length>5?'<p>快照共 '+items.length+' 项，请核对「股票最多 5 支」的适用范围。</p>':""),status)+holdingsAdvicePanel()+"</div>";
}
function disciplinePage() {
  return title("纪律与心得","长期纪律、临时反思和自由笔记")+
    '<div class="stack"><div class="grid wide-left">'+card("我的 "+state.rules.length+" 条纪律",'<ol class="rule-list">'+state.rules.map((x,i)=>'<li><div class="rule-item"><span>'+h(x.text)+(x.note?'<small class="meta rule-note">'+h(x.note)+'</small>':"")+'</span>'+button("编辑","rule-edit",i,"link")+'</div></li>').join("")+'</ol>'+ (state.ruleNotes?'<details><summary>通用适用条件</summary><p class="pre">'+h(state.ruleNotes)+'</p></details>':"")+button("编辑通用条件","rule-notes","", "link"),button("＋ 添加纪律","rule-edit","","primary"))+
    '<div class="stack">'+card("反思记录",state.reminders.length?state.reminders.map(r=>'<div class="list-row"><div class="head"><strong>'+h(r.text)+'</strong>'+pill(r.pinned?"置顶":"已解除")+'</div>'+meta(streak(r)+" / "+r.threshold+" 次 · "+r.scene)+(r.events.length?'<details><summary>查看复核记录</summary><ul class="bullets">'+r.events.map(e=>'<li>'+h(e.day+" · "+e.result+(e.evidence?" · "+e.evidence:""))+(e.images?.length?'<div>'+button("查看截图（"+e.images.length+"）","evidence",r.id+"|"+e.id,"link")+'</div>':"")+'</li>').join("")+'</ul></details>':"")+'<div class="actions">'+button("记一次","rem-event",r.id,"link")+button(r.pinned?"取消置顶":"重新置顶",r.pinned?"unpin":"pin",r.id,"link")+button("编辑","reminder",r.id,"link")+button("删除","delete-rem",r.id,"link")+'</div></div>').join(""):empty("暂无反思。"),button("＋ 新建反思","reminder","","primary"))+
    card("自由心得",state.notes.length?state.notes.map(n=>'<div class="list-row">'+meta(n.day)+'<p class="pre">'+h(n.text)+'</p>'+button("编辑","note",n.id,"link")+'</div>').join(""):empty("记录值得长期回看的心得。"),button("写心得","note"))+"</div></div></div>";
}
function render() {
  newsDigestObserver?.disconnect();
  page=Object.hasOwn(pages,location.hash.slice(1))?location.hash.slice(1):trial?"market":"today";
  if(page==="news")day=currentNewsEdition();
  $("#nav").innerHTML=pageOrder.map(id=>[id,pages[id]]).map(([id,[name,path]])=>'<a href="#'+id+'" class="nav-link '+(id===page?"active":"")+'" '+(id===page?'aria-current="page"':"")+'>'+icon(path)+h(name)+'</a>').join("");
  $("#crumb").textContent=pages[page][0];
  $("#day").value=day;
  $("#day").setAttribute("aria-label",page==="news"?"汇总日期":"交易日");
  const dateList=days(), ix=dateList.indexOf(day);
  $('[data-act="prior"]').disabled=ix<=0;
  $('[data-act="next"]').disabled=ix>=dateList.length-1;
  const showPage={today:dashboard,trades:tradesPage,review:reviewPage,market:marketPage,news:newsPage,positions:positionsPage,discipline:disciplinePage,calendar:calendarPage}[page];
  $("#main").innerHTML=showPage?showPage():trial.page(page,day);
  if(trial)queueMicrotask(()=>trial.onPage(page,day));
  if(page==="market"||!state.demo&&["today","review"].includes(page)&&day===latestWeekday(chinaDate()))queueMicrotask(()=>void refreshMarket());
  if(page==="market")queueMicrotask(()=>void refreshHistoricalPools());
  if(page==="calendar")queueMicrotask(()=>void refreshBars());
  if(page==="positions")queueMicrotask(()=>void refreshHoldingsAdvice());
  if(page==="trades")queueMicrotask(()=>{if(page==="trades")void reviewStats.refresh(day);});
  if(page==="news")queueMicrotask(()=>{
    void refreshNews();void refreshImpacts();
  });
  if(page==="news")arrangeNewsDigest();
}
const stamp=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai",dateStyle:"short",timeStyle:"short"}).format(new Date());
function field(name,label,value="",options={}) {
  const {type="text",choices,required=false,full=false,disabled=false,attrs=""}=options;
  const a='name="'+name+'" '+(required?"required ":"")+(disabled?"disabled ":"")+attrs;
  const inner=choices?'<select '+a+'>'+choices.map(item=>{const [v,t]=Array.isArray(item)?item:[item,item];return '<option value="'+h(v)+'" '+(String(value)===String(v)?"selected":"")+'>'+h(t)+'</option>';}).join("")+'</select>':type==="textarea"?'<textarea '+a+'>'+h(value)+'</textarea>':'<input type="'+type+'" '+a+' value="'+h(value)+'">';
  return '<label class="'+(full?"full":"")+'">'+h(label)+inner+'</label>';
}
const area=(name,label,value="",options={})=>field(name,label,value,{type:"textarea",full:true,...options});
const num=(name,label,value="",min=0,attrs="")=>field(name,label,value,{type:"number",attrs:'step="any" '+(min===null?"":'min="'+min+'" ')+attrs});
const select=(name,label,value,choices,options={})=>field(name,label,value,{choices,...options});
function openModal(titleText, mode, body, id="", submit="保存") {
  cancelVoice();
  editing={mode,id};
  const footer=submit?'<div class="form-actions">'+button("取消","close")+'<button class="primary" type="submit">'+h(submit)+'</button></div>':"";
  $("#modal").innerHTML=button("×","close","","close")+'<h2 id="dialog-title">'+h(titleText)+'</h2><div id="dialog-message" role="alert"></div>'+(mode?'<form id="editor"><div class="form-grid">'+body+'</div>'+footer+'</form>':body);
  $("#dialog").setAttribute("aria-labelledby","dialog-title");
  if(!$("#dialog").open) $("#dialog").showModal();
  addVoiceControls();
}
const voiceFields={
  review:/^(style|theme|phase|sectorPhase|age|leaders|yesterday|high|observation|discovery|expect|signal|invalid)$/,
  "review-expect":/^(expect|signal|invalid)$/,
  "review-style":/^stockFocus$/,
  validate:/^(evidence|lesson)$/,
  plan:/^(condition|timing|invalid)\d+_\d+$/,
  "plan-review":/^(evidence\d+|improve)$/,
  "plan-revision":/^(text|evidence)$/,
  trade:/^(reason|reflection)$/
};
let voiceSession=null;
function addVoiceControls(){
  if(!desktop?.speechStart)return;
  const mode=editing.mode;
  const fields=voiceFields[["plan-edit","plan-batch"].includes(mode)?"plan":mode];
  if(!fields)return;
  for(const input of $("#editor").querySelectorAll('textarea,input[type="text"]')){
    if(!fields.test(input.name)||input.disabled||input.readOnly||input.closest(".voice-field"))continue;
    const label=input.closest("label");
    const field=document.createElement("div");
    field.className=label.classList.contains("full")?"voice-field full":"voice-field";
    const controls=document.createElement("div"), status=document.createElement("span");
    const record=document.createElement("button"), cancel=document.createElement("button");
    controls.className="voice-controls";
    status.setAttribute("role","status");
    record.type=cancel.type="button";
    record.className=cancel.className="link";
    record.textContent="语音输入";
    record.setAttribute("aria-label",label.firstChild.textContent.trim()+"，语音输入");
    cancel.textContent="取消录音";
    cancel.hidden=true;
    record.addEventListener("click",()=>void toggleVoice(input,record,cancel,status));
    cancel.addEventListener("click",()=>cancelVoice());
    label.before(field);
    field.append(label,controls);
    controls.append(record,cancel,status);
  }
}
function cancelVoice(message=""){
  const session=voiceSession;
  if(!session)return;
  voiceSession=null;
  clearTimeout(session.timer);
  session.record.disabled=false;
  session.record.textContent="语音输入";
  session.cancel.hidden=true;
  session.status.textContent=message;
  void desktop.speechCancel(session.id).catch(()=>{});
}
function showVoiceResult(session,result){
  if(voiceSession!==session)return;
  if(!$("#dialog").open||!session.input.isConnected){cancelVoice();return;}
  const {input,record,status}=session;
  if(result.phase==="finished"){
    const text=result.text.trim(), unchanged=input.value===session.original;
    const start=unchanged?session.start:input.value.length, end=unchanged?session.end:start;
    const join=(left,right)=>/[a-z0-9]$/i.test(left)&&/^[a-z0-9]/i.test(right)?" ":"";
    const value=join(input.value.slice(0,start),text)+text+join(text,input.value.slice(end));
    cancelVoice("已填入，可继续编辑");
    input.focus();
    input.setRangeText(value,start,end,"end");
    input.dispatchEvent(new Event("input",{bubbles:true}));
  }else if(result.phase==="error"||result.phase==="idle"){
    cancelVoice(result.message||"语音输入已结束，请重试。");
  }else{
    session.stopping||=result.phase==="finishing";
    record.disabled=session.stopping;
    record.textContent=session.stopping?"正在转写…":"停止并填入";
    status.textContent=result.text||(session.stopping?"正在本机转写…":"正在录音，说完点「停止并填入」。单次最多 55 秒。");
    clearTimeout(session.timer);
    session.timer=setTimeout(async()=>{
      try{showVoiceResult(session,await desktop.speechStatus(session.id));}
      catch{if(voiceSession===session)cancelVoice("语音输入暂不可用，请重试。");}
    },250);
  }
}
async function toggleVoice(input,record,cancel,status){
  if(voiceSession?.input===input){
    const session=voiceSession;
    session.stopping=true;
    record.disabled=true;
    try{showVoiceResult(session,await desktop.speechStop(session.id));}
    catch{if(voiceSession===session)cancelVoice("无法完成语音输入，请重试。");}
    return;
  }
  cancelVoice();
  const session={id:uid(),input,record,cancel,status,original:input.value,start:input.selectionStart,end:input.selectionEnd};
  voiceSession=session;
  record.textContent="正在启动…";
  record.disabled=true;
  cancel.hidden=false;
  status.textContent="正在准备麦克风…";
  try{showVoiceResult(session,await desktop.speechStart(session.id));}
  catch{if(voiceSession===session)cancelVoice("无法启动语音输入，请重试。");}
}
$("#dialog").addEventListener("close",()=>{if(!$("#dialog").open)cancelVoice();});
function replace(items,item) {const i=items.findIndex(x=>x.id===item.id); if(i<0)items.push(item);else items[i]=item;}
const clauseKeys=["condition","action","mode","timing","invalid"];
const orderKeys=["orderPrice","movePct","stopPrice","stopMovePct","orderQty","orderFee"];
const planFields=["symbol","kind","strategy","budget","reference","riskBase"];
const evaluatedOrderFields=["orderPrice","stopPrice","orderQty"];
const feeSides={买入:"buy",加仓:"buy",回补:"buy",卖出:"sell",减仓:"sell"};
const feeKinds=[["stock","A股股票"],["etf","ETF"]];
const feeKeys=[["commission","佣金（万分之几 / 每边）"],["minimum","最低佣金（元 / 每笔）"],["buy","买入其他费率（万分之几）"],["sell","卖出其他费率（万分之几）"]];
const exampleRates={stock:{commission:2.5,minimum:5,buy:.1,sell:5.1},etf:{commission:2.5,minimum:5,buy:0,sell:0}};
const targetQuotes=new WeakMap(), targetQuoteTimers=new WeakMap(), savedClauseFees=new WeakMap();
const decimalField=(name,label,value="",hint="")=>field(name,label,value,{attrs:'inputmode="decimal"'+(hint?' placeholder="'+h(hint)+'"':'')});
const orderInput=(clause,key)=>clause.querySelector('[name^="'+key+'"]');
function clauseFields(i,j,c={}) {
  const suffix=i+"_"+j;
  return '<div class="full clause" data-clause="'+j+'"><div class="head"><h3>触发条款 <span class="clause-number">'+(j+1)+'</span></h3>'+button("删除条款","clause-remove","","link")+'</div><div class="form-grid">'+
    field("condition"+suffix,"触发条件",c.condition,{full:true,required:true})+
    select("action"+suffix,"动作",c.action||"观察",actions)+select("mode"+suffix,"动作性质",c.mode||"必须执行",["必须执行","允许操作"])+
    field("timing"+suffix,"观察时点 / 确认方式",c.timing,{attrs:'placeholder="例如：10:30 看 5 分钟 K 线，收盘价跌破才算"'})+field("invalid"+suffix,"提前取消条件（选填）",c.invalid,{attrs:'placeholder="例如：触发前关键支撑被跌破"'})+
    '<div class="full form-grid clause-order">'+
    decimalField("orderPrice"+suffix,"计划执行价（元）",c.orderPrice,"条件触发时打算交易的价格")+
    decimalField("movePct"+suffix,"计划价较前收涨跌幅（%）",c.movePct,"可输入正数或负数")+
    '<div class="full actions">'+button("用涨停价填计划价","plan-use-limit","","link")+'</div>'+
    decimalField("stopPrice"+suffix,"止损情景价（元）",c.stopPrice,"选填，用于估算风险")+decimalField("stopMovePct"+suffix,"止损价较前收涨跌幅（%）",c.stopMovePct,"可输入正数或负数")+
    decimalField("orderQty"+suffix,"股数 / 份额",c.orderQty)+decimalField("orderFee"+suffix,"本笔交易预计手续费（元）",c.orderFee)+
    '<div class="full actions"><span class="hint" data-fee-hint></span>'+button("恢复自动估算","fee-auto","","link")+'</div><div class="full plan-risk" data-risk-summary aria-live="polite"></div></div></div></div>';
}
function feeSettings(){
  return '<details class="full fee-settings"><summary>券商费率</summary><p class="hint">按每条买卖动作估算。空白项用示例费率，佣金万 2.5、最低 5 元。可以按你的交割单修改，确认没有某项费用时填 0。</p>'+
    feeKinds.map(([id,label])=>'<fieldset class="form-grid"><legend>'+label+'</legend>'+feeKeys.map(([k,label])=>num("rate-"+id+"-"+k,label,state.feeRates?.[id]?.[k],0,'max="10000" placeholder="'+exampleRates[id][k]+'"')).join("")+'</fieldset>').join("")+'</details>';
}
function planTarget(i,p={},batch=true) {
  return '<section class="plan-target" data-target="'+i+'"><div class="head"><h3>标的 <span class="target-number">'+(i+1)+'</span></h3>'+
    (batch?button("移除标的","target-remove","","link"):"")+'</div><div class="form-grid">'+
    '<div class="full form-grid plan-target-identity">'+
    field("symbol"+i,"股票 / ETF 简称或代码",p.symbol,{required:true,attrs:'list="plan-holdings" autocomplete="off"'+(p.linked?" readonly":"")})+
    select("kind"+i,"费用类型",p.kind||"auto",[["auto","按标的识别"],...feeKinds])+
    select("strategy"+i,"策略",p.strategy||"趋势",["趋势","打板","反弹","波段","做T","其他"])+'</div>'+
    '<div class="full target-clauses">'+(p.clauses||[{}]).map((c,j)=>clauseFields(i,j,c)).join("")+'</div>'+
    '<div class="full actions">'+button("＋ 添加此标的条款","clause-add")+(batch?button("复制上一标的条款","clause-copy","","link"):"")+'</div>'+
    decimalField("reference"+i,"计划日前收参考（元）",p.reference,"计划交易日行情显示的昨收")+
    decimalField("riskBase"+i,"持仓风险基准（元，选填）",p.riskBase,"按成本算可填持仓成本，默认按前收")+
    decimalField("budget"+i,"自定风险上限（元，选填）",p.budget,"与下方止损情景估算对照")+
    '<div class="full actions">'+button("读取前收和涨停价","plan-quote","","link")+'<span data-plan-quote class="hint" role="status"></span></div>'+
    '<details class="full plan-guide"><summary>行情参考与条款建议</summary><div data-plan-guide><p>选择持仓或输入代码后，按该证券和大盘的已核实行情生成参考条款。</p></div>'+button("添加参考条款草稿","plan-guide-apply","","link")+'</details>'+
    (state.templates.length?select("template"+i,"套用已有模板","",[["","选择模板"],...state.templates.map(t=>[t.id,t.name])],{full:true}):"")+
    field("templateName"+i,"模板名称（可留空）","",{full:true,attrs:'placeholder="例如：回踩五日线减仓"'})+
    '<p class="hint full template-help">取个名字可保存此标的的触发条件，供下次套用。价格、数量、风险预算和费用不会存进模板。</p></div></section>';
}
function planDraft(p){
  const clauses=(p.clauses||[]).map(c=>({...c}));
  if(p.perClausePrices||!clauses.length)return clauses.length?clauses:[{}];
  const tradeClauses=clauses.filter(c=>feeSides[c.action]);
  for(const c of tradeClauses.length?tradeClauses:clauses.slice(0,1)){
    c.orderPrice??=p.price;
    c.stopPrice??=p.stop;
    c.orderQty??=p.qty;
    c.orderFee??=p.fee;
    if(c.orderFee!=null&&String(c.orderFee)!=="")c.feeMode??="manual";
  }
  return clauses;
}
function formPlan(batch=false,symbol="",advice=null,plan=null) {
  const fromPositionsDay=page==="positions"?day:"";
  const date=plan?.day||(fromPositionsDay?marketNewsFeed.nextTradingDay(fromPositionsDay):
    advice?.date&&advice.date>=chinaDate()?advice.date:planDate());
  const linked=!!plan&&state.trades.some(t=>t.plan===plan.id);
  const draft=plan?{...plan,linked,clauses:planDraft(plan)}:advice?.cases?{strategy:advice.draftStrategy,
    clauses:advice.cases.map(([,condition])=>({condition,action:"观察",mode:"允许操作",timing:advice.timing}))}:{};
  const holdings=planHoldings(date).map(p=>[p.symbol+((p.code&&!p.symbol.includes(p.code))?" "+p.code:""),p.symbol+(p.code?" · "+p.code:"")]);
  openModal(plan?"编辑计划 · "+plan.symbol:batch?"批量新建事前计划":"新建股票 / ETF 计划",plan?"plan-edit":batch?"plan-batch":"plan",
    field("day","计划交易日",date,{type:"date",required:true,attrs:linked?"readonly":""})+
    select("basis","记录性质",plan?.basis==="计划缺失"?"盘后补记":"事前计划",["事前计划","盘后补记"],{disabled:linked})+
    (plan?'<p class="hint full">保存修改会保留旧版本。改过的条款需要重新复核。'+(linked?"这份计划已关联成交，交易日、标的和记录性质已固定。":"")+'</p>':"")+
    '<datalist id="plan-holdings">'+holdings.map(([value])=>'<option value="'+h(value)+'"></option>').join("")+'</datalist>'+
    (!linked&&holdings.length?select("pickPlanHolding","从持仓选择","",[["","选择持仓"],...holdings],{full:true}):"")+
    '<div id="targets" class="full">'+planTarget(0,{symbol,...draft},batch)+'</div>'+
    (batch?'<div class="actions full">'+button("＋ 添加标的","plan-target")+button("选择持仓标的","plan-positions")+'</div>':"")+
    feeSettings()+
    (plan?"":'<p class="hint full">保存时记录时间。盘后补记显示「计划缺失」。</p>'),plan?.id||"",plan?"保存修改":"保存");
  editing.fromPositionsDay=fromPositionsDay;
  if(plan){
    const target=$("#targets").firstElementChild,rates=feeRates($("#editor"));
    for(const [i,c] of Array.from(target.querySelectorAll("[data-clause]")).entries()){
      c.dataset.priorClause=i;
      const {orderFee,feeMode}=draft.clauses[i];
      if(feeMode==="manual")c.dataset.manualFee="1";
      else savedClauseFees.set(c,{value:String(orderFee??""),mode:feeMode||"",key:planFeeKey(target,c,rates)});
    }
  }
  refreshTargets();
  if(plan){
    const target=$("#targets").firstElementChild;
    editing.initialPlan={fields:Object.fromEntries(planFields.map(k=>[k,targetInput(target,k).value.trim()])),clauses:readClauses(target,true)};
  }
  if(symbol&&!plan)void loadPlanReference($("#targets").firstElementChild);
}
const targetInput=(target,key)=>target.querySelector('[name="'+key+target.dataset.target+'"]');
const planSymbolLabel=s=>String(s||"").normalize("NFKC").toLowerCase().replace(/\s/g,"");
const latestPositionDay=(asOf)=>[...Object.keys(state.brokerSnapshots||{}),...state.positions.map(p=>p.day)].filter(date=>date<=asOf).sort().at(-1);
const planHoldings=(asOf)=>positionsOn(latestPositionDay(asOf));
function holdingsAdviceContext(snapshot=day){
  const now=chinaDate();
  const clock=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Shanghai",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date());
  const finished=clock>="15:20"?now:shiftDay(now,-1);
  const requested=snapshot<finished?snapshot:finished;
  const asOf=marketNewsFeed.latestTradingDay(requested);
  const positions=positionsOn(snapshot);
  const key=JSON.stringify([snapshot,asOf,positions.map(p=>[p.id,p.code,p.symbol,p.qty,p.weight])]);
  return {snapshot,asOf,positions,key};
}
function savedHoldingAdvice({snapshot,asOf,key}){
  const reports=state.holdingsAdviceByDay?.[snapshot]||{};
  return [reports[asOf],...Object.values(state.holdingsAdvice||{})].find(report=>report?.key===key&&report.date===asOf);
}
async function refreshHoldingBoardRanks(date,positions,force){
  if(date!==holdingsAdviceContext(chinaDate()).asOf)return;
  const stocks=[...new Set(positions.map(p=>planSymbolCode(p.symbol,p.code)).filter(code=>publicQuotes.planKind(code)==="stock"))];
  if(!stocks.length)return;
  const followed=new Set([...marketWatch(date),...marketBoardSelection(date)].map(x=>x.code));
  const attempt=[date,...stocks,...followed].join("|");
  if(!force&&Date.now()-(holdingRankAttempts.get(attempt)||0)<10*60000)return;
  if(holdingRankAttempts.get(attempt)===Infinity)return;
  holdingRankAttempts.set(attempt,Infinity);
  const original=state, catalog=marketSectorChoices(date), tasks=new Map();
  const lookup=code=>{
    if(!tasks.has(code))tasks.set(code,publicQuotes.holdingBoardRanking(code,date).catch(()=>null));
    return tasks.get(code);
  };
  try{
    const pairs=await Promise.all(stocks.map(async code=>{
      const options=(await publicQuotes.holdingBoardChoices(code).catch(()=>[]))
        .filter(board=>catalog.get(board.code)?.name===board.name||followed.has(board.code));
      const choice=[...new Map([
        ...options.filter(x=>followed.has(x.code)).slice(0,2),
        ...options.filter(x=>catalog.get(x.code)?.type!=="概念").slice(0,1),
        ...options.filter(x=>catalog.get(x.code)?.type==="概念").slice(0,2)
      ].map(x=>[x.code,x])).values()];
      const ranked=await Promise.all(choice.map(async board=>{
        const placement=(await lookup(board.code))?.get(code);
        return placement?{...placement,...board,source:"东方财富 · 当日有报价"}:null;
      }));
      return [code,ranked.filter(Boolean)];
    }));
    if(state!==original||!pairs.some(([,rows])=>rows.length))return;
    state.holdingBoardRanks??={};
    const saved=state.holdingBoardRanks[date]??={};
    for(const [code,rows] of pairs){
      if(!rows.length)continue;
      const byBoard=new Map([...rows,...(saved[code]||[])].map(x=>[x.code,x]));
      saved[code]=[...byBoard.values()];
    }
    await storeState();
    if(page==="positions")render();
  }catch{toast("板块排名暂未保存。");}
  finally{holdingRankAttempts.set(attempt,Date.now());}
}
const holdingBenchmarks={"510300":"sh000300"};
function holdingStrategy(position,quote,market){
  const bars=quote.history.filter(x=>x[0]<=market.date&&[2,3,4].every(i=>Number(x[i])>0)).sort((a,b)=>a[0].localeCompare(b[0]));
  const last=bars.at(-1), name=quote.name===quote.code?position.symbol:quote.name;
  if(last?.[0]!==market.date||bars.length<4)return {id:position.id,name,code:quote.code,issue:"本交易日的日线或近几日历史不足，等待行情更新。"};
  const benchmark=market.benchmarks[holdingBenchmarks[quote.code]||(quote.code.startsWith("30")?"sz399001":"sh000001")];
  const close=Number(last[2]), move=(bar,prior)=>bar[8]!==""&&bar[8]!=null&&Number.isFinite(Number(bar[8]))?Number(bar[8]):100*(Number(bar[2])/Number(prior[2])-1);
  const dayChange=move(last,bars.at(-2));
  const three=100*(bars.slice(-3).reduce((factor,bar,i)=>factor*(1+move(bar,bars.at(i-4))/100),1)-1);
  const priorVolumes=bars.slice(-6,-1).map(r=>Number(r[5])).filter(n=>n>0);
  const volume=priorVolumes.length>=3&&Number(last[5])>0?Number(last[5])/(priorVolumes.reduce((a,b)=>a+b,0)/priorVolumes.length):null;
  const five=bars.slice(-5), mean5=five.reduce((sum,x)=>sum+Number(x[2]),0)/five.length;
  const low=Math.min(...five.map(x=>Number(x[4]))), high=Math.max(...five.map(x=>Number(x[3])));
  const relative=benchmark?.three!=null?three-benchmark.three:null;
  const range=100*(high/low-1), wideBar=100*(Number(last[3])/Number(last[4])-1);
  const up=dayChange>0&&three>0&&close>mean5;
  const marketStrong=market.benchmarks.sh000001?.one>0;
  const atLimit=quote.kind==="stock"&&quote.date===market.date&&quote.upper>0&&Math.abs(close-quote.upper)<.005;
  const risk=close<mean5&&three<0&&(relative===null||relative<0);
  const intraday=Math.abs(three)<3&&range>=2&&range<=12&&wideBar>=1&&Number(last[5])>0;
  let strategy="观察", why="价格结构和相对强度还没有给出一致信号。";
  if(risk){strategy="防守观察";why="近三日走弱，最新价低于近五日均价，优先复核持仓的失效条件。";}
  else if(atLimit&&up&&marketStrong&&relative>0){strategy="打板观察";why="收盘达到已核实涨停价，短期跑赢比较指数且大盘收涨。次日重点看开板后的承接。";}
  else if(up&&relative!==null&&relative>=0){strategy="趋势观察";why="近三日上涨并跑赢比较指数，最新价在近五日均价上方。用次日回踩或突破后的承接验证持续性。";}
  else if(intraday){strategy="区间／做 T 观察";why="近三日方向不明显，但近期高低区间和当日波动可辨认。先检验区间是否仍有效，以及价差能否覆盖成本。";}
  const mark=n=>n.toFixed(quote.digits), support=mark(low), resistance=mark(high), midpoint=mark(mean5);
  const timing="开盘后先等一根完整的 5 分钟 K 线，核对同向指数和量能。";
  const cases=strategy==="打板观察"?[
    ["强势延续", "开板后回封，并且同板块活跃股和大盘承接同步，记录首次开板、回封与再开板时间。"],
    ["失效", "开板后迟迟无法回封，或板块强度回落，暂停按封板延续的假设做计划。"]
  ]:strategy==="区间／做 T 观察"?[
    ["区间成立", "价格分别靠近 "+support+" 和 "+resistance+" 元附近后回到区间，再核对可卖份额和扣除费用后的空间。"],
    ["失效", "放量越过区间边界且回踩确认，重新按趋势或失效情景观察。"]
  ]:strategy==="防守观察"?[
    ["转强", "收复近五日均价参考 "+midpoint+" 元，并观察回踩能否守住。"],
    ["继续走弱", "5 分钟收线跌破近五日低点 "+support+" 元，同方向也走弱时复核风险上限和已有预案。"]
  ]:[
    ["强势确认", "越过近五日高点 "+resistance+" 元后观察回踩承接，或在近五日均价 "+midpoint+" 元附近企稳。"],
    ["失效", "跌破近五日低点 "+support+" 元且未收回，重新评估原趋势假设。"]
  ];
  const context=["收盘 ¥"+mark(close)+"（"+percent(dayChange)+"）","近 3 日 "+percent(three),
    volume===null?"":"量比 "+volume.toFixed(2)+"（较前 5 日均量）",
    benchmark?.one==null?"":benchmark.name+"当日 "+percent(benchmark.one),
    relative===null?"近 3 日相对强度待核":"近 3 日较"+benchmark.name+" "+(relative>0?"+":"")+relative.toFixed(2)+" 个百分点",quote.source].filter(Boolean);
  const sameDayTrade="做 T 前核对券商可卖数量和品种回转规则，并计入两边费用及滑点。";
  return {id:position.id,name,code:quote.code,strategy,why,context,cases,timing,sameDayTrade,
    ...(trial?{metrics:{dayChange,three,volume,relative,low,high,mean5,close,digits:quote.digits,benchmark:benchmark?.name}}:{}),
    draftStrategy:({趋势观察:"趋势",打板观察:"打板","区间／做 T 观察":"做T"})[strategy]||"其他"};
}
function holdingsAdvicePanel(){
  const context=holdingsAdviceContext(), {snapshot,asOf,positions,key}=context;
  const report=savedHoldingAdvice(context), working=holdingsAdviceTasks.has(key);
  const rows=report?.rows||[];
  const next=marketNewsFeed.nextTradingDay(report?.date||asOf);
  const controls=positions.length?(working?meta("正在核对行情…"):button("刷新次日建议","holdings-advice-refresh")):"";
  let body='<p class="hint">根据行情规则分析收盘位置、成交量和相对强度。交易日收盘后自动检查。</p>';
  if(!positions.length){
    body+=empty("所选日期暂无持仓快照。");
  }else{
    body+='<p class="meta">持仓快照 '+h(snapshot)+' · '+(report?"行情日 "+h(report.date):"待核对行情 "+h(asOf))+' · 观察日 '+h(next)+'</p>';
    if(holdingsAdviceIssues.has(key))body+='<p class="hint" role="status">'+h(holdingsAdviceIssues.get(key))+'</p>';
    if(!rows.length)body+=empty(working?"正在逐一读取持仓标的和市场行情…":"等待读取标的行情。");
    body+='<div class="grid news-groups">'+rows.map(x=>{
      const newsDate=shiftDay(next,-1);
      const relevant=(marketNewsFeed.verifiedReport(newsDate)?.items||[]).concat(newsAnnouncements(newsDate))
        .filter(y=>y.stocks.some(s=>s.code===x.code));
      const related=relevant[0];
      const ranks=state.holdingBoardRanks?.[asOf]?.[x.code]||[];
      const ranking=ranks.length?ranks.map(r=>r.name+" "+r.rank+"/"+r.total+"（"+r.source+"）").join(" · "):"当日成分行情待核";
      return '<article class="impact-card"><div class="head"><h3>'+h(x.name)+' '+meta(x.code)+'</h3>'+
      pill(x.issue?"行情待核":x.strategy)+'</div>'+
      (publicQuotes.planKind(x.code||"")==="stock"?'<p class="hint">板块排名 · '+h(ranking)+'</p>':"")+
      (x.issue?'<p>'+h(x.issue)+'</p>':'<p class="meta">'+h(x.context.join(" · "))+'</p>'+
      (trial?trial.holding(x,context,ranks):('<p>'+h(x.why)+'</p>'+x.cases.map(([label,value])=>'<div class="list-row"><strong>'+h(label)+'</strong><p>'+h(value)+'</p></div>').join("")+
      '<p class="hint">'+h(x.timing)+" "+h(x.sameDayTrade)+'</p>')))+
      (related?'<p class="hint">'+h(related.title)+' · '+newsSourceLink(related.url,"查看公告")+'</p>':"")+
      '<div class="actions">'+button(x.issue?"新建计划":"用建议拟计划","holdings-advice-plan",x.id,"link")+'</div></article>';
    }).join("")+'</div>';
  }
  return '<div id="holdings-advice">'+card("持仓次日建议",body,'<div class="actions">'+controls+'</div>')+'</div>';
}
async function refreshHoldingsAdvice(force=false,context=holdingsAdviceContext()){
  if(state.demo)return;
  const {snapshot,asOf,positions,key}=context, original=state;
  if(!positions.length||holdingsAdviceTasks.has(key))return;
  const saved=savedHoldingAdvice(context);
  void refreshHoldingBoardRanks(asOf,positions,force);
  if(!force&&(saved?.key===key&&saved.date===asOf&&saved.rows.every(x=>!x.issue&&(!trial||x.metrics))||
    Date.now()-(holdingsAdviceAttempts.get(key)||0)<5*60000))return;
  holdingsAdviceAttempts.set(key,Date.now());
  holdingsAdviceTasks.add(key);
  holdingsAdviceIssues.delete(key);
  if(page==="positions")render();
  try{
    const market=await publicQuotes.holdingMarket(asOf);
    if(market.date!==asOf)throw Error("尚未核实 "+asOf+" 的收盘行情。");
    const rows=[];
    for(let start=0;start<positions.length;start+=3){
      rows.push(...await Promise.all(positions.slice(start,start+3).map(async p=>{
        try{
          const quote=await publicQuotes.holdingReference(planSymbolCode(p.symbol,p.code)||p.symbol,market.date);
          if(!quote)throw Error("没有该标的的可核对行情");
          return holdingStrategy(p,quote,market);
        }catch{
          const previous=saved?.key===key&&saved.date===market.date&&saved.rows.find(x=>x.id===p.id&&!x.issue);
          return previous||{id:p.id,name:p.symbol,code:p.code,issue:"暂未取得可核对的行情，可刷新重试。"};
        }
      })));
    }
    if(state!==original)return;
    state.holdingsAdviceByDay??={};
    (state.holdingsAdviceByDay[snapshot]??={})[asOf]={key,date:market.date,rows};
    await storeState();
  }catch(error){
    holdingsAdviceIssues.set(key,error.message||"暂未取得大盘行情，可刷新重试。");
  }finally{
    holdingsAdviceTasks.delete(key);
    if(page==="positions"&&day===snapshot)render();
  }
}
function refreshActiveHoldingsAdvice(){
  const snapshot=page==="positions"?day:latestPositionDay(chinaDate());
  if(snapshot)void refreshHoldingsAdvice(false,holdingsAdviceContext(snapshot));
}
function planSymbolCode(symbol,known=""){
  const code=known||String(symbol).normalize("NFKC").match(/(?:^|\D)(\d{6})(?!\d)/)?.[1];
  if(publicQuotes.planKind(code||""))return code;
  const label=planSymbolLabel(symbol);
  if(!label)return "";
  const descriptions=[...state.positions,...state.trades,...Array.from(verifiedBrokerNames,([code,symbol])=>({code,symbol}))];
  const matches=[...new Set(descriptions.filter(x=>planSymbolLabel(x.symbol)===label&&publicQuotes.planKind(x.code||"")).map(x=>x.code))];
  return matches.length===1?matches[0]:"";
}
function feeRates(form) {
  return Object.fromEntries(feeKinds.map(([kind])=>[kind,Object.fromEntries(feeKeys.map(([k])=>[k,form.elements["rate-"+kind+"-"+k].value]))]));
}
const inputNumber=(value)=>{
  const text=value.normalize("NFKC").trim().replace("−","-");
  const n=Number(text);
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)&&Number.isFinite(n)?n:null;
};
function targetKind(target){
  const choice=targetInput(target,"kind").value, symbol=targetInput(target,"symbol").value;
  const previous=editing?.mode==="plan-edit"?state.plans.find(p=>p.id===editing.id&&p.symbol===symbol):null;
  return choice!=="auto"?choice:targetQuotes.get(target)?.data?.kind||
    publicQuotes.planKind(planSymbolCode(symbol,previous?.code))||(/ETF|基金/i.test(symbol)?"etf":"stock");
}
async function loadPlanReference(target,force=false){
  const form=$("#editor"), date=form.elements.day.value, symbol=targetInput(target,"symbol").value.trim();
  const reference=targetInput(target,"reference"), status=target.querySelector("[data-plan-quote]");
  const previous=targetQuotes.get(target);
  if(!force&&previous?.symbol===symbol&&previous?.date===date)return;
  if(force&&previous?.pending&&previous.symbol===symbol&&previous.date===date)return;
  if(reference.dataset.auto){reference.value="";delete reference.dataset.auto;}
  const request={symbol,date,pending:true};
  targetQuotes.set(target,request);
  renderPlanGuide(target);
  refreshTargets();
  if(!symbol||!date){status.textContent="请先填写标的和计划交易日。";return;}
  status.textContent="正在读取证券行情…";
  const isCurrent=()=>target.isConnected&&$("#dialog").open&&targetQuotes.get(target)===request&&
    targetInput(target,"symbol").value.trim()===symbol&&form.elements.day.value===date;
  try{
    const previousPlan=editing?.mode==="plan-edit"?state.plans.find(p=>p.id===editing.id&&p.symbol===symbol):null;
    const data=await publicQuotes.planReference(planSymbolCode(symbol,previousPlan?.code)||symbol,date);
    if(!isCurrent())return;
    request.data=data;
    if(!reference.value.trim()&&data.base>0){reference.value=data.base.toFixed(data.digits);reference.dataset.auto="1";}
    status.textContent=[data.name+" "+data.code,data.tag+" "+data.date,
      data.base===null?"计划日前收待核，可手填":"",data.upper===null?"涨停价待核":"涨停价 "+data.upper.toFixed(data.digits)+" 元"].filter(Boolean).join(" · ");
    refreshTargets();
    renderPlanGuide(target);
    const benchmark=await publicQuotes.planBenchmark(data.date);
    if(isCurrent()){request.benchmark=benchmark;renderPlanGuide(target);}
  }catch(error){if(isCurrent()&&!request.data){status.textContent=error.message||"行情暂未读到，可手填前收。";renderPlanGuide(target,true);}}
  finally{request.pending=false;}
}
function convertPlanPair(clause,priceKey,percentKey,base,digits){
  const price=orderInput(clause,priceKey), move=orderInput(clause,percentKey);
  if(clause.dataset[priceKey]==="pct"){
    const pct=inputNumber(move.value);
    price.value=base>0&&pct!==null&&pct>-100?publicQuotes.roundedPrice(base*(1+pct/100),digits):"";
  }else{
    const value=inputNumber(price.value);
    move.value=base>0&&value>0?(100*(value/base-1)).toFixed(2):"";
  }
}
function updateOrderPrices(target,clause){
  const base=inputNumber(targetInput(target,"reference").value);
  const quote=targetQuotes.get(target)?.data;
  const digits=quote?.digits??(targetKind(target)==="etf"?3:2);
  convertPlanPair(clause,"orderPrice","movePct",base,digits);
  convertPlanPair(clause,"stopPrice","stopMovePct",base,digits);
  const limit=clause.querySelector('[data-act="plan-use-limit"]');
  limit.disabled=!(quote?.upper>0&&base===quote.base);
  limit.textContent=limit.disabled?"用涨停价填计划价":"填入涨停价 "+quote.upper.toFixed(quote.digits)+(quote.tag.includes("预估")?"（预估）":"");
}
function estimatedPlanFee(kind,rates,side,price,qty){
  if(!(price>0&&qty>0))return null;
  const saved=rates[kind], keys=["commission","minimum",side];
  const values=keys.map(k=>saved[k]===""?exampleRates[kind][k]:Number(saved[k]));
  if(values.some(x=>!Number.isFinite(x)||x<0||x>10000))return null;
  const [commission,minimum,other]=values, amount=price*qty;
  const assumed=keys.some(k=>saved[k]==="");
  return {value:publicQuotes.roundedPrice(Math.max(minimum,amount*commission/10000)+amount*other/10000,2),
    mode:assumed?"example":"estimate"};
}
function feeEstimate(target,clause,rates){
  const side=feeSides[orderInput(clause,"action").value];
  const price=inputNumber(orderInput(clause,"orderPrice").value), qty=inputNumber(orderInput(clause,"orderQty").value);
  if(!(price>0&&qty>0))return {message:"填入执行价和份额后估算手续费"};
  const kind=targetKind(target);
  if(!side){
    const buy=estimatedPlanFee(kind,rates,"buy",price,qty), sell=estimatedPlanFee(kind,rates,"sell",price,qty);
    return {message:buy&&sell?(buy.mode==="example"||sell.mode==="example"?"示例费率 · ":"")+"买入 ¥"+buy.value+" / 卖出 ¥"+sell.value+"。选择买卖动作后填入对应金额。":"请核对券商费率"};
  }
  const fee=estimatedPlanFee(kind,rates,side,price,qty);
  return fee?{...fee,message:(fee.mode==="example"?"示例费率估算":"按券商费率估算")+" · 单笔"+(side==="buy"?"买入":"卖出")}:{message:"请核对券商费率"};
}
function planFeeKey(target,clause,rates){
  const kind=targetKind(target);
  return JSON.stringify([targetInput(target,"symbol").value.trim(),kind,rates[kind],
    ...["action","orderPrice","orderQty"].map(k=>orderInput(clause,k).value.trim())]);
}
function planRiskEstimate(target,clause,rates){
  const side=feeSides[orderInput(clause,"action").value];
  const cost=inputNumber(targetInput(target,"riskBase").value);
  const base=side==="buy"?inputNumber(orderInput(clause,"orderPrice").value):cost??inputNumber(targetInput(target,"reference").value);
  const stop=inputNumber(orderInput(clause,"stopPrice").value), qty=inputNumber(orderInput(clause,"orderQty").value);
  if(!(base>0&&stop>0&&qty>0))return null;
  const exit=estimatedPlanFee(targetKind(target),rates,"sell",stop,qty);
  const entry=side==="buy"?inputNumber(orderInput(clause,"orderFee").value):0;
  const loss=(base-stop)*qty;
  const fees=exit&&entry!==null?Number(exit.value)+entry:null;
  return {base,stop,qty,loss,fees,netLoss:fees===null?null:Math.max(0,loss+fees),assumed:exit?.mode==="example"||clause.dataset.feeMode==="example"&&side==="buy",
    basis:side==="buy"?"计划买入价":cost>0?"持仓风险基准":"计划日前收"};
}
function showPlanRisk(target,clause,rates){
  const node=clause.querySelector("[data-risk-summary]"), risk=planRiskEstimate(target,clause,rates);
  if(!risk){node.textContent="填入止损情景价和份额后估算止损风险。买入按计划执行价，持仓按前收或自填基准。";return;}
  const budget=inputNumber(targetInput(target,"budget").value);
  node.textContent="止损情景 · "+risk.basis+" "+risk.base+" 元 × "+risk.qty+" 份，止损价 "+risk.stop+" 元 · "+
    (risk.loss>=0?"价差亏损 ¥"+risk.loss.toFixed(2):"价差盈利 ¥"+(-risk.loss).toFixed(2))+" · "+
    (risk.fees===null?"手续费待核":"预计手续费 ¥"+risk.fees.toFixed(2)+(risk.assumed?"（示例费率）":"")+" · 预计亏损 ¥"+risk.netLoss.toFixed(2))+
    (budget!==null&&risk.netLoss!==null?(risk.netLoss>budget?" · 超过自定上限":" · 在自定上限内"):"");
}
function refreshTargets(){
  const targets=$("#targets");if(!targets)return;
  if(voiceSession&&!voiceSession.input.isConnected)cancelVoice();
  addVoiceControls();
  const rates=feeRates($("#editor"));
  for(const [n,target] of Array.from(targets.children).entries()){
    target.querySelector(".target-number").textContent=n+1;
    const remove=target.querySelector('[data-act="target-remove"]');
    if(remove)remove.disabled=targets.children.length===1;
    const copy=target.querySelector('[data-act="clause-copy"]');if(copy)copy.disabled=!n;
    const guide=targetQuotes.get(target);
    target.querySelector('[data-act="plan-guide-apply"]').disabled=!guide?.suggestion||guide.applied===true;
    const clauses=target.querySelector(".target-clauses");
    for(const [i,clause] of Array.from(clauses.children).entries()){
      clause.querySelector(".clause-number").textContent=i+1;
      clause.querySelector('[data-act="clause-remove"]').disabled=clauses.children.length===1;
      updateOrderPrices(target,clause);
      const fee=orderInput(clause,"orderFee"), estimate=feeEstimate(target,clause,rates);
      const old=savedClauseFees.get(clause);
      const keep=old&&old.key===planFeeKey(target,clause,rates);
      if(!clause.dataset.manualFee)fee.value=keep?old.value:estimate.value??"";
      clause.dataset.feeMode=clause.dataset.manualFee?"manual":keep?old.mode:estimate.mode||"";
      clause.querySelector("[data-fee-hint]").textContent=clause.dataset.manualFee?"手动填写":keep&&old.value?"已保存的手续费估算":estimate.message;
      showPlanRisk(target,clause,rates);
    }
  }
}
function addTarget(symbol=""){
  const targets=$("#targets");
  const next=Math.max(-1,...Array.from(targets.children,t=>Number(t.dataset.target)))+1;
  targets.insertAdjacentHTML("beforeend",planTarget(next,{symbol}));
  refreshTargets();if(symbol)void loadPlanReference(targets.lastElementChild);return targets.lastElementChild;
}
function readClauses(target,includeOrder=false) {
  const keys=includeOrder?[...clauseKeys,...orderKeys]:clauseKeys;
  return Array.from(target.querySelectorAll("[data-clause]"),c=>({
    ...Object.fromEntries(keys.map(k=>[k,orderInput(c,k).value.trim()])),...(includeOrder?{feeMode:c.dataset.feeMode}:{}),
  }));
}
function savePlanTemplate(templateName,clauses){
  if(!templateName)return;
  const old=state.templates.find(t=>t.name===templateName);
  replace(state.templates,{id:old?.id||uid(),name:templateName,clauses:clauses.map(c=>Object.fromEntries(clauseKeys.map(k=>[k,c[k]])))});
}
async function savePlanEdit(original,entry,date,basis,rates,form){
  const {values,clauses,origins,templateName}=entry, initial=editing.initialPlan;
  const identityChanged=date!==original.day||entry.raw.symbol!==initial.fields.symbol||basis!==original.basis;
  if(identityChanged&&state.trades.some(t=>t.plan===original.id))throw Error("这份计划已关联成交，交易日、标的和记录性质需保持一致。");
  const structureChanged=clauses.length!==initial.clauses.length||origins.some((i,j)=>i!==j);
  const changed=identityChanged||structureChanged||planFields.some(k=>entry.raw[k]!==initial.fields[k])||
    clauses.some((c,j)=>[...clauseKeys,...orderKeys,"feeMode"].some(k=>c[k]!==initial.clauses[j]?.[k]));
  if(!changed&&!templateName){
    $("#dialog").close();
    toast("计划内容没有变化");
    return;
  }
  const {planHistory=[],...snapshot}=original;
  let needsReview=identityChanged||structureChanged;
  const current=clauses.map((c,j)=>{
    const prior=original.clauses[origins[j]], atOpen=initial.clauses[origins[j]];
    const unchanged=prior&&atOpen&&!identityChanged&&clauseKeys.every(k=>c[k]===atOpen[k])&&
      evaluatedOrderFields.every(k=>inputNumber(c[k])===inputNumber(atOpen[k]));
    if(!unchanged)needsReview=true;
    return {...prior,...c,status:unchanged?prior.status||"待复核":"待复核",evidence:unchanged?prior.evidence||"":""};
  });
  const updated={...original,...values,day:date,basis,perClausePrices:true,editedAt:stamp(),
    planHistory:[...planHistory,snapshot],clauses:current};
  if(needsReview){delete updated.deviation;delete updated.improve;}
  const planIndex=state.plans.indexOf(original), templates=state.templates.slice(), oldRates=state.feeRates;
  const submit=form.querySelector('button[type="submit"]');
  submit.disabled=true;
  if(changed){state.plans[planIndex]=updated;state.feeRates=rates;}
  savePlanTemplate(templateName,current);
  try{await storeState();}
  catch{
    if(changed){state.plans[planIndex]=original;state.feeRates=oldRates;}
    state.templates=templates;
    throw Error("计划修改暂未保存，可以重试。");
  }finally{submit.disabled=false;}
  if($("#editor")!==form)return;
  $("#dialog").close();
  day=date;
  render();
  toast(changed?"计划已更新，旧版本已保留":"已保存计划模板");
}
function renderPlanGuide(target,failed=false){
  const request=targetQuotes.get(target), q=request?.data;
  const guide=target.querySelector("[data-plan-guide]"), apply=target.querySelector('[data-act="plan-guide-apply"]');
  const current=()=>targetInput(target,"symbol").value.trim()===request?.symbol&&$("#editor")?.elements.day.value===request?.date;
  if(!q||!current()){
    guide.textContent=failed?"行情暂未核实，补上证券代码后可重试。":request?.symbol?"正在读取该标的资料…":"选择持仓或输入代码后，读取标的行情。";
    apply.disabled=true;
    return;
  }
  const bars=q.history.filter(x=>x[0]<=q.date&&Number(x[3])>0&&Number(x[4])>0).sort((a,b)=>a[0].localeCompare(b[0]));
  const recent=bars.slice(-3), last=recent.at(-1);
  if(!last){guide.textContent=q.name+" 暂缺可核实的日线，当前可用前收换算。";apply.disabled=true;return;}
  const holding=planHoldings(request.date).find(p=>planSymbolCode(p.symbol,p.code)===q.code||planSymbolLabel(p.symbol)===planSymbolLabel(q.name));
  const low=Math.min(...recent.map(x=>Number(x[4]))).toFixed(q.digits), high=Number(last[3]).toFixed(q.digits);
  const close=Number(last[2]).toFixed(q.digits), own=last[8]!==""&&Number.isFinite(Number(last[8]))?Number(last[8]):null;
  const compare=last[0]===q.date&&Number.isFinite(request.benchmark)&&own!==null?own-request.benchmark:null;
  const stronger=compare!==null&&compare>0;
  const planName=q.name===q.code?request.symbol:q.name;
  const plusThree=bars.length>=4&&Number(bars.at(-4)[2])>0?100*(Number(last[2])/Number(bars.at(-4)[2])-1):null;
  const prevVolume=Number(bars.at(-2)?.[5]), lastVolume=Number(last[5]);
  const above=(stronger?"延续相对强势，":"出现修复信号，")+"一根 5 分钟 K 线收在 "+high+" 元上方";
  const below="一根 5 分钟 K 线收在 "+low+" 元下方（最近 "+recent.length+" 个交易日低点）";
  const context=[planName+" · "+last[0],"日线最新价 "+close+" 元"+(own===null?"":"（"+percent(own)+"）"),
    compare===null?"同日上证数据待核":"上证 "+percent(request.benchmark)+"，相对 "+(compare>0?"+":"")+compare.toFixed(2)+" 个百分点",
    plusThree===null?"":"近 3 个交易日 "+percent(plusThree),prevVolume>0&&lastVolume>0?"日线成交量为前一日的 "+(lastVolume/prevVolume).toFixed(2)+" 倍":"",
    holding?"本机持仓快照 "+holding.day+" · "+holding.qty+" 股 / 份":""].filter(Boolean).join(" · ");
  request.suggestion=[
    {condition:planName+" "+above,action:"观察",mode:"允许操作",timing:"开盘后观察完整的 5 分钟 K 线，同时核对板块和上证是否同步走强",invalid:"突破后下一根 5 分钟 K 线收回此前高点下方"},
    {condition:planName+" "+below,action:"观察",mode:"允许操作",timing:"以 5 分钟收线为准，记录是否放量，再复核持仓预案和可卖份额"},
    {condition:planName+" 到 14:45 仍在 "+low+" 至 "+high+" 元之间",action:"观察",mode:"允许操作",timing:"记录盘中区间与上证同步情况，复核前两条是否触发"}
  ];
  guide.innerHTML='<p>'+h(context)+'</p><p>'+h("上沿观察位 "+high+" 元 · 下沿观察位 "+low+" 元。近端价位用来检查强弱变化。")+'</p><ol class="bullets">'+
    request.suggestion.map(x=>'<li>'+h(x.condition)+"。"+h(x.timing)+'</li>').join("")+'</ol>';
  apply.disabled=request.applied===true;
}
function addPlanGuide(target){
  const request=targetQuotes.get(target), example=request?.suggestion;
  if(!example?.length||request.applied||request.symbol!==targetInput(target,"symbol").value.trim())return;
  const clauses=target.querySelector(".target-clauses");
  const first=readClauses(target,true)[0];
  if(clauses.children.length===1&&first.action==="观察"&&first.mode==="必须执行"&&
     ![first.condition,first.invalid,first.timing,...orderKeys.map(k=>first[k])].some(Boolean))clauses.replaceChildren();
  const next=Math.max(-1,...Array.from(clauses.children,c=>Number(c.dataset.clause)))+1;
  clauses.insertAdjacentHTML("beforeend",example.map((x,i)=>clauseFields(target.dataset.target,next+i,x)).join(""));
  request.applied=true;
  renderPlanGuide(target);
  refreshTargets();
  clauses.querySelector('[data-clause="'+next+'"] input').focus();
}
function planOrderSummary(c,budget){
  const parts=[c.orderPrice&&"计划执行价 ¥"+c.orderPrice,c.movePct&&"较前收 "+percent(c.movePct),c.orderQty&&"数量 "+c.orderQty,
    c.stopPrice&&"止损情景价 ¥"+c.stopPrice+(c.stopMovePct?"（较前收 "+percent(c.stopMovePct)+"）":""),c.orderFee&&"本笔手续费 ¥"+c.orderFee+(c.feeMode==="example"?"（示例费率）":"")].filter(Boolean);
  const entry=Number(c.orderPrice), stop=Number(c.stopPrice), qty=Number(c.orderQty);
  if(c.risk&&Number.isFinite(c.risk.netLoss)){
    parts.push("止损情景预计亏损 ¥"+c.risk.netLoss.toFixed(2)+"（含费用）"+(budget&&c.risk.netLoss>Number(budget)?" · 超过自定上限":""));
  }else if(!Object.hasOwn(c,"risk")&&feeSides[c.action]==="buy"&&stop>0&&stop<entry&&qty>0){
    const risk=(entry-stop)*qty+Number(c.orderFee||0);
    parts.push("至保护价价差×数量及本次费用 ¥"+risk.toFixed(2)+(budget&&risk>Number(budget)?" · 超过风险预算":""));
  }
  return parts.length?'<p class="hint">'+h(parts.join(" · "))+'</p>':"";
}
function planDetail(id,review) {
  const p=state.plans.find(x=>x.id===id); if(!p)return;
  const clauses=(plan,editable=false)=>plan.clauses.map((c,i)=>'<div class="full clause"><h3>'+h(c.condition)+' · '+h(c.action)+'</h3><p>'+
    h([c.mode,c.timing,c.invalid&&"提前取消："+c.invalid].filter(Boolean).join(" · "))+'</p>'+planOrderSummary(c,plan.budget)+
    (editable?'<div class="form-grid">'+select("status"+i,"执行结果",c.status,plansStatus)+field("evidence"+i,"证据 / 执行障碍",c.evidence)+'</div>':
      (c.status||c.evidence?'<p class="hint">'+h([c.status,c.evidence].filter(Boolean).join(" · "))+'</p>':""))+'</div>').join("");
  if(review){
    openModal("逐条复核 "+p.symbol,"plan-review",clauses(p,true)+select("deviation","主要操作偏差",p.deviation||"未归类",deviations)+area("improve","下次只改一件事",p.improve)+
      '<label class="full checkline"><input name="pin" type="checkbox"> 将改进动作加入反思</label>',id);
    return;
  }
  const versionTime=plan=>plan.editedAt||plan.created;
  const version=plan=>'<div class="form-grid"><div class="full">'+meta([plan.day,plan.symbol,plan.strategy,plan.basis].filter(Boolean).join(" · "))+'</div>'+
    clauses(plan)+'<div class="full">'+meta(plan.perClausePrices?
    [plan.reference&&"前收参考 ¥"+plan.reference,plan.riskBase&&"持仓风险基准 ¥"+plan.riskBase,plan.budget&&"自定风险上限 ¥"+plan.budget].filter(Boolean).join(" · "):
    "计划价 "+(plan.price||"—")+" · 止损价 "+(plan.stop||"—")+" · 数量 "+(plan.qty||"—")+" · 预算 "+(plan.budget||"—")+
    (plan.fee?" · 手续费 ¥"+plan.fee:""))+
    (plan.deviation&&plan.deviation!=="未归类"?'<p>'+h(plan.deviation)+'</p>':"")+(plan.improve?'<p class="pre">'+h(plan.improve)+'</p>':"")+'</div></div>';
  const history=p.planHistory||[];
  openModal((history.length?"计划版本 · ":"原始计划 · ")+p.symbol,"",
    meta((history.length?"当前版本 · ":"提交于 ")+versionTime(p))+version(p)+
    history.map((old,i)=>'<details class="list-row"><summary>'+h((i===0?"原始计划":"历史版本 "+i)+" · "+versionTime(old))+'</summary>'+version(old)+'</details>').reverse().join("")+
    (p.archivedAt?"":'<div class="actions">'+button("编辑计划","plan-edit",p.id)+'</div>'));
}
function tradeForm(t, planId="") {
  const p=state.plans.find(x=>x.id===planId);
  const list=[["","计划缺失"],...onDay(state.plans).filter(x=>x.basis!=="计划缺失"&&(!x.archivedAt||x.id===t?.plan)).map(x=>[x.id,x.symbol+" · "+x.strategy+" · "+x.created+(x.archivedAt?" · 已删除":"")])];
    openModal(t?.imported?"填写交易依据与反思":t?"编辑成交":"记录成交","trade",(t?.imported?'<div class="full">'+meta([t.symbol,t.time,t.side,t.qty+" @ "+t.price].join(" · "))+'</div>'+select("plan","关联当日事前计划",t.plan||"",list):
      field("symbol","标的",t?.symbol||p?.symbol||"",{required:true})+field("time","成交时间",t?.time||"",{type:"time",required:true})+
    select("side","实际操作",t?.side||"买入",["买入","卖出"])+select("plan","关联当日事前计划",t?.plan||planId,list)+
    num("qty","成交数量",t?.qty,0.000001,'required')+num("price","实际成交价",t?.price,0.000001,'required')+num("fee","费用合计",t?.fee)+num("pnl","含费净盈亏（已核实再填）",t?.pnl,null)+
    select("settlement","交割状态",t?.settlement||"待交割",["待交割","已核实"]))+area("reason","入场 / 离场依据",t?.reason)+area("reflection","操作反思",t?.reflection),t?.id);
}
function expectationFields(r){
  return area("expect","下一交易日的预期",r.expect)+
    field("target","预期验证交易日",r.target||marketNewsFeed.nextTradingDay(day),{type:"date"})+
    '<div class="fee-caption">'+button("填入下一交易日","review-next-day","","link")+'</div>'+
    area("signal","验证信号与观察时点",r.signal)+area("invalid","什么现象会让我改判",r.invalid);
}
function reviewForm(expectationOnly=false) {
  const r=state.reviews[day]||{};
  if(expectationOnly){
    openModal("编辑下一交易日预期","review-expect",'<p class="hint full">'+h(day)+(r.sealed?" · 修改保存后会保留原锁定版本。":"")+'</p>'+
      expectationFields(r),day);
    return;
  }
  openModal("填写市场复盘","review",field("reviewDate","复盘日期",day,{type:"date",required:true,disabled:!!state.reviews[day],full:true})+
    field("style","赚钱效应 / 风格",r.style)+field("theme","主要题材",r.theme)+
    field("profitThemes","赚钱题材（用顿号分隔）",reviewStats.themeInput(r),{full:true})+
    field("phase","大盘情绪",r.phase)+field("sectorPhase","板块情绪",r.sectorPhase)+field("age","题材持续到第几天",r.age)+field("leaders","龙头与中军",r.leaders)+field("yesterday","昨日题材反馈",r.yesterday)+field("high","情绪高标和连板",r.high)+
    area("observation","今日观察",r.observation)+area("discovery","新发现 / 热点",r.discovery)+
    (r.sealed?'<div class="full">'+meta("次日预期原文已锁定。")+'</div>':expectationFields(r)),day);
}
function nextDate(d) {const date=new Date(d+"T00:00:00Z");date.setUTCDate(date.getUTCDate()+1);return date.toISOString().slice(0,10);}
function followingWeekday(d) {
  let date=nextDate(d);
  while([0,6].includes(new Date(date+"T00:00:00Z").getUTCDay()))date=nextDate(date);
  return date;
}
function planDate(){
  if(day>today)return day;
  let date=stamp().slice(-5)>="15:00"?nextDate(today):today;
  while([0,6].includes(new Date(date+"T00:00:00Z").getUTCDay()))date=nextDate(date);
  return date;
}
function shiftDay(d,offset) {return new Date(Date.parse(d+"T00:00:00Z")+offset*86400000).toISOString().slice(0,10);}
function monday(d) {return shiftDay(d,-((new Date(d+"T00:00:00Z").getUTCDay()+6)%7));}
function weekLabel(d) {const a=monday(d);return a.slice(5)+" 至 "+shiftDay(a,6).slice(5);}
function weekTraining() {
  return state.weeklyTraining[monday(day)]||{title:"按事前条件执行买卖",detail:state.training||"下单前确认触发条件。盘后核对是否提前、延误或方向相反。",route:"trades"};
}
function weeklyReview() {
  const a=monday(day), dates=Array.from({length:7},(_,i)=>shiftDay(a,i));
  const rows=dates.flatMap((d,i)=>{
    const r=state.reviews[d], m=state.market[d];
    if(i>=5&&!r&&!m)return [];
    return [[button(d,"review-day",d,"link"),val([r?.phase,r?.sectorPhase].filter(Boolean).join(" / ")),val(r?.style),val(r?.theme),val(r?.leaders),val(r?.discovery),r?.expect?pill(r.result||"待验证"):"—"]];
  });
  return card("一周市场对照 · "+weekLabel(day),'<div class="weekly-table">'+table(["日期","大盘 / 板块情绪","赚钱效应","主要题材","龙头 / 中军","新发现","预期验证"],rows)+'</div>'+
    '<div class="stack week-days">'+dates.filter(d=>state.reviews[d]).map(d=>{const r=state.reviews[d];return '<details><summary>'+h(d)+" · "+h(r.theme||r.phase||"市场观察")+'</summary><p class="pre">'+h([r.observation,r.expect&&"次日预期："+r.expect,r.signal&&"验证信号："+r.signal,r.invalid&&"失效条件："+r.invalid,r.evidence&&"实际证据："+r.evidence,r.lesson&&"改进："+r.lesson].filter(Boolean).join("\n"))+'</p></details>';}).join("")+'</div>',
    '<div class="actions">'+button("上一周","week-shift","-7")+button("下一周","week-shift","7")+'</div>');
}
function reviewHistory(r){
  return r?.history?.length?'<details class="list-row"><summary>历史锁定版本（'+r.history.length+'）</summary>'+r.history.map(x=>'<div class="list-row">'+meta(x.sealed+' · '+x.target)+'<p class="pre">'+h([x.expect,x.signal,x.invalid,x.result,x.evidence].filter(Boolean).join("\n"))+'</p></div>').join("")+'</details>':"";
}
function archiveReview(r) {
  const {target,expect,signal,invalid,sealed,result,evidence,lesson}=r;
  (r.history??=[]).push({target,expect,signal,invalid,sealed,result,evidence,lesson});
  delete r.sealed;
}
function indexRows(m) {
  const index=(aliases)=>m.indices.find(([name])=>aliases.includes(name));
  const format=(xs)=>xs.map(x=>'<span class="'+pctClass(x)+'">'+percent(x)+'</span>').join(" / ");
  return [["上证指数 / 深证成指",[["上证指数","沪指"],["深证成指","深成指"]]],["科创板指数",[["科创板指数","科创综指"]]],["科创50",[["科创50","科创50指数"]]],["恒生科技指数",[["恒生科技指数","恒生科技"]]]].map(([name,aliases])=>{
    const values=aliases.map(index);
    return [name,values.map(x=>val(x?.[2])).join(" / "),format(values.map(x=>x?.[1]))];
  });
}
function threeDay(name, date, explicit) {
  if(explicit!==""&&explicit!=null&&Number.isFinite(Number(explicit)))return Number(explicit);
  const dates=Object.keys(state.market).filter(x=>x<=date).sort().slice(-3);
  if(dates.length!==3||dates.at(-1)!==date||new Set(dates.map(d=>state.market[d].source)).size!==1)return null;
  if(dates.some((d,i)=>i&&((Date.parse(d)-Date.parse(dates[i-1]))/86400000>3||
    (Date.parse(d)-Date.parse(dates[i-1]))/86400000>(new Date(d+"T00:00:00Z").getUTCDay()===1?3:1))))return null;
  const ret=dates.map(d=>state.market[d].sectors.find(x=>x[0]===name)?.[1]);
  if(ret.some(x=>x===""||x==null||!Number.isFinite(Number(x))))return null;
  return 100*(ret.reduce((a,b)=>a*(1+Number(b)/100),1)-1);
}
function chartSelection(){
  const months=chartMonth||day.slice(0,7), choices=watchlist().map(x=>[x.code,x.name]);
  for(const s of new Set(state.trends.map(x=>x.symbol)))choices.push(["file:"+s,s+"（导入）"]);
  const chosen=choices.some(x=>x[0]===chartSymbol)?chartSymbol:choices[0]?.[0]||"";
  return {month:months,choices,chosen,key:[chosen,months,"1m"].join("|")};
}
function calendarPage(){
  const {month,choices,chosen,key}=chartSelection();
  const label=choices.find(x=>x[0]===chosen)?.[1]||"";
  const first=month+"-01", offset=(new Date(first+"T00:00:00Z").getUTCDay()+6)%7;
  const data=barCache.get(key);
  const all=chosen.startsWith("file:")?state.trends.filter(x=>x.symbol===chosen.slice(5)):data?.points||[];
  const chartDays=new Set(all.map(x=>x.day));
  const tile=(d)=>{
    if(d.slice(0,7)!==month)return '<div class="calendar-cell out"></div>';
    const points=all.filter(x=>x.day===d);
    const weekday=new Date(d+"T00:00:00Z").getUTCDay();
    return '<div class="calendar-cell '+(d===day?"selected":"")+'" data-date="'+d+'"><div class="head">'+button(String(Number(d.slice(8))),"calendar-day",d,"link")+'</div>'+
      (points.length?'<button class="chart-cell-button" data-act="calendar-detail" data-id="'+d+'" aria-label="查看 '+d+' 量价详情">'+sparkline(points,chosen)+'</button>':
      '<span class="meta">'+(weekday===0||weekday===6?"周末":barTasks.has(key)?"读取中":"无分时数据")+'</span>')+'</div>';
  };
  return title("走势日历","自动读取关注标的的分时走势和成交量",'<div class="actions">'+button("管理关注","watch-edit")+button("刷新分时","bars-refresh","","primary")+'</div>')+
    '<div class="stack">'+card("图表设置",'<div class="form-grid">'+select("calendar-symbol","关注标的",chosen,choices.length?choices:[["","先添加关注标的"]])+
    '</div><p class="hint">'+h(barTasks.has(key)?"正在读取分钟分时…":barIssues.get(key)||(chosen.startsWith("file:")?"来源：已导入的文件。":"来源："+(data?.source||"公开行情")+"。按分钟绘制价格和成交量，午休以竖线标记。历史分钟行情取决于公开源覆盖和本机缓存。"))+'</p>')+
    (chosen?card(h(month)+" · "+h(label),'<div class="calendar-scroll"><div class="calendar-grid">'+["一","二","三","四","五","六","日"].map(x=>'<div class="calendar-weekday">周'+x+'</div>').join("")+
    Array.from({length:Math.ceil((offset+Number(shiftDay(monthNext(month,1)+"-01",-1).slice(8)))/7)*7},(_,i)=>tile(shiftDay(first,i-offset))).join("")+'</div></div>'+
    meta("本月 "+[...chartDays].filter(d=>d.startsWith(month)).length+" 天有分时数据"),'<div class="actions">'+button("上个月","month-shift","-1")+button("下个月","month-shift","1")+'</div>'):
    card("分时记录",empty("添加一到两个长期关注的标的。")))+
    '<details class="card"><summary>导入历史分时（可选）</summary><div class="actions">'+button("导入分时数据","import-trend")+button("下载 CSV 格式示例","trend-template","","link")+'</div></details></div>';
}
function monthNext(month,n){
  const [y,m]=month.split("-").map(Number);
  return new Date(Date.UTC(y,m-1+n,1)).toISOString().slice(0,7);
}
function sparkline(points,symbol,detail=false) {
  const hk=symbol.startsWith("hk"), open=570, amEnd=hk?720:690, pmStart=780, close=hk?960:900;
  const session=(t)=>t>=open&&t<=close&&(t<=amEnd||t>=pmStart);
  const xs=points.map(x=>{
    const seconds=clockSeconds(x.time);
    return {...x,t:seconds===null?-1:seconds/60,price:Number(x.price),volume:hasSortValue(x.volume)?Number(x.volume):null};
  }).filter(x=>session(x.t)&&Number.isFinite(x.price)&&x.price>0).sort((a,b)=>a.t-b.t);
  if(!xs.length)return '<span class="meta">无可绘制点位</span>';
  const previous=xs.find(x=>Number(x.previous)>0)?.previous;
  const base=Number(previous||xs[0].price), pct=(price)=>100*(price/base-1);
  const max=Math.max(.05,...xs.map(x=>Math.abs(pct(x.price))));
  const width=480, left=detail?42:5, right=detail?24:5, span=width-left-right;
  const minutes=amEnd-open+close-pmStart;
  const xpos=(t)=>left+(t<=amEnd?t-open:t-open-(pmStart-amEnd))/minutes*span;
  const mid=xpos(amEnd), priceY=(x)=>53-pct(x.price)/max*44;
  const path=xs.map(x=>xpos(x.t).toFixed(2)+","+priceY(x).toFixed(2)).join(" ");
  const change=pct(xs.at(-1).price), gradient="price-"+uid();
  const drawing=xs.length>1?'<defs><linearGradient id="'+gradient+'" x1="0" x2="0" y1="9" y2="97" gradientUnits="userSpaceOnUse">'+
    '<stop offset="50%" class="minute-rise-stop"/><stop offset="50%" class="minute-fall-stop"/></linearGradient></defs>'+
    '<polyline class="minute-price" style="stroke:'+(xs.every(x=>x.price===base)?"var(--muted)":"url(#"+gradient+")")+'" points="'+path+'"/>':
    '<circle class="'+(pctClass(change)||"flat")+'" cx="'+xpos(xs[0].t).toFixed(2)+'" cy="'+priceY(xs[0]).toFixed(2)+'" r="2"/>';
  const peak=Math.max(0,...xs.map(x=>x.volume||0));
  const barWidth=Math.max(0.6,span/minutes*.83);
  const bars=peak>0?xs.map((x,i)=>{
    const height=(x.volume||0)/peak*33;
    const color="volume-"+(pctClass(x.price-(xs[i-1]?.price??base))||"flat");
    return height>0?'<rect class="'+color+'" x="'+(xpos(x.t)-barWidth/2).toFixed(2)+'" y="'+(138-height).toFixed(2)+'" width="'+barWidth.toFixed(2)+'" height="'+height.toFixed(2)+'"/>':"";
  }).join(""):"";
  const labels=detail?'<g class="minute-label"><text x="'+left+'" y="155">09:30</text><text x="'+mid.toFixed(2)+'" y="155" text-anchor="middle">午休</text><text x="'+(width-right)+'" y="155" text-anchor="end">'+(hk?"16:00":"15:00")+'</text><text x="0" y="57">'+h(base)+'</text><text x="0" y="130">成交量</text></g>':"";
  return '<svg class="spark minute-chart" viewBox="0 0 480 '+(detail?162:143)+'" role="img" aria-label="分时量价，零轴上方为红，下方为绿，午休为竖线"><line class="zero" x1="'+left+'" y1="53" x2="'+(width-right)+'" y2="53"/><line class="lunch-marker" x1="'+mid.toFixed(2)+'" y1="5" x2="'+mid.toFixed(2)+'" y2="139"/>'+drawing+bars+labels+'</svg>'+
    meta(percent(change)+(previous?"":" · 首点基准")+(bars?"":" · 无成交量")+(detail?" · 截至 "+xs.at(-1).time+" · "+xs.length+" 个分时点":""));
}
const marketCacheAge=10*60*1000;
const poolCoverage=[
  ["涨停","涨停股池未返回本交易日","marketUp"],
  ["跌停","跌停股池未返回本交易日","marketDown"],
  ["触及涨停后打开","涨停开板股池未返回本交易日"]
];
function preservePools(current,previous){
  if(!previous)return;
  const prior=previous.pool||[];
  for(const [status,warning,total] of poolCoverage){
    if(!current.warnings.includes(warning))continue;
    const saved=prior.filter(row=>row[2]===status);
    if(!saved.length&&!(total&&hasSortValue(previous[total])))continue;
    current.pool.push(...saved);
    if(total)current[total]=previous[total];
    if(status==="涨停"&&saved.length)current.ladder=previous.ladder||[];
  }
  const byKey=new Map(prior.map(row=>[row[2]+"|"+roleKey(row),row]));
  for(const row of current.pool){
    const old=byKey.get(row[2]+"|"+roleKey(row));
    if(!row[3]&&old?.[3]&&row[9]===old[9]){row[3]=old[3];row[11]=old[11]||"";}
    if(old?.[5])row[5]=old[5];
  }
}
async function refreshHistoricalPools(){
  if(state.demo)return;
  const original=state, now=chinaDate(), selected=day;
  const dates=Object.keys(state.publicMarket||{}).sort().reverse().filter(d=>d<now&&d!==selected&&
    marketNewsFeed.tradingDay(d)&&!historicalPoolChecks.has(d)&&!marketTasks.has(d)&&
    state.publicMarket[d].warnings?.some(w=>poolCoverage.some(([,warning])=>w===warning))).slice(0,6);
  dates.forEach(d=>historicalPoolChecks.add(d));
  for(const date of dates){
    try{
      const limits=await publicQuotes.limitPools(date);
      if(state!==original)return;
      if(limits.warnings.length===poolCoverage.length||marketTasks.has(date))continue;
      const previous=state.publicMarket?.[date];
      if(!previous)continue;
      preservePools(limits,previous);
      const warnings=previous.warnings.filter(w=>!poolCoverage.some(([,warning])=>w===warning));
      state.publicMarket[date]={...previous,...limits,warnings:[...warnings,...limits.warnings]};
      await storeState();
      if(page==="market")render();
    }catch{ /* Keep the saved snapshot when the source is unavailable. */ }
  }
}
async function refreshMarket(force=false){
  const date=day, old=state.publicMarket?.[date], watch=marketWatch(date), selection=marketBoardSelection(date);
  if(!force&&(marketIssues.has(date)||old?.sortFieldsVersion===8&&Date.now()-old.loadedAt<marketCacheAge&&
    watch.every(w=>old.sectorTrends?.some(t=>t.code===w.code))&&selection.every(x=>old.requestedSectorCodes?.includes(x.code))))return;
  if(marketTasks.has(date))return;
  const now=chinaDate();
  if(date>now||!marketNewsFeed.tradingDay(date)){
    marketIssues.set(date,date>now?"这个交易日尚未到来。":"当日休市，请选择一个交易日。");
    if(page==="market")render();
    return;
  }
  const task=publicQuotes.market(date,watch,selection);
  marketTasks.set(date,task);marketIssues.delete(date);
  if(page==="market")render();
  try{
    const newMarket=await task;
    preservePools(newMarket,old||state.market[date]);
    for(const {code} of selection)if(!newMarket.customSectorRows[code]&&old?.customSectorRows?.[code])newMarket.customSectorRows[code]=old.customSectorRows[code];
    if(newMarket.change===""&&hasSortValue(old?.change)&&newMarket.turnover===old.turnover){
      Object.assign(newMarket,{change:old.change,turnoverPriorDay:old.turnoverPriorDay});
      newMarket.warnings=newMarket.warnings.filter(x=>x!=="成交额环比待核");
    }
    if(old&&[old.up,old.flat,old.down].every(hasSortValue)&&![newMarket.up,newMarket.flat,newMarket.down].every(hasSortValue)){
      Object.assign(newMarket,{up:old.up,flat:old.flat,down:old.down});
      newMarket.warnings=newMarket.warnings.filter(x=>x!=="历史涨跌家数暂不可用");
    }
    if(old?.sectors?.length&&(!newMarket.sectors.length||old.sectorsFromDayQuote&&!newMarket.sectorsFromDayQuote)){
      newMarket.sectors=old.sectors;
      newMarket.sectorsFromDayQuote=old.sectorsFromDayQuote;
      const trends=new Map((old.sectorTrends||[]).map(x=>[x.code,x]));
      for(const trend of newMarket.sectorTrends)if(!trends.has(trend.code)||Object.values(trend.periods).some(x=>x.change!=null))trends.set(trend.code,trend);
      newMarket.sectorTrends=[...trends.values()];
      newMarket.warnings=newMarket.warnings.filter(x=>x!=="板块行情暂不可用");
    }
    const roles=new Map((state.market[date]?.pool||[]).filter(x=>x[5]).map(x=>[x[0],x[5]]));
    newMarket.pool.forEach(x=>{if(roles.has(x[0]))x[5]=roles.get(x[0]);});
    const records={...state.publicMarket,[date]:newMarket};
    const oldDates=Object.keys(records).filter(d=>d!==date&&!records[d].pool?.length).sort((a,b)=>records[b].loadedAt-records[a].loadedAt).slice(25);
    oldDates.forEach(d=>delete records[d]);
    state.publicMarket=records;
    try{await storeState();}catch{toast("行情已加载，但无法保存缓存。");}
    if(force)toast((newMarket.warnings.length?"已更新部分行情 · ":"已更新公开行情 · ")+date);
  }catch(e){marketIssues.set(date,e.message||"公开行情暂不可用。");}
  finally{marketTasks.delete(date);if(["market","today","review"].includes(page)&&day===date)render();}
}
async function refreshBars(force=false){
  const c=chartSelection();
  const currentMonth=chinaDate().slice(0,7);
  if(!c.chosen||c.chosen.startsWith("file:")||c.month>currentMonth||barTasks.has(c.key))return;
  const existing=barCache.get(c.key), now=stamp().slice(-5);
  const withinSession=latestWeekday(chinaDate())===chinaDate()&&((now>="09:30"&&now<="12:00")||(now>="13:00"&&now<="16:00"));
  const refreshAge=withinSession?55*1000:marketCacheAge;
  if(!force&&((barIssues.has(c.key)&&!withinSession)||existing&&(existing.complete||Date.now()-existing.at<refreshAge)))return;
  barTasks.set(c.key,true);barIssues.delete(c.key);
  if(page==="calendar")render();
  try{
    const cacheKey="quotes:bars:"+c.key;
    const saved=existing||await localData.db("get",cacheKey).catch(()=>null);
    if(saved)barCache.set(c.key,saved);
    if(force||!saved||(!saved.complete&&Date.now()-saved.at>=refreshAge)){
      const {points,source}=await publicQuotes.candles(c.chosen,c.month);
      const merged=new Map((saved?.points||[]).map(x=>[x.day+" "+x.time,x]));
      points.forEach(x=>merged.set(x.day+" "+x.time,x));
      const last=shiftDay(monthNext(c.month,1)+"-01",-1);
      const complete=c.month<currentMonth&&points.some(x=>x.day>=shiftDay(last,-4));
      const record={points:[...merged.values()],source,at:Date.now(),complete};
      barCache.set(c.key,record);await localData.db("put",cacheKey,record).catch(()=>{});
    }
    if(force)toast("分时数据已更新");
  }catch(e){
    barIssues.set(c.key,e.message||"分时数据暂不可用。");
    const cached=barCache.get(c.key)||{points:[]};
    barCache.set(c.key,{...cached,at:Date.now(),retry:true});
  }finally{
    barTasks.delete(c.key);
    if(page==="calendar"&&chartSelection().key===c.key){
      render();
      if($("#dialog").open&&editing?.chartDay)calendarDetail(editing.chartDay);
    }
  }
}
function calendarDetail(date){
  const c=chartSelection(), stock=c.choices.find(x=>x[0]===c.chosen)?.[1]||"";
  const series=c.chosen.startsWith("file:")?state.trends.filter(x=>x.symbol===c.chosen.slice(5)):barCache.get(c.key)?.points||[];
  const points=series.filter(x=>x.day===date);
  openModal(stock+" · "+date,"",points.length?'<div class="chart-detail"><h3>分时量价</h3>'+sparkline(points,c.chosen,true)+'</div>':empty("这一天暂无分钟分时数据。"));
  editing.chartDay=date;
}
function watchForm(){
  const list=watchlist();
  openModal("管理关注标的","watch",'<div class="full hint">最多关注两只。ETF 可直接填六位代码；沪深指数可填 sh / sz 加代码，行业板块填 BK 加四位代码。</div>'+
    [0,1].map(i=>field("name"+i,"关注名称",list[i]?.name,{attrs:'placeholder="例如：沪深300 ETF"'})+field("code"+i,"行情代码",list[i]?.code,{attrs:'placeholder="例如：510300 或 BK1326"'})).join(""));
}
const marketKeys=["up","flat","down","turnover","change","touched","marketUp","marketDown"];
function marketEdit() {
  const m=state.market[day]||{}, lines=(k)=>m[k]?.map(x=>x.join(" | ")).join("\n")||"";
  openModal("录入行情快照","market",field("source","来源",m.source,{required:true})+field("updated","行情时间",m.updated)+
    num("up","上涨家数",m.up)+num("flat","平盘家数",m.flat)+num("down","下跌家数",m.down)+num("turnover","成交额（万亿）",m.turnover)+num("change","成交额环比（%）",m.change,null)+num("touched","触及涨停总数",m.touched)+num("marketUp","收盘涨停总数",m.marketUp)+num("marketDown","收盘跌停总数",m.marketDown)+
    area("indices","指数｜每行：名称 | 涨跌幅% | 点位（选填）",lines("indices"))+area("sectors","板块｜名称 | 涨跌幅% | 涨停数 | 跌停数 | 有效成分数 | 领涨股 | 三日涨幅% | 成交额（元） | 上涨家数 | 下跌家数",lines("sectors"))+
    area("ladder","连板梯队｜每行：板数 | 家数",lines("ladder"))+area("pool","股池｜标的 | 板块 | 状态 | 首次触及 | 连续天数 | 角色 | 开板次数 | 代码 | 涨跌幅% | 收盘价 | 成交额（元）",lines("pool")));
}
function validateMarket(m) {
  const finite=(x)=>x!==""&&x!=null&&Number.isFinite(Number(x));
  if(!m||typeof m.source!=="string"||!m.source.trim())throw Error("请输入行情来源。");
  for(const k of marketKeys)if(m[k]!==undefined&&m[k]!==""&&(!finite(m[k])||(k!=="change"&&Number(m[k])<0)))throw Error("请核对行情数字。");
  const specs={indices:[2,3],sectors:[5,10],ladder:[2,2],pool:[5,12]};
  for(const [k,[min,max]] of Object.entries(specs)){
    m[k]??=[];
    if(!Array.isArray(m[k])||m[k].some(r=>!Array.isArray(r)||r.length<min||r.length>max||!String(r[0]).trim()||!r.every(v=>v==null||["string","number"].includes(typeof v))))throw Error("请检查 "+({indices:"指数",sectors:"板块",ladder:"连板梯队",pool:"股池"}[k])+" 的每行字段。");
  }
  const optional=(v,validate)=>v==null||v===""||finite(v)&&validate(Number(v));
  const nonnegative=(n)=>n>=0, count=(n)=>Number.isInteger(n)&&n>=0, any=()=>true;
  if(m.indices.some(x=>!optional(x[1],any)||!optional(x[2],nonnegative))||
    m.sectors.some(x=>!finite(x[1])||x.slice(2,5).some(n=>!optional(n,count))||!optional(x[6],any)||!optional(x[7],nonnegative)||!optional(x[8],count)||!optional(x[9],count))||
    m.ladder.some(x=>!x.every(n=>finite(n)&&count(Number(n))))||
    m.pool.some(x=>!Object.values(poolModes).includes(x[2])||!optional(x[4],count)||!optional(x[6],count)||!optional(x[8],any)||!optional(x[9],nonnegative)||!optional(x[10],nonnegative)))throw Error("请核对涨跌幅、家数、连板或股池状态。");
  return m;
}
function snapshotText(m) {
  if(!m)return "";
  const best=m.sectors.slice().sort((a,b)=>b[1]-a[1]).slice(0,3).map(x=>x[0]+" "+percent(x[1])+"（涨停 "+(x[2]??"—")+"）");
  const worst=m.sectors.filter(x=>Number(x[3])>0).sort((a,b)=>b[3]-a[3]).slice(0,3).map(x=>x[0]+" "+x[3]+" 只");
  const highest=m.ladder.length?Math.max(...m.ladder.map(x=>Number(x[0]))):null;
  return [best.length?"涨幅居前："+best.join("、"):"",highest?"最高 "+highest+" 连板。":"",worst.length?"板块跌停较多："+worst.join("、"):""].filter(Boolean).join("\n");
}
function download(name,data) {
  return downloadText(name,JSON.stringify(data,null,2),"application/json");
}
function downloadText(name,text,type) {
  if(desktop)return desktop.saveFile(name,text);
  const url=URL.createObjectURL(new Blob([text],{type}));
  const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
function inputFile(name) {return field(name,"选择 JSON 文件","",{type:"file",full:true,required:true,attrs:'accept=".json,application/json"'});}
function mergeReviewBackup(backup){
  const reviews=backup?.reviews;
  if(backup?.version!==1||!reviews||typeof reviews!=="object"||Array.isArray(reviews))throw Error("请选择旧版复盘台导出的 JSON 备份。");
  const entries=Object.entries(reviews);
  if(entries.some(([date,review])=>localData.dateKey(date)!==date||!review||typeof review!=="object"||Array.isArray(review)||
    review.history!=null&&(!Array.isArray(review.history)||review.history.some(x=>!x||typeof x!=="object"||Array.isArray(x)))))throw Error("备份中的市场复盘日期或历史版本格式有误。");
  const example=backup.demo?sample().reviews[demoDay]:null;
  const records=entries.filter(([date,review])=>!example||date!==demoDay||!Object.entries(example).every(([k,value])=>review[k]===value));
  if(!records.length)throw Error("这份备份没有正式市场复盘记录。");
  const added=records.filter(([date])=>!Object.hasOwn(state.reviews,date));
  Object.assign(state.reviews,Object.fromEntries(added));
  return {dates:added.map(([date])=>date).sort(),kept:records.length-added.length};
}
function restoreValid(x) {
  if(!x||x.version!==1||["plans","trades","positions","reminders","notes","cases"].some(k=>!Array.isArray(x[k])||x[k].some(r=>!r||typeof r!=="object")))throw Error("请选择由🔥A股复盘导出的完整备份。");
  if(!x.reviews||!x.market||Array.isArray(x.reviews)||Array.isArray(x.market)||x.plans.some(p=>!Array.isArray(p.clauses))||x.reminders.some(r=>!Array.isArray(r.events))||x.trades.some(t=>typeof t.time!=="string"))throw Error("备份结构不完整。");
  Object.values(x.market).forEach(validateMarket);
  return x;
}
function go(target) {
  if(location.hash==="#"+target)render();
  else location.hash=target;
}
function editReminder(id) {
  const r=state.reminders.find(x=>x.id===id)||{};
  openModal(id?"编辑反思":"新建反思","reminder",area("text","页首提醒语句",r.text,{required:true})+field("scene","同类情境如何识别",r.scene,{required:true})+field("action","下次应做的动作",r.action)+
    field("threshold","连续正确后解除的次数",r.threshold||6,{type:"number",attrs:'min="1" max="100" step="1"',required:true}),id);
}
function positionForm(id) {
  const p=state.positions.find(x=>x.id===id)||{};
  openModal(id?"编辑持仓":"添加持仓","position",field("symbol","标的",p.symbol,{required:true})+num("qty","股数 / 份额",p.qty,0,'required')+num("weight","仓位（%）",p.weight,0,'max="100"')+area("note","快照说明或计划",p.note),id);
}
const brokerReadRequest="请在完成本次市场复盘或交易复盘时，通过桌面东方财富的交易持仓页只读核对全部持仓，然后把核实的快照直接写入当前私有🔥A股复盘的「读取交易软件 → 粘贴读取结果」。请勿下单、撤单、转账或读取密码。只复制证券代码、名称、持仓数量和可核实的仓位百分比。请使用 JSON：{\"date\":\"YYYY-MM-DD\",\"capturedAt\":\"YYYY-MM-DDTHH:mm:ss+08:00\",\"source\":\"东方财富经典版\",\"positions\":[{\"code\":\"六位证券代码\",\"symbol\":\"证券名称\",\"qty\":100,\"weight\":12.5}]}。date 是读取当天的北京时间日期。仓位无法核实时留空。账户锁定或持仓只能看一部分时请告诉我，别保存零持仓。只有明确核实为空仓时才使用 positions:[] 和 emptyConfirmed:true。";
function brokerDialog(kind="position"){
  if(desktop&&["generic","copy"].includes(brokerClient)){
    brokerPreview=null;
    const trade=kind==="trade", copied=brokerClient==="copy";
    const exposure=trade?"成交":"持仓";
    const picker=select("broker-client","读取方式",brokerClient,Object.entries(brokerClients),{full:true});
    const content=picker+(copied?
      '<p class="full hint">在交易软件里复制带表头的'+exposure+'表格，回到这里粘贴。</p>'+area("broker-table","交易表格",""):
      '<p class="full hint">在交易软件里打开'+exposure+'查询页，再选择要读取的'+(desktop.platform==="windows"?"窗口。":"软件，首次读取需在 macOS 允许「辅助功能」。")+'</p>'+
      select("broker-target","已打开的交易软件","",[["","正在查找…"]],{full:true}))+
      (trade?field("broker-trade-date","成交日期（仅当表里无日期且所有成交同一天时填写）","",{type:"date",full:true,attrs:'max="'+chinaDate()+'"'}):"")+
      '<div class="actions full">'+button(copied?"检查表格":"读取"+exposure,"broker-read",kind,"primary")+
      (copied?"":button("刷新列表","broker-targets")+button("改用粘贴表格","broker-use-copy","","link"))+'</div>'+
      '<div class="full broker-result" data-kind="'+h(brokerStatusKind)+'"><p id="broker-sync-status" role="status">'+h(brokerStatus||(copied?"核对预览后保存。":"读取后先显示预览。"))+'</p><div id="broker-result-link"></div></div>'+
      '<div id="broker-preview" class="full"></div><div class="actions full">'+button("导入"+exposure+"文件","import-"+kind,"","link")+'</div>';
    openModal(trade?"读取实盘成交":"读取交易软件","",'<div class="form-grid">'+content+'</div>',kind,"");
    if(!copied)void loadBrokerTargets();
    return;
  }
  if(desktop){
    brokerPreview=null;
    const trade=kind==="trade", exposure=trade?"成交":"持仓";
    const path=brokerClient==="classic"?"交易 → "+exposure:"查询 → "+(trade?"当日成交或历史成交":"资金持仓");
    const permission=brokerClient==="classic"?"首次读取须允许「辅助功能」。":"优先读取表格文字。新版未提供文字时，在本机识别可见窗口，需允许「屏幕与系统音频录制」。";
    const actions='<div class="actions full">'+button(trade?"读取并导入成交":"读取"+exposure,"broker-read",kind,"primary")+
      (brokerClient==="modern"?button("打开东方财富新版","broker-show-modern"):"")+
      (brokerClient==="classic"||trade?button(brokerAutoEnabled()?"关闭自动同步":"启用自动同步","broker-auto",kind):"")+'</div>';
    const extra='<div class="actions full">'+button("导入"+exposure+"文件","import-"+kind,"","link")+'</div>';
    const picker=select("broker-client","交易软件",brokerClient,Object.entries(brokerClients),{full:true});
    const initial=brokerStatus||((brokerClient==="classic"||trade)&&brokerAutoEnabled()?"自动同步已开启。":trade?"读取后直接导入并生成逐笔点评。":"点击「读取持仓」开始。");
    const content=picker+
      '<p class="full hint">在'+h(brokerClients[brokerClient])+"登录证券账户，打开「"+h(path)+"」。"+h(permission)+'</p>'+actions+
      '<div class="full broker-result" data-kind="'+h(brokerStatusKind)+'"><p id="broker-sync-status" role="status">'+h(initial)+'</p><div id="broker-result-link"></div></div>'+
      '<div id="broker-preview" class="full"></div>'+extra+
      (trade?"":'<details class="full broker-paste"><summary>手动粘贴持仓快照</summary>'+area("positionPayload","持仓快照（JSON）","")+
        '<div class="form-actions"><button type="submit">保存粘贴的快照</button></div></details>');
    openModal(trade?"读取实盘成交":"读取交易软件",trade?"":"broker-position",trade?'<div class="form-grid">'+content+'</div>':content,kind,"");
    return;
  }
  openModal("读取交易软件","broker-position",'<p class="full hint">网页不能直接读取桌面证券账户。让 Codex 在复盘时只读查看已解锁的东方财富持仓页，即可把核实后的结果填进来。</p>'+
    '<div class="actions full">'+button("复制给 Codex 的读取请求","broker-copy")+button("导入券商文件","import-position","","link")+'</div>'+
    '<details class="full"><summary>查看读取请求</summary>'+area("brokerRequest","读取请求",brokerReadRequest,{attrs:"readonly"})+'</details>'+
    area("positionPayload","粘贴读取结果","",{required:true,attrs:'placeholder="粘贴 Codex 从交易软件核实的持仓快照（JSON）"'}),"","保存交易软件快照");
}
function readBrokerPayload(text,brokerSource=""){
  if(typeof text!=="string"||!text.trim())throw Error("请先粘贴持仓快照，再点「保存粘贴的快照」。");
  let payload;
  try{payload=JSON.parse(text);}catch{throw Error("粘贴的内容无法识别。请检查是否复制了完整的持仓快照。");}
  const {date,capturedAt,source,positions}=payload||{};
  const time=Date.parse(capturedAt);
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(String(capturedAt))||!Number.isFinite(time)||
    new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai"}).format(time)!==date)throw Error("请填写与实际读取时间一致的北京时间日期。");
  if(time>Date.now()+300000)throw Error("读取时间晚于现在，请核对快照时间。");
  if(!(brokerSource?source===brokerSource&&source.trim()&&source.length<=160:["东方财富经典版","东方财富","东方财富新版"].includes(source))||
    !Array.isArray(positions)||positions.length>500)throw Error("快照须包含交易软件来源和持仓列表。");
  if(!positions.length&&payload.emptyConfirmed!==true)throw Error("只有交易软件明确确认没有持仓时，才可保存空仓快照。");
  const codes=new Set(), rows=[];
  for(const row of positions){
    const code=String(row?.code??"").trim(), symbol=String(row?.symbol??"").trim(), qty=Number(row?.qty);
    const weight=row?.weight===null||row?.weight===""||row?.weight===undefined?"":Number(row.weight);
    if(!/^\d{5,6}$/.test(code)||!symbol||symbol.length>64||codes.has(code)||!Number.isFinite(qty)||qty<=0||
      weight!==""&&(!Number.isFinite(weight)||weight<0||weight>100))throw Error("请核对证券代码、名称、持仓数量与仓位。每个代码只填一行。");
    codes.add(code);rows.push({day:date,code,symbol,qty:String(qty),weight:String(weight),source});
  }
  return {date,source,capturedAt,label:new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai",dateStyle:"short",timeStyle:"short"}).format(time),rows};
}
function storeBrokerSnapshot(snapshot){
  const old=state.brokerSnapshots?.[snapshot.date];
  if(old&&Date.parse(old.capturedAt)>Date.parse(snapshot.capturedAt))throw Error("这份快照比已保存的读取结果早，已保留较新快照。");
  const existingIds=snapshot.partial?(old?.ids??positionsOn(snapshot.date).map(row=>row.id)):[];
  const ids=snapshot.rows.map(row=>{
    const existing=state.positions.find(p=>p.day===row.day&&(p.code===row.code||!p.code&&p.symbol===row.symbol));
    const usePriorWeight=snapshot.partial&&row.weight===""&&existing?.qty===row.qty&&Boolean(existing.weight);
    const position={...existing,...row,weight:usePriorWeight?existing.weight:row.weight,weightFromPrior:usePriorWeight,
      id:existing?.id||uid(),imported:true,importKey:row.day+"|"+row.code,note:existing?.note||""};
    replace(state.positions,position);return position.id;
  });
  state.brokerSnapshots={...state.brokerSnapshots,[snapshot.date]:{source:snapshot.source,capturedAt:snapshot.capturedAt,label:snapshot.label,
    ...(snapshot.carryoverFrom?{carryoverFrom:snapshot.carryoverFrom}:{}),
    ...(snapshot.partial?{checkedIds:ids}:{}),partial:snapshot.partial===true,ids:[...new Set([...ids,...existingIds])]}};
}
function priorCloseForCapture(captureDay,capturedAt,reviewDay){
  if(!marketNewsFeed.tradingDay(reviewDay)||marketNewsFeed.nextTradingDay(reviewDay)!==captureDay)return "";
  const clock=new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Shanghai",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(Date.parse(capturedAt));
  return clock<"09:15"?reviewDay:"";
}
function preserveBrokerName(name,previous,code){
  if(!previous||localData.brokerNameIncomplete(previous,code))return name;
  return localData.brokerNameIncomplete(name,code)||previous.includes("ETF")&&previous.startsWith(name)?previous:name;
}
function reportBroker(message,kind="notice",resultPage=""){
  brokerStatus=message;
  brokerStatusKind=kind;
  const status=$("#broker-sync-status"), link=$("#broker-result-link");
  if(status){
    status.textContent=message;status.parentElement.dataset.kind=kind;
    if(kind==="error")status.scrollIntoView({block:"nearest"});
  }
  if(link)link.innerHTML=resultPage?button(resultPage==="trades"?"查看盘后点评":"查看持仓快照","broker-show-result",resultPage,"link"):"";
}
async function loadBrokerTargets(){
  const picker=$('[name="broker-target"]');
  if(!picker)return;
  try{
    const targets=await desktop.listBrokerTargets();
    if(picker!==$('[name="broker-target"]'))return;
    picker.replaceChildren(new Option(targets.length?"请选择软件或窗口":"未找到可读窗口",""),...targets.map(target=>new Option(target.name,target.id)));
    picker.value=targets.some(target=>target.id===brokerTarget)?brokerTarget:"";
  }catch(error){if(picker===$('[name="broker-target"]'))reportBroker(error.message||"无法列出交易软件。","error");}
}
async function changeBrokerClient(id){
  if(!desktop||!Object.hasOwn(brokerClients,id)||id===brokerClient)return;
  const previous=brokerClient;
  brokerClient=id;
  const kind=$('[data-act="broker-read"]')?.dataset.id||"position";
  reportBroker("");brokerDialog(kind);
  try{await recordStore.setItem(brokerClientKey,id);}
  catch{if(brokerClient===id){brokerClient=previous;brokerDialog(kind);reportBroker("无法保存交易软件选择。","error");}}
}
async function openModernBrokerWindow(){
  try{
    if(!await desktop.openModernBroker())throw Error("未能切到东方财富新版。请从应用程序打开它。");
    reportBroker("在东方财富打开对应的查询页后，切回🔥A股复盘点「读取」。");
  }catch(error){reportBroker(error.message,"error");}
}
async function toggleBrokerSync(kind){
  try{
    const modern=brokerClient==="modern", next=!brokerAutoEnabled();
    await recordStore.setItem(modern?brokerModernAutoKey:brokerAutoKey,next?"on":"off");
    if(modern)brokerModernAuto=next;else brokerAuto=next;
    reportBroker(next?(modern?"在「计划与实盘」查看当天时，会自动读取东方财富新版打开的成交表。":"自动同步已开启。切回🔥A股复盘时会检查当前交易表。"):"自动同步已关闭。");
    const control=$('[data-act="broker-auto"]');
    if(control)control.textContent=next?"关闭自动同步":"启用自动同步";
    if(next)void syncBroker(true,kind);
  }catch{reportBroker("无法保存自动同步设置。","error");}
}
function brokerSecurityCode(row){
  const code=String(row.code??"").trim(), label=String(row.symbol??"").trim();
  if(row.lookupCode)return row.lookupCode;
  // Imported trades pad the code to six digits, but a saved Hong Kong code can still be the label.
  return /^\d{5}$/.test(label)&&code==="0"+label?label:code;
}
async function lookupBrokerNames(codes,retryNow=false){
  const wanted=[...new Set(codes)].filter(code=>/^\d{5,6}$/.test(code)&&!verifiedBrokerNames.has(code));
  const pending=wanted.filter(code=>!brokerNameRequests.has(code)&&(retryNow||(brokerNameRetryAt.get(code)||0)<=Date.now()));
  if(pending.length){
    const request=publicQuotes.securityNames(pending).then(names=>{
      for(const [code,label] of names)verifiedBrokerNames.set(code,label);
    }).catch(()=>{}).finally(()=>{
      const retry=Date.now()+120000;
      for(const code of pending){
        brokerNameRequests.delete(code);
        if(verifiedBrokerNames.has(code))brokerNameRetryAt.delete(code);
        else brokerNameRetryAt.set(code,retry);
      }
    });
    for(const code of pending)brokerNameRequests.set(code,request);
  }
  await Promise.all(new Set(wanted.map(code=>brokerNameRequests.get(code)).filter(Boolean)));
}
async function refreshStoredBrokerNames(){
  if(!desktop||state.demo||checkingStoredBrokerNames)return;
  const current=state;
  const unnamed=()=>[...current.positions,...current.trades].filter(row=>
    /^\d{5,6}$/.test(brokerSecurityCode(row))&&localData.brokerNameIncomplete(row.symbol,brokerSecurityCode(row)));
  const candidate=unnamed();
  if(!candidate.length)return;
  checkingStoredBrokerNames=true;
  try{
    await lookupBrokerNames(candidate.map(brokerSecurityCode));
    if(state!==current)return;
    const changes=unnamed().flatMap(row=>{
      const label=verifiedBrokerNames.get(brokerSecurityCode(row));
      return label?[[row,row.symbol,label]]:[];
    });
    if(!changes.length)return;
    for(const [row,,label] of changes)row.symbol=label;
    try{await storeState();}
    catch{
      for(const [row,previous,label] of changes)if(row.symbol===label)row.symbol=previous;
      return;
    }
    if(state===current&&["trades","positions"].includes(page))render();
  }finally{checkingStoredBrokerNames=false;}
}
async function completeBrokerSecurityNames(content,client,explicit){
  const rows=content.positions||content.trades;
  const codeOf=brokerSecurityCode;
  const initials=rows.filter(row=>verifiedBrokerNames.has(codeOf(row))||localData.brokerNameIncomplete(row.symbol,codeOf(row))||
    client==="modern"&&/^(?:15|5[12568])\d{4}$/.test(codeOf(row)));
  const wanted=[...new Set(initials.map(codeOf))].filter(code=>!verifiedBrokerNames.has(code));
  if(wanted.length){
    if(explicit)reportBroker("已读到 "+rows.length+" 条记录，正在按证券代码补全名称…","pending");
    await lookupBrokerNames(wanted,explicit);
  }
  for(const row of initials){
    const code=codeOf(row), verified=verifiedBrokerNames.get(code);
    if(verified)row.symbol=verified;
    else if(localData.brokerNameIncomplete(row.symbol,code))row.symbol=code;
  }
  const pending=rows.filter(row=>localData.brokerNameIncomplete(row.symbol,codeOf(row))).length;
  for(const row of rows)delete row.lookupCode;
  return pending;
}
async function syncBroker(explicit=false,kind=""){
  const client=brokerClient, generic=client==="generic"||client==="copy";
  if(!desktop||!explicit&&(!brokerAutoEnabled()||$("#dialog").open||client==="modern"&&(page!=="trades"||day!==chinaDate())))return;
  if(!explicit&&client==="modern")kind="trade";
  if(brokerSyncing){if(explicit)reportBroker("正在完成上一次读取，请稍等。","pending");return;}
  if(state.demo){reportBroker("请先在首页开始正式记录。");return;}
  const activeDialog=editing;
  const reviewDay=day;
  const readButton=explicit?$('[data-act="broker-read"]'):null;
  brokerSyncing=true;
  if(explicit){
    if(readButton)readButton.disabled=true;
    brokerPreview=null;
    const preview=$("#broker-preview");if(preview)preview.textContent="";
    reportBroker(client==="modern"?"正在查找东方财富新版交易窗口并读取表格…":"正在读取当前交易表…","pending");
  }
  const sourceFields=["broker-target","broker-trade-date","broker-table"];
  const inputs=()=>sourceFields.map(name=>$('[name="'+name+'"]')?.value);
  const inputSnapshot=inputs();
  const selectionChanged=()=>generic&&inputs().some((value,i)=>value!==inputSnapshot[i]);
  try{
    const selected=$('[name="broker-target"]')?.selectedOptions[0];
    const confirmedDate=$('[name="broker-trade-date"]')?.value||"";
    let batch;
    if(client==="generic"){
      if(!selected?.value)throw Error("请先选择要读取的交易软件或窗口。");
      batch=await desktop.readGenericBroker(selected.value,kind);
    }else if(client==="copy"){
      batch=localData.readCopiedBrokerTable($('[name="broker-table"]').value,kind,desktop.brokerColumns);
    }else batch=await desktop.readBroker(client,kind,explicit);
    if(client!==brokerClient||!explicit&&!brokerAutoEnabled()||explicit&&editing!==activeDialog||selectionChanged())return;
    const capturedAt=new Date().toISOString(), captureDay=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai"}).format(Date.parse(capturedAt));
    if(confirmedDate&&(localData.dateKey(confirmedDate)!==confirmedDate||confirmedDate>captureDay))throw Error("请选择已发生的成交日期。");
    const content=localData.readBrokerTable(batch,captureDay,confirmedDate);
    const source=client==="generic"?(batch.source||selected.textContent).trim().slice(0,160):brokerClients[client];
    if(content.trades&&!explicit&&client==="modern")content.trades=content.trades.filter(t=>t.day===captureDay);
    if(content.trades&&!content.trades.length){if(explicit)reportBroker("查询页没有可导入的成交。","success");return;}
    const namesPending=await completeBrokerSecurityNames(content,client,explicit);
    if(client!==brokerClient||!explicit&&!brokerAutoEnabled()||explicit&&editing!==activeDialog||selectionChanged())return;
    if(generic&&content.trades){
      const preview=$("#broker-preview");
      if(!preview||!$("#dialog").open)return;
      const rows=content.trades.map(t=>[h(t.day),h(t.time),h(t.symbol),h(t.code),h(t.side),h(t.qty),h(t.price)]);
      brokerPreview={content,captureDay,capturedAt,source};
      preview.innerHTML=table(["日期","时间","标的","代码","方向","数量","价格"],rows)+button("导入这些成交","broker-commit","","primary");
      reportBroker("读到 "+rows.length+" 笔成交。"+(content.skipped?" "+content.skipped+" 行信息不全，已跳过。":"")+" 请核对日期和成交后保存。");
      return;
    }
    const priorClose=explicit&&content.positions&&!state.brokerSnapshots?.[reviewDay]?priorCloseForCapture(captureDay,capturedAt,reviewDay):"";
    if(content.positions&&(generic||batch.visual||batch.directModern||content.partial||priorClose)){
      const preview=$("#broker-preview");
      if(!preview||editing!==activeDialog||!$("#dialog").open)return;
      const rows=content.positions.map(p=>[h(p.symbol),h(p.code),h(p.qty),p.weight===""?"—":h(p.weight)+"%"]);
      brokerPreview={content,captureDay,capturedAt,source,priorClose};
      preview.innerHTML=table(["标的","代码","数量","仓位"],rows)+(priorClose?'<p class="hint">这是 '+captureDay+' 开盘前读取的持仓，可补录到正在复盘的 '+priorClose+'。</p>'+
        '<div class="actions">'+button("补录到 "+priorClose,"broker-commit",priorClose,"primary")+button("保存到 "+captureDay,"broker-commit")+'</div>':
        '<p class="hint">快照日期 '+captureDay+'</p>'+
        (content.partial&&!content.skipped?'<label class="checkline"><input type="checkbox" id="broker-full"> 我已核对交易软件，预览列出了全部持仓</label>':"")+
        button("保存持仓快照","broker-commit","","primary"));
      const method=client==="copy"?"从粘贴的表格读到 ":batch.visual?"窗口已读到 ":"从交易表直接读到 ";
      const skipped=content.skipped?" 有 "+content.skipped+" 行的关键信息不全，已跳过。":"";
      const scope=content.partial?" 未读到的旧持仓会单独保留，供核对。":"";
      const names=namesPending?" 有 "+namesPending+" 条暂按证券代码显示，保存后会自动查询并补全名称。":"";
      reportBroker(method+rows.length+" 条记录。"+skipped+names+scope+" 请核对后保存。");
      return;
    }
    await saveBrokerRead({content,captureDay,capturedAt,source},explicit);
  }catch(error){if(explicit&&client===brokerClient&&editing===activeDialog)reportBroker(error.message||"未能读取交易软件。","error");}
  finally{brokerSyncing=false;if(readButton)readButton.disabled=false;}
}
async function commitBrokerPreview(date=""){
  if(!brokerPreview||brokerSyncing)return;
  brokerSyncing=true;
  const preview=brokerPreview;
  try{
    if(date&&(date!==preview.priorClose||state.brokerSnapshots?.[date]))throw Error("这一天已有持仓快照。请核对日期后重新读取。");
    const complete=!date&&!preview.content.skipped&&$("#broker-full")?.checked;
    await saveBrokerRead(complete?{...preview,content:{...preview.content,partial:false}}:preview,true,date);
    if(brokerPreview===preview){brokerPreview=null;$("#broker-preview")?.replaceChildren();}
  }catch(error){reportBroker(error.message||"无法保存本次导入。","error");}
  finally{brokerSyncing=false;}
}
async function saveBrokerRead({content,captureDay,capturedAt,source},explicit,date=""){
    let message, changed, lastDay=captureDay;
    if(content.positions){
      const snapshot=readBrokerPayload(JSON.stringify({date:captureDay,capturedAt,source,positions:content.positions}),source);
      snapshot.partial=content.partial===true;
      if(date){
        snapshot.date=lastDay=date;
        snapshot.carryoverFrom=captureDay;
        snapshot.partial=true;
        snapshot.rows.forEach(row=>{row.day=date;});
      }
      const previous=state.brokerSnapshots?.[snapshot.date];
      const existing=positionsOn(snapshot.date), byCode=new Map(existing.map(row=>[row.code,row]));
      for(const row of snapshot.rows)row.symbol=preserveBrokerName(row.symbol,byCode.get(row.code)?.symbol,row.code);
      changed=previous?.source!==source||Boolean(previous?.partial)!==snapshot.partial||snapshot.partial&&!previous?.checkedIds||
        existing.length!==snapshot.rows.length||snapshot.rows.some(row=>{
        const old=byCode.get(row.code);
        return !old||old.symbol!==row.symbol||old.qty!==row.qty||((!snapshot.partial||row.weight!=="")&&old.weight!==row.weight)||
          (row.weight!==""&&old.weightFromPrior);
      });
      if(changed)storeBrokerSnapshot(snapshot);
      message=changed?"已保存 "+snapshot.rows.length+" 项本次核对的持仓 · "+snapshot.date:"本次核对 "+snapshot.rows.length+" 项，数量与仓位无变化 · "+snapshot.date;
      if(date)message+=" · 开盘前补录";
      const weighted=snapshot.rows.filter(row=>row.weight!=="").length;
      message+=" · 仓位 "+weighted+" / "+snapshot.rows.length+" 项";
      const saved=state.brokerSnapshots[snapshot.date];
      const unchecked=saved.ids.length-(saved.checkedIds??saved.ids).length;
      if(snapshot.partial)message+=unchecked?" · "+unchecked+" 项旧记录未重新核对":" · 部分快照";
    }else{
      const entries={trades:content.trades.map(t=>({...t,source}))};
      const counts=mergeFileData(entries,source);
      changed=counts.trades>0;
      const dates=[...new Set(content.trades.map(t=>t.day))].sort();
      lastDay=dates.at(-1);
      const duplicate=entries.trades.length-counts.trades;
      message="已核对 "+entries.trades.length+" 笔成交。新增 "+counts.tradesAdded+" 笔，更新 "+counts.tradesUpdated+" 笔，已存在且无变化 "+duplicate+" 笔。"+
        (dates.length>1?"覆盖 "+dates[0]+" 至 "+lastDay+"。":"成交日 "+lastDay+"。")+
        (content.partial?"本次只导入可核实的成交。":"");
    }
    if(changed||brokerSavePending){
      brokerSavePending=true;
      try{await storeState();}catch{throw Error("已读到交易记录，但暂时无法保存。请重试或导出备份。");}
      brokerSavePending=false;
    }
    if(explicit)day=lastDay;
    if(changed||explicit)render();
    if(explicit&&$("#broker-sync-status"))reportBroker(message,"success",content.positions?"positions":"trades");
    else if(changed)toast(content.positions?"持仓已同步":"成交已导入，盘后点评已更新");
    if(changed)void refreshStoredBrokerNames();
}
function caseForm(id) {
  const c=state.cases.find(x=>x.id===id)||{};
  openModal(id?"编辑案例":"保存案例","case",field("title","标题",c.title,{required:true})+select("kind","类型",c.kind||"待验证规律",["待验证规律","操作案例","市场案例","反例"])+
    area("body","背景、判断、证据与失效条件",c.body,{required:true})+num("support","支持样本数",c.support??0,0)+num("counter","反例数",c.counter??0,0),id);
}
function selectPlanForTrade(t){
  const matches=activePlans().filter(p=>p.day===t.day&&p.basis!=="计划缺失"&&
    planMatchesTrade(p,t)&&p.created<=t.day+" "+t.time).sort((a,b)=>b.created.localeCompare(a.created));
  return matches.length&&matches[0].created!==matches[1]?.created?matches[0].id:"";
}
function planMatchesTrade(plan,trade){
  const a=planSymbolCode(plan.symbol,plan.code), b=planSymbolCode(trade.symbol,trade.code);
  return a&&b?a===b:planSymbolLabel(plan.symbol)===planSymbolLabel(trade.symbol);
}
function mergeFileData(data,fileName){
  const counts={market:0,trades:0,tradesAdded:0,tradesUpdated:0,positions:0,points:0};
  for(const [d,m] of Object.entries(data.market||{})){
    const old=state.market[d];
    if(old&&!old.workbook)continue;
    const next={...m,pool:m.pool.length?m.pool:old?.pool||[],ladder:m.ladder.length?m.ladder:old?.ladder||[]};
    if(JSON.stringify(old)!==JSON.stringify(next)){state.market[d]=next;counts.market++;}
  }
  const oldTrades=new Map(state.trades.filter(t=>t.importKey).map(t=>[t.importKey,t]));
  const base=(t)=>[t.day,t.code||t.symbol,t.time,t.side,t.qty,t.price].join("|");
  const signature=(t)=>[t.day,t.symbol,t.time.slice(0,5),t.side,t.qty,t.price].join("|");
  const stable=(t)=>{
    const x=t.externalId;
    if(!x)return "";
    const parts=x.split("|");
    return parts.length===3?parts[1]:parts.length===1?x:"";
  };
  const externalKey=(t,external)=>[t.day,t.code||t.symbol,external].join("|");
  const byExternal=new Map(state.trades.filter(t=>t.imported&&stable(t)).map(t=>[externalKey(t,stable(t)),t]));
  const times=new Map(), claimed=new Set();
  for(const t of data.trades||[]){
    const n=(times.get(base(t))||0)+1;times.set(base(t),n);
    const importKey=base(t)+"|"+n, external=stable(t);
    const manual=state.trades.filter(x=>!x.imported&&!claimed.has(x.id)&&signature(x)===signature(t));
    const exact=external&&byExternal.get(externalKey(t,external));
    const previousImport=oldTrades.get(importKey);
    const old=(exact&&!claimed.has(exact.id)?exact:null)||
      (previousImport&&!claimed.has(previousImport.id)&&(!external||!stable(previousImport)||stable(previousImport)===external)?previousImport:null)||(manual.length===1?manual[0]:null);
    if(old)claimed.add(old.id);
    const symbol=t.source&&old?.code===t.code?preserveBrokerName(t.symbol,old.symbol,t.code):t.symbol;
    const next={...old,...t,symbol,source:old?.source||t.source,fee:t.fee||old?.fee||"",pnl:t.pnl||old?.pnl||"",settlement:t.settlement==="已核实"?"已核实":old?.settlement||t.settlement,
      externalId:t.externalId||old?.externalId||"",id:old?.id||uid(),plan:old?.plan||selectPlanForTrade(t),importKey:old?.importKey||importKey,imported:true};
    if(JSON.stringify(old)!==JSON.stringify(next)){
      replace(state.trades,next);counts.trades++;
      if(old)counts.tradesUpdated++;else counts.tradesAdded++;
    }
  }
  const lots=new Map();
  for(const p of data.positions||[]){
    const ident=p.day+"|"+(p.code||p.symbol), old=state.positions.find(x=>x.importKey===ident||x.day===p.day&&x.symbol===p.symbol), repeated=lots.get(ident);
    if(repeated)continue;
    const next={...p,...(old?.note?{note:old.note}:{}),id:old?.id||uid(),weight:p.weight||old?.weight||"",importKey:ident,imported:true,source:fileName};
    if(JSON.stringify(old)!==JSON.stringify(next)){replace(state.positions,next);counts.positions++;}
    lots.set(ident,true);
  }
  const trendKey=(x)=>[x.day,x.symbol,x.time].join("|");
  const points=new Map(state.trends.map(x=>[trendKey(x),x]));
  for(const p of data.points||[]){
    const k=trendKey(p), next={...p,source:fileName};
    if(JSON.stringify(points.get(k))!==JSON.stringify(next)){points.set(k,next);counts.points++;}
  }
  if(counts.points)state.trends=[...points.values()];
  return counts;
}
function importNotice(c){
  return "已更新 "+[c.market&&c.market+" 天行情",c.trades&&c.trades+" 笔成交",c.positions&&c.positions+" 项持仓",c.points&&c.points+" 个分时点"].filter(Boolean).join("、");
}
async function importLocal(file,type,fallback=day){
  if(!file?.size)throw Error("请选择有内容的数据文件。");
  if(file.size>24*1024*1024)throw Error("请选择不超过 24 MB 的文件。");
  const data=await localData.importFile(file,fallback,type);
  const linked=Object.values(data).some(x=>Array.isArray(x)?x.length:Object.keys(x).length);
  if(!linked)throw Error("未识别到对应记录。请检查所选文件和表头。");
  const hadRecords=savedDates(state).includes(day);
  const c=mergeFileData(data,file.name);
  if(type!=="trend"&&!hadRecords&&!savedDates(state).includes(day)){
    const last=savedDates(state).filter(d=>d<=day).sort().at(-1);
    if(last)day=last;
  }
  if(type==="trend"&&data.points.length){
    const latest=data.points.map(x=>x.day).sort().at(-1);
    chartMonth=latest.slice(0,7);chartSymbol="file:"+data.points.find(x=>x.day===latest).symbol;
  }
  return Object.values(c).some(Boolean)?importNotice(c):"文件内容已同步，无需重复导入。";
}
async function synchronize(explicit=false){
  if(syncing||!connectedFile||state.demo)return;
  syncing=true;
  try {
    let permission=await connectedFile.queryPermission({mode:"read"});
    if(explicit&&permission!=="granted")permission=await connectedFile.requestPermission({mode:"read"});
    if(permission!=="granted"){if(explicit)toast("请允许浏览器只读访问这个工作簿。");return;}
    const file=await connectedFile.getFile();
    const fingerprint=[file.name,file.lastModified,file.size].join("|");
    if(fingerprint===lastSync){if(explicit)toast("工作簿没有新内容。");return;}
    const message=await importLocal(file,"workbook",day);
    lastSync=fingerprint;save(message);
  } catch(error) {if(explicit)toast(error.message);}
  finally {syncing=false;}
}
async function connectWorkbook(){
  if(state.demo){toast("请先在首页点击「开始正式记录」。");return;}
  if(!globalThis.showOpenFilePicker){toast("当前浏览器不支持持续连接，可选择一次读取工作簿。");return;}
  try {
    const [handle]=await showOpenFilePicker({multiple:false,types:[{description:"每日复盘工作簿",accept:{"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":[".xlsx"]}}]});
    connectedFile=handle;lastSync="";
    await localData.db("put","workbook",handle);
    $("#dialog").close();
    await synchronize(true);
  } catch(error){if(error.name!=="AbortError")toast(error.message);}
}
function sourceDialog(){
  const explain=state.demo?"请先在首页开始正式记录，避免把真实数据和示例混在一起。":"选择「每日复盘」持续更新的 Excel 主表。浏览器保留读取授权时，打开 App 或回到窗口会检查更新；工作簿未更新时，App 保留原数据。文件在浏览器本地解析。";
  openModal("读取每日复盘","import-workbook",'<div class="full"><p class="hint">'+h(explain)+'</p>'+
    '<div class="actions">'+button("连接本地工作簿","sync-connect","","primary")+(connectedFile?button("立即检查更新","sync-now")+button("断开连接","sync-disconnect","","link"):"")+'</div></div>'+field("file","一次性读取 .xlsx","",{type:"file",required:true,full:true,attrs:'accept=".xlsx"'}),"","读取文件");
}
function importDialog(type) {
  const labels={trade:["导入成交","支持每日复盘 Excel 或券商文本型 .xls、CSV、TSV。已导入成交会自动去重，已有依据和反思保留。"],
    position:["导入持仓","支持每日复盘 Excel 或券商文本型 .xls、CSV、TSV。无日期的券商导出用页面选定日期。"],
    trend:["导入分时数据","使用含日期、标的、时间、价格和可选昨收的 CSV 或 Excel。支持多日、多标的。"]};
  const [titleText,description]=labels[type];
  openModal(titleText,"import-"+type,'<div class="full"><p class="hint">'+h(description)+'</p></div>'+
    field("file","选择本机文件","",{type:"file",required:true,full:true,attrs:'accept=".xlsx,.xls,.csv,.tsv,.txt"'})+
    (type==="trend"?'<div class="full">'+button("下载 CSV 格式示例","trend-template","","link")+'</div>':""),"","导入");
}
function trendTemplate(){
  const text="日期,标的,时间,价格,昨收\n2026-11-27,示例指数,09:30,100.5,100\n2026-11-27,示例指数,09:45,101,100\n2026-11-27,示例指数,10:00,100.7,100\n2026-11-27,示例指数,13:00,100.8,100\n2026-11-27,示例指数,13:30,101.2,100\n";
  Promise.resolve(downloadText("分时导入格式示例.csv","\uFEFF"+text,"text/csv;charset=utf-8")).catch(()=>toast("无法保存 CSV 文件。"));
}
function imagePreview(){
  if(!$("#image-preview"))return;
  $("#image-preview").innerHTML=pendingImages.map((x,i)=>'<div><img alt="待保存的证据截图 '+(i+1)+'" src="'+h(x)+'">'+button("移除","image-remove",i,"link")+'</div>').join("");
}
async function attachImages(files){
  const editor=editing;
  for(const file of files){
    if(!/^image\/(png|jpeg|webp|gif|bmp|avif)$/i.test(file.type)||file.size>16*1024*1024){toast("请选择 16 MB 内的常见截图格式。");continue;}
    if(pendingImages.length>=4){toast("一次最多附 4 张截图。");break;}
    try {
      const image=await createImageBitmap(file), scale=Math.min(1,1800/Math.max(image.width,image.height));
      const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
      canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);image.close();
      if(editing!==editor||!$("#dialog").open)return;
      pendingImages.push(canvas.toDataURL("image/webp",.9));imagePreview();
    }catch{toast("无法读取这张图片。");}
  }
}
async function showImages(id){
  const [rem,event]=id.split("|");
  const e=state.reminders.find(x=>x.id===rem)?.events.find(x=>x.id===event);
  if(!e)return;
  openModal("证据截图","",'<p class="pre">'+h(e.evidence)+'</p><div id="saved-images"></div>');
  try{
    const values=await Promise.all(e.images.map(k=>localData.db("get",k)));
    if($("#saved-images"))$("#saved-images").innerHTML=values.map(x=>typeof x==="string"&&/^data:image\/(webp|png|jpeg);base64,[\w+/=]+$/.test(x)?'<img class="saved-image" alt="证据截图" src="'+h(x)+'">':'<p class="hint">截图文件暂不可用。</p>').join("");
  }catch{toast("无法读取截图。");}
}
async function exportBackup(){
  try{
    const ids=state.reminders.flatMap(r=>r.events.flatMap(e=>e.images||[]));
    const values=await Promise.all(ids.map(id=>localData.db("get",id)));
    await download("🔥A股复盘备份-"+today+".json",{...state,attachments:Object.fromEntries(ids.flatMap((id,i)=>values[i]?[[id,values[i]]]:[]))});
  }catch{toast("无法导出完整备份，请重试。");}
}
document.addEventListener("click",(event)=>{
  const b=event.target.closest("button[data-act]");if(!b)return;
  const {act,id}=b.dataset;
  if(trial&&act.startsWith("trial-")){event.preventDefault();void trial.action(act,id,b);return;}
  const r=state.reminders.find(x=>x.id===id);
  switch(act) {
    case "close": $("#dialog").close();break;
    case "goto": go(id);break;
    case "prior":case "next":{
      const list=days();day=list[list.indexOf(day)+(act==="prior"?-1:1)]||day;
      if(page==="news")newsOnlySaved=false;
      render();break;
    }
    case "pool":trial?.showPool();poolMode=id;poolSector="";poolQuery="";poolStreak=0;render();break;
    case "market-watch":void marketWatchForm();break;
    case "market-boards":void marketWatchForm("market-boards");break;
    case "strength-period":marketStrengthPeriod=Number(id);render();break;
    case "news-refresh":void refreshNews(true);void refreshImpacts(true);break;
    case "holdings-advice-refresh":void refreshHoldingsAdvice(true);break;
    case "holdings-advice-jump":$("#holdings-advice")?.scrollIntoView({block:"start"});break;
    case "holdings-advice-plan":{
      const report=savedHoldingAdvice(holdingsAdviceContext());
      const row=report?.rows.find(x=>x.id===id);
      if(row)formPlan(false,[row.name,row.code].filter(Boolean).join(" "),{...row,date:marketNewsFeed.nextTradingDay(report.date)});
      break;
    }
    case "news-edit":editNews(id);break;
    case "news-date":day=id;newsOnlySaved=false;render();break;
    case "news-saved":newsOnlySaved=!newsOnlySaved;render();break;
    case "news-link":linkNews(id);break;
    case "news-unlink":if(state.newsLinks?.[day]){state.newsLinks[day]=state.newsLinks[day].filter(x=>x.id!==id);save("已从复盘移除");}break;
    case "ladder-stock":
      poolMode="up";poolSector="";poolQuery=id;poolStreak=0;render();
      $("#pool-result")?.scrollIntoView({block:"center"});break;
    case "pool-role":poolRoleForm(id);break;
    case "market-sort":changeMarketSort(id,b);break;
    case "open-pool":trial?.showPool();poolMode=id;poolSector="";poolQuery="";poolStreak=0;go("market");break;
    case "plan":formPlan(false,id);break;
    case "plan-batch":formPlan(true);break;
    case "plan-target":addTarget().querySelector("input").focus();break;
    case "target-remove":if($("#targets").children.length>1){b.closest("[data-target]").remove();refreshTargets();}break;
    case "plan-positions":{
      const recordedHere=state.brokerSnapshots?.[day]||positionsOn(day).length;
      const latest=[...new Set([...Object.keys(state.brokerSnapshots||{}),...state.positions.map(y=>y.day)])].filter(y=>y<=day).sort().at(-1);
      const holders=positionsOn(recordedHere?day:latest);
      if(!holders.length){toast("目前没有可选的持仓快照。");break;}
      const targets=$("#targets"), list=[...targets.querySelectorAll('[name^="symbol"]')], typed=new Set(list.map(x=>x.value.trim()).filter(Boolean));
      for(const p of holders){
        if(typed.has(p.symbol))continue;
        const spare=list.find(x=>!x.value.trim());
        if(spare)spare.value=p.symbol;else addTarget(p.symbol);
        typed.add(p.symbol);
      }
      refreshTargets();break;
    }
    case "clause-add":{
      const target=b.closest("[data-target]"), fields=target.querySelector(".target-clauses");
      const next=Math.max(...Array.from(fields.children,c=>Number(c.dataset.clause)))+1;
      fields.insertAdjacentHTML("beforeend",clauseFields(target.dataset.target,next));
      refreshTargets();fields.lastElementChild.querySelector("input").focus();break;
    }
    case "clause-remove":{const c=b.closest("[data-clause]");if(c.parentElement.children.length>1)c.remove();refreshTargets();break;}
    case "clause-copy":{
      const target=b.closest("[data-target]");
      if(target.previousElementSibling)target.querySelector(".target-clauses").innerHTML=readClauses(target.previousElementSibling).map((c,n)=>clauseFields(target.dataset.target,n,c)).join("");
      refreshTargets();break;
    }
    case "fee-auto":{
      const clause=b.closest("[data-clause]");delete clause.dataset.manualFee;savedClauseFees.delete(clause);refreshTargets();break;
    }
    case "plan-quote":void loadPlanReference(b.closest("[data-target]"),true);break;
    case "plan-use-limit":{
      const target=b.closest("[data-target]"), quote=targetQuotes.get(target)?.data, clause=b.closest("[data-clause]");
      if(quote?.upper>0&&inputNumber(targetInput(target,"reference").value)===quote.base){
        clause.dataset.orderPrice="price";
        orderInput(clause,"orderPrice").value=quote.upper.toFixed(quote.digits);
        refreshTargets();
      }
      break;
    }
    case "plan-guide-apply":addPlanGuide(b.closest("[data-target]"));break;
    case "plan-edit":{
      const plan=activePlans().find(p=>p.id===id);
      if(plan)formPlan(false,plan.symbol,null,plan);
      break;
    }
    case "plan-view":planDetail(id,false);break;
    case "plan-archive":case "plan-restore":{
      const plan=state.plans.find(p=>p.id===id);
      if(!plan)break;
      if(act==="plan-archive")plan.archivedAt=stamp();else delete plan.archivedAt;
      save(act==="plan-archive"?"已移动到「已删除计划」，可以恢复。":"计划已恢复。");
      break;
    }
    case "plan-review":planDetail(id,true);break;
    case "plan-revision":openModal("追加盘中调整","plan-revision",field("at","实际调整时间","",{type:"time",required:true})+area("text","调整的条款或动作","",{required:true})+area("evidence","调整时可见的证据","",{required:true}),id);break;
    case "trade-new":tradeForm(null,id);break;
    case "trade-edit":tradeForm(state.trades.find(x=>x.id===id));break;
    case "clearance-choice":reviewStats.choice(id);break;
    case "clearance-refresh":void reviewStats.refresh(day,true);break;
    case "rotation-edit":reviewStats.rotationEdit(id);break;
    case "review-edit":reviewForm();break;
    case "review-style":openModal("赚钱效应 / 风格提醒","review-style",area("stockFocus","选股方向",state.reviews[day]?.stockFocus,
      {attrs:'placeholder="例如：近期哪些板块、个股特征或形态更容易持续？"'}),day);break;
    case "review-expect":reviewForm(true);break;
    case "review-next-day":{
      const elements=$("#editor").elements, from=elements.reviewDate?.value||editing.id;
      if(from)elements.target.value=marketNewsFeed.nextTradingDay(from);
      break;
    }
    case "review-view":reviewView=id;render();break;
    case "review-import":openModal("导入旧版市场复盘","review-import",'<p class="full hint">选择旧版复盘台导出的 JSON 备份。复盘正文、预期、验证和锁定历史按日期合并。同日已有复盘会保留。</p>'+inputFile("file"),"","导入复盘");break;
    case "review-day":day=id;reviewView="day";render();break;
    case "week-shift":day=shiftDay(day,Number(id));render();break;
    case "review-seal":{
      const x=state.reviews[day];
      if(!x.target||!x.expect){toast("先填写预期和验证日期。");break;}
      x.sealed=stamp();save("已锁定事前判断");break;
    }
    case "review-unseal":{
      const x=state.reviews[day];
      if(x?.sealed){archiveReview(x);save("已解锁，原版本已保留");reviewForm();}
      break;
    }
    case "validate":{
      const x=state.reviews[id];
      openModal("验证市场预期","validate",'<div class="full pre">'+h(x.expect)+'</div>'+select("result","验证结论",x.result||"待验证",validationStatus)+area("evidence","实际证据与判断差异",x.evidence)+area("lesson","下次优先观察什么",x.lesson),id);break;
    }
    case "case-edit":caseForm(id);break;
    case "market-edit":marketEdit();break;
    case "quotes-refresh":void refreshMarket(true);break;
    case "bars-refresh":void refreshBars(true);break;
    case "watch-edit":watchForm();break;
    case "market-import":openModal("导入行情快照","market-import",'<div class="full">'+meta("导入当前日期的一份快照。同日已有记录时会先确认替换。")+' '+button("下载示例模板","market-template","", "link")+'</div>'+inputFile("file"),"","导入");break;
    case "market-template":download("行情快照模板.json",sample().market[demoDay]);break;
    case "sync-open":sourceDialog();break;
    case "sync-connect":void connectWorkbook();break;
    case "sync-now":$("#dialog").close();void synchronize(true);break;
    case "sync-disconnect":connectedFile=null;lastSync="";localData.db("delete","workbook").then(()=>{sourceDialog();toast("已断开工作簿");}).catch(()=>toast("无法删除连接，请在浏览器中撤销文件权限。"));break;
    case "import-trade":case "import-position":case "import-trend":importDialog(act.slice(7));break;
    case "trend-template":trendTemplate();break;
    case "month-shift":chartMonth=monthNext(chartMonth||day.slice(0,7),Number(id));render();break;
    case "calendar-day":day=id;chartMonth=id.slice(0,7);render();calendarDetail(id);break;
    case "calendar-detail":calendarDetail(id);break;
    case "position":positionForm(id);break;
    case "position-plan":{
      const p=positionsOn(day).find(x=>x.id===id);
      if(p)formPlan(false,[p.symbol,p.code&&!p.symbol.includes(p.code)?p.code:""].filter(Boolean).join(" "));
      break;
    }
    case "position-linked-plan":{
      const plan=activePlans().find(p=>p.id===id);
      if(!plan)break;
      positionReturnDay=day;
      positionLinkedPlan=id;
      day=plan.day;
      go("trades");
      break;
    }
    case "positions-day":day=id;positionReturnDay="";render();break;
    case "broker-open":brokerStatus="";brokerDialog(id||"position");break;
    case "broker-read":void syncBroker(true,id);break;
    case "broker-targets":void loadBrokerTargets();break;
    case "broker-use-copy":void changeBrokerClient("copy");break;
    case "broker-show-modern":void openModernBrokerWindow();break;
    case "broker-show-result":{
      $("#dialog").close();
      if(id==="trades"){
        const jump=()=>requestAnimationFrame(()=>$(".execution-review")?.scrollIntoView({block:"start"}));
        if(page==="trades")jump();else addEventListener("hashchange",jump,{once:true});
      }
      go(id);
      break;
    }
    case "broker-commit":void commitBrokerPreview(id);break;
    case "broker-auto":void toggleBrokerSync(id);break;
    case "broker-copy":void (async()=>{
      try{await navigator.clipboard.writeText(brokerReadRequest);toast("已复制读取请求");}
      catch{const req=$('[name="brokerRequest"]');req.closest("details").open=true;req.select();toast("可以按 ⌘C 复制读取请求");}
    })();break;
    case "reminder":editReminder(id);break;
    case "rem-event":if(r){pendingImages=[];openModal("记录同类情境","rem-event",'<div class="full">'+h(r.scene)+" · "+h(r.action)+'</div>'+
      field("day","发生日期",day,{type:"date",required:true})+select("result","处理结果","正确处理",["正确处理","再犯","未遇到","证据不足"])+area("evidence","证据或成交说明")+
      '<div class="full evidence-paste"><label>截图证据<input id="evidence-file" type="file" accept="image/*" multiple></label><p class="hint">也可在此对话框按 ⌘V 或 Ctrl+V 粘贴截图。文字或截图至少选一项。</p><div id="image-preview" class="image-preview"></div></div>',id);}break;
    case "image-remove":pendingImages.splice(Number(id),1);imagePreview();break;
    case "evidence":void showImages(id);break;
    case "pin":case "unpin":if(r){r.pinned=act==="pin";save(act==="pin"?"已置顶":"已取消置顶");}break;
    case "delete-rem":if(r&&confirm("删除这条提醒及其复核记录？")){state.reminders=state.reminders.filter(x=>x.id!==id);save("已删除反思");}break;
    case "note":openModal("自由心得","note",area("text","心得",state.notes.find(n=>n.id===id)?.text,{required:true}),id);break;
    case "rule-notes":openModal("纪律适用条件","rule-notes",area("text","记录例外、确认方式和优先级",state.ruleNotes));break;
    case "rule-edit":{
      const x=id===""?{}:state.rules[Number(id)];
      openModal(id===""?"添加纪律":"编辑第 "+(Number(id)+1)+" 条纪律","rule",area("text","纪律正文",x.text,{required:true})+area("note","适用条件（选填）",x.note)+(id!==""?'<div class="full">'+button("删除这条纪律","rule-delete",id,"link")+'</div>':""),id);break;
    }
    case "rule-delete":if(confirm("删除这一条纪律？")){state.rules.splice(Number(id),1);$("#dialog").close();save("已删除纪律");}break;
    case "training":{
      const x=weekTraining();
      openModal("编辑本周训练","training",field("title","训练主题（可替换）",x.title,{required:true,full:true})+
        area("detail","练习重点（选填）",x.detail)+select("route","首页快捷入口",x.route,[["trades","计划与实盘"],["review","我的市场复盘"]],{full:true}),monday(day));break;
    }
    case "backup":openModal("备份与恢复","restore",'<div class="full">'+meta(desktop?"记录保存在这台电脑。可导入网页版的完整备份。恢复会替换当前记录。":"记录保存在当前浏览器。用 JSON 文件迁移到其他设备。恢复会替换当前记录。")+' '+button("导出完整备份","export","", "link")+'</div>'+inputFile("file"),"","恢复备份");break;
    case "export":void exportBackup();break;
    case "clear-demo":if(confirm("清空当前演示工作区的全部记录并开始正式记录？你也可以先导出备份。")){state=migrate(blank());day=latestWeekday(today);save("已开始正式记录");}break;
  }
});
$("#day").addEventListener("change",(event)=>{
  if(event.target.value){day=event.target.value;if(page==="news")newsOnlySaved=false;render();}
});
document.addEventListener("change",(event)=>{
  if(event.target.name==="broker-client")void changeBrokerClient(event.target.value);
  if(event.target.name==="broker-target")brokerTarget=event.target.value;
  if(["broker-target","broker-trade-date","broker-table"].includes(event.target.name)){
    brokerPreview=null;
    $("#broker-preview")?.replaceChildren();
  }
  if(event.target.name==="news-day"&&event.target.value){day=event.target.value;newsOnlySaved=false;render();}
  if(event.target.name==="news-category"){newsCategory=event.target.value;render();}
  if(event.target.name==="sectorType")updateSectorPicker(event.target.form);
  if(event.target.id==="pool-sector"){poolSector=event.target.value;render();}
  if(event.target.id==="trial-theme")trial.chooseTopic(event.target.value);
  if(event.target.id==="pool-date"){day=event.target.value;trial?.showPool();poolSector="";poolQuery="";poolStreak=0;render();}
  if(event.target.id==="pool-streak"){poolStreak=Number(event.target.value);render();}
  if(event.target.name==="calendar-symbol"){chartSymbol=event.target.value;render();}
  if(event.target.id==="evidence-file"){void attachImages([...event.target.files]);event.target.value="";}
  if(/^template\d+$/.test(event.target.name)&&event.target.value){
    const t=state.templates.find(x=>x.id===event.target.value);
    const target=event.target.closest("[data-target]");
    if(t&&target)target.querySelector(".target-clauses").innerHTML=t.clauses.map((c,i)=>clauseFields(target.dataset.target,i,c)).join("");
    refreshTargets();
  }
  if(/^(?:kind\d+|action\d+_\d+)$/.test(event.target.name))refreshTargets();
  if(/^symbol\d+$/.test(event.target.name))void loadPlanReference(event.target.closest("[data-target]"));
  if(event.target.name==="pickPlanHolding"&&event.target.value){
    const target=$("#targets").firstElementChild;
    targetInput(target,"symbol").value=event.target.value;
    event.target.value="";
    void loadPlanReference(target);
  }
  if(event.target.name==="day"&&event.target.form?.id==="editor"&&$("#targets")){
    for(const target of $("#targets").children)void loadPlanReference(target);
  }
  if(event.target.name==="reviewDate"&&event.target.value&&$("#editor").elements.target){
    const t=$("#editor").elements.target;
    if(!t.value||t.value<=event.target.value)t.value=followingWeekday(event.target.value);
  }
});
document.addEventListener("paste",(event)=>{
  if(!$("#dialog").open||editing?.mode!=="rem-event")return;
  const images=[...event.clipboardData.items].filter(x=>x.kind==="file"&&x.type.startsWith("image/")).map(x=>x.getAsFile()).filter(Boolean);
  if(images.length){event.preventDefault();void attachImages(images);}
});
document.addEventListener("input",(event)=>{
  if(event.target.name==="sectorQuery"||event.target.name==="boards")updateSectorPicker(event.target.form);
  if(event.target.name==="sectorQuery")searchSectorOptions(event.target.form,editing.id);
  if(event.target.name==="news-query"){
    newsQuery=event.target.value;
    $("#news-list").innerHTML=newsList();
  }
  const name=event.target.name||"";
  if(/^orderFee\d+_\d+$/.test(name))event.target.closest("[data-clause]").dataset.manualFee="1";
  const priceField=name.match(/^(orderPrice|movePct|stopPrice|stopMovePct)\d+_\d+$/)?.[1];
  if(priceField){
    const clause=event.target.closest("[data-clause]");
    const stop=priceField.startsWith("stop");
    clause.dataset[stop?"stopPrice":"orderPrice"]=priceField=== (stop?"stopMovePct":"movePct")?"pct":"price";
  }
  if(/^reference\d+$/.test(name))delete event.target.dataset.auto;
  if(/^symbol\d+$/.test(name)){
    const target=event.target.closest("[data-target]"), reference=targetInput(target,"reference"), previous=targetQuotes.get(target);
    if(previous?.symbol!==event.target.value.trim()&&reference.dataset.auto){reference.value="";delete reference.dataset.auto;}
    clearTimeout(targetQuoteTimers.get(target));
    targetQuoteTimers.set(target,setTimeout(()=>{if(target.isConnected&&$("#dialog").open)void loadPlanReference(target);},450));
  }
  if(/^(?:rate-|orderPrice|movePct|stopPrice|stopMovePct|orderQty|orderFee|reference\d|symbol\d|riskBase\d|budget\d)/.test(name))refreshTargets();
  if(event.target.id==="pool-query"){
    poolQuery=event.target.value;
    const result=$("#pool-result");
    const scroll=result.querySelector(".table-wrap")?.scrollLeft||0;
    result.innerHTML=marketPoolTable(marketFor(day));
    result.querySelector(".table-wrap").scrollLeft=scroll;
  }
});
document.addEventListener("submit",async(event)=>{
  if(event.target.id!=="editor")return;
  event.preventDefault();
  const {mode,id,fromPositionsDay}=editing;
  const f=Object.fromEntries(new FormData(event.target));
  for(const k of Object.keys(f))if(typeof f[k]==="string")f[k]=f[k].trim();
  let message="已保存";
  try {
    switch(mode) {
      case "plan":case "plan-batch":case "plan-edit":{
        if(event.target.querySelector('button[type="submit"]').disabled)return;
        const original=mode==="plan-edit"?activePlans().find(p=>p.id===id):null;
        if(mode==="plan-edit"&&!original)throw Error("这份计划已无法编辑。");
        const recordedDay=original?.day===f.day;
        const basis=f.basis===undefined&&original?original.basis:
          f.basis==="盘后补记"||(!recordedDay&&f.day<today)||(recordedDay&&original.basis==="计划缺失"&&f.day<=today)?"计划缺失":"事前计划";
        const targets=Array.from($("#targets").children);
        const names=targets.map(t=>targetInput(t,"symbol").value.trim());
        if(!names.length||names.some(x=>!x)||new Set(names).size!==names.length)throw Error("请填写标的，每只股票或 ETF 只填一次。");
        const rates=feeRates(event.target);
        const incoming=targets.map(target=>{
          const i=target.dataset.target;
          const clauses=readClauses(target,true);
          if(!clauses.length||clauses.some(c=>!c.condition))throw Error("请为「"+f["symbol"+i]+"」填写触发条件。");
          const values=Object.fromEntries(planFields.map(k=>[k,f[k+i]]));
          const positive=(value)=>value===""||inputNumber(value)>0;
          const nonnegative=(value)=>value===""||inputNumber(value)!==null&&inputNumber(value)>=0;
          const changeValid=(pct,price)=>pct===""||inputNumber(pct)!==null&&inputNumber(pct)>-100&&values.reference&&price;
          if(!positive(values.reference)||!positive(values.riskBase)||!nonnegative(values.budget)||clauses.some(c=>!positive(c.orderPrice)||!positive(c.stopPrice)||!positive(c.orderQty)||!nonnegative(c.orderFee)||
            !changeValid(c.movePct,c.orderPrice)||!changeValid(c.stopMovePct,c.stopPrice)))throw Error("请核对「"+values.symbol+"」的价格、数量、涨跌幅和费用。按涨跌幅换算时请先填写前收参考。");
          const quote=targetQuotes.get(target);
          const official=quote?.symbol===values.symbol?quote.data:null;
          const sameSymbol=original&&original.symbol===values.symbol;
          const symbolCode=planSymbolCode(values.symbol,official?.code||(sameSymbol?original.code:""));
          const recoverable=Array.from(target.querySelectorAll("[data-clause]"));
          return {raw:values,origins:recoverable.map(c=>Number(c.dataset.priorClause)),
            values:{...values,symbol:!sameSymbol&&official?.name&&official.name!==official.code?official.name:values.symbol,code:symbolCode},
            clauses:clauses.map((c,j)=>({...c,risk:planRiskEstimate(target,recoverable[j],rates)})),templateName:f["templateName"+i]};
        });
        if(original){await savePlanEdit(original,incoming[0],f.day,basis,rates,event.target);return;}
        for(const {values,clauses,templateName} of incoming){
          state.plans.push({...values,perClausePrices:true,id:uid(),day:f.day,basis,created:stamp(),clauses:clauses.map(c=>({...c,status:"待复核",evidence:""}))});
          savePlanTemplate(templateName,clauses);
        }
        state.feeRates=rates;
        if(fromPositionsDay)positionReturnDay=fromPositionsDay;
        day=f.day;go("trades");break;
      }
      case "plan-review":{
        const p=state.plans.find(x=>x.id===id);
        p.clauses=p.clauses.map((c,i)=>({...c,status:f["status"+i],evidence:f["evidence"+i]}));
        p.deviation=f.deviation;p.improve=f.improve;
        if(f.pin&&f.improve)state.reminders.push({id:uid(),text:f.improve,scene:p.clauses[0]?.condition||p.symbol,action:f.improve,threshold:6,events:[],pinned:true});
        break;
      }
      case "plan-revision":{
        const p=state.plans.find(x=>x.id===id);
        (p.revisions??=[]).push({...f,recorded:stamp()});break;
      }
      case "trade":{
        const old=state.trades.find(t=>t.id===id);
        const t={...old,...f,day,id:id||uid()};
        if(!t.symbol)throw Error("请填写标的。");
        if(t.plan&&!state.plans.some(p=>p.id===t.plan&&p.day===day&&p.basis!=="计划缺失"&&planMatchesTrade(p,t)))throw Error("关联计划的标的和成交标的必须一致。");
        replace(state.trades,t);break;
      }
      case "review-import":{
        const {dates,kept}=mergeReviewBackup(JSON.parse(await f.file.text()));
        if(dates.length){day=dates.at(-1);reviewView="day";}
        message="已导入 "+dates.length+" 日市场复盘"+(kept?"，保留 "+kept+" 日已有记录。":"。");
        break;
      }
      case "clearance-choice":reviewStats.saveChoice(id,f.decision);message="已保存清仓核对";break;
      case "rotation-edit":{
        if(!state.reviews[id])throw Error("该日复盘已不存在。");
        state.reviews[id].profitThemes=f.profitThemes;
        message="已保存赚钱题材";
        break;
      }
      case "review":case "review-expect":{
        const recordDate=f.reviewDate||id;
        if(recordDate!==id&&state.reviews[recordDate])throw Error("这一天已有复盘。请先切换到该日期，再点击编辑。");
        delete f.reviewDate;
        const old=state.reviews[recordDate]||{};
        if(f.expect&&(!f.target||!f.signal||!f.invalid))throw Error("写下预期后，请填写验证日期、信号和失效条件。");
        if(f.expect&&f.target<=recordDate)throw Error("验证日期应晚于复盘日期（"+recordDate+"）。");
        if(f.expect!==undefined&&!f.expect)f.target="";
        const expectationChanged=f.expect!==undefined&&["target","expect","signal","invalid"].some(k=>(old[k]||"")!==(f[k]||""));
        if(mode==="review-expect"&&expectationChanged&&old.sealed)archiveReview(old);
        state.reviews[recordDate]={...old,...f};
        if(expectationChanged){
          for(const k of ["result","evidence","lesson"])delete state.reviews[recordDate][k];
        }
        day=recordDate;
        break;
      }
      case "trial-settings":case "trial-import":{
        if(!trial)throw Error("此功能在试用版中可用。");
        message=await trial.submit(mode,id,f);
        break;
      }
      case "review-style":{
        state.reviews[id]={...state.reviews[id],stockFocus:f.stockFocus};
        message="已保存选股提醒";
        break;
      }
      case "validate":{
        if(f.result!=="待验证"&&!f.evidence)throw Error("请写下实际证据。");
        Object.assign(state.reviews[id],f);break;
      }
      case "market":{
        const parse=(k)=>f[k].split(/\r?\n/).map(l=>l.trim()).filter(Boolean).map(l=>l.split(/[|｜]/).map(v=>v.trim()));
        const m={source:f.source,updated:f.updated};
        for(const k of marketKeys)m[k]=f[k];
        for(const k of ["indices","sectors","ladder","pool"])m[k]=parse(k);
        state.market[day]=validateMarket(m);break;
      }
      case "market-import":{
        const m=validateMarket(JSON.parse(await f.file.text()));
        if(state.market[day]&&!confirm("用导入的快照替换 "+day+" 的行情？"))return;
        state.market[day]=m;break;
      }
      case "market-watch":case "market-boards":{
        const available=new Map([...marketSectorChoices(id),...(sectorSearchResults.get(event.target)||[])]);
        const codes=[...new Set(new FormData(event.target).getAll("boards"))];
        if(codes.length>maxSelectedSectors)throw Error("每个交易日最多选择 "+maxSelectedSectors+" 个板块。");
        const key=mode==="market-watch"?"marketWatchByDate":"marketBoardsByDate";
        const previous=(mode==="market-watch"?marketWatch(id):marketBoardSelection(id)).map(x=>x.code);
        if(previous.length===codes.length&&codes.every(code=>previous.includes(code))){
          $("#dialog").close();
          return;
        }
        (state[key]??={})[id]=codes.flatMap(code=>{
          const board=available.get(code);
          return board?[{code,name:board.name,...(board.type?{type:board.type}:{})}]:[];
        });
        marketIssues.delete(id);
        break;
      }
      case "news-edit":{
        const url=f.url?marketNewsFeed.url(f.url):"";
        if(!f.headline||!localData.dateKey(f.day)||f.url&&!url)throw Error("请填写标题、有效日期和格式正确的原文链接。");
        const x={id:id||uid(),title:f.headline,day:f.day,time:f.time,source:f.source||"手动记录",url,category:f.category||marketNewsFeed.classify(f.headline),note:f.note,at:Date.parse(f.day+"T"+(f.time||"00:00")+":00+08:00"),manual:true};
        replace((state.newsNotes??=[]),x);day=f.day;break;
      }
      case "news-link":{
        const x=lookupNews(id);
        if(!x||!localData.dateKey(f.target)||f.target<x.day)throw Error("复盘日期应为消息发布当日或之后。");
        state.newsLinks??={};
        replace((state.newsLinks[f.target]??=[]),{...x,note:f.note});
        message="已纳入 "+f.target+" 的市场复盘";break;
      }
      case "pool-role":{
        const value=f.role==="custom"?f.customRole:f.role;
        if(f.role==="custom"&&!value)throw Error("请填写自定义角色，或选择未标注。");
        state.poolRoles={...state.poolRoles,[day]:{...state.poolRoles?.[day],[id]:value}};
        break;
      }
      case "import-workbook":case "import-trade":case "import-position":case "import-trend":{
        if(state.demo&&mode!=="import-trend")throw Error("请先在首页点击「开始正式记录」。");
        message=await importLocal(f.file,mode.slice(7),day);
        break;
      }
      case "broker-position":{
        let snapshot;
        try{snapshot=readBrokerPayload(f.positionPayload);}catch(error){
          if(!desktop)throw error;
          reportBroker(error.message,"error");return;
        }
        if(state.demo){
          if(!confirm("清空演示数据并保存这份真实持仓快照？"))return;
          state=migrate(blank());
        }
        storeBrokerSnapshot(snapshot);day=snapshot.date;go("positions");message="已保存交易软件持仓快照";break;
      }
      case "position":{
        const old=state.positions.find(p=>p.id===id);
        const pid=id||uid();
        replace(state.positions,{...old,...f,day,id:pid});
        const verified=state.brokerSnapshots?.[day];
        if(verified&&!verified.ids.includes(pid))verified.ids.push(pid);
        if(verified?.checkedIds&&!verified.checkedIds.includes(pid))verified.checkedIds.push(pid);
        break;
      }
      case "case":replace(state.cases,{...f,day:state.cases.find(x=>x.id===id)?.day||day,id:id||uid()});break;
      case "reminder":{
        if(!f.text||!f.scene)throw Error("请填写提醒和同类情境。");
        const old=state.reminders.find(x=>x.id===id);
        const r={...f,threshold:Number(f.threshold),id:id||uid(),events:old?.events||[],pinned:old?.pinned??true};
        if(streak(r)>=r.threshold)r.pinned=false;
        replace(state.reminders,r);break;
      }
      case "rem-event":{
        const r=state.reminders.find(x=>x.id===id);
        if(!f.evidence&&!pendingImages.length)throw Error("请填写证据说明或贴一张截图。");
        if(f.evidence&&r.events.some(e=>e.day===f.day&&e.evidence===f.evidence))throw Error("已有同日期、同证据的记录。");
        const images=await Promise.all(pendingImages.map(async x=>{const k="image:"+uid();await localData.db("put",k,x);return k;}));
        r.events.push({...f,id:uid(),images});r.events.sort((a,b)=>a.day.localeCompare(b.day));
        pendingImages=[];
        const last=r.events.at(-1);
        if(last?.result==="再犯")r.pinned=true;
        if(streak(r)>=r.threshold){r.pinned=false;message="已达连续正确次数，提醒自动取消置顶";}
        break;
      }
      case "note":replace(state.notes,{...f,day,id:id||uid()});break;
      case "rule-notes":state.ruleNotes=f.text;break;
      case "rule":if(!f.text)throw Error("请填写纪律正文。");if(id==="")state.rules.push(f);else state.rules[Number(id)]=f;break;
      case "training":if(!f.title)throw Error("请填写训练主题。");state.weeklyTraining[id]=f;break;
      case "watch":{
        const list=[];
        for(const i of [0,1]){
          if(!f["code"+i]&&!f["name"+i])continue;
          const code=publicQuotes.normalizeCode(f["code"+i]);
          if(!code||!f["name"+i])throw Error("请同时填写关注名称和有效代码。");
          if(list.some(x=>x.code===code))throw Error("两个关注代码不能相同。");
          list.push({name:f["name"+i],code});
        }
        state.watchlist=list;chartSymbol=list[0]?.code||"";break;
      }
      case "restore":{
        const restored=restoreValid(JSON.parse(await f.file.text()));
        if(!confirm(desktop?"确认用这个备份替换此 Mac 应用中的复盘记录？":"确认用这个备份替换当前浏览器中的复盘记录？"))return;
        if(restored.attachments&&typeof restored.attachments==="object"){
          for(const [k,v] of Object.entries(restored.attachments)){
            if(k.startsWith("image:")&&typeof v==="string"&&/^data:image\/(webp|png|jpeg);base64,[\w+/=]+$/.test(v))await localData.db("put",k,v);
          }
          delete restored.attachments;
        }
        state=migrate(restored);day=state.demo?demoDay:today;message="备份已恢复";break;
      }
    }
    $("#dialog").close();
    save(message);
  } catch(error) {toast(error instanceof SyntaxError?"JSON 文件格式有误。":error.message,"error");}
});
addEventListener("hashchange",()=>{
  if(trial&&location.hash==="#auction"&&marketNewsFeed.tradingDay(chinaDate()))day=chinaDate();
  if(location.hash==="#positions"&&positionReturnDay){day=positionReturnDay;positionReturnDay="";}
  render();scrollTo(0,0);
  if(page==="trades"&&positionLinkedPlan){
    const id=positionLinkedPlan;
    positionLinkedPlan="";
    const plan=Array.from(document.querySelectorAll('[data-act="plan-edit"]')).find(b=>b.dataset.id===id);
    plan?.closest(".plan-submission")?.scrollIntoView({block:"start"});
  }
});
render();
void syncBroker();
void refreshStoredBrokerNames();
refreshActiveHoldingsAdvice();
localData.db("get","workbook").then(x=>{connectedFile=x||null;return synchronize();}).catch(()=>{});
addEventListener("focus",()=>{void syncBroker();void synchronize();void refreshStoredBrokerNames();});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)void synchronize();});
addEventListener("focus",()=>{if(page==="market")void refreshMarket();if(page==="calendar")void refreshBars();});
addEventListener("online",()=>{
  marketIssues.clear();barIssues.clear();impactIssues.clear();newsIssues.clear();
  holdingsAdviceAttempts.clear();
  for(const [id,cached] of barCache)if(cached.retry)barCache.set(id,{...cached,at:0});
  render();
  void syncBroker();
  brokerNameRetryAt.clear();
  void refreshStoredBrokerNames();
  refreshActiveHoldingsAdvice();
});
setInterval(()=>{
  if(document.hidden)return;
  void syncBroker();
  void refreshStoredBrokerNames();
  refreshActiveHoldingsAdvice();
  if(!$("#dialog").open){
    void synchronize();
    if(page==="market"&&day===latestWeekday(chinaDate()))void refreshMarket();
  }
  if(page==="calendar"&&(!$("#dialog").open||editing?.chartDay))void refreshBars();
  if(page==="news"&&!$("#dialog").open){void refreshNews();void refreshImpacts();}
},60000);
