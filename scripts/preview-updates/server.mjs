import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { relative, isAbsolute } from 'node:path';

const prefix = '/__frostleaf_updates/';
const ignored = /(^|\/)(?:\.git|\.vite|node_modules|dist|assets_raw|tests?|test-results|coverage|output|playwright-report|__pycache__)(?:\/|$)/i;

function relevant(root, file) {
  const path = relative(root, file).replaceAll('\\', '/');
  if (isAbsolute(path) || path.startsWith('../') || ignored.test(path)) return false;
  if (/(?:^|\/)\.|(?:\.test|\.spec)\.\w+$|(?:~|\.log|\.tmp|\.swp)$/i.test(path)) return false;
  return path.startsWith('public/') || /\.(?:html?|[cm]?[jt]sx?|css|scss|less|json|svg|png|webp|jpe?g|gif|woff2?|ttf|wav|mp3|ogg|flac)$/i.test(path);
}

// Vite serves public/*.html via sirv, bypassing transformIndexHtml. Keep its
// host/path checks and stream the file unchanged apart from the module tag.
function staticHtml(req, res, tag) {
  delete req.headers['if-none-match'];
  delete req.headers['if-modified-since'];
  delete req.headers.range;
  const head = res.writeHead;
  res.writeHead = function (status, headers, ...rest) {
    if (status === 200 && /^text\/html/i.test(headers?.['Content-Type'])) {
      delete headers.ETag;
      delete headers['Last-Modified'];
      headers['Cache-Control'] = 'no-store';
      const size = Number(headers['Content-Length']);
      headers['Content-Length'] = size + Buffer.byteLength(tag);
      if (!size) {
        const end = res.end;
        res.end = () => end.call(res, tag);
      }
      const write = res.write;
      res.write = function (chunk, ...args) {
        res.write = write;
        const bytes = Buffer.from(chunk);
        // A one-byte view keeps the insertion offset correct for UTF-8 pages.
        const text = bytes.toString('latin1');
        const opening = /<head(?:\s[^>]*)?>/i.exec(text) ?? /<!doctype[^>]*>/i.exec(text);
        const at = opening ? opening.index + opening[0].length : 0;
        return write.call(this, Buffer.concat([bytes.subarray(0, at), Buffer.from(tag), bytes.subarray(at)]), ...args);
      };
    }
    return head.call(this, status, headers, ...rest);
  };
}

export function previewUpdates() {
  let revision;
  const clientUrl = () => prefix + 'client.js?revision=' + revision;
  return {
    name: 'frostleaf-preview-updates',
    apply: 'serve',
    configureServer(server) {
      revision = randomUUID();
      let timer;
      server.watcher.on('all', (event, file) => {
        if (!['add', 'change', 'unlink'].includes(event) || !relevant(server.config.root, file)) return;
        clearTimeout(timer);
        timer = setTimeout(() => { revision = randomUUID(); }, 250);
        timer.unref();
      });
      server.httpServer?.once('close', () => clearTimeout(timer));

      server.middlewares.use(async (req, res, next) => {
        const path = req.url.split('?')[0];
        if (path === prefix + 'revision') {
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          return res.end(JSON.stringify({ revision }));
        }
        if (path === prefix + 'client.js' || path === '/@vite/client') {
          // Vite CSS modules still import /@vite/client even with HMR disabled.
          const file = path === '/@vite/client' ? 'css-runtime.mjs' : 'client.mjs';
          try {
            const source = await readFile(new URL(file, import.meta.url));
            res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
            return res.end(source);
          } catch (error) {
            return next(error);
          }
        }
        if (/\.html?$/i.test(path)) staticHtml(req, res, `<script type="module" src="${clientUrl()}"></script>`);
        next();
      });
    },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        return {
          html: html.replace(/<script type="module" src="\/@vite\/client"><\/script>/g, ''),
          tags: [{ tag: 'script', attrs: { type: 'module', src: clientUrl() },
            injectTo: 'head-prepend' }],
        };
      },
    },
  };
}
