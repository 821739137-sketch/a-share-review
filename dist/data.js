"use strict";

const localData = (() => {
  const utf8 = new TextDecoder();
  const dateKey = (value) => {
    if (typeof value === "number" && value > 20000 && value < 100000) return new Date(Date.UTC(1899,11,30)+Math.floor(value)*86400000).toISOString().slice(0,10);
    const m=String(value??"").match(/^(\d{4})[-/年]?(\d{2})[-/月]?(\d{2})(?:\b|日|T)/);
    if(!m)return "";
    const d=m.slice(1).join("-");
    return new Date(d).toString()!=="Invalid Date"&&new Date(d).toISOString().slice(0,10)===d?d:"";
  };
  const numeric = (x) => x===""||x==null||!Number.isFinite(Number(String(x).replace(/[,％%]/g,""))) ? "" : Number(String(x).replace(/[,％%]/g,""));
  const currencyCode=(value)=>({人民币:"CNY",港币:"HKD",港元:"HKD",美元:"USD",RMB:"CNY",CNY:"CNY",HKD:"HKD",USD:"USD"})[String(value??"").trim().toUpperCase()];
  function calculatedWeight(marketValue,securityCurrency,totalAssets,assetCurrency){
    const c=currencyCode(securityCurrency), asset=numeric(totalAssets), market=numeric(marketValue);
    if(!c||c!==currencyCode(assetCurrency)||!(asset>0)||market===""||market<0||market>asset)return "";
    return Number((market*100/asset).toFixed(2));
  }
  const code = (x) => /^\d{1,6}$/.test(String(x??"")) ? String(x).padStart(6,"0") : "";
  const normalized = (x) => String(x??"").trim().replace(/^=\s*"([^"]*)"$/,"$1");
  async function db(action, itemKey, value) {
    if(globalThis.reviewDeskDesktop)return reviewDeskDesktop.attachments(action,itemKey,value);
    const conn=await new Promise((resolve,reject)=>{
      const request=indexedDB.open("review-desk-files",1);
      request.onupgradeneeded=()=>request.result.createObjectStore("files");
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
    try {
      return await new Promise((resolve,reject)=>{
        const tx=conn.transaction("files",action==="get"?"readonly":"readwrite");
        const s=tx.objectStore("files");
        const request=action==="get"?s.get(itemKey):action==="delete"?s.delete(itemKey):s.put(value,itemKey);
        tx.oncomplete=()=>resolve(request.result);
        tx.onerror=()=>reject(tx.error);
        tx.onabort=()=>reject(tx.error);
      });
    } finally { conn.close(); }
  }
  function parseDelimited(text, delimiter) {
    const first=text.split(/\r?\n/,1)[0];
    const sep=delimiter||(first.includes("\t")?"\t":",");
    const rows=[]; let row=[], value="", quoted=false;
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(c==='"'&&quoted&&text[i+1]==='"'){value+='"';i++;}
      else if(c==='"'&&(quoted||value===""))quoted=!quoted;
      else if(c===sep&&!quoted){row.push(normalized(value));value="";}
      else if((c==="\r"||c==="\n")&&!quoted){
        if(c==="\r"&&text[i+1]==="\n")i++;
        row.push(normalized(value));if(row.some(Boolean))rows.push(row);row=[];value="";
      } else value+=c;
    }
    row.push(normalized(value));if(row.some(Boolean))rows.push(row);
    return rows;
  }
  async function unzipXlsx(file) {
    if(file.size>24*1024*1024)throw Error("工作簿超过 24 MB，请选择复盘主表或较小的导出。");
    const bytes=new Uint8Array(await file.arrayBuffer());
    const view=new DataView(bytes.buffer);
    let end=bytes.length-22;
    while(end>=Math.max(0,bytes.length-65557)&&view.getUint32(end,true)!==0x06054b50)end--;
    if(end<0||view.getUint32(end,true)!==0x06054b50)throw Error("文件不是标准 .xlsx 工作簿。");
    const parts=new Map();
    let pos=view.getUint32(end+16,true);
    for(let i=0;i<view.getUint16(end+10,true);i++){
      if(view.getUint32(pos,true)!==0x02014b50)throw Error("工作簿目录损坏。");
      const len=view.getUint16(pos+28,true), name=utf8.decode(bytes.slice(pos+46,pos+46+len));
      parts.set(name,{method:view.getUint16(pos+10,true),packed:view.getUint32(pos+20,true),size:view.getUint32(pos+24,true),offset:view.getUint32(pos+42,true)});
      pos+=46+len+view.getUint16(pos+30,true)+view.getUint16(pos+32,true);
    }
    return async (name)=>{
      const p=parts.get(name);if(!p)return "";
      if(p.size>32*1024*1024)throw Error("单张工作表过大。");
      const start=p.offset+30+view.getUint16(p.offset+26,true)+view.getUint16(p.offset+28,true);
      const data=bytes.slice(start,start+p.packed);
      if(p.method===0)return utf8.decode(data);
      if(p.method!==8)throw Error("无法解压此工作簿。");
      return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    };
  }
  async function workbookRows(file) {
    const extract=await unzipXlsx(file);
    const parse=(xml)=>new DOMParser().parseFromString(xml,"application/xml");
    const [w,r,s]=await Promise.all(["xl/workbook.xml","xl/_rels/workbook.xml.rels","xl/sharedStrings.xml"].map(extract));
    const tags=(root,name)=>[...root.getElementsByTagNameNS("*",name)];
    const rel=new Map(tags(parse(r),"Relationship").map(x=>[x.getAttribute("Id"),x.getAttribute("Target")]));
    const strings=tags(parse(s),"si").map(x=>tags(x,"t").map(t=>t.textContent).join(""));
    const result={};
    const defined=tags(parse(w),"sheet");
    const useful=new Set(["每日市场","核算明细","持仓","交易复盘","分时","分时数据","走势日历","涨停股池","跌停股池","板块行情","指数行情"]);
    const selected=defined.filter(x=>useful.has(x.getAttribute("name")));
    await Promise.all((selected.length?selected:defined.slice(0,1)).map(async entry=>{
      const part=rel.get(entry.getAttribute("r:id"));if(!part)return;
      const body=parse(await extract(part.startsWith("/")?part.slice(1):"xl/"+part));
      result[entry.getAttribute("name")]=tags(body,"row").map(row=>{
        const cells=[];
        for(const c of tags(row,"c")){
          const column=c.getAttribute("r")?.match(/^[A-Z]+/)?.[0];
          if(!column)continue;
          const index=[...column].reduce((a,x)=>a*26+x.charCodeAt(0)-64,0)-1;
          const type=c.getAttribute("t"), v=tags(c,"v")[0]?.textContent;
          cells[index]=type==="s"?strings[Number(v)]??"":type==="inlineStr"?tags(c,"t").map(t=>t.textContent).join(""):type==="e"||v===undefined?"":(!type||type==="n")&&v!==""&&Number.isFinite(Number(v))?Number(v):v;
        }
        return cells;
      });
    }));
    return result;
  }
  const byHeader = (row,head,...keys) => {
    for(const k of keys){const i=head.findIndex(c=>normalized(c)===k);if(i>=0&&row[i]!==""&&row[i]!=null)return row[i];}
    return "";
  };
  const headerIndex=(rows, predicate)=>rows.findIndex((row,i)=>i<20&&predicate(row.map(normalized)));
  const clock=(v)=>{
    if(typeof v==="number"&&v>=0&&v<1){const sec=Math.round(v*86400);return [Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(n=>String(n).padStart(2,"0")).join(":");}
    const m=String(v??"").match(/(?:^|\s)(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    return m?m[1].padStart(2,"0")+":"+m[2]+(m[3]?":"+m[3]:""):"";
  };
  function tradesFrom(rows) {
    const i=headerIndex(rows,r=>r.some(x=>["成交时间","发生时间","时间"].includes(x))&&r.some(x=>["成交价（元）","成交均价","成交价格","成交价"].includes(x)));
    if(i<0)return [];
    const header=rows[i];const out=[];let current="";
    for(const r of rows.slice(i+1)){
      const x=(...names)=>byHeader(r,header,...names);
      current=dateKey(x("日期","成交日期","发生日期","交易日期"))||current;
      const timestamp=x("成交时间","发生时间","时间");
      current=dateKey(timestamp)||current;
      const time=clock(String(timestamp).replace("T"," "))||clock(timestamp), operation=String(x("操作","交易类别","买卖方向","委托方向","方向")).match(/买入|卖出|清仓|买|卖/)?.[0];
      const side=operation==="清仓"||operation==="卖"?"卖出":operation==="买"?"买入":operation;
      const symbol=normalized(x("股票","证券名称","股票名称","标的")), symbolCode=code(x("代码","证券代码","股票代码"));
      const qty=numeric(x("数量（股）","成交数量","成交股数")),price=numeric(x("成交价（元）","成交均价","成交价格","成交价"));
      if(!current||!time||!side||!symbol||qty<=0||price<=0)continue;
      const feeRaw=x("费用合计（元）","费用合计","手续费");
      const parts=["佣金","交易规费","印花税","过户费"].map(k=>numeric(x(k))).filter(v=>v!=="");
      const fee=feeRaw!==""?numeric(feeRaw):parts.length?Number(parts.reduce((a,b)=>a+b,0).toFixed(2)):"";
      const id=normalized(x("成交键","成交编号","成交序号"))|| (String(r[25]??"").includes("|")?String(r[25]):"");
      out.push({day:current,time,symbol,code:symbolCode,side,operation,qty:String(qty),price:String(price),fee:String(fee),pnl:String(numeric(x("本轮清仓净盈亏","含费净盈亏"))),externalId:id,settlement:fee===""?"待交割":"已核实"});
    }
    return out;
  }
  function positionsFrom(rows, fallback) {
    const i=headerIndex(rows,r=>r.some(x=>["股票 / ETF","证券名称","股票名称","标的"].includes(x))&&r.some(x=>["持仓数量","股票余额","股份余额","当前持仓","证券数量"].includes(x)));
    if(i<0)return [];
    const out=[];let current=headerIndex([rows[i]],r=>r.some(x=>["日期","快照日期","交易日期"].includes(x)))<0?fallback:"";
    for(const r of rows.slice(i+1)){
      const x=(...keys)=>byHeader(r,rows[i],...keys);
      const rawDate=x("日期","快照日期","交易日期");
      if(rawDate!=="")current=dateKey(rawDate);
      const symbol=normalized(x("股票 / ETF","证券名称","股票名称","标的")),qty=numeric(x("持仓数量","股票余额","股份余额","当前持仓","证券数量"));
      const rawWeight=x("仓位（%）","仓位","持仓占比","市值占比");
      let weight=numeric(rawWeight);
      if(typeof rawWeight==="number"&&rawWeight>0&&rawWeight<=1&&x("仓位（%）")==="")weight=Number((100*rawWeight).toFixed(2));
      if(weight==="")weight=calculatedWeight(x("最新市值","持仓市值","证券市值","市值"),x("币种","证券币种"),x("账户总资产","总资产"),x("资产币种","账户币种"));
      if(current&&symbol&&qty>0)out.push({day:current,symbol,code:code(x("证券代码","股票代码","代码")),qty:String(qty),weight:String(weight),note:""});
    }
    return out;
  }
  const brokerNameIncomplete=(name,code)=>{
    const label=normalized(name);
    return !label||label===code||label.length>64||/[…⋯]|\.{2,}|^[\d\s-]+$/.test(label);
  };
  function readCopiedBrokerTable(text,kind,schema){
    if(!schema||typeof text!=="string"||!text.trim())throw Error("请先粘贴含表头的交易表格。");
    if(text.length>500000)throw Error("粘贴内容太多，请缩小查询范围或直接导入文件。");
    const normalize=x=>normalized(x).normalize("NFKC").toLowerCase().replace(/\s+/g,"").replace(/\((股|份|元|%)\)$|%$/,"");
    const aliases=new Map(Object.entries({...schema.common,...schema[kind]}).flatMap(([key,names])=>[key,...names].map(name=>[normalize(name),key])));
    const forbidden=new Set(schema.orderOnly.map(normalize));
    const required=kind==="trade"?schema.requiredTrade:schema.requiredPosition;
    const rows=parseDelimited(text,text.split(/\r?\n/,20).some(line=>line.includes("\t"))?"\t":",");
    let fields;
    const start=rows.slice(0,20).findIndex(row=>{
      const labels=row.map(normalize);
      if(labels.some(label=>forbidden.has(label)))return false;
      const mapped=labels.map(label=>aliases.get(label)||"");
      if(!required.every(name=>mapped.includes(name)))return false;
      fields=mapped.flatMap((name,index)=>name&&mapped.indexOf(name)===index?[[name,index]]:[]);
      return true;
    });
    if(start<0)throw Error(kind==="trade"?"请复制带证券代码、成交时间、方向、成交数量和成交价的成交表。":"请复制带证券代码和持仓数量的持仓表。");
    if(rows.length-start>501)throw Error("单次最多导入 500 行。请缩小查询范围或导入券商文件。");
    return {kind,rows:[fields.map(([name])=>name),...rows.slice(start+1).map(row=>fields.map(([,index])=>row[index]??""))],generic:true,partial:true};
  }
  function readBrokerTable({kind,rows,account,todayOnly,emptyTradesConfirmed,visual,directModern,generic,partial,skipped}, date, confirmedDate="") {
    if(kind==="trade"&&emptyTradesConfirmed===true)return {trades:[]};
    if(!Array.isArray(rows)||rows.length<2)throw Error("交易表暂时没有可读取的记录。");
    const [head,...records]=rows;
    const allowPartial=visual===true||directModern===true||generic===true;
    let skippedRows=Number.isInteger(skipped)&&skipped>0?skipped:0;
    const missing=(message)=>{if(!allowPartial)throw Error(message);skippedRows++;return [];};
    const clean=(x)=>normalized(x).normalize("NFKC").replace(/\s*([:,./-])\s*/g,"$1");
    const securityCode=(x)=>{
      const value=clean(x).replace(/\s/g,"");
      if(!generic)return value;
      return value.toUpperCase().replace(/^(SH|SZ|BJ|HK)[.:]?|[.:]?(SH|SZ|BJ|HK)$/g,"");
    };
    const dateFrom=(x)=>dateKey(clean(x).replace(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})(?=日|T|\s|$)/,
      (_,y,m,d)=>[y,m.padStart(2,"0"),d.padStart(2,"0")].join("-")));
    const amount=(value)=>!generic||/^[-+]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(value)?numeric(value):"";
    const coverage=()=>({partial:partial===true||skippedRows>0,skipped:skippedRows});
    if(kind==="position"){
      const seen=new Set();
      const holdings=records.flatMap(row=>{
        const value=(...keys)=>byHeader(row,head,...keys);
        const code=securityCode(value("证券代码")), label=normalized(value("证券名称")), qty=amount(clean(value("持仓数量")));
        if(!/^\d{5,6}$/.test(code)||qty===""||qty<0||seen.has(code))return missing("持仓表有字段未读全。已保留上一次快照。");
        const symbol=brokerNameIncomplete(label,code)?code:label;
        seen.add(code);
        if(qty===0)return [];
        const raw=numeric(clean(value("持仓占比")));
        const weight=raw!==""&&raw>=0&&raw<=100?raw:
          calculatedWeight(clean(value("最新市值")),value("币种"),account?.totalAssets,account?.currency);
        return [{code,symbol,qty,weight}];
      });
      if(!holdings.length)throw Error(skippedRows?"可见持仓里暂未读全证券代码和数量。已保留上一次快照。":"交易表没有可核实的非零持仓。已保留上一次快照。");
      return {positions:holdings,...coverage(),partial:visual===true||partial===true||skippedRows>0};
    }
    if(kind!=="trade")throw Error("请打开持仓或成交页面。");
    const seen=new Set();
    const feeColumns=["佣金","交易规费","印花税","过户费"];
    const core=["成交时间","证券代码","证券名称","委托方向","成交数量","成交均价"];
    const trades=records.flatMap(row=>{
      const get=(name)=>clean(byHeader(row,head,name));
      const timestamp=get("成交时间"), time=clock(timestamp.replace("T"," "));
      const dateCell=get("成交日期");
      const actual=dateFrom(timestamp)||dateFrom(dateCell)||(!dateCell&&/^\d{1,2}:\d{2}(?::\d{2})?$/.test(timestamp)?confirmedDate:"")||(todayOnly===true?date:"");
      if(!actual||actual>date)return missing("成交表缺少可核实的日期。请在券商内查询带成交日期的记录。");
      const code=securityCode(get("证券代码"));
      const rawDirection=get("委托方向");
      const direction=generic?({BUY:"买入",SELL:"卖出",买:"买入",卖:"卖出",证券买入:"买入",证券卖出:"卖出",普通买入:"买入",普通卖出:"卖出",融资买入:"买入",卖券还款:"卖出",担保品买入:"买入",担保品卖出:"卖出"})[rawDirection.toUpperCase()]||rawDirection:rawDirection;
      if(!/^\d{5,6}$/.test(code)||!time||!/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(time)||
         (generic?!["买入","卖出"].includes(direction):direction.includes("买")&&direction.includes("卖")))return missing("成交表有字段未读全。请检查证券代码、时间、方向、数量和成交价。");
      const receipt=get("成交编号"), safeId=/^[\w.-]+$/.test(receipt)?receipt:"";
      const name=get("证券名称"), symbol=brokerNameIncomplete(name,code)?code:name;
      const headers=[...core,"成交日期","成交编号","手续费"];
      const values=[time,code,symbol,direction,amount(get("成交数量")),amount(get("成交均价")),actual,safeId,amount(get("手续费"))];
      if(!allowPartial||feeColumns.every(col=>numeric(get(col))!=="")){
        headers.push(...feeColumns);values.push(...feeColumns.map(get));
      }
      const value=tradesFrom([headers,values])[0];
      if(!value)return missing("成交表有字段未读全。请检查证券代码、时间、方向、数量和成交价。");
      if(code!==value.code)value.lookupCode=code;
      if(!value.externalId)return [value];
      const id=[value.day,value.code,value.externalId].join("|");
      if(seen.has(id))return [];
      seen.add(id);return [value];
    });
    if(!trades.length&&skippedRows)throw Error("当前成交中，没有一行同时读全日期、时间、证券、方向、数量和价格。"+
      (generic?"若表格只有时间且全是同一天的成交，请先填写成交日期。":"已有成交记录仍可查看。"));
    return {trades,...coverage()};
  }
  function marketFrom(rows,label) {
    const out={};
    for(const r of rows){
      const day=dateKey(r[0]);if(!day||!r.slice(1,7).some(Boolean))continue;
      const limits=String(r[1]??"").match(/(\d+)\s*[/／]\s*(\d+)/);
      const breadth=String(r[2]??"").match(/(\d+)\s*[/／]\s*(\d+)\s*[/／]\s*(\d+)/);
      const mix=String(r[2]??"");
      const indices=[];
      const names=[["上证指数","沪指|上证指数"],["深证成指","深成指|深证成指"],["科创板指数","科创综指|科创板指数"],["科创50","科创50"],["恒生科技指数","恒生科技指数|恒生科技"]];
      for(const [name,pattern] of names){
        const match=String(r[3]??"").match(new RegExp("(?:^|[、，。；\\s])(?:"+pattern+")\\s*(?:报|收于|收)?\\s*(?:[\\d,.]+\\s*(?:点)?[（(])?\\s*([+−-]\\d+(?:\\.\\d+)?)%"));
        if(match)indices.push([name,Number(match[1].replace("−","-"))]);
      }
      const sectors=[];
      for(const [index,side] of [[4,"涨"],[6,"跌"]]){
        const pattern=new RegExp("^([^|｜：:]+?)\\s+([+−-]\\d+(?:\\.\\d+)?)%\\s*[|｜]\\s*"+side+"停\\s*(\\d+)只");
        const lines=String(r[index]??"").split(/\r?\n/).map(x=>x.trim());
        for(let i=0;i<lines.length;i++){
          const match=lines[i].match(pattern); if(!match)continue;
          const name=match[1].trim(), all=sectors.find(x=>x[0]===name);
          if(all){all[side==="涨"?2:3]=Number(match[3]);continue;}
          const lead=side==="涨"?lines[i+1]?.match(/^领涨[：:]\s*(.+)/)?.[1]||"":"";
          sectors.push([name,Number(match[2].replace("−","-")),side==="涨"?Number(match[3]):"",side==="跌"?Number(match[3]):"","",lead]);
        }
      }
      const high=String(r[5]??"").match(/最高\s*(\d+)\s*板/);
      const touched=String(r[6]??"").match(/封板率[^\n]*?[（(]\s*\d+\s*\/\s*(\d+)/);
      out[day]={source:"每日复盘工作簿 · "+label,updated:day,up:breadth?.[1]??"",flat:breadth?.[2]??"",down:breadth?.[3]??"",marketUp:limits?.[1]??"",marketDown:limits?.[2]??"",turnover:mix.match(/(\d+(?:\.\d+)?)\s*(?:wy|万亿)/i)?.[1]??"",change:mix.match(/([+-]\d+(?:\.\d+)?)%/)?.[1]??"",touched:touched?.[1]??"",indices,sectors,pool:[],ladder:[],highest:high?Number(high[1]):null,commentary:[r[3],r[5],r[6]].filter(Boolean).join("\n"),workbook:true};
    }
    return out;
  }
  function chartRows(rows) {
    const i=headerIndex(rows,r=>r.some(x=>["日期","交易日","date"].includes(x))&&r.some(x=>["时间","time"].includes(x)));
    if(i<0)return [];
    const points=[];
    for(const r of rows.slice(i+1)){
      const x=(...keys)=>byHeader(r,rows[i],...keys);
      const day=dateKey(x("日期","交易日","date")),time=clock(x("时间","time")).slice(0,5), symbol=normalized(x("标的","板块","指数","名称","symbol"));
      const price=numeric(x("价格","收盘","点位","price","close")), previous=numeric(x("昨收","previous"));
      const volume=numeric(x("成交量","成交量（股）","volume"));
      if(day&&time&&symbol&&price!=="")points.push({day,time,symbol,price,previous,volume});
    }
    return points;
  }
  function poolRows(rows, fallback, defaultStatus) {
    const i=headerIndex(rows,r=>r.some(x=>["股票名称","证券名称","标的","个股"].includes(x)));
    if(i<0)return [];
    return rows.slice(i+1).flatMap(r=>{
      const x=(...keys)=>byHeader(r,rows[i],...keys);
      const symbol=normalized(x("股票名称","证券名称","标的","个股")), d=dateKey(x("日期","交易日"))||fallback;
      const status=normalized(x("状态"))||defaultStatus;
      return symbol&&d&&["涨停","跌停","触及跌停后打开","触及涨停后打开"].includes(status)?[[d,[symbol,normalized(x("板块","所属行业")),status,clock(x("首次触及","首次封板","首次封板时间")),numeric(x("连续天数","连板数","连续涨停","连续跌停")),normalized(x("角色")),numeric(x("开板次数","炸板次数","开板数")),code(x("证券代码","股票代码","代码")),numeric(x("当日涨跌幅","涨跌幅","涨跌幅（%）")),numeric(x("收盘价","现价")),numeric(x("成交额（元）","成交额(元)","成交额"))]]]:[];
    });
  }
  function marketDetails(rows, fallback, useSector) {
    const i=headerIndex(rows,r=>r.some(x=>["当日涨跌幅","涨跌幅","涨跌幅(%)","涨跌幅（%）"].includes(x)));
    if(i<0)return [];
    return rows.slice(i+1).flatMap(r=>{
      const x=(...keys)=>byHeader(r,rows[i],...keys);
      const name=normalized(x("名称",useSector?"板块":"指数")), day=dateKey(x("日期","交易日"))||fallback;
      const pct=numeric(x("当日涨跌幅","涨跌幅","涨跌幅(%)","涨跌幅（%）"));
      const three=numeric(x("三日涨幅","三日涨幅（%）","近三个交易日"));
      if(!name||!day||pct==="")return [];
      return [[day,useSector?[name,pct,numeric(x("涨停数","收盘涨停")),numeric(x("跌停数","收盘跌停")),numeric(x("有效成分数","成分数")),normalized(x("领涨股")),three,numeric(x("成交额（元）","成交额(元)","成交额")),numeric(x("上涨家数","收盘上涨")),numeric(x("下跌家数","收盘下跌"))]:[name,pct]]];
    });
  }
  async function importFile(file, fallback, type) {
    let sheets;
    if(/\.xlsx$/i.test(file.name))sheets=await workbookRows(file);
    else {
      const bytes=await file.arrayBuffer();
      const s=utf8.decode(bytes);const text=s.includes("\uFFFD")?new TextDecoder("gb18030").decode(bytes):s;
      if(text.includes("\0"))throw Error("此 .xls 为二进制格式，请在 Excel 中另存 .xlsx 或 CSV 后导入。");
      sheets={"导出":parseDelimited(text)};
    }
    const raw=Object.values(sheets)[0]||[];
    if(type==="trend")return {points:chartRows(sheets["分时"]||sheets["分时数据"]||sheets["走势日历"]||raw)};
    if(type==="trade")return {trades:tradesFrom(sheets["核算明细"]||raw)};
    if(type==="position")return {positions:positionsFrom(sheets["持仓"]||raw,fallback)};
    const market=marketFrom(sheets["每日市场"]||[],file.name);
    const ensure=(date)=>market[date]??={source:"每日复盘工作簿 · "+file.name,updated:date,indices:[],sectors:[],pool:[],ladder:[],workbook:true};
    for(const [name,key] of [["指数行情","indices"],["板块行情","sectors"]]){
      for(const [date,row] of marketDetails(sheets[name]||[],fallback,key==="sectors")){
        const list=ensure(date)[key], at=list.findIndex(x=>x[0]===row[0]);
        if(at>=0)list[at]=row;else list.push(row);
      }
    }
    for(const [name,status] of [["涨停股池","涨停"],["跌停股池","跌停"]]){
      for(const [date,row] of poolRows(sheets[name]||[],fallback,status)){
        ensure(date).pool.push(row);
      }
    }
    return {market,trades:tradesFrom(sheets["核算明细"]||[]),positions:positionsFrom(sheets["持仓"]||[],fallback),points:chartRows(sheets["分时"]||sheets["分时数据"]||sheets["走势日历"]||[])};
  }
  return { db, importFile, dateKey, parseDelimited, readCopiedBrokerTable, readBrokerTable, brokerNameIncomplete };
})();
