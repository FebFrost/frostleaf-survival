import './ui/styles.css';
import './ui/settings.css';
import { GameSettings, settings } from './engine/settings';
import { PickupPlayer, pickupAudible } from './engine/weaponPickup';
import { bindPickupPicker, pickupPicker } from './ui/weaponPickupPicker';

const root = document.querySelector<HTMLElement>('#sounds')!;
const level = document.querySelector<HTMLInputElement>('#level')!;
const output = document.querySelector('output')!;
const player = new PickupPlayer();
let ctx: AudioContext | undefined;
let effects: GainNode | undefined;

function mix() {
  if (effects) effects.gain.value = pickupAudible()
    ? level.valueAsNumber * settings.volume.effects * settings.volume.master / 1e6 : 0;
  if (!pickupAudible() || !level.valueAsNumber) player.stopPreview();
  output.textContent = level.value+'%';
}

root.innerHTML = pickupPicker;
const picker = bindPickupPicker(root, async take=>{
  if (!pickupAudible() || !level.valueAsNumber) return false;
  try {
    ctx ??= new AudioContext();
    if (!effects) {
      effects = ctx.createGain();
      effects.connect(ctx.destination);
    }
    mix();
    const ready = ctx.state === 'suspended' ? ctx.resume() : undefined;
    return player.play(ctx,effects,take,0.65,true,ready);
  } catch { return false; }
},()=>level.valueAsNumber>0);

level.oninput = () => { mix(); picker.refresh(); };
window.addEventListener('storage',()=>{
  const current = new GameSettings();
  settings.volume = current.volume;
  settings.muted = current.muted;
  mix();
  picker.refresh();
});
window.addEventListener('pagehide',()=>player.stopPreview());
