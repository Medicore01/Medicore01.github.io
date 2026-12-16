document.addEventListener('DOMContentLoaded', () => {
    let index;
    async function loadPosts() {
        const response = await fetch('/search.xml');
        if (!response.ok) throw new Error('search.xml');
        const xml = new DOMParser().parseFromString(await response.text(), 'application/xml');
        if (xml.querySelector('parsererror')) throw new Error('XML');
        const template = document.createElement('template');
        return Array.from(xml.querySelectorAll('entry'), entry => {
            // Keep images and embedded players inert while extracting searchable text.
            template.innerHTML = entry.querySelector('content')?.textContent || '';
            template.content.querySelectorAll('.gutter').forEach(node => node.remove());
            const body = template.content.textContent.replace(/\s+/g, ' ').trim();
            const title = entry.querySelector('title').textContent;
            const topics = Array.from(entry.querySelectorAll('category, tag'), node => node.textContent.trim());
            return { title, body, topics: topics.join(' · '), href: entry.querySelector('url').textContent };
        });
    }

    for (const container of document.querySelectorAll('.search-container')) {
        const toggle = container.querySelector('button');
        const box = container.querySelector('.search-box');
        const input = box.querySelector('input');
        const results = input.nextElementSibling;
        results.setAttribute('aria-live', 'polite');
        function show(visible) {
            box.classList.toggle('active', visible);
            toggle.setAttribute('aria-expanded', visible);
            if (visible) input.focus();
        }
        toggle.addEventListener('click', () => show(!box.classList.contains('active')));
        document.addEventListener('click', event => {
            if (!container.contains(event.target)) show(false);
        });
        input.addEventListener('keydown', event => {
            if (event.isComposing) return;
            if (event.key === 'Enter') results.querySelector('a')?.click();
            if (event.key === 'Escape') {
                show(false);
                toggle.focus();
            }
        });
        input.addEventListener('input', async () => {
            const query = input.value.trim().toLowerCase();
            results.replaceChildren();
            if (!query) return;
            results.textContent = '搜索中…';
            let posts;
            try {
                if (!index) index = loadPosts();
                posts = await index;
            } catch {
                index = null;
                results.textContent = '索引加载失败，请稍后重试。';
                return;
            }
            if (query !== input.value.trim().toLowerCase()) return;
            results.replaceChildren();
            for (const post of posts) {
                const start = post.body.toLowerCase().indexOf(query);
                if (start < 0 && !(post.title + ' ' + post.topics).toLowerCase().includes(query)) continue;
                const link = document.createElement('a');
                link.href = post.href;
                link.className = 'search-result-item';
                const title = document.createElement('div');
                title.className = 'search-result-title';
                title.textContent = post.title;
                const excerpt = document.createElement('div');
                excerpt.className = 'search-result-excerpt';
                excerpt.textContent = start < 0 ? post.topics :
                    (start > 22 ? '…' : '') + post.body.slice(Math.max(0, start - 22), start + query.length + 52);
                link.append(title, excerpt);
                results.append(link);
            }
            if (!results.children.length) results.textContent = '没有找到相关文章';
        });
    }
});
