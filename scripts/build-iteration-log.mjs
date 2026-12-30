import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = new URL('../', import.meta.url);
const parts = [
  [1, 7, '接手项目与第一夜'],
  [8, 17, '菜单试做与回退'],
  [18, 26, '关卡、瞄准与生存'],
  [27, 37, '测试分工与雪原采集'],
  [38, 51, '武器、故事与协作'],
  [52, 60, '界面选样与教程'],
  [61, 70, '采纳、背包与存档'],
  [71, 74, '交互收尾与提示音'],
];
const pad = n => String(n).padStart(2, '0');
const range = (a, b) => pad(a) + '–' + pad(b);
const link = hash => `<a class="commit" href="https://github.com/FebFrost/frostleaf-survival/commit/${hash}">${hash}</a>`;
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

function validate(row, id, commits) {
  const check = (ok, field) => {
    if (!ok) throw new Error(`第 ${id} 轮：请检查 ${field}`);
  };
  const text = x => typeof x === 'string' && x.trim() !== '' && !/[\p{Cc}\p{Cf}]/u.test(x);
  check(row && Object.keys(row).sort().join() === 'decision,id,need,refs,review,tasks,title', '字段');
  check(row.id === id, 'id');
  for (const key of ['title', 'need', 'decision', 'review']) check(text(row[key]), key);
  check(Array.isArray(row.tasks) && row.tasks.length >= 1 && row.tasks.length <= 4 &&
    row.tasks.every(t => text(t) && /^[^·]+·[^·]+$/.test(t) && t.split('·').every(text)), 'tasks');
  const sentences = row.review.split('。');
  check(sentences.pop() === '' && [2, 3].includes(sentences.length) &&
    sentences.every(t => text(t) && /\p{Script=Han}/u.test(t) && !/[！？]/.test(t)), 'review');
  check(Array.isArray(row.refs) && row.refs.every(h => typeof h === 'string' &&
    /^[a-f0-9]{7}$/.test(h) && commits.has(h)), 'refs');
}

const sources = new Map([
  [31, ["https://github.com/Mint-hfut/AgentMouse", "AgentMouse 上游"]],
  [36, ["https://febfrost.github.io/local-ai-knowledge/agent-dispatch.html", "总 Agent 协作指南"]],
  [38, ["./model-comparison.html", "素材对照"]],
]);

function round(row) {
  const source = sources.get(row.id);
  const n = pad(row.id);
  return `      <article id="round-${n}">
        <div class="round-heading">
          <h3><a href="#round-${n}"><span>第 ${n} 轮</span>${escape(row.title)}</a></h3>
          <a class="back" href="#directory">↑ 目录</a>
        </div>
        <div class="compare">
          <div><h4>用户需求</h4><p>${escape(row.need)}</p></div>
          <div><h4>总 Agent 的处理与依据</h4><p>${escape(row.decision)}</p></div>
        </div>
        <div class="assignment"><h4>分工</h4><ul>${row.tasks.map(t => `<li>${escape(t)}</li>`).join('')}</ul></div>
        <div class="review"><h4>验证与处理</h4><p>${escape(row.review)}</p></div>${source ? `
        <div class="refs">相关资料 <a class="inline-link" href="${source[0]}">${source[1]}</a></div>` : ""}${row.refs.length ? `
        <div class="refs">相关提交 ${row.refs.map(link).join(' ')}</div>` : ''}
      </article>`;
}

export function render(batches, commits) {
  if (!Array.isArray(batches) || batches.length !== 3) throw new Error('需要三批记录');
  const rows = [];
  for (const [i, size] of [26, 25, 23].entries()) {
    const batch = batches[i];
    if (!Array.isArray(batch) || batch.length !== size) throw new Error(`第 ${i+1} 批应有 ${size} 轮`);
    for (const item of batch) {
      validate(item, rows.length + 1, commits);
      rows.push(item);
    }
  }
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>从反馈到改动 · 第一夜 · 霜叶开发志</title>
  <link rel="stylesheet" href="./assets-site/site.css">
  <link rel="stylesheet" href="./assets-site/iterations.css">
</head>
<body data-page="iterations">
<div class="shell">
  <main class="main">
    <header class="page-hero">
      <a class="inline-link" href="./index.html">← 返回更新日志</a>
      <div class="edition">3.1 · 第一夜　<time datetime="2026-12-30">2026-12-30</time>　游戏版本 ${link('4c4137b')}</div>
      <h1>从反馈到改动</h1>
      <p class="lead">按反馈顺序摘编 74 轮对话，保留补充与改口，记到选定武器提示音为止。下文概述需求和处理经过，未逐字转录。</p>
      <div class="picks">
        <a href="#round-17">17 · 右键瞄准为何变成长按？</a>
        <a href="#round-63">63 · 星标移了，交互位置呢？</a>
        <a href="#round-74">74 · 水滴声会覆盖原来的选择吗？</a>
      </div>
    </header>
    <div id="directory">
      <div class="finder" role="search" hidden>
        <label for="query">检索</label>
        <input id="query" type="search" placeholder="关键词、轮次或提交号">
        <button type="button" disabled>清空</button>
        <span role="status"></span>
      </div>
      <nav aria-label="按轮次跳转">${parts.map(([a,b,title]) => `
        <a href="#part-${pad(a)}"><span>${range(a,b)}</span>${title}</a>`).join('')}
      </nav>
    </div>
${parts.map(([a,b,title]) => `    <section id="part-${pad(a)}" aria-labelledby="topic-${a}">
      <h2 id="topic-${a}"><span>${range(a,b)}</span>${title}</h2>
${rows.slice(a-1,b).map(round).join('\n')}
    </section>`).join('\n')}
    <a class="inline-link" href="./index.html">← 返回更新日志</a>
  </main>
</div>
<script src="./assets-site/site.js"></script>
<script src="./assets-site/iterations.js"></script>
</body>
</html>
`;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const batches = ['01','02','03'].map(n => JSON.parse(readFileSync(
    new URL(`scripts/iteration-log/${n}.json`, root), 'utf8').replace(/^\uFEFF/, '')));
  const history = execFileSync('git', ['rev-list', '4c4137b'], {cwd: fileURLToPath(root), encoding: 'utf8'});
  const commits = new Set(history.trim().split(/\s+/).map(h => h.slice(0,7)));
  writeFileSync(new URL('docs/iterations.html', root), render(batches, commits));
}
