// Vite 6 emits these imports for CSS and variable dynamic imports. No HMR transport.
const styles = new Map();
export function updateStyle(id, css) {
  let style = styles.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    styles.set(id, style);
  }
  style.textContent = css;
}

export function removeStyle(id) {
  styles.get(id)?.remove();
  styles.delete(id);
}

export function createHotContext() {
  return { accept() {}, prune() {}, dispose() {}, on() {}, off() {}, invalidate() {}, data: {} };
}

export function injectQuery(url, query) {
  if (!/^[./]/.test(url)) return url;
  const base = url.split(/[?#]/, 1)[0];
  const suffix = url.slice(base.length);
  return base + '?' + query + (suffix.startsWith('?') ? '&' + suffix.slice(1) : suffix);
}
