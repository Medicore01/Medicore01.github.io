// Check the actual generated site, including case-sensitive GitHub Pages paths.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const read = name => fs.readFileSync(path.join('public', name), 'utf8');
const files = new Set();
function walk(dir) {
    for (const file of fs.readdirSync(path.join('public', dir), { withFileTypes: true })) {
        const name = dir + file.name;
        if (file.isDirectory()) walk(name + '/');
        else files.add(name);
    }
}
walk('');
const pages = [...files].filter(name => name.endsWith('.html'));
assert(pages.includes('index.html'), 'Run npm run build first');
const posts = new Set();
const photos = new Set();
const errors = new Set();
let checked = 0;
for (const name of pages) {
    const dom = new JSDOM(read(name), {url: 'https://blog.test/' + name});
    const document = dom.window.document;
    if (document.querySelector('.post-header')) {
        posts.add(name);
        for (const selector of ['meta[name=description]', '.post-title', '.post-category a, .post-meta a[href*="/categories/"]', '.post-tags .tag a']) {
            if (!document.querySelector(selector)) errors.add(name + ' missing ' + selector);
        }
    }
    for (const node of document.querySelectorAll('[src], a[href], link[href]')) {
        const url = new URL(node.getAttribute('src') || node.getAttribute('href'), document.URL);
        if (url.origin !== 'https://blog.test') continue;
        const target = decodeURIComponent(url.pathname.slice(1));
        if (![target, target + 'index.html', target + '/index.html'].some(file => files.has(file))) {
            errors.add(name + ' -> ' + target);
        }
        if (url.pathname === new URL(document.URL).pathname && url.hash &&
            !document.getElementById(decodeURIComponent(url.hash.slice(1)))) errors.add(name + ' -> ' + url.hash);
        if (node.matches('.post-content img')) {
            photos.add(target);
            if (!node.alt.trim()) errors.add('Missing alt: ' + target);
            if (node.closest('.photo-row') && !(node.width && node.height)) errors.add('Missing dimensions: ' + target);
        }
        checked++;
    }
    dom.window.close();
}
const index = new JSDOM(read('search.xml'), {contentType:'application/xml'});
const indexed = [...index.window.document.querySelectorAll('entry url')].map(node =>
    decodeURIComponent(node.textContent).replace(/^\//, '') + 'index.html');
for (const name of indexed) if (!posts.has(name)) errors.add('Invalid search entry: ' + name);
for (const name of posts) if (!indexed.includes(name)) errors.add('Missing search entry: ' + name);
assert(posts.size > 0, 'Empty post collection');
console.log({ pages: pages.length, posts: posts.size, images: photos.size, linksAndAssets: checked, search: indexed.length });
if (errors.size) {
    console.error([...errors].slice(0, 30).join('\n'));
    process.exitCode = 1;
}
