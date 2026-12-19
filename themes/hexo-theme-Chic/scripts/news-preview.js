// Local previews can read the known feeds server-side without a third-party converter.
const path=require('node:path');
const collect=require(path.join(hexo.base_dir,'tools/snapshot-news.cjs'));
hexo.extend.filter.register('server_middleware',function(app) {
  const cache=new Map();
  app.use('/__news/',async (req,res)=>{
    const key=req.url.split('?')[0].replace(/^\//,'');
    const source=this.theme.config.news_sources?.find(item=>item.key===key);
    res.setHeader('Cache-Control','no-store');
    if(req.method!=='GET' || !source) {res.statusCode=404;res.end();return;}
    try {
      const now=Date.now();
      if(!cache.has(key) || now-cache.get(key).time>60000) {
        cache.set(key,{time:now,items:collect(source)});
      }
      const items=await cache.get(key).items;
      res.setHeader('Content-Type','application/json; charset=utf-8');
      res.end(JSON.stringify({items}));
    } catch {
      res.statusCode=503;
      res.end();
    }
  });
},5);
