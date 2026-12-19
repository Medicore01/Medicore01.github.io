(() => {
  const coins=[
    ['BTC','Bitcoin','#f6991c','₿'],['ETH','Ethereum','#637ce0','♦'],
    ['SOL','Solana','#111827','≋'],['XRP','XRP','#28323d','X'],
    ['DOGE','Dogecoin','#b89339','Ð'],['ADA','Cardano','#2754bb','A']
  ].map(([id,name,color,logo])=>({id,name,color,logo}));
  const groups={
    '芯片':[['NVDA','英伟达'],['AMD','超威半导体'],['TSM','台积电','NYSE'],['AVGO','博通']],
    '科技平台':[['MSFT','微软'],['AAPL','苹果'],['GOOGL','Alphabet'],['AMZN','亚马逊']],
    '中概股':[['BABA','阿里巴巴','NYSE'],['JD','京东'],['PDD','拼多多'],['BIDU','百度']],
    '金融消费':[['JPM','摩根大通','NYSE'],['V','Visa','NYSE'],['KO','可口可乐','NYSE'],['COST','好市多']]
  };
  const stocks=Object.entries(groups).flatMap(([group,items])=>items.map(([id,name,venue='NASDAQ'])=>({id,name,venue,group})));
  const storage='rorschach.watch.v1', saved=new Set(), prices=new Map();
  try {
    const ids=JSON.parse(localStorage.getItem(storage)||'[]');
    for(const x of [...coins,...stocks]) if(ids.includes(x.id)) saved.add(x.id);
  } catch {}
  const base='https://www.tradingview.com/symbols/';
  const binance='https://data-api.binance.vision/api/v3';
  const okx='https://www.okx.com/api/v5/market';
  let tab='coin', sector='芯片', sort='默认';
  const visible=x=>tab==='saved'?saved.has(x.id):x.group?tab==='stock'&&x.group===sector:tab==='coin';
  const fmt=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:n<1?5:n<10?4:2});
  const clock=t=>new Date(t).toLocaleTimeString('zh-CN',{hour12:false,hour:'2-digit',minute:'2-digit',second:'2-digit'});
  async function get(url,signal) {
    const controller=new AbortController();
    const cancel=()=>controller.abort();
    if(signal.aborted) throw Error('Cancelled');
    signal.addEventListener('abort',cancel,{once:true});
    const timer=setTimeout(cancel,6000);
    try {
      const response=await fetch(url,{signal:controller.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
      if(!response.ok) throw Error('Quote service');
      return await response.json();
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort',cancel);
    }
  }
  function normalize(row,source) {
    if(!row)return null;
    const fields=source==='Binance'?[row.lastPrice,row.openPrice,row.highPrice,row.lowPrice,row.closeTime]:
      [row.last,row.open24h,row.high24h,row.low24h,row.ts];
    const [price,open,high,low,stamp]=fields.map(Number);
    if(![price,open,high,low,stamp].every(n=>n>0&&Number.isFinite(n))||low>high||stamp>Date.now()+60000||Date.now()-stamp>3600000) return null;
    return {source,price,high,low,stamp,pct:(price/open-1)*100};
  }
  async function load(list,signal,paint) {
    const pairs=list.map(x=>x.id+'USDT');
    let rows=[];
    try {
      const data=await get(binance+'/ticker/24hr?symbols='+encodeURIComponent(JSON.stringify(pairs)),signal);
      if(Array.isArray(data))rows=data;
    } catch {}
    const results=await Promise.all(list.map(async ({id})=>{
      const pair=id+'USDT', inst=id+'-USDT';
      let quote=normalize(rows.find(r=>r.symbol===pair),'Binance');
      if(!quote) {
        try {
          const other=await get(okx+'/ticker?instId='+inst,signal);
          quote=normalize(other.data.find(r=>r.instId===inst),'OKX');
        } catch {}
      }
      if(!quote||signal.aborted)return false;
      const previous=prices.get(id);
      prices.set(id,quote);
      if(previous?.source===quote.source&&previous.series&&Date.now()-previous.chartTime<300000) {
        quote.series=previous.series.slice();
        quote.chartTime=previous.chartTime;
      } else {
        paint();
        try {
          const useBinance=quote.source==='Binance';
          const data=await get(useBinance?binance+'/klines?symbol='+pair+'&interval=1h&limit=24':
            okx+'/candles?instId='+inst+'&bar=1H&limit=24',signal);
          const values=(useBinance?data:data.data).slice().sort((a,b)=>a[0]-b[0]).map(r=>Number(r[4]));
          if(values.length===24&&values.every(v=>Number.isFinite(v)&&v>0)) {
            quote.series=values;
            quote.chartTime=Date.now();
          }
        } catch { /* A valid ticker is still useful without its sparkline. */ }
      }
      if(quote.series)quote.series[quote.series.length-1]=quote.price;
      return true;
    }));
    return results.every(Boolean);
  }

  // Only local display names, fixed venue codes and validated numbers enter these templates.
  const linkAttrs='target="_blank" rel="noopener noreferrer"';
  function star(x) {
    return '<button class="wn-star" data-star="'+x.id+'" aria-label="自选 '+x.name+'" aria-pressed="'+saved.has(x.id)+'">'+
      '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M12 2.5l3 6.1 6.8 1-4.9 4.8 1.2 6.7-6.1-3.2-6.1 3.2 1.2-6.7-4.9-4.8 6.8-1Z"/></svg></button>';
  }
  function brand(x) {
    let mark=x.logo;
    if(x.id==='ETH')mark='<svg viewBox="0 0 20 26"><path fill="white" d="M10 0 2 13l8 4 8-4zM2 15l8 11 8-11-8 5z"/><path fill="#253b86" opacity=".45" d="M10 0v17l8-4zm0 20v6l8-11z"/></svg>';
    if(x.id==='SOL')mark='<svg viewBox="0 0 24 24"><path fill="#4ee8bb" d="M5 4h17l-3 4H2z"/><path fill="#8ea3fb" d="M2 10h17l3 4H5z"/><path fill="#b480ff" d="M5 16h17l-3 4H2z"/></svg>';
    return '<span class="wn-pair"><span class="wn-logo" aria-hidden="true" style="background:'+x.color+'">'+mark+
      '</span><span><b>'+x.id+'</b><small>'+x.name+'</small></span></span>';
  }
  function plot(q,id,mini) {
    if(!q?.series)return '<span class="wn-plot">'+(mini?'':q?'暂无走势':'—')+'</span>';
    const a=q.series,lo=Math.min(...a),hi=Math.max(...a);
    const path='M'+a.map((v,i)=>(240*i/(a.length-1)).toFixed(1)+' '+(hi===lo?32:58-(v-lo)*52/(hi-lo)).toFixed(1)).join(' L');
    return '<span class="wn-plot"><svg viewBox="0 0 240 64" preserveAspectRatio="none" role="img" aria-label="最近 24 根小时线走势">'+
      '<defs><linearGradient id="wn-'+id+'" x1="0" y1="0" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>'+
      '<path d="'+path+' L240 64H0Z" fill="url(#wn-'+id+')"/><path d="'+path+'" stroke="currentColor" stroke-width="'+(mini?1.5:2)+'" fill="none"/></svg></span>';
  }
  function coin(x,mini) {
    const q=prices.get(x.id);
    const tone=q?.pct>0?'wn-up':q?.pct<0?'wn-down':'wn-flat';
    const href=base+(q?.source==='OKX'?'OKX':'BINANCE')+'-'+x.id+'USDT/';
    const detail='data-detail="'+x.id+'" aria-haspopup="dialog" '+linkAttrs;
    const value='<strong>'+(q?fmt(q.price):'—')+'</strong>';
    const change='<span class="wn-delta">'+(q?(q.pct>0?'+':'')+q.pct.toFixed(2)+'%':'—')+'</span>';
    if(mini)return '<div class="wn-item '+tone+'"><a class="wn-mini" href="'+href+'" '+detail+'>'+brand(x)+plot(q,x.id,true)+value+change+'</a>'+star(x)+'</div>';
    return '<article class="wn-card '+tone+'"><a href="'+href+'" '+detail+'>'+brand(x)+'<div class="wn-price">'+value+change+'</div>'+plot(q,x.id,false)+
      '<div class="wn-meta"><span>'+(q?'低 '+fmt(q.low):'展开行情')+'</span><span>'+(q?'高 '+fmt(q.high):'')+'</span></div></a>'+star(x)+'</article>';
  }
  function stock(x) {
    const href=base+x.venue+'-'+x.id+'/';
    return '<article class="wn-stock"><div class="wn-stockbar"><a data-detail="'+x.id+'" aria-haspopup="dialog" href="'+href+'" '+linkAttrs+'><b>'+x.id+'</b><small>'+x.name+'</small><span>展开</span></a>'+star(x)+
      '</div><div class="wn-frame" data-ticker="'+x.id+'"></div></article>';
  }
  function widget(frame,detail=null) {
    const x=detail||stocks.find(x=>x.id===frame.dataset.ticker);
    const url=detail?x.url:base+x.venue+'-'+x.id+'/';
    const wrap=document.createElement('div');
    wrap.className='tradingview-widget-container';
    wrap.innerHTML='<div class="tradingview-widget-container__widget"></div><div class="tradingview-widget-copyright"><a href="'+url+'" '+linkAttrs+'>TradingView ↗</a></div>';
    const script=document.createElement('script');
    const theme=document.body.classList.contains('dark-theme')?'dark':'light';
    script.src='https://s3.tradingview.com/external-embedding/embed-widget-'+(detail?'advanced-chart':'mini-symbol-overview')+'.js';
    script.async=true;
    script.textContent=JSON.stringify(detail?{
      symbol:x.symbol,locale:'zh_CN',interval:x.logo?'60':'D',autosize:true,theme,style:'1',
      timezone:'Asia/Shanghai',allow_symbol_change:false,hide_side_toolbar:true,withdateranges:true,save_image:false
    }:{
      symbol:x.venue+':'+x.id,locale:'zh_CN',dateRange:'1M',width:'100%',height:198,
      colorTheme:theme,isTransparent:true,autosize:false,largeChartUrl:''
    });
    if(!detail)frame.className='wn-frame';
    frame.replaceChildren(wrap);
    const fail=()=>{
      if(!frame.contains(wrap))return;
      if(detail){
        const hint=document.createElement('p');
        hint.textContent='图表暂时无法加载，请稍后重试或打开原站。';
        const retry=document.createElement('button');
        retry.textContent='重新加载';
        retry.onclick=()=>frame.dispatchEvent(new Event('retry'));
        frame.replaceChildren(hint,retry);
      }else{
        frame.className='wn-fail';
        frame.innerHTML='<a data-detail="'+x.id+'" aria-haspopup="dialog" href="'+url+'" '+linkAttrs+'>展开 '+x.id+' 行情</a>';
      }
    };
    const timer=setTimeout(fail,16000);
    const observer=new MutationObserver(()=>{
      const child=wrap.querySelector('iframe');
      if(!child)return;
      observer.disconnect();
      child.title=x.name+(detail?' · 互动行情':' · 月度行情');
      if(!detail)child.tabIndex=-1;
      child.addEventListener('load',()=>clearTimeout(timer),{once:true});
    });
    observer.observe(wrap,{childList:true,subtree:true});
    script.onerror=()=>{clearTimeout(timer);observer.disconnect();fail();};
    wrap.append(script);
    return ()=>{clearTimeout(timer);observer.disconnect();script.onerror=null;};
  }

  let destroy=()=>{}, retheme=()=>{};
  function mount(root) {
    const $=selector=>root.querySelector(selector);
    const body=$('.wn-body'),pills=$('.wn-groups'),stamp=$('.wn-stamp'),sync=$('.wn-sync');
    const buttons=(options,attr,active)=>options.map(v=>'<button '+attr+'="'+v+'" aria-pressed="'+(v===active)+'">'+v+'</button>').join('');
    let request=null,stale=false,cleanup=[],disposed=false,queued=false;
    const modal=$('#asset-details'), chart=$('.asset-chart'), day=$('.asset-day');
    const indices=root.closest('.desk').querySelector('.benchmarks');
    let current=null, clearChart=()=>{};
    function resetChart(){
      clearChart();clearChart=()=>{};
      chart.replaceChildren();
    }
    function selectChart(mode){
      resetChart();
      chart.hidden=mode!=='advanced';day.hidden=!chart.hidden;
      for(const b of modal.querySelectorAll('[data-chart]'))b.setAttribute('aria-pressed',String(b.dataset.chart===mode));
      if(!chart.hidden)clearChart=widget(chart,current);
    }
    chart.addEventListener('retry',()=>selectChart('advanced'));
    function summary(){
      const q=prices.get(current.id);
      const available=!!(current.logo&&q);
      const hasDay=available&&!!q.series;
      $('.asset-tabs').hidden=!hasDay;
      $('.asset-foot span').textContent=available?q.source+' · '+new Date(q.stamp).toLocaleString('zh-CN'):'TradingView · 行情可能延迟';
      $('.asset-summary').innerHTML=available?
        '<div class="wn-price '+(q.pct>0?'wn-up':q.pct<0?'wn-down':'wn-flat')+'"><strong>'+fmt(q.price)+
        ' <small>USDT</small></strong><span class="wn-delta">24h '+(q.pct>0?'+':'')+q.pct.toFixed(2)+'%</span></div>'+
        '<div class="wn-meta"><span>24h 最低 '+fmt(q.low)+'</span><span>24h 最高 '+fmt(q.high)+'</span></div>':'';
      day.className='asset-day '+(q?.pct>0?'wn-up':q?.pct<0?'wn-down':'wn-flat');
      day.innerHTML=hasDay?plot(q,'detail',false)+'<div class="wn-meta"><span>近 24 根小时线</span><span>最新</span></div>':'';
      return hasDay;
    }
    function openDetail(a){
      const x=[...coins,...stocks].find(item=>item.id===a.dataset.detail);
      const symbol=x?.logo?(prices.get(x.id)?.source==='OKX'?'OKX':'BINANCE')+':'+x.id+'USDT':
        x?x.venue+':'+x.id:a.dataset.index;
      current={...x,name:x?.name||a.textContent.trim(),symbol,url:a.href};
      $('#asset-title').textContent=(x?x.id+(x.logo?' / USDT':'')+' · ':'')+current.name;
      $('.asset-foot a').href=current.url;
      modal.showModal();
      selectChart(summary()?'day':'advanced');
    }
    function handleCard(e){
      if(e.defaultPrevented||e.button||e.ctrlKey||e.shiftKey||e.altKey||e.metaKey||!modal.showModal)return;
      const card=e.target.closest('.wn-stock,.wn-card,.wn-item');
      const a=e.target.closest('a,button')||card?.querySelector('[data-detail]');
      if(!a?.matches('[data-detail],[data-index]'))return;
      e.preventDefault();
      openDetail(a);
    }
    indices.onclick=handleCard;
    modal.onclose=()=>{
      if(modal.open)return;
      resetChart();current=null;
    };
    function charts() {
      cleanup.forEach(fn=>fn());
      cleanup=Array.from(body.querySelectorAll('[data-ticker]'),widget);
    }
    function paint() {
      const list=coins.filter(visible);
      if(disposed||!list.length)return;
      if(sort!=='默认')list.sort((a,b)=>{
        const x=prices.get(a.id),y=prices.get(b.id);
        if(!x||!y)return Number(!!y)-Number(!!x);
        return (sort==='涨幅'?1:-1)*(y.pct-x.pct);
      });
      if(modal.open&&current?.logo) {
        const prev=current.symbol;
        const q=prices.get(current.id);
        if(q){
          current.symbol=(q.source==='OKX'?'OKX':'BINANCE')+':'+current.id+'USDT';
          current.url=base+current.symbol.replace(':','-')+'/';
          $('.asset-foot a').href=current.url;
        }
        const hasDay=summary();
        if((!hasDay&&chart.hidden)||(!chart.hidden&&prev!==current.symbol))selectChart('advanced');
      }
      const active=root.contains(document.activeElement)&&document.activeElement.closest('[data-star],[data-sort]');
      $('.wn-coins').innerHTML='<div class="wn-cards">'+list.slice(0,2).map(x=>coin(x,false)).join('')+'</div>'+
        (list.length>2?'<div class="wn-captions">其他交易对<div class="wn-sort" role="group" aria-label="交易对排序">'+
          buttons(['默认','涨幅','跌幅'],'data-sort',sort)+'</div></div>'+list.slice(2).map(x=>coin(x,true)).join(''):'');
      if(active&&!active.isConnected) {
        const attr=active.hasAttribute('data-star')?'data-star':'data-sort';
        $('['+attr+'="'+active.getAttribute(attr)+'"]')?.focus({preventScroll:true});
      }
      const rows=list.map(x=>prices.get(x.id)).filter(Boolean);
      const oldest=Math.min(...rows.map(q=>q.stamp));
      const delayed=stale||Date.now()-oldest>180000;
      stamp.dataset.state='';
      if(request)stamp.textContent='正在更新…';
      else if(!rows.length)stamp.textContent='暂时无法连接 · 可点名称查看';
      else {
        stamp.dataset.state=delayed?'old':'ok';
        stamp.textContent=(rows.length<list.length?'部分可用 ':delayed?'上次报价 ':'')+clock(oldest);
      }
      const venues=[...new Set(rows.map(q=>q.source))].join(' / ')||'Binance · OKX';
      $('.wn-foot').textContent=venues+' 现货 · 滚动 24 小时涨跌，走势按小时采样。'+
        (tab==='saved'&&stocks.some(visible)?'股票由 TradingView 提供，报价可能延迟。':'');
    }
    function schedulePaint(){
      if(queued)return;
      queued=true;
      queueMicrotask(()=>{queued=false;paint();});
    }
    async function update(){
      const list=coins.filter(visible);
      if(!list.length||disposed||request)return;
      const controller=request=new AbortController();
      sync.disabled=true;
      stamp.textContent='正在更新…';
      stamp.dataset.state='';
      const ok=await load(list,controller.signal,schedulePaint);
      if(disposed||controller!==request)return;
      stale=!ok;
      for(const [id,q] of prices)if(Date.now()-q.stamp>3600000)prices.delete(id);
      request=null;
      sync.disabled=false;
      paint();
    }
    function render() {
      request?.abort();
      request=null;
      sync.disabled=false;
      for(const b of root.querySelectorAll('[data-market]'))b.setAttribute('aria-pressed',String(b.dataset.market===tab));
      pills.hidden=tab!=='stock';
      pills.innerHTML=buttons(Object.keys(groups),'data-sector',sector);
      const c=coins.filter(visible),s=stocks.filter(visible);
      $('.wn-label').textContent=c.length?'USDT 现货 · 24h':s.length?'美股 · USD · 近 1 个月':'我的关注';
      stamp.dataset.state='';
      stamp.textContent=s.length?'TradingView':'';
      $('.wn-foot').textContent=s.length?'按行业选取代表公司，含在美上市的存托凭证。报价可能延迟，涨跌以卡片标示周期为准。':'';
      if(!c.length&&!s.length)body.innerHTML='<div class="wn-empty"><b>还没有自选</b>点亮星标，把想看的股票和币种放在一起。<button data-jump>挑选股票 →</button></div>';
      else body.innerHTML=(c.length?'<div class="wn-coins"></div>':'')+(s.length?(c.length?'<h3 class="wn-divider">美股 · USD · 近 1 个月</h3>':'')+'<div class="wn-cards wn-stocks">'+s.map(stock).join('')+'</div>':'');
      if(c.length){paint();update();}
      charts();
      body.removeAttribute('data-enter');
      window.requestAnimationFrame?.(()=>body.setAttribute('data-enter',''));
    }
    root.onclick=e=>{
      const b=e.target.closest('button');
      if(!b)return handleCard(e);
      const data=b.dataset;
      if(data.chart)return selectChart(data.chart);
      if(data.star) {
        const id=data.star;
        if(saved.has(id))saved.delete(id);else saved.add(id);
        try{localStorage.setItem(storage,JSON.stringify([...saved]));}
        catch{
          if(!$('.wn-limit')){
            const tip=document.createElement('small');
            tip.className='wn-limit';
            tip.textContent='浏览器存储不可用，自选仅在本次访问保留。';
            root.append(tip);
          }
        }
        if(tab==='saved')render();
        else b.setAttribute('aria-pressed',String(saved.has(id)));
      } else if(data.sort) {
        sort=data.sort;paint();
      } else if(data.sector) {
        sector=data.sector;render();
        $('[data-sector="'+sector+'"]').focus({preventScroll:true});
      } else if(b===sync) {
        update();charts();
      } else if(data.market||b.hasAttribute('data-jump')) {
        tab=data.market||'stock';render();
      }
    };
    const resume=()=>{if(!document.hidden)update();};
    const timer=setInterval(resume,60000);
    document.addEventListener('visibilitychange',resume);
    retheme=()=>{
      charts();
      if(modal.open&&!chart.hidden)selectChart('advanced');
    };
    destroy=()=>{
      resetChart();indices.onclick=null;modal.onclose=null;
      disposed=true;request?.abort();clearInterval(timer);cleanup.forEach(fn=>fn());
      root.onclick=null;document.removeEventListener('visibilitychange',resume);retheme=()=>{};
    };
    render();
  }
  document.addEventListener('blog:page',()=>{
    destroy();
    const root=document.querySelector('main#page .watch');
    if(root)mount(root);
  });
  document.addEventListener('blog:theme',()=>retheme());
})();
