"use strict";

const publicQuotes = (() => {
  const east="https://push2delay.eastmoney.com", eastHistory="https://push2his.eastmoney.com";
  const topics="https://push2ex.eastmoney.com";
  const qq="https://ifzq.gtimg.cn";
  const search="https://searchapi.eastmoney.com";
  const quoteFields="f12,f14,f2,f3,f6,f104,f105,f106,f124,f297";
  const indexes=[
    ["000001","上证指数","sh000001"],["399001","深证成指","sz399001"],["000680","科创板指数","sh000680"],["000688","科创50","sh000688"],["HSTECH","恒生科技指数","hkHSTECH"]
  ];
  const baseWatch={code:"sh510300",name:"沪深300 ETF"};
  const knownCodes={"588000":"sh588000","000001":"sh000001","399001":"sz399001","000680":"sh000680","000688":"sh000688",hstech:"hkHSTECH"};
  const asNumber=(x)=>x!==""&&x!=null&&Number.isFinite(Number(x))?Number(x):null;
  const shift=(d,n)=>new Date(Date.parse(d+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);
  const shortDate=(x)=>String(x).replace(/-/g,"");
  const localDate=(x)=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai"}).format(new Date(Number(x)*1000));
  const isArray=(x)=>Array.isArray(x)?x:[];
  const numberOrEmpty=(x)=>asNumber(x)??"";
  const safe=async (p)=>{try{return await p;}catch{return null;}};
  async function json(host,path,params){
    const url=new URL(path,host);
    url.search=new URLSearchParams(params);
    if(globalThis.reviewDeskDesktop)return reviewDeskDesktop.json(url);
    const res=await fetch(url,{signal:AbortSignal.timeout(8500),credentials:"omit"});
    if(!res.ok)throw Error("行情服务连接失败");
    return res.json();
  }
  async function securityNames(codes){
    const marketId=code=>code.length===5?116:/^(?:5|6|900)/.test(code)?1:0;
    const wanted=[...new Set(codes.filter(code=>/^\d{5,6}$/.test(code)))];
    const names=new Map();
    for(let start=0;start<wanted.length;start+=40){
      const group=wanted.slice(start,start+40);
      const list=await safe(json(east,"/api/qt/ulist.np/get",{
        secids:group.map(code=>marketId(code)+"."+code).join(","),np:"1",fltt:"2",fields:"f12,f13,f14"
      }));
      for(const row of list?.rc===0?isArray(list.data?.diff):[]){
        const code=String(row.f12??""), label=String(row.f14??"").trim();
        if(group.includes(code)&&row.f13!=null&&Number(row.f13)===marketId(code)&&
           !localData.brokerNameIncomplete(label,code))names.set(code,label);
      }
    }
    const remaining=wanted.filter(code=>!names.has(code));
    for(let start=0;start<remaining.length;start+=8){
      await Promise.all(remaining.slice(start,start+8).map(async code=>{
        const market=marketId(code);
        const symbol=(market===1?"sh":market===116?"hk":/^9[2]/.test(code)?"bj":"sz")+code;
        const response=await safe(json(qq,"/appstock/app/fqkline/get",{param:`${symbol},day,,,2,`}));
        const quote=response?.data?.[symbol]?.qt?.[symbol];
        const label=String(quote?.[1]??"").trim();
        if(String(quote?.[2])===code&&!localData.brokerNameIncomplete(label,code))names.set(code,label);
      }));
    }
    return names;
  }
  async function topic(day,path,sort){
    const key=shortDate(day);
    const r=await json(topics,path,{dpt:"wz.ztzt",ut:"7eea3edcaed734bea9cbfc24409ed989",Pageindex:"0",pagesize:"800",sort,date:key});
    const latest=String(r.data?.qdate??"");
    // qdate is the provider's latest session. The request's date selects the historical pool.
    if(r.rc!==0||!/^\d{8}$/.test(latest)||latest<key||!Array.isArray(r.data.pool)||asNumber(r.data.tc)!==r.data.pool.length)return null;
    return {latest,rows:r.data.pool};
  }
  async function daily(code,from,to){
    const j=await json(qq,"/appstock/app/fqkline/get",{param:[code,"day",from,to,"80",""].join(",")});
    return isArray(j?.data?.[code]?.day).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x[0])).sort((a,b)=>a[0].localeCompare(b[0]));
  }
  function dailyChange(data,day){
    const i=data.findIndex(x=>x[0]===day);
    if(i<1)return null;
    const [last,prev]=[data[i],data[i-1]].map(x=>asNumber(x[2]));
    return last>0&&prev>0?100*(last/prev-1):null;
  }
  async function eastHistoryRows(secid,day,interval=101,span=16){
    const j=await json(eastHistory,"/api/qt/stock/kline/get",{secid,fields1:"f1,f2,f3,f4,f5,f6",fields2:"f51,f52,f53,f54,f55,f56,f57,f58,f59,f60",klt:String(interval),fqt:"0",beg:shortDate(shift(day,-span)),end:shortDate(day),lmt:interval===101?"20":"640"});
    if(j.rc!==0||String(j.data?.code)!==secid.split(".")[1])return [];
    return isArray(j?.data?.klines).map(x=>x.split(","));
  }
  const planKind=code=>/^(?:15|5[12568])\d{4}$/.test(code)?"etf":/^(?:[036]\d{5}|92\d{4})$/.test(code)?"stock":"";
  const roundedPrice=(value,digits)=>{
    const scale=10**digits;
    return (Math.round((value+Number.EPSILON*value)*scale)/scale).toFixed(digits);
  };
  function priceLimit(base,rate,digits){
    const scale=10**digits, ticks=Math.round(base*scale);
    const rounded=Math.floor((ticks*(100+rate)+50)/100);
    return Math.max(1,rounded===ticks?ticks+Math.sign(rate):rounded)/scale;
  }
  async function planReference(input,day){
    const value=input.normalize("NFKC").trim();
    let code=value.match(/(?:^|\D)(\d{6})(?!\d)/)?.[1];
    if(!code){
      const suggestions=await json(search,"/api/suggest/get",{input:value,type:"14",count:"10"});
      const matches=isArray(suggestions?.QuotationCodeTable?.Data).filter(x=>x.Name===value&&planKind(x.Code));
      if(matches.length!==1)throw Error("请填写证券全名或 6 位代码。");
      code=matches[0].Code;
    }
    const kind=planKind(code);
    if(!kind)throw Error("请填写沪深北 A 股或沪深 ETF 的 6 位证券代码。");
    const secid=(/^[56]/.test(code)?"1.":"0.")+code;
    const today=localDate(Date.now()/1000);
    const [latest,history]=await Promise.all([
      safe(json(east,"/api/qt/stock/get",{secid,fltt:"2",fields:"f43,f51,f52,f57,f58,f59,f60,f86"})),
      safe(eastHistoryRows(secid,day>today?today:day))
    ]);
    const q=latest?.data;
    const valid=q?.f57===code&&Number(q.f86)>0;
    const digits=valid&&[2,3].includes(q.f59)?q.f59:kind==="etf"?3:2;
    const name=valid?q.f58:code, base=valid?asNumber(q.f60):null;
    const upper=valid?asNumber(q.f51):null, lower=valid?asNumber(q.f52):null;
    const quoteDate=valid?localDate(q.f86):"";
    const result={code,name,kind,digits,history:history||[]};
    if(quoteDate===day&&base>0)return {...result,base,upper:upper>base?upper:null,date:day,tag:"当日行情"};
    const actual=history?.find(x=>x[0]===day), prior=history?.filter(x=>x[0]<day).at(-1);
    if(actual&&asNumber(actual[2])>0&&asNumber(actual[9])!==null){
      const officialBase=Number(roundedPrice(Number(actual[2])-Number(actual[9]),digits));
      if(officialBase>0)return {...result,base:officialBase,upper:null,date:day,tag:"历史当日涨跌额倒算前收"};
    }
    const estimateTag=(date)=>date===today&&new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai",hour:"2-digit",minute:"2-digit"}).format(new Date())<"15:00"?"盘中最新价预估":"上一交易日收盘预估";
    if(prior&&asNumber(prior[2])>0&&(!quoteDate||prior[0]===quoteDate)){
      let next=shift(prior[0],1);
      while([0,6].includes(new Date(next+"T00:00:00Z").getUTCDay()))next=shift(next,1);
      if(day===next){
        const reference=Number(prior[2]);
        const rate=base>0&&upper>base&&lower>0&&lower<base&&[5,10,20,30].find(p=>priceLimit(base,p,digits)===upper&&priceLimit(base,-p,digits)===lower);
        return {...result,base:reference,upper:rate?priceLimit(reference,rate,digits):null,date:prior[0],tag:estimateTag(prior[0])};
      }
    }
    if(quoteDate&&asNumber(q.f43)>0){
      let next=shift(quoteDate,1);
      while([0,6].includes(new Date(next+"T00:00:00Z").getUTCDay()))next=shift(next,1);
      if(day===next){
        const reference=Number(q.f43);
        const rate=base>0&&[5,10,20,30].find(p=>priceLimit(base,p,digits)===upper&&priceLimit(base,-p,digits)===lower);
        return {...result,base:reference,upper:rate?priceLimit(reference,rate,digits):null,date:quoteDate,tag:estimateTag(quoteDate)};
      }
    }
    if(prior&&asNumber(prior[2])>0)return {...result,base:null,upper:null,date:prior[0],tag:"最近已核实日线"};
    throw Error("暂未核实到该计划日的前收价，可手动填入券商行情显示的前收。");
  }
  const boardHistory=(code,day,interval=101,span=16)=>eastHistoryRows("90."+code,day,interval,span);
  function turnoverChange(shRows,szRows,day,liveAmount){
    const cashByDay=(rows)=>new Map((rows||[]).map(x=>[x[0],asNumber(x[6])]));
    const sh=cashByDay(shRows), sz=cashByDay(szRows);
    const dates=[...sh.keys()].filter(d=>d<=day&&sh.get(d)>0&&sz.get(d)>0).sort();
    const latest=asNumber(liveAmount)??(dates.at(-1)===day?sh.get(day)+sz.get(day):null);
    const priorDay=dates.filter(d=>d<day).at(-1);
    const previous=priorDay?sh.get(priorDay)+sz.get(priorDay):null;
    return {amount:latest>0?Number((latest/1e12).toFixed(3)):"",change:latest>0&&previous>0?100*(latest/previous-1):"",priorDay:priorDay||""};
  }
  const fmtTime=(x)=>{const n=asNumber(x);if(!Number.isInteger(n)||n<92500||n>150000)return "";const s=String(n).padStart(6,"0");return s.slice(0,2)+":"+s.slice(2,4)+":"+s.slice(4);};
  function firstDownMinute(rows,day,price){
    const points=rows.filter(r=>r[0]?.startsWith(day+" ")).sort((a,b)=>a[0].localeCompare(b[0]));
    if(!points.length||!/^09:(?:2[5-9]|30|31)$/.test(points[0][0].slice(11,16)))return "";
    const match=points.find(r=>asNumber(r[4])!==null&&Math.abs(Number(r[4])-price)<0.0001);
    return match?.[0].slice(11,16)||"";
  }
  const firstDownCache=new Map();
  async function firstDownTime(row,day){
    const direct=fmtTime(row.fbt)||(asNumber(row.oc)===0?fmtTime(row.lbt):"");
    if(direct)return [direct,""];
    const price=asNumber(row.p), code=String(row.c||"");
    if(!(price>0)||!/^\d{6}$/.test(code)||![0,1].includes(Number(row.m)))return ["",""];
    const key=[day,code,price].join("|");
    if(firstDownCache.has(key))return [firstDownCache.get(key),"分钟K线"];
    const data=await safe(eastTrendData(row.m+"."+code));
    const minute=data?firstDownMinute(data.trends.map(x=>x.split(",")),day,price/1000):"";
    if(minute)firstDownCache.set(key,minute);
    return [minute,minute?"分钟K线":""];
  }
  const poolWarnings=["涨停股池未返回本交易日","跌停股池未返回本交易日","涨停开板股池未返回本交易日"];
  async function poolDetails(day){
    if(!marketNewsFeed.tradingDay(day))return {};
    const reports=await Promise.all([["涨停","/getTopicZTPool","fbt:asc"],["跌停","/getTopicDTPool","fund:asc"],
      ["触及涨停后打开","/getTopicZBPool","zbc:desc"]].map(async ([status,path,sort])=>[status,await safe(topic(day,path,sort))]));
    return Object.fromEntries(reports.flatMap(([status,report])=>(report?.rows||[]).map(x=>{
      const turn=asNumber(x.hs), cap=asNumber(x.tshare), last=fmtTime(x.lbt), amount=asNumber(x.fund), limit=(asNumber(x.p)||0)/1000;
      const opens=asNumber(status==="跌停"?x.oc:x.zbc), first=fmtTime(x.fbt);
      const shape=status.startsWith("触及")?"炸板":first.startsWith("09:25")&&opens===0?"一字板":
        first.startsWith("09:25")&&opens>0?"T 字板":first?"盘中封板":"";
      return [status+"|"+x.c,{turn,cap,last,amount,shape,days:asNumber(x.zttj?.days),boards:asNumber(x.zttj?.ct),
        shares:amount!==null&&limit>0?Math.round(amount/limit):null}];
    })));
  }
  async function downOpen(day){
    const closing=await topic(day,"/getTopicDTPool","fund:asc");
    if(closing?.latest!==shortDate(day))throw Error("盘口异动仅提供最近一期。较早日期可查看已保存的记录。");
    const feed=await json(topics,"/getAllStockChanges",{type:32,pageindex:0,pagesize:1000,dpt:"wzchanges",ut:"7eea3edcaed734bea9cbfc24409ed989"});
    const events=feed.data?.allstock, total=asNumber(feed.data?.tc);
    if(feed.rc!==0||!Array.isArray(events)||total===null||events.length===0)throw Error("暂未取得可核实的打开跌停事件。");
    const closed=new Set(closing.rows.map(x=>x.c));
    const codes=new Map();
    for(const event of events){
      const code=event.c, time=fmtTime(event.tm);
      if(Number(event.t)!==32||!/^\d{6}$/.test(code||"")||!time||![0,1].includes(Number(event.m))||closed.has(code))continue;
      const record=codes.get(code)||{code,market:Number(event.m),times:new Set()};
      record.times.add(time);
      codes.set(code,record);
    }
    const pending=[...codes.values()];
    const rows=[], details={};
    let checked=0;
    for(let start=0;start<pending.length;start+=8){
      await Promise.allSettled(pending.slice(start,start+8).map(async item=>{
        const q=await json(east,"/api/qt/stock/get",{secid:item.market+"."+item.code,fltt:2,
          fields:"f43,f45,f48,f52,f57,f58,f86,f116,f168,f170"});
        const x=q.data;
        if(q.rc!==0||x?.f57!==item.code||!(Number(x.f86)>0)||localDate(x.f86)!==day)return;
        const close=asNumber(x.f43), low=asNumber(x.f45), limit=asNumber(x.f52);
        if(!(close>0)||!(low>0))return;
        checked++;
        if(!(limit>0)||Math.abs(low-limit)>0.00001||close<=limit)return;
        const status="触及跌停后打开";
        rows.push([x.f58||item.code,"",status,"","","",item.times.size,item.code,numberOrEmpty(x.f170),close,numberOrEmpty(x.f48)]);
        details[item.code]={cap:asNumber(x.f116),turn:asNumber(x.f168),openedAt:[...item.times].sort()[0],shape:"跌停打开"};
      }));
    }
    if(pending.length&&checked===0)throw Error("已找到异动线索，收盘行情暂未核实。");
    for(let start=0;start<rows.length;start+=40){
      const batch=rows.slice(start,start+40);
      const secids=batch.map(r=>codes.get(r[7]).market+"."+r[7]).join(",");
      const result=await safe(json(east,"/api/qt/ulist.np/get",{secids,fields:"f12,f100,f124",np:1,fltt:2}));
      const industries=new Map(isArray(result?.data?.diff).filter(x=>Number(x.f124)>0&&localDate(x.f124)===day&&typeof x.f100==="string"&&x.f100!=="-")
        .map(x=>[x.f12,x.f100]));
      batch.forEach(r=>{r[1]=industries.get(r[7])||"";});
    }
    return {rows,details,checked,considered:pending.length,coverage:events.length===total};
  }
  async function limitPools(day){
    const now=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai"}).format(new Date());
    if(day>now||!marketNewsFeed.tradingDay(day))throw Error("请选择已到来的交易日。");
    const responses=await Promise.all([safe(topic(day,"/getTopicZTPool","fbt:asc")),safe(topic(day,"/getTopicDTPool","fund:asc")),safe(topic(day,"/getTopicZBPool","zbc:desc"))]);
    // An all-empty response for an older date can also mean the requested history has expired.
    const available=responses.some(x=>x?.rows.length||x?.latest===shortDate(day));
    const [top,down,broken]=responses.map(x=>available?x?.rows??null:null);
    const ladder={};
    for(const x of top||[]){const n=Number(x.lbc);if(n>0)ladder[n]=(ladder[n]||0)+1;}
    const pool=(data,status)=>isArray(data).filter(x=>typeof x.n==="string").map(x=>{
      const price=asNumber(x.p);
      return [x.n,x.hybk||"",status,fmtTime(x.fbt),numberOrEmpty(status==="涨停"?x.lbc:status==="跌停"?x.days:null),"",numberOrEmpty(status==="跌停"?x.oc:x.zbc),x.c||"",numberOrEmpty(x.zdp),price>0?price/1000:"",numberOrEmpty(x.amount)];
    });
    const downRows=pool(down,"跌停"), downByCode=new Map((down||[]).map(x=>[x.c,x]));
    for(let i=0;i<downRows.length;i+=8){
      await Promise.all(downRows.slice(i,i+8).map(async row=>{
        [row[3],row[11]]=await firstDownTime(downByCode.get(row[7])||{},day);
      }));
    }
    return {marketUp:top?.length??"",marketDown:down?.length??"",touched:top!==null&&broken!==null?top.length+broken.length:"",
      pool:[...pool(top,"涨停"),...downRows,...pool(broken,"触及涨停后打开")],ladder:Object.entries(ladder).map(([k,v])=>[Number(k),v]),
      warnings:poolWarnings.filter((_,i)=>[top,down,broken][i]===null)};
  }
  const sectorKey=(x)=>String(x||"").replace(/[ⅠⅡⅢⅣⅤ]/g,"").trim();
  const boardList=(params)=>json(east,"/api/qt/clist/get",{
    pn:"1",pz:"100",po:"1",np:"1",fltt:"2",fid:"f3",fs:"m:90 t:2",...params
  });
  const conceptExamples=[
    ["BK1137","存储芯片"],["BK1152","高带宽内存"],["BK0917","半导体概念"],
    ["BK1090","机器人概念"],["BK1184","人形机器人"],["BK1134","算力概念"],
    ["BK0800","人工智能"],["BK1145","机器人执行器"]
  ].map(([code,name])=>({code,name,type:"概念"}));
  async function listBoardType(type){
    const fetchPage=async pn=>{
      const params={pn,po:"0",fid:"f12",fields:"f12,f14",fs:type==="行业"?"m:90 t:2":"m:90 t:3 f:!50"};
      const primary=await safe(boardList(params));
      if(primary?.rc===0)return primary;
      if(type==="行业")return null;
      return safe(json("https://79.push2.eastmoney.com","/api/qt/clist/get",{
        pz:"100",np:"1",fltt:"2",invt:"2",ut:"bd1d9ddb04089700cf9c27f6f7426281",...params
      }));
    };
    const first=await fetchPage(1), total=asNumber(first?.data?.total);
    if(first?.rc!==0||!(total>0)||total>1200)throw Error("板块目录暂时无法读取。");
    const pages=await Promise.all(Array.from({length:Math.ceil(total/100)-1},(_,i)=>safe(fetchPage(i+2))));
    const unique=new Map();
    for(const page of [first,...pages]){
      if(page?.rc!==0)continue;
      for(const x of isArray(page.data?.diff))if(/^BK\d{4}$/.test(x.f12)&&typeof x.f14==="string"&&x.f14.trim())unique.set(x.f12,{code:x.f12,name:x.f14.trim(),type});
    }
    if(!unique.size)throw Error("板块目录暂时无法读取。");
    return {entries:[...unique.values()],complete:unique.size===total};
  }
  async function sectorCatalog(){
    const [industry,concept]=await Promise.all(["行业","概念"].map(type=>safe(listBoardType(type))));
    const entries=new Map([...conceptExamples,...industry?.entries||[],...concept?.entries||[]].map(x=>[x.code,x]));
    // A mixed response can include industry boards. Keep the industry classification for matching codes.
    for(const board of industry?.entries||[])if(!conceptExamples.some(x=>x.code===board.code))entries.set(board.code,board);
    return {entries:[...entries.values()],complete:!!industry?.complete,conceptComplete:!!concept?.complete};
  }
  async function searchBoards(input){
    const data=await json(search,"/api/suggest/get",{input,type:"14",count:"20"});
    return isArray(data.QuotationCodeTable?.Data)
      .filter(x=>x.Classify==="BK"&&x.MktNum==="90"&&/^BK\d{4}$/.test(x.Code)&&["2","3"].includes(x.TypeUS))
      .map(x=>({code:x.Code,name:x.Name,type:x.TypeUS==="3"?"概念":"行业"}));
  }
  async function holdingBoardChoices(code){
    const market=/^6/.test(code)?"SH":code.startsWith("92")?"BJ":"SZ";
    const data=await json("https://emweb.securities.eastmoney.com","/PC_HSF10/CoreConception/PageAjax",{code:market+code});
    return isArray(data?.ssbk).filter(x=>x.SECURITY_CODE===code&&/^\d{3,4}$/.test(String(x.BOARD_CODE))&&x.BOARD_NAME)
      .map(x=>({code:"BK"+String(x.BOARD_CODE).padStart(4,"0"),name:x.BOARD_NAME}));
  }
  async function holdingBoardRanking(code,date){
    const fetchPage=pn=>boardList({pn,fs:"b:"+code,fid:"f12",po:"0",fields:"f12,f3,f124"});
    const first=await fetchPage(1), total=asNumber(first?.data?.total);
    const isDated=x=>Number(x.f124)>0&&localDate(x.f124)===date;
    if(first?.rc!==0||!(total>0)||total>1000||!isArray(first.data?.diff).some(isDated))return null;
    const pages=await Promise.all(Array.from({length:Math.ceil(total/100)-1},(_,i)=>fetchPage(i+2)));
    if(pages.some(p=>p?.rc!==0||asNumber(p?.data?.total)!==total))return null;
    const rows=new Map([first,...pages].flatMap(p=>isArray(p.data?.diff)).filter(x=>/^\d{6}$/.test(x.f12)).map(x=>[x.f12,x]));
    if(rows.size!==total)return null;
    const changes=[...rows].filter(([,x])=>isDated(x)&&asNumber(x.f3)!==null)
      .map(([symbol,x])=>[symbol,Number(x.f3)]).sort((a,b)=>b[1]-a[1]);
    if(!changes.length)return null;
    const result=new Map();
    let rank=0;
    changes.forEach(([symbol,pct],i)=>{
      if(i===0||pct!==changes[i-1][1])rank=i+1;
      result.set(symbol,{rank,total:changes.length});
    });
    return result;
  }
  async function boardMembers(code,day){
    const get=(pn)=>boardList({pn,fs:"b:"+code,fields:"f12,f13,f14,f3,f124"});
    const first=await get(1), total=asNumber(first?.data?.total), initial=isArray(first?.data?.diff);
    if(first?.rc!==0||!(total>0)||total>1000||!initial.some(x=>Number(x.f124)>0&&localDate(x.f124)===day))return null;
    const rest=await Promise.all(Array.from({length:Math.max(0,Math.ceil(total/100)-1)},(_,i)=>get(i+2)));
    if(rest.some(p=>p?.rc!==0||asNumber(p?.data?.total)!==total))return null;
    const rows=initial.concat(...rest.map(p=>isArray(p?.data?.diff)));
    const members=new Set(rows.filter(x=>/^\d{6}$/.test(String(x.f12))).map(x=>String(x.f12)));
    return members.size===total?members:null;
  }
  async function market(day,watch=[],sectorSelection=[]) {
    const selected=new Map([...watch,...sectorSelection].filter(x=>/^BK\d{4}$/.test(x.code)).map(x=>[x.code,x]));
    const requested=new Set(sectorSelection.map(x=>x.code));
    const boardFields="f2,f3,f6,f12,f14,f104,f105,f106,f124,f128,f297";
    const [limits,quote,boards,shCash,szCash,selectedQuotes]=await Promise.all([
      limitPools(day),
      safe(json(east,"/api/qt/ulist.np/get",{secids:"1.000001,0.399001,1.000680,1.000688",np:"1",fltt:"2",fields:quoteFields})),
      safe(boardList({fields:boardFields})),
      safe(eastHistoryRows("1.000001",day)),safe(eastHistoryRows("0.399001",day)),
      selected.size?safe(json(east,"/api/qt/ulist.np/get",{secids:[...selected.keys()].map(code=>"90."+code).join(","),np:"1",fltt:"2",fields:boardFields})):null
    ]);
    const rows=isArray(quote?.data?.diff).filter(x=>String(x.f297)===shortDate(day));
    const current=new Map(rows.map(x=>[x.f12,x]));
    const idx=await Promise.all(indexes.map(async ([id,name,code])=>{
      const latest=current.get(id), pct=asNumber(latest?.f3);
      if(pct!==null)return [name,pct,numberOrEmpty(latest.f2)];
      const history=await safe(daily(code,shift(day,-12),day))||[];
      return [name,dailyChange(history,day)??"",numberOrEmpty(history.find(x=>x[0]===day)?.[2])];
    }));
    const sh=current.get("000001"), sz=current.get("399001");
    if(!idx.some(x=>x[1]!=="")&&!limits.pool.length)throw Error("没有核实到这个交易日，可能休市或数据源未覆盖。");
    const add=(a,b,k)=>a&&b&&asNumber(a[k])!==null&&asNumber(b[k])!==null?Number(a[k])+Number(b[k]):"";
    const turnover=turnoverChange(shCash,szCash,day,add(sh,sz,"f6"));
    const counter=new Map();
    for(const row of limits.pool){
      const key=sectorKey(row[1]), type=row[2]==="涨停"?"up":row[2]==="跌停"?"down":"";
      if(!key||!type)continue;
      const n=counter.get(key)||{up:0,down:0};
      n[type]++;counter.set(key,n);
    }
    const sorted=isArray(boards?.data?.diff).filter(x=>/^BK\d{4}$/.test(x.f12)&&asNumber(x.f3)!==null);
    const sameDay=x=>Number(x?.f124)>0&&localDate(x.f124)===day;
    const currentBoards=sorted.filter(sameDay);
    const candidates=currentBoards.length?currentBoards.slice(0,12):sorted.filter(x=>counter.has(sectorKey(x.f14))).slice(0,12);
    const defaultCodes=new Set(candidates.map(x=>x.f12));
    const boardQuotes=new Map([...sorted,...isArray(selectedQuotes?.data?.diff)].map(x=>[x.f12,x]));
    for(const x of candidates)boardQuotes.set(x.f12,x);
    const codes=[...new Set([...defaultCodes,...selected.keys()])];
    const limitCodes=(status,total)=>total===""?null:new Set(limits.pool.filter(r=>r[2]===status&&/^\d{6}$/.test(r[7])).map(r=>r[7]));
    const upper=limitCodes("涨停",limits.marketUp), lower=limitCodes("跌停",limits.marketDown);
    const shSeries=new Map((shCash||[]).map(r=>[r[0],asNumber(r[2])]));
    if(shSeries.size<6||!(shSeries.get(day)>0)){
      const reference=await safe(daily("sh000001",shift(day,-20),day))||[];
      for(const row of reference)if(!(shSeries.get(row[0])>0))shSeries.set(row[0],asNumber(row[2]));
    }
    if(asNumber(sh?.f2)>0)shSeries.set(day,Number(sh.f2));
    const shDateList=[...shSeries.keys()].filter(d=>d<=day&&shSeries.get(d)>0).sort();
    const tradingDays=shDateList.slice(-5);
    const windowReturn=(series,length)=>{
      const start=shDateList.at(-1)===day?shDateList.at(-length-1):null;
      const a=series.get(start), z=series.get(day);
      return a>0&&z>0?100*(z/a-1):null;
    };
    const benchmarkDay=asNumber(idx[0]?.[1]);
    const benchmark3=windowReturn(shSeries,3), benchmark5=windowReturn(shSeries,5);
    async function readBoard(code){
      const b=boardQuotes.get(code), exact=sameDay(b), name=b?.f14||selected.get(code).name;
      const [bars,members]=await Promise.all([safe(boardHistory(code,day)),exact&&(defaultCodes.has(code)||requested.has(code))&&(upper?.size||lower?.size)?safe(boardMembers(code,day)):null]);
      const history=bars||[];
      const i=history.findIndex(x=>x[0]===day);
      const pct=(exact?asNumber(b.f3):null)??asNumber(history[i]?.[8]);
      const series=new Map(history.map(x=>[x[0],asNumber(x[2])]));
      if(exact&&asNumber(b.f2)>0)series.set(day,Number(b.f2));
      const change3=windowReturn(series,3), change5=windowReturn(series,5);
      const nums=counter.get(sectorKey(name));
      const amount=asNumber(history[i]?.[6])??(exact?asNumber(b.f6):null);
      const count=(codes,fallback)=>codes===null?"":codes.size===0?0:members?[...codes].filter(c=>members.has(c)).length:fallback??"";
      const breadth=[b?.f104,b?.f105,b?.f106].map(asNumber);
      const breadthTotal=exact&&breadth.every(x=>Number.isInteger(x)&&x>=0)?breadth.reduce((sum,x)=>sum+x,0):"";
      const row=pct===null?null:[name,pct,count(upper,nums?.up),count(lower,nums?.down),breadthTotal,exact?b.f128||"":"",change3??"",amount??"",exact?numberOrEmpty(b.f104):"",exact?numberOrEmpty(b.f105):""];
      const trend={name,code,periods:{1:{change:pct,benchmark:benchmarkDay},3:{change:change3,benchmark:benchmark3},5:{change:change5,benchmark:benchmark5}}};
      return {code,row,trend};
    }
    const boardData=[];
    for(let i=0;i<codes.length;i+=8)boardData.push(...await Promise.all(codes.slice(i,i+8).map(readBoard)));
    const ranked=boardData.filter(x=>defaultCodes.has(x.code)&&x.row).sort((a,b)=>b.row[1]-a.row[1]);
    const sectors=ranked.map(x=>x.row);
    const sectorTrends=[...ranked,...boardData.filter(x=>!ranked.includes(x))].map(x=>x.trend);
    const customSectorRows=Object.fromEntries(boardData.filter(x=>requested.has(x.code)&&x.row).map(x=>[x.code,x.row]));
    const warnings=[...limits.warnings];
    if(!sh||!sz)warnings.push("历史涨跌家数暂不可用");
    if(turnover.change==="")warnings.push("成交额环比待核");
    if(!sectors.length)warnings.push("板块行情暂不可用");
    return {...limits,source:"东方财富 · 腾讯行情",updated:day,loadedAt:Date.now(),sortFieldsVersion:8,up:add(sh,sz,"f104"),flat:add(sh,sz,"f106"),down:add(sh,sz,"f105"),turnover:turnover.amount,change:turnover.change,turnoverPriorDay:turnover.priorDay,tradingDays,sectorTrends,customSectorRows,requestedSectorCodes:[...requested],sectorsFromDayQuote:currentBoards.length>0,
      indices:idx,sectors,warnings};
  }
  function normalizeCode(input) {
    const x=input.trim().toLowerCase();
    if(knownCodes[x])return knownCodes[x];
    if(/^(sh|sz)\d{6}$/.test(x))return x;
    if(/^hk\d{5}$/.test(x))return x;
    if(/^bk\d{4}$/.test(x))return x.toUpperCase();
    if(/^\d{6}$/.test(x))return (/^[569]/.test(x)?"sh":"sz")+x;
    return "";
  }
  function minutePoint(date,time,price,volume){
    const p=asNumber(price), v=asNumber(volume);
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(time)||!(p>0))return null;
    return {day:date,time,price:p,volume:v>=0?v:null,previous:""};
  }
  async function eastTrendData(secid){
    const a=await json(eastHistory,"/api/qt/stock/trends2/get",{secid,fields1:"f1,f2,f3,f4,f5,f6,f7,f8,f9,f10,f11,f12,f13",fields2:"f51,f52,f53,f54,f55,f56,f57,f58",iscr:"0",iscca:"0",ndays:"5"});
    return a.rc===0&&String(a.data?.code||"").toLowerCase()===secid.split(".")[1].toLowerCase()&&Array.isArray(a.data.trends)?a.data:null;
  }
  async function eastMinutes(code){
    const prefix=code.slice(0,2), secid=(prefix==="BK"?"90":prefix==="sh"?"1":prefix==="sz"?"0":"116")+"."+(prefix==="BK"?code:code.slice(2));
    const data=await eastTrendData(secid);
    if(!data)return null;
    const points=data.trends.flatMap(item=>{
      const r=item.split(","), p=minutePoint(r[0].slice(0,10),r[0].slice(11,16),r[2],r[5]);
      return p?[p]:[];
    });
    const last=points.at(-1)?.day, previous=asNumber(data.preClose);
    if(last&&previous>0)for(const p of points)if(p.day===last)p.previous=previous;
    return points;
  }
  async function tencentMinutes(code){
    const a=await json(qq,"/appstock/app/day/query",{code});
    const days=isArray(a?.data?.[code]?.data);
    return days.flatMap(entry=>{
      const date=String(entry.date||"").replace(/^(\d{4})(\d{2})(\d{2})$/,"$1-$2-$3");
      let prev=0;
      return isArray(entry.data).flatMap(x=>{
        const [clock,p,v]=String(x).trim().split(/\s+/), current=asNumber(v);
        const volume=current===null||current<prev?null:current-prev;
        if(current!==null&&current>=prev)prev=current;
        const point=minutePoint(date,clock.slice(0,2)+":"+clock.slice(2,4),p,volume);
        return point?[point]:[];
      });
    });
  }
  async function candles(code, month) {
    const begin=month+"-01";
    const [y,m]=month.split("-").map(Number);
    const end=shift(new Date(Date.UTC(y,m,1)).toISOString().slice(0,10),-1);
    const [east,history]=await Promise.all([safe(eastMinutes(code)),safe(code.startsWith("BK")?boardHistory(code,end,101,47):daily(code,shift(begin,-14),end))]);
    let source="东方财富", raw=east;
    if(!raw?.length&&!code.startsWith("BK")){raw=await safe(tencentMinutes(code));source="腾讯行情";}
    const prior=new Map();
    for(const [i,row] of (history||[]).entries())if(i>0)prior.set(row[0],asNumber(history[i-1][2]));
    const points=(raw||[]).filter(x=>x.day.startsWith(month)).map(x=>({...x,previous:x.previous||prior.get(x.day)||""}));
    if(!points.length)throw Error("公开源未返回该月的分钟分时，历史只显示已缓存的交易日。");
    return {points,source};
  }
  async function planBenchmark(day){
    const rows=await safe(daily("sh000001",shift(day,-12),day))||[];
    return dailyChange(rows,day);
  }
  async function holdingReference(input,day){
    const primary=await safe(planReference(input,day));
    const code=primary?.code||input.match(/(?:^|\D)(\d{6})(?!\d)/)?.[1];
    if(primary?.history.some(x=>x[0]===day)&&primary.history.length>=4)return {...primary,source:"东方财富"};
    const kind=planKind(code||"");
    if(!kind)return primary;
    const sec=/^[56]/.test(code)?"sh":code.startsWith("92")?"bj":"sz";
    const history=await safe(daily(sec+code,shift(day,-20),day));
    if(history?.some(x=>x[0]===day)&&history.length>=4){
      return {...primary,code,name:primary?.name||code,kind,digits:primary?.digits??(kind==="etf"?3:2),history,source:"腾讯行情"};
    }
    return primary;
  }
  async function holdingMarket(asOf){
    const sh=await safe(daily("sh000001",shift(asOf,-16),asOf))||[];
    if(!sh.length)sh.push(...await safe(eastHistoryRows("1.000001",asOf))||[]);
    const date=sh.at(-1)?.[0];
    if(!date)throw Error("未核实到最近一个已收盘交易日。");
    const change=(bars,days)=>{
      const a=asNumber(bars.at(-days-1)?.[2]), z=asNumber(bars.at(-1)?.[2]);
      return bars.at(-1)?.[0]===date&&a>0&&z>0?100*(z/a-1):null;
    };
    const benchmarks={sh000001:{name:"上证指数",one:change(sh,1),three:change(sh,3)}};
    await Promise.all([["sz399001","深证成指"],["sh000688","科创50"],["hkHSTECH","恒生科技"]].map(async ([code,name])=>{
      const bars=await safe(daily(code,shift(date,-16),date))||[];
      benchmarks[code]={name,one:change(bars,1),three:change(bars,3)};
    }));
    return {date,benchmarks};
  }
  async function cohortChange(code,date){
    if(!/^\d{6}$/.test(code))return null;
    const prefix=/^[56]/.test(code)?"sh":/^(?:4|8|92)/.test(code)?"bj":"sz";
    const symbol=prefix+code;
    let previous=shift(date,-1);
    while(!marketNewsFeed.tradingDay(previous))previous=shift(previous,-1);
    const quoted=await safe(json(qq,"/appstock/app/fqkline/get",{param:[symbol,"day",previous,date,"4","qfq"].join(",")}));
    const series=quoted?.data?.[symbol];
    const value=dailyChange(isArray(series?.qfqday??series?.day).filter(row=>row[0]===previous||row[0]===date).sort((a,b)=>a[0].localeCompare(b[0])),date);
    if(value!==null)return value;
    const data=await safe(eastHistoryRows((prefix==="sh"?"1.":"0.")+code,date,101,5));
    return asNumber(data?.find(row=>row[0]===date)?.[8]);
  }
  async function afterExit(code,exit,cutoff){
    if(!planKind(code)||exit>=cutoff)return null;
    const end=shift(exit,28)<cutoff?shift(exit,28):cutoff;
    const calendar=await daily("sh000001",exit,end);
    if(!calendar.some(r=>r[0]===exit))return null;
    const sessions=[...new Set(calendar.map(r=>r[0]).filter(d=>d>=exit&&d<=end))].slice(0,6);
    if(sessions.length<2)return null;
    const symbol=(/^[56]/.test(code)?"sh":code.startsWith("92")?"bj":"sz")+code;
    const series=await safe(json(qq,"/appstock/app/fqkline/get",{param:[symbol,"day",exit,sessions.at(-1),"35","qfq"].join(",")}));
    const record=series?.data?.[symbol];
    let prices=isArray(record?.qfqday??record?.day), source="腾讯日线（前复权）";
    if(!prices.some(r=>r[0]===exit)){
      const secid=(symbol.startsWith("sh")?"1.":"0.")+code;
      const date=sessions.at(-1);
      const fallback=await safe(json(eastHistory,"/api/qt/stock/kline/get",{secid,fields1:"f1,f2,f3,f4,f5,f6",
        fields2:"f51,f52,f53",klt:101,fqt:1,beg:shortDate(exit),end:shortDate(date),lmt:35}));
      if(fallback?.rc===0&&fallback.data?.code===code)prices=isArray(fallback.data.klines).map(line=>line.split(","));
      source="东方财富日线（前复权）";
    }
    const byDay=new Map(prices.map(row=>[row[0],asNumber(row[2])]));
    const base=byDay.get(exit), points={};
    if(!(base>0))return null;
    for(const n of [1,3,5]){
      const date=sessions[n];
      if(!date)continue;
      const close=byDay.get(date), previous=byDay.get(sessions[n-1]);
      points[n]={date,cumulative:close>0?100*(close/base-1):null,daily:close>0&&previous>0?100*(close/previous-1):null};
      if(close>0&&points[n].daily===null)points[n].daily=await safe(cohortChange(code,date));
    }
    return {points,source};
  }
  return {market,limitPools,candles,normalizeCode,baseWatch,securityNames,sectorCatalog,conceptExamples,searchBoards,holdingBoardChoices,holdingBoardRanking,
    planReference,planBenchmark,holdingReference,holdingMarket,roundedPrice,planKind,cohortChange,boardMembers,poolDetails,downOpen,afterExit};
})();
