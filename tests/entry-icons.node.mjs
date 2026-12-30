import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const games = ['index', 'first-night'];
const labs = ['ui-lab', 'marker-lab', 'dev-links', 'cover-lab', 'prop-lab'];

for (const page of [...games, ...labs]) {
  test(page + ' uses local game icons', () => {
    const head = read(page + '.html').split(/<\/head>|<body\b|<main\b/i)[0];
    const links = [...head.matchAll(/<link\b[^>]*>/gi)].map(([tag]) =>
      Object.fromEntries([...tag.matchAll(/(\w+)="([^"]*)"/g)].map(([, key, value]) => [key, value])));
    const paths = rel => links.filter(link => link.rel === rel).map(link => link.href);
    const game = games.includes(page);
    assert.deepEqual(paths('icon'), ['/favicon.ico', ...[16, 32, 48].map(n => '/icons/frostleaf-' + n + '.png')]);
    assert.deepEqual(paths('apple-touch-icon'), game ? ['/icons/frostleaf-180.png'] : []);
    assert.deepEqual(paths('manifest'), game ? ['/site.webmanifest'] : []);
    for (const link of links.filter(l => l.href?.startsWith('/icons/'))) {
      const n = link.href.match(/-(\d+)\.png$/)[1];
      assert.equal(link.sizes, n + 'x' + n);
      if (link.rel === 'icon') assert.equal(link.type, 'image/png');
    }
  });
}

test('manifest icons resolve relative to the deployment folder', () => {
  const manifest = JSON.parse(read('public/site.webmanifest'));
  assert.equal(manifest.display, 'browser');
  const base = new URL('../public/site.webmanifest', import.meta.url);
  assert.deepEqual(manifest.icons.map(icon => new URL(icon.src, base).href),
    [192, 512].map(n => new URL('../public/icons/frostleaf-' + n + '.png', import.meta.url).href));
  assert.deepEqual(manifest.icons.map(icon => icon.sizes), ['192x192', '512x512']);
});
