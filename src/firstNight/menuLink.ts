import { NightJournal } from './journal';

export function hasNightSave() {
  try { return !!new NightJournal(localStorage).read(); }
  catch { return false; }
}

export function testSeed() {
  if (!(import.meta as ImportMeta & {env:{DEV:boolean}}).env.DEV) return;
  const seed = Number(new URLSearchParams(location.search).get('seed'));
  return Number.isInteger(seed) && seed > 0 && seed <= 0xffffffff ? seed : undefined;
}

export function openNight(action: 'new'|'continue') {
  const url = new URL('./first-night.html', location.href);
  const seed = testSeed();
  if (seed) url.searchParams.set('seed',String(seed));
  url.hash = action;
  location.assign(url);
}
