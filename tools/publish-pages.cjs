// Publish only Hexo's output. Keep the source repository and its index untouched.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const site = path.resolve(__dirname, '../public');
const branch = 'refs/heads/master';
const repo = 'Medicore01/Medicore01.github.io.git';
const args = process.argv.slice(2);
if (args.some(flag => !['--ssh', '--test'].includes(flag))) {
    throw new Error('Supported options: --ssh, --test');
}
const test = args.includes('--test');
const root = path.dirname(site);
const tmp = fs.mkdtempSync(path.join(root, '.deploy-pages-'));
const work = path.join(tmp, 'site');
const remote = (args.includes('--ssh') ? 'git@github.com:' : 'https://github.com/') + repo;

function git(...params) {
    return execFileSync('git', ['-c', 'core.autocrlf=false', ...params], {
        cwd: work, encoding: 'utf8', stdio: ['inherit', 'pipe', 'inherit'],
        env: {
            ...process.env,
            GIT_AUTHOR_NAME: 'Rorschach', GIT_COMMITTER_NAME: 'Rorschach',
            GIT_AUTHOR_EMAIL: '146096425+Medicore01@users.noreply.github.com',
            GIT_COMMITTER_EMAIL: '146096425+Medicore01@users.noreply.github.com'
        }
    }).trim();
}

try {
    if (!fs.existsSync(path.join(site, 'index.html')) || fs.existsSync(path.join(site, '.git'))) {
        throw new Error('请从项目根目录执行 npm run publish:pages，重新生成干净的 public 目录。');
    }
    fs.cpSync(site, work, {recursive: true});
    git('init', '-q');
    console.log(test ? '本地测试，不连接 GitHub' : '准备发布到 ' + remote + ' (master)');
    let previous;
    if (test) {
        previous = git('commit-tree', git('write-tree'), '-m', 'Local test base');
        git('update-ref', branch, previous);
    } else {
        git('remote', 'add', 'origin', remote);
        git('fetch', '--no-tags', '--depth=1', '--filter=blob:none', 'origin', branch);
        previous = git('rev-parse', 'FETCH_HEAD');
    }
    git('add', '--force', '--all', '--', '.');
    const tree = git('write-tree');
    console.log('原提交', previous, '站点目录哈希', tree);
    if (tree === git('rev-parse', previous + '^{tree}')) {
        console.log('远程内容与本地一致，无需重复发布。');
    } else {
        const commit = git('commit-tree', tree, '-p', previous, '-m', '更新博客文章、分类、相册与搜索体验');
        // A normal fast-forward push rejects concurrent changes to master.
        if (test) git('update-ref', branch, commit, previous);
        else git('push', 'origin', commit + ':' + branch);
        const head = test ? git('rev-parse', branch) : git('ls-remote', 'origin', branch).split(/\s+/)[0];
        if (head !== commit) throw new Error('远程提交与预期不符，请先检查 master。');
        console.log(test ? '本地提交测试通过' : '已推送并核对 master', head);
    }
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
} finally {
    if (path.dirname(tmp) === root && path.basename(tmp).startsWith('.deploy-pages-')) {
        fs.rmSync(tmp, {recursive: true, force: true, maxRetries: 3});
    }
}
