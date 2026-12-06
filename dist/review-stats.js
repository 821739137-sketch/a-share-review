"use strict";

const reviewStats = (() => {
  const horizons=[1,3,5];
  const inFlight=new Set(), attempts=new Map();
  const clock=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai",dateStyle:"short",timeStyle:"short"});
  const endOfDay=(date,snapshot,allowCarryover)=>{
    if(!snapshot?.capturedAt||!Number.isFinite(Date.parse(snapshot.capturedAt)))return false;
    const captured=clock.format(new Date(snapshot.capturedAt));
    return captured.slice(0,10)===date&&captured.slice(11)>="15:00" ||
      allowCarryover&&snapshot.carryoverFrom===captured.slice(0,10)&&
      marketNewsFeed.nextTradingDay(date)===snapshot.carryoverFrom&&captured.slice(11)<"09:15";
  };
  const getCode=row=>planSymbolCode(row.symbol,row.code);
  const qty=row=>Number(String(row.qty??"").replace(/,/g,""));

  function groups(){
    const trades=new Map();
    for(const row of state.trades){
      const code=getCode(row);
      if(!publicQuotes.planKind(code)||!["买入","卖出"].includes(row.side)||!marketNewsFeed.tradingDay(row.day))continue;
      const key=row.day+"|"+code;
      if(!trades.has(key))trades.set(key,[]);
      trades.get(key).push(row);
    }
    const snapshots=state.brokerSnapshots||{}, choices=state.clearanceChoices||{};
    const result=[];
    for(const [key,rows] of trades){
      const [date,code]=key.split("|");
      const ordered=rows.slice().sort((a,b)=>a.time.localeCompare(b.time));
      const sell=ordered.filter(t=>t.side==="卖出").at(-1);
      if(!sell)continue;
      const last=ordered.at(-1), decision=choices[key];
      const previous=marketNewsFeed.latestTradingDay(shiftDay(date,-1));
      const after=snapshots[date], before=snapshots[previous];
      let mode="";
      if(decision==="yes")mode="手动确认";
      if(!decision&&last.side==="卖出"&&!ordered.some(t=>t.side==="买入"&&t.time===last.time)){
        const holdings=endOfDay(date,after,true)?positionsOn(date).filter(p=>getCode(p)===code):null;
        const positive=holdings?.some(p=>qty(p)>0);
        if(holdings&&!holdings.length&&after.partial===false)mode="收盘持仓核实";
        if(!mode&&!positive&&endOfDay(previous,before,true)){
          const start=positionsOn(previous).filter(p=>getCode(p)===code);
          if(start.length&&start.every(p=>qty(p)>0)&&ordered.every(t=>qty(t)>0&&Number.isFinite(qty(t)))){
            let balance=start.reduce((n,p)=>n+qty(p),0);
            let valid=true;
            for(const t of ordered){
              balance+=(t.side==="买入"?1:-1)*qty(t);
              if(balance<-0.000001)valid=false;
            }
            if(valid&&Math.abs(balance)<0.000001)mode="持仓与成交推算";
          }
        }
      }
      result.push({key,date,code,name:sell.symbol,trade:sell.id,mode,rejected:decision==="no"});
    }
    return result.sort((a,b)=>b.date.localeCompare(a.date)||a.code.localeCompare(b.code));
  }

  const changes=n=>'<span class="'+pctClass(n??0)+'">'+percent(n)+'</span>';
  const nextDate=(date,count)=>{
    let result=date;
    for(let i=0;i<count;i++)result=marketNewsFeed.nextTradingDay(result);
    return result;
  };
  const settledDay=()=>{
    const now=chinaDate();
    return marketNewsFeed.latestTradingDay(stamp().slice(-5)>="15:20"?now:shiftDay(now,-1));
  };
  const busy=()=>inFlight.size>0;
  function panel(date){
    const items=groups().filter(x=>x.date<=date), confirmed=items.filter(x=>x.mode);
    const pending=items.filter(x=>!x.mode&&!x.rejected);
    const decided=items.filter(x=>x.rejected);
    const stored=state.clearanceReturns||{};
    const display=(item,n)=>{
      const saved=stored[item.key], observation=saved?.points?.[n];
      const target=observation?.date||nextDate(item.date,n);
      if(!observation?.date)return meta(target.slice(5)+" · "+(target>settledDay()?"待到期":"行情待核"));
      if(observation.cumulative==null)return meta(target.slice(5)+" · 缺收盘价");
      return changes(observation.cumulative)+'<br>'+meta(target.slice(5)+" · 当日 ")+changes(observation.daily);
    };
    return card("清仓后走势",'<p class="hint">主值为相对清仓日收盘的累计涨跌幅。下方列目标交易日的当日涨跌幅。缺失或停牌留空，未核实的卖出可手动确认。</p>'+
      (confirmed.length?table(["清仓日","标的","第 1 日","第 3 日","第 5 日","确认方式",""],confirmed.map(x=>[
        h(x.date),h(x.name+" "+x.code),...horizons.map(n=>display(x,n)),h(x.mode),button("更正","clearance-choice",x.key,"link")])):empty("暂无已确认清仓。"))+
      (pending.length?'<details><summary>待核对卖出（'+pending.length+' 项）</summary>'+
        table(["日期","标的",""],pending.map(x=>[h(x.date),h(x.name+" "+x.code),button("确认清仓","clearance-choice",x.key,"link")]))+'</details>':"")+
      (decided.length?'<details><summary>已标记为未清仓（'+decided.length+' 项）</summary>'+
        table(["日期","标的",""],decided.map(x=>[h(x.date),h(x.name+" "+x.code),button("更正","clearance-choice",x.key,"link")]))+'</details>':""),
      busy()?meta("正在核对收盘行情…"):button("刷新走势","clearance-refresh","","link"));
  }

  async function refresh(date,force=false){
    if(state.demo||busy())return;
    const original=state, cutoff=settledDay();
    const list=groups().filter(x=>x.mode&&x.date<=date&&x.date<cutoff).filter(x=>{
      const old=state.clearanceReturns?.[x.key];
      const due=horizons.some(n=>!old?.points?.[n]?.date&&nextDate(x.date,n)<=cutoff ||
        old?.points?.[n]?.date&&old.points[n].date<=cutoff&&old.points[n].cumulative==null);
      return due&&(force||Date.now()-(attempts.get(x.key)||0)>15*60000);
    });
    if(!list.length){if(force)toast("暂无到期且需要补充的清仓行情。");return;}
    list.forEach(x=>{inFlight.add(x.key);attempts.set(x.key,Date.now());});
    if(page==="trades")render();
    let saved=0;
    try{
      for(let i=0;i<list.length;i+=4){
        const rows=await Promise.allSettled(list.slice(i,i+4).map(x=>publicQuotes.afterExit(x.code,x.date,cutoff)));
        if(state!==original)return;
        for(const [offset,row] of rows.entries()){
          if(row.status!=="fulfilled"||!row.value)continue;
          const x=list[i+offset], store=state.clearanceReturns??={}, current=store[x.key], next={...current?.points};
          for(const [n,value] of Object.entries(row.value.points)){
            if(value.cumulative!==null||next[n]?.cumulative==null)next[n]=value;
          }
          store[x.key]={points:next,source:row.value.source};
          saved++;
        }
      }
      if(saved)await storeState();
      if(force)toast(saved?"已核对 "+saved+" 项清仓行情":"公开收盘行情暂未返回，可稍后刷新。");
    }catch{
      toast("清仓后走势暂未保存。","error");
    }finally{
      list.forEach(x=>inFlight.delete(x.key));
      if(page==="trades")render();
    }
  }

  function choice(key){
    const item=groups().find(x=>x.key===key);
    if(!item)return;
    openModal("核对是否清仓","clearance-choice",'<p class="full hint">'+h(item.date+" · "+item.name+" "+item.code)+'</p>'+
      select("decision","判断",state.clearanceChoices?.[key]||"yes",[["yes","确认清仓"],["no","未清仓"],["","按持仓和成交核对"]],{full:true}),key);
  }
  function saveChoice(key,decision){
    if(!groups().some(x=>x.key===key)||!["yes","no",""].includes(decision))throw Error("无法核对这笔清仓。");
    const choices=state.clearanceChoices??={};
    if(decision)choices[key]=decision;else delete choices[key];
  }

  function split(text){
    const chunks=String(text||"").normalize("NFKC").replace(/\([^)]*\)/g,"").split(/[、,;\/\n]+/);
    return [...new Map(chunks.map(x=>x.trim()).filter(x=>x&&x.length<=28).map(x=>[x.toLowerCase(),x])).values()];
  }
  function themes(review){
    if(Object.hasOwn(review,"profitThemes"))return {labels:split(review.profitThemes),kind:"已记录"};
    const style=String(review.style||"").normalize("NFKC");
    const themes=split(review.theme);
    const direct=themes.filter(name=>style.toLowerCase().includes(name.toLowerCase()));
    const explicit=style.match(/赚钱效应(?:依旧|仍然|主要)?在([^。；;，,]{2,58})/)?.[1]||"";
    const selected=split(explicit).map(x=>x.replace(/^.*的(?=.{2,12}$)/,""))
      .map(x=>x.replace(/(?:的)?核心个股$/,"").trim()).filter(x=>x.length>=2&&!/个股|昨天|今日/.test(x));
    const hints=split([...direct,...selected].join("、"));
    return hints.length?{labels:hints,kind:"从赚钱效应提取"}:{labels:themes,kind:"复盘题材待确认"};
  }
  function rotation(date){
    const samples=Object.entries(state.reviews).filter(([d])=>d<=date).sort((a,b)=>b[0].localeCompare(a[0])).slice(0,25);
    const rows=samples.map(([d,r])=>({date:d,style:r.style,...themes(r)}));
    const totals=new Map();
    for(const row of rows){
      if(row.kind==="复盘题材待确认")continue;
      for(const theme of row.labels){
        const k=theme.toLowerCase(), value=totals.get(k)||{theme,count:0,last:row.date};
        value.count++;
        totals.set(k,value);
      }
    }
    const stats=[...totals.values()].sort((a,b)=>b.count-a.count||b.last.localeCompare(a.last));
    return card("题材轮动监控",'<p class="hint">按你记录的赚钱效应汇总近期出现次数。旧复盘中的题材线索可补确认，未确认的候选题材只显示在每日表。</p>'+
      (stats.length?table(["题材","出现次数","最近出现"],stats.map(x=>[h(x.theme),h(x.count),h(x.last)])):empty("暂无已记录的赚钱题材。"))+
      (rows.length?'<details open><summary>最近 '+rows.length+' 个复盘日</summary>'+
        table(["日期","赚钱题材 / 候选","来源",""],rows.map(r=>[h(r.date),h(r.labels.join("、")||"—"),h(r.kind),
          button("核对题材","rotation-edit",r.date,"link")]))+'</details>':""));
  }
  function rotationEdit(date){
    const review=state.reviews[date];
    if(!review)return;
    openModal("核对赚钱题材","rotation-edit",'<p class="hint full">'+h(date+" · "+(review.style||"暂无赚钱效应文字"))+'</p>'+
      area("profitThemes","赚钱题材，用顿号分隔",themes(review).labels.join("、")),date);
  }
  const themeInput=r=>Object.hasOwn(r,"profitThemes")?r.profitThemes:themes(r).kind==="从赚钱效应提取"?themes(r).labels.join("、"):"";
  return {panel,refresh,choice,saveChoice,rotation,rotationEdit,themeInput};
})();
