const fs = require('node:fs');
const path = require('node:path');

// Read only the WebP size header. Reserve the image's space before lazy loading.
function dimensions(file) {
    const header = Buffer.alloc(30);
    const fd = fs.openSync(file, 'r');
    try {
        fs.readSync(fd, header, 0, header.length, 0);
    } finally {
        fs.closeSync(fd);
    }
    switch (header.toString('ascii', 12, 16)) {
        case 'VP8 ': return [header.readUInt16LE(26) & 16383, header.readUInt16LE(28) & 16383];
        case 'VP8L': {
            const bits = header.readUInt32LE(21);
            return [(bits & 16383) + 1, ((bits >>> 14) & 16383) + 1];
        }
        case 'VP8X': return [header.readUIntLE(24, 3) + 1, header.readUIntLE(27, 3) + 1];
        default: throw new Error('Unsupported WebP header: ' + file);
    }
}

hexo.extend.filter.register('after_post_render', function (post) {
    if (!post.gallery) return post;
    const photo = /<p>(<img src="(\/image\/posts\/[\w-]+\.webp)"[^>]*>)<\/p>/g;
    const groups = new RegExp('(?:' + photo.source + '\\s*)+', 'g');
    post.content = post.content.replace(groups, group => {
        const pictures = Array.from(group.matchAll(photo), ([, tag, src]) => {
            const [w, h] = dimensions(path.join(hexo.source_dir, src));
            const sized = tag.replace('<img ', '<img width="' + w + '" height="' + h + '" decoding="async" ');
            return { ratio: w / h, html: '<a style="flex:' + (w / h).toFixed(5) + '" href="' + src + '">' + sized + '</a>' };
        });
        const rows = [];
        // Prefer pairs. Leave a landscape by itself if an odd group would end in a lone portrait.
        while (pictures.length) {
            const single = pictures.length % 2 && pictures[0].ratio >= 1;
            const row = pictures.splice(0, single ? 1 : 2);
            const kind = row.length === 1 ? (row[0].ratio < 1 ? ' portrait' : ' single') : '';
            rows.push('<div class="photo-row' + kind + '">' + row.map(p => p.html).join('') + '</div>');
        }
        return rows.join('\n') + '\n';
    });
    return post;
});
