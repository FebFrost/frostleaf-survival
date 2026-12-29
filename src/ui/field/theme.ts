/// <reference types="vite/client" />
import upper from './upper.css?inline';
import messages from './messages.css?inline';
import pause from './pause.css?inline';
import surfaces from './surfaces.css?inline';
import records from './records.css?inline';

export type FieldSkin = 'A' | 'C' | 'E' | 'base';
// The mix1 encoding uses this order. Change the version before reordering.
export const FIELD_PARTS = Object.freeze([
  'status','task','toast','zone','minimap','quick','pause','settings','weapon','temperature',
  'cue','items','dawn','prompt','danger','quests','saves','map','craft','board','passcode',
  'story','shop','lore','travel',
] as const);
export type FieldPart = typeof FIELD_PARTS[number];
export type FieldPlan = Record<FieldPart, FieldSkin>;
// Named parts keep the release design independent of the frozen mix1 wire order.
export const DEFAULT_FIELD_PLAN:Readonly<FieldPlan> = Object.freeze({
  status:'E', task:'E', toast:'C', zone:'A', minimap:'A', quick:'A', pause:'E',
  settings:'C', weapon:'C', temperature:'base', cue:'A', items:'E', dawn:'E',
  prompt:'E', danger:'E', quests:'A', saves:'C', map:'A', craft:'A', board:'E',
  passcode:'E', story:'E', shop:'E', lore:'E', travel:'E',
});
export const fieldCSS = [upper, messages, pause, surfaces, records].join('\n');

const key = 'frostleaf.field-skin.v1';
export const fieldReviewKey = 'frostleaf.ui-lab.review.v1';
const attribute = 'data-field-skin';
let mounted: Document | undefined;
let preview: FieldPlan | undefined;
let current:FieldPlan = {...DEFAULT_FIELD_PLAN};
let active: FieldSkin = 'base';

/** Frame-safe lookup for Pixi. Only the mounted page's display changes it. */
export function getActiveFieldSkin(part?: FieldPart): FieldSkin {
  return part === undefined ? active : Object.hasOwn(current, part) ? current[part] : 'base';
}

function valid(value: unknown): value is FieldSkin {
  return value === 'A' || value === 'C' || value === 'E' || value === 'base';
}

function validPart(value: unknown): value is FieldPart {
  return typeof value === 'string' && Object.hasOwn(current, value);
}

function storage() {
  return globalThis.window?.localStorage ?? globalThis.localStorage;
}

export function uniformFieldPlan(skin: FieldSkin): FieldPlan {
  return Object.fromEntries(FIELD_PARTS.map(part => [part, valid(skin) ? skin : 'base'])) as FieldPlan;
}

function uniform(plan: FieldPlan) {
  return FIELD_PARTS.every(part => plan[part] === plan.status) ? plan.status : undefined;
}

// No user-defined property names in storage or links. Each position is
// exactly one of A/C/E or 0 (original UI).
function decode(value: string | null): FieldPlan | undefined {
  if (valid(value)) return uniformFieldPlan(value);
  if (typeof value !== 'string' || !value.startsWith('mix1-')) return;
  const codes = value.slice(5);
  if (codes.length !== FIELD_PARTS.length || /[^ACE0]/.test(codes)) return;
  const plan = uniformFieldPlan('base');
  FIELD_PARTS.forEach((part,i) => {
    const code = codes[i];
    if (valid(code)) plan[part] = code;
  });
  return plan;
}

function encode(plan: FieldPlan): string {
  return uniform(plan) ?? 'mix1-' + FIELD_PARTS.map(part => plan[part] === 'base' ? '0' : plan[part]).join('');
}

function checked(plan: FieldPlan): FieldPlan {
  return plan && FIELD_PARTS.every(part => Object.hasOwn(plan, part) && valid(plan[part]))
    ? plan : uniformFieldPlan('base');
}

export function fieldTrial(plan: FieldPlan): string {
  return '?ui=' + encode(checked(plan));
}

export function fieldAttributes(plan: FieldPlan): Record<string,string> {
  const attrs: Record<string,string> = {};
  const safe = checked(plan);
  const skin = uniform(safe);
  if (skin && skin !== 'base') attrs[attribute] = skin;
  for (const part of FIELD_PARTS) {
    if (safe[part] !== 'base') attrs['data-field-' + part] = safe[part];
  }
  return attrs;
}

// The old lab removed the theme key on a full restore. Only a complete
// confirmation of all 25 original parts distinguishes that from a fresh page.
function storedPlan(raw:string|null):FieldPlan|undefined {
  if(raw!==null) return decode(raw);
  try {
    const reviews=JSON.parse(storage().getItem(fieldReviewKey)??'null');
    if(FIELD_PARTS.every(p=>reviews?.[p]==='base'))return uniformFieldPlan('base');
  } catch { /* Missing or corrupt legacy reviews do not override the release. */ }
}

export function readFieldSelection() {
  try {
    const plan=storedPlan(storage().getItem(key));
    if(plan)return {plan,projectDefault:false};
  } catch { /* Storage may be disabled. */ }
  return {plan:{...DEFAULT_FIELD_PLAN},projectDefault:true};
}

export function readFieldPlan(): FieldPlan {
  return readFieldSelection().plan;
}

export function readFieldSkin(): FieldSkin {
  return uniform(readFieldPlan()) ?? 'base';
}

function display(plan: FieldPlan) {
  const root = mounted?.documentElement;
  const attrs = fieldAttributes(plan);
  for (const name of [attribute, ...FIELD_PARTS.map(part => 'data-field-' + part)]) {
    if (Object.hasOwn(attrs, name)) root?.setAttribute?.(name, attrs[name]);
    else root?.removeAttribute?.(name);
  }
  current = plan;
  active = uniform(plan) ?? 'base';
}

function save(plan: FieldPlan): boolean {
  const value = encode(plan);
  try {
    storage().setItem(key, value);
  } catch {
    return false;
  }
  // The writing page receives no storage event. Never mount the lab here.
  if (mounted && !preview) display(plan);
  return true;
}

export function applyFieldSkin(skin: FieldSkin): boolean {
  return valid(skin) && save(uniformFieldPlan(skin));
}

export function applyFieldParts(parts: readonly FieldPart[], skin: FieldSkin): boolean {
  if (!valid(skin) || !Array.isArray(parts) || !parts.length) return false;
  let plan: FieldPlan;
  try {
    // A denied read must not replace another tab's choices with defaults.
    plan = storedPlan(storage().getItem(key)) ?? {...DEFAULT_FIELD_PLAN};
  } catch { return false; }
  for (const part of parts) {
    if (!validPart(part)) return false;
    plan[part] = skin;
  }
  return save(plan);
}

function sync(event: StorageEvent) {
  if (preview || (event.key !== key && event.key !== null && event.key !== fieldReviewKey)) return;
  try {
    if (event.storageArea && event.storageArea !== storage()) return;
    if (event.key===fieldReviewKey && storage().getItem(key)!==null) return;
  } catch { return; }
  const saved=event.key===null?undefined:storedPlan(event.key===key?event.newValue:null);
  display(saved ?? {...DEFAULT_FIELD_PLAN});
}

export function mountFieldSkin(): void {
  const doc = globalThis.document;
  if (!doc?.documentElement || !doc.head?.appendChild || !doc.createElement || mounted === doc) return;
  const values = new URLSearchParams(globalThis.location?.search ?? globalThis.window?.location?.search).getAll('ui');
  preview = values.length === 1 ? decode(values[0]) : undefined;
  const style = doc.createElement('style');
  if (!style) return;
  style.id = 'field-skin-css';
  style.textContent = fieldCSS;
  doc.head.appendChild(style);
  mounted = doc;
  globalThis.window?.addEventListener?.('storage', sync);
  display(preview ?? readFieldPlan());
}
