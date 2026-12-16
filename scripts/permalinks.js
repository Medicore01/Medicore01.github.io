// Hexo prefixes explicit permalinks with "/", while the search generator
// already supplies the site root. Keep post.path relative for both cases.
hexo.extend.filter.register('post_permalink', route => route.replace(/^\/+/, ''), 20);
