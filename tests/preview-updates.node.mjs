// Run explicitly with node --test tests/preview-updates.node.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile, rm, readFile } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { createServer as reserve } from 'node:net';
import { request } from 'node:http';
import { runInNewContext } from 'node:vm';
import { setTimeout as wait } from 'node:timers/promises';
import { createServer } from 'vite';

const root = resolve(import.meta.dirname, '..');
const host = '127.0.0.1';
const revisionPath = '/__frostleaf_updates/revision';
const tag = /<script type="module" src="(\/__frostleaf_updates\/client.js\?revision=([^"]+))"><\/script>/g;

async function start(dir) {
  const socket = reserve();
  await new Promise((ok, fail) => socket.once('error', fail).listen(0, host, ok));
  const { port } = socket.address();
  await new Promise(ok => socket.close(ok));
  assert.notEqual(port, 5173);
  const server = await createServer({
    root: dir, configFile: join(root, 'vite.config.ts'), cacheDir: join(dir, 'node_modules/.vite'),
    server: { host, port, strictPort: true, open: false },
    optimizeDeps: { noDiscovery: true, include: [] }, logLevel: 'error',
  });
  try {
    await server.listen();
    return server;
  } catch (err) {
    await server.close();
    throw err;
  }
}

function checkUpgrade(url, protocol) {
  return new Promise((ok, fail) => {
    request(url, {
      headers: { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==', 'Sec-WebSocket-Protocol': protocol },
      timeout: 3000,
    }).on('upgrade', (_, socket) => {
      socket.destroy();
      fail(new Error('Unexpected upgrade: ' + protocol));
    }).on('response', res => {
      res.resume();
      ok(res.statusCode);
    }).on('timeout', function () { this.destroy(new Error('Handshake timed out')); })
      .on('error', fail).end();
  });
}

test('dev preview changes revision without Vite reloads', async t => {
  const dir = await mkdtemp(join(root, 'output', 'preview-test-'));
  let server;
  t.after(async () => {
    await server?.close();
    await rm(dir, { recursive: true, force: true });
  });
  async function put(name, content) {
    const file = join(dir, name);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, content);
  }
  const html = '<!doctype html><html><head><title>霜叶</title></head><body>测试</body></html>';
  for (const file of ['index.html','dev-links.html','docs/nested.html','public/lab.html']) await put(file, html);
  await put('public/empty.html','');
  await put('public/compare/index.html','<!doctype html>霜叶测试' + '雪'.repeat(40000));
  await put('src/main.ts', 'import "./style.css"; export const n: number = 1;');
  await put('src/style.css', '.test{color:red}');
  server = await start(dir);
  const base = () => 'http://' + host + ':' + server.httpServer.address().port;
  async function get(path, type) {
    const res = await fetch(base()+path);
    assert.equal(res.status, 200, path);
    assert.match(res.headers.get('content-type'), type, path);
    if (path.startsWith('/__frostleaf_updates/')) assert.equal(res.headers.get('cache-control'), 'no-store');
    return res.text();
  }
  const revision = async () => JSON.parse(await get(revisionPath, /json/)).revision;
  const first = await revision();
  assert.ok(first);
  async function page(path, expected) {
    const content = await get(path, /html/);
    const matches = [...content.matchAll(tag)];
    assert.equal(matches.length, 1, content.slice(0,500));
    assert.equal(matches[0][2], expected);
    assert.doesNotMatch(content, /@vite\/client/);
    assert.ok(content.includes('霜叶') && content.includes('测试'));
    return matches[0][1];
  }
  assert.equal(server.config.server.hmr, false);
  assert.equal(server.config.server.ws, false);
  for (const protocol of ['vite-ping','vite-hmr']) assert.notEqual(await checkUpgrade(base(), protocol), 101);
  const client = await page('/', first);
  for (const path of ['/dev-links.html?x=1','/docs/nested.html','/lab.html','/compare/index.html']) await page(path, first);
  assert.equal([...(await get('/empty.html', /html/)).matchAll(tag)].length, 1);
  assert.equal(await get(client,/javascript/), await readFile(join(root,'scripts/preview-updates/client.mjs'),'utf8'));
  const css = await get('/src/style.css',/javascript/);
  assert.match(css, /__vite__updateStyle/);
  const shim = await get('/@vite/client',/javascript/);
  assert.doesNotMatch(shim, /WebSocket|location\.reload|vite-ping/);
  for (const fn of ['updateStyle','removeStyle','createHotContext','injectQuery'])
    assert.ok(shim.includes('export function ' + fn));
  // Run the fixture's actual CSS transform with only a minimal style sink.
  const styles = [];
  const document = {
    createElement: () => ({ setAttribute() {} }),
    head: { appendChild: el => styles.push(el) },
  };
  const runtime = runInNewContext(shim.replaceAll('export function ', 'function ') +
    '\n;({updateStyle, removeStyle, createHotContext, injectQuery})', { document });
  const imports = css.replace(/import \{([^}]+)\} from "\/@vite\/client";?/g,
    (_, names) => 'const {' + names.replaceAll(' as ', ':') + '} = runtime;');
  runInNewContext(imports.replaceAll('import.meta.hot', 'meta.hot'), { runtime, meta: {} });
  assert.equal(styles.length, 1);
  assert.match(styles[0].textContent, /color:red/);
  assert.match(await get('/src/main.ts',/javascript/), /const n = 1/);

  let last = first;
  async function changed(action) {
    await action();
    for (let n=0; n<60; n++) {
      await wait(75);
      const now = await revision();
      if (now !== last) { last = now; return; }
    }
    assert.fail('No revision for ' + action);
  }
  for (const folder of ['tests','dist','node_modules','assets_raw','output','coverage','test-results'])
    await put(folder+'/sample.html',html);
  await wait(700);
  assert.equal(await revision(),first);
  await changed(async () => {
    await put('src/main.ts','export const n: number = 2;');
    await put('src/main.ts','export const n: number = 3;');
  });
  await wait(500);
  assert.equal(await revision(), last);
  assert.match(await get('/src/main.ts',/javascript/), /const n = 3/);
  await changed(() => put('src/style.css','.test{color:blue}'));
  await changed(() => put('public/frame.png','sample'));
  await changed(() => put('public/frame.png','changed'));
  await changed(() => rm(join(dir,'public/frame.png')));
  await changed(() => put('public/new.html',html));
  await page('/new.html',last);
  await changed(() => put('next.html',html));
  await page('/next.html',last);
  await changed(() => rm(join(dir,'next.html')));
  await server.close();
  server = await start(dir);
  assert.notEqual(await revision(), last);
});
