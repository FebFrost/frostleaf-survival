/// <reference types="vite/client" />
import upper from './upper.css?inline';
import messages from './messages.css?inline';
import pause from './pause.css?inline';
import surfaces from './surfaces.css?inline';

export type FieldSkin = 'A' | 'C' | 'E' | 'base';
export const fieldCSS = [upper, messages, pause, surfaces].join('\n');

const key = 'frostleaf.field-skin.v1';
const attribute = 'data-field-skin';
let mounted: Document | undefined;
let preview: FieldSkin | undefined;
let active: FieldSkin = 'base';

/** Frame-safe lookup for Pixi. Only the mounted page's display changes it. */
export function getActiveFieldSkin(): FieldSkin {
  return active;
}

function valid(value: unknown): value is FieldSkin {
  return value === 'A' || value === 'C' || value === 'E' || value === 'base';
}

function storage() {
  return globalThis.window?.localStorage ?? globalThis.localStorage;
}

export function readFieldSkin(): FieldSkin {
  try {
    const value = storage().getItem(key);
    if (valid(value)) return value;
  } catch { /* Storage may be disabled. */ }
  return 'base';
}

function display(skin: FieldSkin) {
  const root = mounted?.documentElement;
  if (skin === 'base') root?.removeAttribute?.(attribute);
  else root?.setAttribute?.(attribute, skin);
  active = skin;
}

export function applyFieldSkin(skin: FieldSkin): boolean {
  if (!valid(skin)) return false;
  try {
    if (skin === 'base') storage().removeItem(key);
    else storage().setItem(key, skin);
  } catch {
    return false;
  }
  // The writing page receives no storage event. Never mount the lab here.
  if (mounted && !preview) display(skin);
  return true;
}

function sync(event: StorageEvent) {
  if (preview || (event.key !== key && event.key !== null)) return;
  try {
    if (event.storageArea && event.storageArea !== storage()) return;
  } catch { return; }
  display(valid(event.newValue) ? event.newValue : 'base');
}

export function mountFieldSkin(): void {
  const doc = globalThis.document;
  if (!doc?.documentElement || !doc.head?.appendChild || !doc.createElement || mounted === doc) return;
  const values = new URLSearchParams(globalThis.location?.search ?? globalThis.window?.location?.search).getAll('ui');
  preview = values.length === 1 && valid(values[0]) ? values[0] : undefined;
  const style = doc.createElement('style');
  if (!style) return;
  style.id = 'field-skin-css';
  style.textContent = fieldCSS;
  doc.head.appendChild(style);
  mounted = doc;
  globalThis.window?.addEventListener?.('storage', sync);
  display(preview ?? readFieldSkin());
}
