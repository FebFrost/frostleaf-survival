import './settings.css';
import { bindPickupPicker, pickupPicker } from './weaponPickupPicker';
import type { SoundEngine } from '../engine/audio';
import { actions, channels, keyLabel, settings, type Action, type Channel } from '../engine/settings';

export function openSettings(sound: SoundEngine, onReturn: () => void) {
  sound.unlock();
  sound.play('ui_click', 0.45);
  const dialog = document.createElement('dialog');
  dialog.className = 'settings';
  dialog.setAttribute('aria-labelledby', 'settings-title');
  dialog.innerHTML = `
    <header class="modal-header">
      <div class="modal-title" id="settings-title">游戏设置</div>
      <button class="modal-close" autofocus>返回 [Esc]</button>
    </header>
    <div class="settings-scroll">
      <section>
        <h3>声音 <small>// AUDIO</small></h3>
        ${(Object.keys(channels) as Channel[]).map(id => `
          <label>${channels[id]} <output for="volume-${id}">${settings.volume[id]}%</output>
            <input id="volume-${id}" type="range" min="0" max="100" value="${settings.volume[id]}" data-channel="${id}" />
          </label>`).join('')}
        <div class="mix-buttons">
          <button id="settings-mute"></button>
          <button id="settings-preview">试听音效</button>
        </div>
        ${pickupPicker}
        <p>鼠标左键攻击，右键瞄准，滚轮切换武器。方向键也可移动，Tab 打开背包，F1 调试，Esc 暂停。</p>
        <p id="drop-hint"></p>
      </section>
      <section>
        <h3>键位 <small>// CONTROLS</small><button id="reset-keys">恢复默认键位</button></h3>
        <div class="binding-list">
          ${settings.bindableActions.map(id => `<button data-action="${id}">${actions[id]}<kbd></kbd></button>`).join('')}
        </div>
      </section>
    </div>
    <footer role="status"></footer>`;
  document.body.append(dialog);
  let pending: Action | undefined;
  const mute = dialog.querySelector<HTMLButtonElement>('#settings-mute')!;
  const preview = dialog.querySelector<HTMLButtonElement>('#settings-preview')!;
  const buttons = dialog.querySelectorAll<HTMLButtonElement>('[data-action]');
  const pickup = bindPickupPicker(dialog,take=>sound.previewPickup(take));
  function update(message = '') {
    for (const button of buttons) {
      const id = button.dataset.action as Action;
      button.setAttribute('aria-pressed', String(id === pending));
      button.querySelector('kbd')!.textContent = id === pending ? '…' : keyLabel(id);
    }
    mute.textContent = sound.muted ? '取消静音' : '静音';
    mute.setAttribute('aria-pressed', String(sound.muted));
    preview.disabled = sound.muted || !settings.volume.master || !settings.volume.effects;
    pickup.refresh();
    dialog.querySelector('#drop-hint')!.textContent =
      '下落时按住 ' + keyLabel('KeyC') + ' 或左 Ctrl，再按 ' + keyLabel('Space') + '。';
    dialog.querySelector('footer')!.textContent = message || (pending
      ? '为「' + actions[pending] + '」按下新键，Esc 取消'
      : '点击操作更换按键 · ' + (settings.saved ? '更改自动保存在本机' : '无法保存，仅本次有效'));
  }
  for (const button of buttons) {
    button.onclick = () => {
      const id = button.dataset.action as Action;
      pending = pending === id ? undefined : id;
      update();
    };
  }
  dialog.onpointerdown = event => {
    if (!(event.target as Element).closest('[data-action]')) {
      pending = undefined;
      update();
    }
  };
  dialog.onkeydown = event => {
    event.stopPropagation();
    if (!pending && event.code !== 'Escape') return;
    event.preventDefault();
    if (event.repeat) return;
    if (event.code === 'Escape') {
      if (!pending) return dialog.close();
      pending = undefined;
      update();
    } else if (pending) {
      const error = settings.bind(pending, event.code);
      if (!error) pending = undefined;
      update(error && error + ' · Esc 取消');
    }
  };
  dialog.querySelector<HTMLButtonElement>('.modal-close')!.onclick = () => dialog.close();
  dialog.querySelector<HTMLButtonElement>('#reset-keys')!.onclick = () => {
    pending = undefined;
    settings.resetKeys();
    update();
  };
  for (const slider of dialog.querySelectorAll('input')) {
    slider.oninput = () => {
      settings.volume[slider.dataset.channel as Channel] = slider.valueAsNumber;
      slider.previousElementSibling!.textContent = slider.value + '%';
      settings.save();
      sound.applyMix();
      update();
    };
  }
  mute.onclick = () => { sound.toggleMute(); update(); };
  preview.onclick = () => { sound.unlock(); sound.play('ui_click', 0.8); };
  dialog.onclose = () => {
    pickup.dispose();
    sound.stopPickupPreview();
    dialog.remove();
    onReturn();
  };
  update();
  dialog.showModal();
}
