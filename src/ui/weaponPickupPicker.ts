import { adoptPickup, defaultPickup, pickupAudible, pickupKey, pickupTakes, selectedPickup, type PickupTake } from '../engine/weaponPickup';

export const pickupPicker = `
  <div class="pickup-picker" role="group" aria-label="武器拾取音效">
    <strong>武器拾取音效</strong>
    ${Object.entries(pickupTakes).map(([key,name])=>`
      <div class="pickup-option">
        <span>${key} · ${name}${key===defaultPickup?'（默认）':''}</span>
        <button type="button" data-listen="${key}" aria-label="试听 ${key} ${name}">试听</button>
        <button type="button" data-adopt="${key}" aria-label="采纳 ${key} ${name}">采纳</button>
      </div>`).join('')}
    <div class="pickup-status" role="status"></div>
  </div>`;

export function bindPickupPicker(root:HTMLElement, preview:(take:PickupTake)=>Promise<boolean>,
  hasLevel=()=>true) {
  const listens = root.querySelectorAll<HTMLButtonElement>('[data-listen]');
  const choices = root.querySelectorAll<HTMLButtonElement>('[data-adopt]');
  const status = root.querySelector<HTMLElement>('.pickup-status')!;
  let request = 0;
  function refresh(message='') {
    const choice = selectedPickup();
    for (const button of listens) button.disabled = !pickupAudible() || !hasLevel();
    for (const button of choices) {
      const active = button.dataset.adopt === choice;
      button.setAttribute('aria-pressed', String(active));
      button.textContent = active ? '已选' : '采纳';
    }
    status.textContent = message || (!pickupAudible() || !hasLevel() ? '静音或音量为零，无法试听' :
      '已选 '+choice+' · 下次获得武器时生效');
  }
  for (const button of listens) button.onclick = async () => {
    if (!pickupAudible() || !hasLevel()) return refresh();
    const take = button.dataset.listen as PickupTake;
    const id = ++request;
    refresh('正在载入 '+take+'…');
    const ok = await preview(take);
    if (id === request && pickupAudible() && hasLevel()) refresh(ok ? '试听 '+take+' · '+pickupTakes[take] : '音效暂不可用，请重试');
  };
  for (const button of choices) button.onclick = () => {
    request++;
    const take = button.dataset.adopt as PickupTake;
    refresh(adoptPickup(take) ? '' : '已选 '+take+' · 无法保存，仅本次有效');
  };
  function sync(event:StorageEvent) {
    if (!event.key || event.key===pickupKey) refresh();
  }
  globalThis.window?.addEventListener?.('storage',sync);
  refresh();
  return { refresh, dispose() { request++; globalThis.window?.removeEventListener?.('storage',sync); } };
}
