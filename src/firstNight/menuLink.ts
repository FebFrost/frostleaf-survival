import { NightJournal } from './journal';
import { NIGHT_SLOTS, type NightSlot } from './contracts';

export function nightSaveInfo(slot:NightSlot) {
  try {
    const data = new NightJournal(localStorage).read(slot);
    return data ? {zoneName:data.zoneName, savedAt:new Date(data.ms).toLocaleString('zh-CN',{hour12:false}), seed:data.night.seed} : null;
  } catch { return null; }
}

export function consumeNightAction() {
  const hash = location.hash;
  const action = hash === '#new' ? 'new' : hash === '#continue' ? 'continue'
    : NIGHT_SLOTS.find(slot=>hash === '#load-'+slot);
  if (action) history.replaceState(history.state, '', location.pathname + location.search);
  return action;
}

export function hasNightSave() {
  try { return !!new NightJournal(localStorage).read(); }
  catch { return false; }
}

export function testSeed() {
  if (!(import.meta as ImportMeta & {env:{DEV:boolean}}).env.DEV) return;
  const seed = Number(new URLSearchParams(location.search).get('seed'));
  return Number.isInteger(seed) && seed > 0 && seed <= 0xffffffff ? seed : undefined;
}

export function openNight(action: 'new'|'continue'|NightSlot) {
  const url = new URL('./first-night.html', location.href);
  const seed = testSeed();
  if (seed) url.searchParams.set('seed',String(seed));
  url.hash = action === 'new' || action === 'continue' ? action : 'load-'+action;
  location.assign(url);
}
