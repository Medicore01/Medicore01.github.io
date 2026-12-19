(() => {
  const get = selector => document.querySelector(selector);
  const make = (tag,text) => {
    const el=document.createElement(tag);
    if (text) el.textContent=text;
    return el;
  };
  const sources=JSON.parse(get('.bulletin').dataset.sources);
  const news=new Map();
  const interval=10*60*1000;
  const format=new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  let selected='all', lastCheck=0, fetching=false, timer;
  function clock() {
    for (const t of document.querySelectorAll('[data-zone]')) {
      t.textContent=new Intl.DateTimeFormat('zh-CN',{timeZone:t.dataset.zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());
    }
  }
  function plainSummary(value) {
    if(typeof value!=='string')return '';
    const tpl=make('template');
    tpl.innerHTML=value.slice(0,6000);
    tpl.content.querySelectorAll('script,style,noscript,iframe,svg').forEach(node=>node.remove());
    const text=tpl.content.textContent.replace(/\s+/g,' ').trim();
    return text.length>320?text.slice(0,320)+'…':text;
  }
  function normalize(source,items) {
    const rows=[];
    for (const item of items) {
      try {
        const url=new URL(item.link);
        if (!['http:','https:'].includes(url.protocol) || url.username || url.password ||
            !source.domains.some(domain=>url.hostname===domain || url.hostname.endsWith('.'+domain))) continue;
        url.protocol='https:';
        url.hash='';
        const title=item.title.trim().slice(0,220);
        const date=String(item.pubDate);
        const stamp=Date.parse(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(date) ? date.replace(' ','T')+'Z' : date);
        if (title && Number.isFinite(stamp)) rows.push({title,description:plainSummary(item.description||item.summary),link:url.href,pubDate:new Date(stamp).toISOString(),stamp,source});
      } catch { /* Ignore individual malformed entries. */ }
    }
    return rows.sort((a,b)=>b.stamp-a.stamp).slice(0,12);
  }
  function xmlItems(text) {
    const xml=new DOMParser().parseFromString(text,'application/xml');
    return [...xml.querySelectorAll('item,entry')].map(item=>{
      const value=name=>item.querySelector(name)?.textContent.trim();
      return {title:value('title'),description:value('description')||value('summary'),link:item.querySelector('link')?.getAttribute('href') || value('link'),
        pubDate:value('pubDate') || value('published') || value('updated')};
    });
  }
  async function request(url,ms) {
    const controller=new AbortController();
    const limit=setTimeout(()=>controller.abort(),ms);
    try {
      const response=await fetch(url,{signal:controller.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
      if(!response.ok) throw Error('Feed unavailable');
      return await response.text();
    } finally {clearTimeout(limit);}
  }
  async function readFeed(source) {
    // The browser may block cross-origin XML. Only send public feed URLs to the converter.
    const relay='https://api.rss2json.com/v1/api.json?rss_url='+encodeURIComponent(source.rss);
    const local=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
    const primary=local ? '/__news/'+source.key : source.rss;
    let titles=[];
    for (const url of [primary,relay]) {
      try {
        const body=await request(url,url===source.rss?3500:7000);
        const rows=normalize(source,url===source.rss?xmlItems(body):JSON.parse(body).items);
        // A previously started local preview may still serve titles without summary fields.
        if(local && url===primary && rows.length && !rows.some(row=>row.description)){
          titles=rows;
          remember(source,rows,false);
          render();
          continue;
        }
        if(rows.length && !titles.length)return rows;
        if(titles.length){
          for(const item of titles){
            const match=rows.find(r=>r.link===item.link || r.title===item.title);
            if(match)item.description=match.description;
          }
        }
      } catch { /* Try the other transport, then retain the last good result. */ }
    }
    return titles;
  }
  function remember(source,items,cached) {
    const previous=news.get(source.key);
    if (!items.length) return;
    if (previous?.items[0].stamp>items[0].stamp) {previous.cached=true;return;}
    news.set(source.key,{items,cached});
    if (!cached) {
      try {localStorage.setItem('wire.v1.'+source.key,JSON.stringify(items.map(({link,title,pubDate,description})=>({link,title,pubDate,description}))));} catch {}
    }
  }
  for (const source of sources) {
    try {remember(source,normalize(source,JSON.parse(localStorage.getItem('wire.v1.'+source.key)||'[]')),true);} catch {}
  }
  function story(item,mini) {
    const a=make('a');
    a.className='headline';
    a.href=item.link;
    a.target='_blank';
    a.rel='noopener noreferrer';
    const time=make('time',format.format(item.stamp));
    time.dateTime=item.pubDate;
    time.title=new Date(item.stamp).toLocaleString('zh-CN');
    const meta=make('small');
    const brand=make('span',item.source.name);
    brand.dataset.brand=item.source.key;
    meta.append(brand,time);
    if(news.get(item.source.key).cached) meta.append('缓存');
    a.append(meta,make(mini?'b':'h2',item.title));
    a.setAttribute('aria-haspopup','dialog');
    a.onclick=e=>{
      const dialog=get('#news-detail');
      if(!dialog?.showModal||e.button||e.ctrlKey||e.shiftKey||e.altKey||e.metaKey)return;
      e.preventDefault();
      dialog.querySelector('small').textContent=item.source.name+' · '+time.title+(news.get(item.source.key).cached?' · 缓存':'');
      get('#news-title').textContent=item.title;
      dialog.querySelector('p').textContent=item.description&&item.description!==item.title?
        item.description:'该新闻源未提供更多摘要，可前往原站阅读全文。';
      dialog.querySelector('a').href=item.link;
      dialog.showModal();
    };
    return a;
  }
  function render() {
    const links=new Set();
    const rows=[...news.values()].flatMap(group=>group.items).sort((a,b)=>b.stamp-a.stamp)
      .filter(item=>!links.has(item.link) && links.add(item.link));
    const list=get('#headlines');
    const brief=get('#brief');
    brief.replaceChildren();
    if (!list) {
      brief.append(...rows.slice(0,2).map(row=>story(row,true)));
      if(!rows.length && (fetching || lastCheck)) brief.append(make('small',fetching?'正在读取要闻…':'暂时无法更新，进入新闻区查看来源。'));
      return;
    }
    const visible=rows.filter(item=>selected==='all' || item.source.key===selected);
    list.replaceChildren(...visible.map(row=>story(row,false)));
    const missing=sources.filter(s=>(selected==='all'||selected===s.key) && !news.has(s.key));
    const info=[];
    if(fetching) info.push('正在更新…');
    else {
      if (visible.some(row=>!news.get(row.source.key).cached)) info.push('上次检查 '+format.format(lastCheck));
      if (visible.some(row=>news.get(row.source.key).cached)) info.push('部分来源未更新，已标注缓存');
      if (missing.length) info.push(missing.map(s=>s.name).join('、')+' 暂不可用');
      if (!visible.length) info.push('请重试或前往下方原站');
    }
    get('#news-state').textContent=info.join(' · ');
    get('.desk .reload').disabled=fetching;
  }
  async function refresh() {
    if(fetching) return;
    fetching=true;
    render();
    let snapshot;
    await Promise.all(sources.map(async source=>{
      const items=await readFeed(source);
      if (items.length) remember(source,items,false);
      else {
        const saved=news.get(source.key);
        if (saved) saved.cached=true;
        snapshot ||= request('/news/backup.json',3000).then(JSON.parse).catch(()=>({}));
        const backup=(await snapshot)?.[source.key];
        if (Array.isArray(backup)) remember(source,normalize(source,backup),true);
      }
      render();
    }));
    lastCheck=Date.now();
    fetching=false;
    render();
  }
  const tabs=[
    ['指数',[['INDEX:HSI','恒生指数'],['INDEX:NKY','日经 225'],['INDEX:DEU40','德国 DAX'],['FOREXCOM:SPXUSD','标普 500 · CFD'],['FOREXCOM:NSXUSD','美国 100 · CFD'],['FOREXCOM:DJI','道琼斯 · CFD']]],
    ['商品',[['TVC:GOLD','黄金'],['TVC:SILVER','白银'],['TVC:USOIL','WTI 原油'],['TVC:UKOIL','布伦特原油']]],
    ['外汇',[['TVC:DXY','美元指数'],['FX:USDCNH','美元 / 离岸人民币'],['FX:EURUSD','欧元 / 美元'],['FX:USDJPY','美元 / 日元'],['FX:GBPUSD','英镑 / 美元']]],
    ['债券',[['TVC:US02Y','美国 2 年期收益率'],['TVC:US10Y','美国 10 年期收益率'],['TVC:US30Y','美国 30 年期收益率'],['TVC:JP10Y','日本 10 年期收益率'],['TVC:DE10Y','德国 10 年期收益率']]]
  ].map(([title,items])=>({title,symbols:items.map(([s,d])=>({s,d}))}));
  let release=()=>{};
  function markets() {
    release();
    const quotes=get('#quotes');
    if (!quotes) return;
    const state=get('#market-state');
    state.textContent='正在连接 TradingView…';
    const widget=make('div'),slot=make('div'),credit=make('div'),link=make('a','全球行情 · TradingView ↗');
    widget.className='tradingview-widget-container';
    slot.className='tradingview-widget-container__widget';
    credit.className='tradingview-widget-copyright';
    link.href='https://www.tradingview.com/markets/';
    link.rel='noopener nofollow';
    link.target='_blank';
    credit.append(link);
    widget.append(slot,credit);
    quotes.replaceChildren(widget);
    const script=make('script');
    script.src='https://s3.tradingview.com/external-embedding/embed-widget-market-overview.js';
    script.async=true;
    script.textContent=JSON.stringify({tabs,width:'100%',height:560,locale:'zh_CN',dateRange:'3M',
      colorTheme:document.body.classList.contains('dark-theme')?'dark':'light',
      showChart:true,isTransparent:true,showSymbolLogo:true,showFloatingTooltip:true});
    const unavailable=()=>{
      if (!widget.isConnected) return;
      state.textContent='行情组件暂时无法加载，可重试或查看下方指数。';
      widget.classList.add('unavailable');
    };
    const timeout=setTimeout(unavailable,15000);
    const observer=new MutationObserver(()=>{
      const frame=widget.querySelector('iframe');
      if (!frame) return;
      observer.disconnect();
      frame.title='全球市场图表与报价';
      frame.addEventListener('load',()=>{
        clearTimeout(timeout);
        widget.classList.remove('unavailable');
        if (widget.isConnected) state.textContent='';
      });
    });
    observer.observe(widget,{childList:true,subtree:true});
    script.onerror=()=>{clearTimeout(timeout);unavailable();};
    release=()=>{observer.disconnect();clearTimeout(timeout);script.onerror=null;};
    widget.append(script);
  }
  function onPage() {
    if(get("#news-detail").open)get("#news-detail").close();
    clearInterval(timer);
    clock();
    markets();
    const desk=get('.desk');
    const showNews=!!get('#headlines') || (location.pathname==='/' && !matchMedia('(max-width: 1030px)').matches);
    selected='all';
    if (showNews && !fetching) refresh();
    else render();
    if (desk) {
      get('.desk .reload').onclick=showNews?refresh:markets;
      for (const btn of desk.querySelectorAll('[data-source]')) {
        btn.onclick=()=>{
          selected=btn.dataset.source;
          for(const b of desk.querySelectorAll('[data-source]')) b.setAttribute('aria-pressed',String(b===btn));
          render();
        };
      }
    }
    if (desk || showNews) timer=setInterval(()=>{
      if(document.hidden) return;
      clock();
      if(showNews && Date.now()-lastCheck>=interval) refresh();
    },15000);
  }
  document.addEventListener('blog:page',onPage);
  document.addEventListener('blog:theme',markets);
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden) {
      clock();
      if(get('#headlines') && Date.now()-lastCheck>=interval) refresh();
    }
  });
  window.addEventListener('pageshow',e=>{if(e.persisted) onPage();});
})();
