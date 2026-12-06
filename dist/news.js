"use strict";

const marketNewsFeed = (() => {
  const source="华尔街见闻";
  const liveUrl="https://wallstreetcn.com/live/global";
  const labels=["政策监管","宏观与利率","行业与板块","公司动态","海外市场","其他"];
  const rules=[
    ["政策监管",/证监会|交易所|央行.{0,8}(发布|支持)|监管|国务院|国常会|国资委|工信部|发改委|财政部|新规|征求意见|政策/],
    ["宏观与利率",/美联储|降息|加息|利率|非农|通胀|CPI|PPI|GDP|PMI|失业率|国债|汇率|货币政策|逆回购/i],
    ["行业与板块",/半导体|算力|光模块|芯片|机器人|光伏|锂电|新能源|人工智能|供需|行业|板块|产线|产能|黄金|原油|存储|有色|铜价|证券|军工|医药/],
    ["公司动态",/公司|公告|业绩|回购|增持|减持|并购|重组|订单|季报|年报|股份|控股|投产|财报/],
    ["海外市场",/美股|纳指|标普|道指|港股|恒生|日经|欧洲|关税|美债|美国|日本|欧盟|韩国|期货/]
  ];
  const dateFormat=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai"});
  const timeFormat=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai",hour:"2-digit",minute:"2-digit"});
  const classify=(title)=>rules.find(([,pattern])=>pattern.test(title))?.[0]||"其他";
  // Shanghai Stock Exchange annual closure calendar.
  const closed2026=[["01-01","01-03"],["02-15","02-23"],["04-04","04-06"],["05-01","05-05"],
    ["06-19","06-21"],["09-25","09-27"],["10-01","10-07"]];
  function shift(day,n){
    const date=new Date(day+"T00:00:00Z");
    date.setUTCDate(date.getUTCDate()+n);
    return date.toISOString().slice(0,10);
  }
  function tradingDay(day){
    const week=new Date(day+"T00:00:00Z").getUTCDay();
    return week>=1&&week<=5&&!(day.startsWith("2026-")&&closed2026.some(([a,b])=>a<=day.slice(5)&&day.slice(5)<=b));
  }
  function latestTradingDay(day){
    while(!tradingDay(day))day=shift(day,-1);
    return day;
  }
  function nextTradingDay(day){
    do{day=shift(day,1);}while(!tradingDay(day));
    return day;
  }
  function edition(day){
    return tradingDay(day)?day:shift(nextTradingDay(day),-1);
  }
  function editionDays(day){
    const end=edition(day), dates=[end];
    if(tradingDay(end))return dates;
    for(let prior=shift(end,-1);!tradingDay(prior);prior=shift(prior,-1))dates.unshift(prior);
    return dates;
  }
  const verifiedReports={};
  const verifiedReport=day=>verifiedReports[day];
  const verifiedItems=[];
  const verifiedAlerts=[];
  const alertRules=[
    ["核查后复牌",/核查.{0,14}(暨|并|及|后)复牌|停牌核查结果.{0,8}复牌/,"核对复牌日期及核查结论。"],
    ["停牌核查",/停牌(进行)?核查|核查.{0,4}继续停牌/,"核对停牌开始时间和复牌安排。"],
    ["监管警示",/警示函|行政监管措施决定书|采取.{0,6}(出具警示|责令改正).{0,8}监管措施/,"核对受到警示的主体及具体事项。"],
    ["重点监控",/纳入.{0,6}重点监控|被.{0,8}重点监控/,"核对被监控主体及公告列明的起止时间。"],
    ["监管工作函",/监管工作函|监管关注函|监管函/,"核对发函对象、事由及后续要求。"],
    ["立案调查",/立案告知书|被.{0,8}立案调查|证监会.{0,8}立案调查/,"核对被立案主体和涉及事项。"],
    ["处罚预告",/行政处罚事先告知书/,"核对告知书涉及事项及后续正式决定。"],
    ["处罚决定",/行政处罚决定书/,"核对处罚决定和涉及主体。"],
    ["风险警示预告",/可能.{0,5}(实施|叠加).{0,8}(退市|其他)风险警示/,"核对触发条件和后续公告。"],
    ["实施风险警示",/(实施|叠加).{0,8}(退市|其他)风险警示/,"核对实施日期、简称及交易安排。"],
    ["严重异常波动",/严重异常波动/,"核对公告列示的异动区间、指标及风险说明。"],
    ["异常波动",/股票.{0,4}(交易|价格|股价).{0,5}异常波动|股票交易风险提示/,"核对公司披露的交易异动或风险提示。"]
  ];
  function securityAlert(title){
    if(/传闻|据悉|未收到|撤销.{0,8}风险警示|回复|法律意见|持续督导/.test(title))return null;
    const index=alertRules.findIndex(([,rule])=>rule.test(title));
    if(index<0)return null;
    const [alert,,reason]=alertRules[index];
    return {alert,priority:120-index,reason};
  }
  function marketImpact(x){
    if(x.needsCheck||!["政策监管","宏观与利率","海外市场","行业与板块"].includes(x.category))return null;
    const title=x.title;
    if(/据报|据传|或将|预计|预测|未见|辟谣|不实|否认|引述/.test(title))return null;
    if(/下调.{0,12}(存款准备金率|融资保证金)|宣布降息|决定降准|完善.{0,8}(稳市机制|中长期资金入市)/.test(title)){
      return {...x,kind:"positive",stocks:[],reason:"可能支持流动性或风险偏好，留意实施细则与盘面反应。"};
    }
    if(/宣布加息|决定加息|正式加征.{0,16}关税|上调.{0,12}(存款准备金率|融资保证金)/.test(title)){
      return {...x,kind:"negative",stocks:[],reason:"可能增加融资成本或扰动风险偏好，留意适用范围与盘面反应。"};
    }
    if(/将(公布|发布).{0,15}(PMI|CPI|非农|利率决议)/i.test(title)){
      return {...x,kind:"watch",stocks:[],reason:"留意原定发布时间、实际值和市场预期。"};
    }
    return null;
  }
  function url(value){
    try{const u=new URL(value);return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password?u.href:"";}
    catch{return "";}
  }
  function read(item){
    const ms=Number(item?.display_time)*1000;
    const headline=String(item?.title||item?.highlight_title||"").replace(/<[^>]*>/g,"").trim().slice(0,170);
    if(!item?.id||!Number.isFinite(ms)||ms<1e12||!headline)return null;
    const link=url(item.uri)||"https://wallstreetcn.com/livenews/"+encodeURIComponent(item.id);
    return {id:"wscn-"+item.id,title:headline,day:dateFormat.format(ms),time:timeFormat.format(ms),at:ms,source,url:link,category:classify(headline),
      needsCheck:/传闻|据悉|知情人士|消息称|未经证实|传出/.test(headline)};
  }
  async function load(first,last){
    const earliest=Date.parse(first+"T00:00:00+08:00"), end=Date.parse(last+"T00:00:00+08:00")+86400000;
    const found=new Map();
    let cursor=Math.min(Math.floor(Date.now()/1000)+1,end/1000), complete=false;
    for(let page=0;page<10;page++){
      const params=new URLSearchParams({channel:"global-channel",limit:"100",cursor:String(cursor)});
      try{
        const data=await json("https://api-one-wscn.awtmt.com/apiv1/content/lives?"+params,"快讯来源暂时无法访问。");
        if(data.code!==20000||!Array.isArray(data.data?.items))throw Error("快讯来源返回了无法识别的数据。");
        for(const x of data.data.items.map(read).filter(Boolean))if(x.at>=earliest&&x.at<end)found.set(x.id,x);
        const next=Number(data.data.next_cursor);
        if(!data.data.items.length||next>0&&next*1000<earliest){complete=true;break;}
        if(!next||next>=cursor)break;
        cursor=next;
      }catch(error){
        if(!found.size)throw error;
        break;
      }
    }
    return {items:[...found.values()],partial:!complete};
  }
  const announcementRules=[
    ["negative",100,/收到.{0,18}(行政处罚决定书|立案告知书)|被证监会.{0,10}立案|证监会.{0,8}立案调查/,"监管调查或处罚已披露，后续影响以公告载明的对象、事项和处置为准。"],
    ["negative",90,/可能被实施.{0,5}退市风险警示|股票.{0,10}终止上市|将被实施.{0,5}退市风险警示/,"涉及上市或风险警示状态，留意公告所列触发条件与后续进展。"],
    ["negative",85,/业绩预亏|净利润.{0,8}预计亏损|业绩预告.{0,10}预减/,"公司盈利预期承压，需核对亏损区间和主要原因。"],
    ["negative",78,/股票交易风险提示|股票交易.{0,4}异常波动/,"公司披露交易波动风险，核对公告中的具体事项与成交承接。"],
    ["negative",70,/拟.{0,15}减持.{0,10}股份|股份减持计划(预披露|公告)|减持.{0,10}预披露/,"拟减持可能增加可售筹码，实际减持规模和实施时间以公告为准。"],
    ["positive",100,/签[订署].{0,18}(日常经营.{0,3}重大合同|重大销售合同|重大订单)|收到.{0,12}中标通知书/,"签订合同或收到中标通知可能支持后续收入，需核对规模、履约及确认节奏。"],
    ["positive",90,/业绩预增|净利润.{0,8}预计.{0,6}增长|业绩预告.{0,10}扭亏/,"披露的业绩展望偏积极，需核对比较基数及是否包含一次性收益。"],
    ["positive",70,/首次.{0,8}回购.{0,6}股份|回购.{0,8}股份.{0,5}实施完成/,"股份回购出现实际执行，需核对金额、占比及回购用途。"],
    ["positive",67,/取得.{0,15}(回购|增持)专项贷款承诺函/,"资金安排有进展，关注提款及实际回购或增持情况。"],
    ["positive",65,/增持.{0,8}计划.{0,6}实施完成|首次.{0,8}增持.{0,6}股份/,"股东增持已经执行，需核对实际规模与参与主体。"]
  ];
  function announcement(row,day){
    const title=String(row?.title||"").trim();
    if(!title||String(row?.notice_date||"").slice(0,10)!==day||!/^AN\d+$/.test(row?.art_code||""))return null;
    if(/传闻|据悉|终止减持|减持期限届满|减持计划届满|减持计划实施完毕|不减持|法律意见|核查意见|撤销.{0,8}风险警示/.test(title))return null;
    const match=announcementRules.find(([kind,,rule])=>rule.test(title)&&(kind!=="positive"||!/终止|取消|解除|框架|候选人|关联交易|尚未|拟签|补充协议|更正/.test(title)));
    const alert=securityAlert(title);
    if(!match&&!alert)return null;
    const [kind,priority,,reason]=match||["watch",0,undefined,alert.reason];
    const codes=(Array.isArray(row.codes)?row.codes:[]).filter(c=>String(c?.ann_type||"").split(",").includes("A")&&/^\d{6}$/.test(c.stock_code||"")&&c.short_name);
    if(!codes.length)return null;
    const stocks=[...new Map(codes.map(c=>[c.stock_code,{name:c.short_name,code:c.stock_code}])).values()];
    const code=stocks.find(c=>title.startsWith(c.name))?.code||stocks[0].code;
    return {id:"announce-"+row.art_code,title:title.slice(0,240),day,time:"",at:Date.parse(day+"T00:00:00+08:00"),source:"上市公司公告（东方财富）",
      url:"https://data.eastmoney.com/notices/detail/"+code+"/"+row.art_code+".html",category:"公司动态",kind,priority,reason,stocks,
      ...(alert?{alert:alert.alert,alertReason:alert.reason}:{})};
  }
  async function disclosurePage(day,page){
    const params=new URLSearchParams({sr:"-1",page_size:"100",page_index:String(page),ann_type:"A",client_source:"web",f_node:"0",s_node:"0",begin_time:day,end_time:day});
    const data=await json("https://np-anotice-stock.eastmoney.com/api/security/ann?"+params,"公司公告暂不可用。");
    if(Number(data.success)!==1||!Array.isArray(data.data?.list))throw Error("公司公告暂不可用。");
    return data.data;
  }
  async function json(url,message){
    if(globalThis.reviewDeskDesktop)return reviewDeskDesktop.json(url).catch(()=>{throw Error(message);});
    const response=await fetch(url,{credentials:"omit",signal:AbortSignal.timeout(9000)});
    if(!response.ok)throw Error(message);
    return response.json();
  }
  async function loadImpacts(day,limit=1,watched=[]){
    const first=await disclosurePage(day,1), pageCount=Math.min(6,Math.max(1,Math.ceil(Number(first.total_hits||0)/100)));
    const rest=await Promise.allSettled(Array.from({length:pageCount-1},(_,i)=>disclosurePage(day,i+2)));
    const rows=first.list.concat(...rest.flatMap(x=>x.status==="fulfilled"?[x.value.list]:[]));
    const picks=rows.map(row=>announcement(row,day)).filter(Boolean).sort((a,b)=>b.priority-a.priority);
    const best=["positive","negative"].flatMap(kind=>picks.filter(x=>x.kind===kind).slice(0,limit));
    const watchPicks=picks.filter(x=>x.stocks.some(s=>watched.includes(s.code)));
    return {day,items:[...new Map([...best,...watchPicks,...picks.filter(x=>x.alert)].map(x=>[x.id,x])).values()],
      partial:Number(first.total_hits)>pageCount*100||rest.some(x=>x.status==="rejected")};
  }
  return {load,source,liveUrl,labels,classify,url,loadImpacts,tradingDay,latestTradingDay,nextTradingDay,edition,editionDays,
    verifiedReport,verifiedItems,verifiedAlerts,reportDates:Object.keys(verifiedReports),marketImpact,securityAlert};
})();
