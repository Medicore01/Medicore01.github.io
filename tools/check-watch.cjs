// Deterministic local checks against generated HTML. No external requests or real quotes.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {JSDOM}=require('jsdom');
const read=f=>fs.readFileSync('public/'+f,'utf8');
const tick=()=>new Promise(resolve=>setImmediate(resolve));
async function run() {
  const dom=new JSDOM(read('markets/index.html'),{url:'https://blog.test/markets/',runScripts:'outside-only'});
  const w=dom.window,d=w.document;
  const get=s=>d.querySelector('.watch '+s);
  const count=s=>d.querySelectorAll('.watch '+s).length;
  const errors=[];
  w.addEventListener('error',e=>errors.push(e.message));
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
  const clickInside=node=>assert.equal(node.dispatchEvent(new w.MouseEvent('click',{bubbles:true,cancelable:true})),false);
  let api='binance';
  w.fetch=async url=>{
    const u=new URL(url);
    const candles=Array.from({length:24},(_,i)=>[i,0,0,0,96+i*.25]);
    const ids=JSON.parse(u.searchParams.get('symbols')||'[]');
    if(api==='offline')throw Error('offline');
    if(u.hostname==='www.okx.com') {
      const instId=u.searchParams.get('instId');
      const data=u.pathname.endsWith('/ticker')?[{instId,last:98,open24h:100,high24h:101,low24h:92,ts:Date.now()}]:candles.reverse();
      return {ok:true,json:async()=>({data})};
    }
    if(api==='okx')throw Error('use backup venue');
    const data=u.pathname.endsWith('24hr')?ids.map((symbol,i)=>({symbol,lastPrice:100+i,openPrice:102,highPrice:110,lowPrice:95,closeTime:Date.now()})):candles;
    return {ok:true,json:async()=>data};
  };
  try {
    w.eval(read('js/watch.js'));
    d.dispatchEvent(new w.Event('blog:page'));
    await tick();
    assert.equal(count('[data-star]'),6);
    assert.equal(count('.wn-plot svg'),6);
    assert.match(get('.wn-delta').textContent,/-1\.96%/);
    const modal=get('#asset-details');
    const config=()=>JSON.parse(get('.asset-chart script').textContent);
    clickInside(get('.wn-card .wn-pair b'));
    assert(modal.open);
    assert.match(get('#asset-title').textContent,/BTC/);
    assert(get('.asset-day svg'));
    assert.match(get('.asset-summary').textContent,/95.00/);
    assert.match(get('.asset-foot a').href,/BINANCE-BTCUSDT/);
    get('[data-chart=advanced]').click();
    assert.equal(config().symbol,'BINANCE:BTCUSDT');
    get('.asset-chart script').dispatchEvent(new w.Event('error'));
    assert.match(get('.asset-chart').textContent,/暂时无法加载/);
    get('.asset-chart button').click();
    assert.equal(config().symbol,'BINANCE:BTCUSDT');
    modal.close();
    assert(!get('.asset-chart script'));
    clickInside(get('.wn-mini'));
    assert.match(get('#asset-title').textContent,/SOL/);
    modal.close();
    clickInside(d.querySelector('.benchmarks a'));
    assert.equal(config().symbol,'SSE:000001');
    modal.close();
    get('[data-star="BTC"]').click();
    assert(!modal.open);
    get('[data-sort="涨幅"]').click();
    assert.equal(get('.wn-pair b').textContent,'ADA');
    get('[data-market="stock"]').click();
    assert.equal(count('[data-sector]'),4);
    assert.equal(count('[data-ticker]'),4);
    clickInside(get('.wn-frame'));
    assert.equal(config().symbol,'NASDAQ:NVDA');
    assert.equal(get('.asset-summary').textContent,'');
    assert.equal(get('.asset-tabs').hidden,true);
    modal.close();
    get('[data-star="NVDA"]').click();
    const tickers=new Set();
    for(const group of ['芯片','科技平台','中概股','金融消费']){
      get('[data-sector="'+group+'"]').click();
      for(const card of d.querySelectorAll('.watch [data-ticker]')) tickers.add(card.dataset.ticker);
    }
    assert.equal(tickers.size,16);
    get('[data-ticker] script').dispatchEvent(new w.Event('error'));
    assert(get('.wn-fail a'));
    api='okx';
    get('[data-market="saved"]').click();
    await tick();
    assert.equal(count('[data-star]'),2);
    assert(get('[data-star="BTC"]')&&get('[data-star="NVDA"]'));
    assert.match(get('.wn-foot').textContent,/OKX/);
    assert.equal(get('.wn-delta').textContent,'-2.00%');
    clickInside(get('[data-detail=BTC]'));
    get('[data-chart=advanced]').click();
    assert.equal(config().symbol,'OKX:BTCUSDT');
    modal.close();
    assert.equal(JSON.parse(w.localStorage.getItem('rorschach.watch.v1')).length,2);
    api='offline';
    get('.wn-sync').click();
    await tick();
    assert.match(get('.wn-stamp').textContent,/上次报价/);
    d.body.classList.add('dark-theme');
    d.dispatchEvent(new w.Event('blog:theme'));
    assert.equal(JSON.parse(get('[data-ticker] script').textContent).colorTheme,'dark');
    get('[data-star="NVDA"]').click();
    get('[data-star="BTC"]').click();
    assert(get('.wn-empty'));
    assert.deepEqual(errors,[]);
    console.log('Watchlist checks passed: six pairs, two sources, 16 stocks, sorting, favorites, outage and theme.');
  } finally {w.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
