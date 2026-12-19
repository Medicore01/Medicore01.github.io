// Keep the upstream theme files available locally, but don't publish its
// unused font bundles, demo page and legacy themes with the new shell.
hexo.extend.filter.register('after_generate', function () {
    for (const path of this.route.list()) {
        if (/^fonts\/(iconfont|lanting)\//.test(path) ||
            /^css\/(base|custom|font|layout|media|normalize|style|variable)\.css$/.test(path) ||
            path === 'js/tocbot.min.js') {
            this.route.remove(path);
        }
    }
});
