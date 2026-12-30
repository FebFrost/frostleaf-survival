import { settings } from './settings';
import { PickupPlayer, selectedPickup, type PickupTake } from './weaponPickup';
import { SceneScore } from './sceneScore';
import { renderWorksCue, WORKS_SAMPLE_RATE, type WorksCue } from './worksFoley';
import type { BiomeId, ZoneType } from '../core/types';

const SFX_NAMES = [
  'bullet_hit',
  'error',
  'explosion',
  'grenade_fuse',
  'grenade_throw',
  'gun_empty',
  'heal',
  'loot_open',
  'melee_hit',
  'pickup',
  'pistol',
  'player_death',
  'player_hurt',
  'reload_end',
  'reload_start',
  'smg',
  'swing',
  // New character action & scene SFX
  'step_snow',
  'step_concrete',
  'jump',
  'land_snow',
  'land_concrete',
  'flashlight_click',
  'aim_enter',
  'weapon_switch',
  'crowbar_pry',
  'door_transition',
  'stairs_step',
  'safe_unlock',
  'breach_bang',
  'breach_break',
  'grenade_bounce',
  'monster_zombie',
  'monster_hound',
  'monster_raider',
  'ui_click',
] as const;

export type SfxName = (typeof SFX_NAMES)[number] | WorksCue;
// Number of takes for each replacement. Unlisted events retain the original WAV.
const FOLEY_V1: Partial<Record<SfxName, number>> = {
  step_snow: 3, step_concrete: 3, land_snow: 1, land_concrete: 1, jump: 1,
  swing: 1, melee_hit: 1, bullet_hit: 1, pistol: 1, smg: 1, gun_empty: 1,
  reload_start: 1, reload_end: 1, weapon_switch: 1, aim_enter: 1,
  grenade_throw: 1, explosion: 1, monster_hound: 1, flashlight_click: 1,
  loot_open: 1, pickup: 1,
};

const FOLEY_V2: Partial<Record<SfxName, number>> = {
  ui_click: 1, error: 1, breach_bang: 2, breach_break: 1, grenade_bounce: 1,
  monster_zombie: 1, monster_raider: 1, player_hurt: 2, player_death: 1,
  door_transition: 1, stairs_step: 1, crowbar_pry: 1, safe_unlock: 1, heal: 1,
};

type BgmMood = 'safe' | 'explore_day' | 'explore_night' | 'tension_dark';

// Subtle post-apocalyptic winter motifs (MIDI note numbers)
const BGM_SCALES: Record<BgmMood, { tempoMs: number; notes: number[]; bass: number[]; wave: OscillatorType; vol: number }> = {
  // Warm melancholic D-minor Rhodes outpost arpeggio
  safe: {
    tempoMs: 920,
    notes: [62, 65, 69, 72, 69, 65, 64, 67, 62, 69, 74, 72, 69, 65, 64, 62],
    bass: [38, 38, 41, 41, 45, 45, 43, 43],
    wave: 'triangle',
    vol: 0.055,
  },
  // Spacious Nordic frostfield exploration
  explore_day: {
    tempoMs: 780,
    notes: [57, 60, 64, 67, 64, 0, 62, 64, 57, 60, 69, 67, 64, 62, 60, 0],
    bass: [33, 33, 36, 36, 38, 38, 40, 36],
    wave: 'sine',
    vol: 0.048,
  },
  // Tense midnight blizzard pulse
  explore_night: {
    tempoMs: 560,
    notes: [52, 0, 55, 59, 58, 0, 55, 52, 50, 0, 53, 57, 55, 52, 0, 47],
    bass: [28, 28, 31, 28, 26, 26, 29, 28],
    wave: 'sawtooth',
    vol: 0.032,
  },
  // Dark hospital & underground bunker industrial drone
  tension_dark: {
    tempoMs: 1150,
    notes: [45, 0, 46, 0, 52, 0, 45, 0, 44, 0, 48, 0, 45, 0, 0, 40],
    bass: [26, 26, 25, 25, 28, 28, 25, 24],
    wave: 'triangle',
    vol: 0.045,
  },
};

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class SoundEngine {
  private readonly pickup = new PickupPlayer();
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer[]>();
  private nextTake = new Map<string, number>();
  private lastPlayedAt = new Map<string, number>();
  private static readonly MIN_SFX_INTERVAL: Partial<Record<string, number>> = {
    monster_hound: 1.6,
    monster_zombie: 1.8,
    monster_raider: 1.8,
  };
  private loading = false;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private currentMood: BgmMood = 'safe';
  private bgmStep = 0;
  private bgmAccMs = 0;
  private readonly params = new URLSearchParams(window.location.search);
  private readonly pack = this.params.get('sfx');
  private readonly music = this.params.get('music') ?? (this.pack === 'legacy' || this.pack === 'v1' ? 'classic' : 'scenes');
  private scoreState: 'loading' | 'loop' | 'classic' | 'off' = 'loading';
  private duckUntil = 0;
  private scenes?: SceneScore;
  private scoreLevel = -1;
  private roomSend: GainNode | null = null;
  private mix?: { master: GainNode; effects: GainNode; music: GainNode };
  get muted() { return settings.muted; }

  applyMix(initial = false): void {
    if (this.muted || !settings.volume.master || !settings.volume.effects) this.stopPickupPreview();
    if (!this.ctx || !this.mix) return;
    for (const channel of ['master', 'effects', 'music'] as const) {
      const gain = this.mix[channel].gain;
      const value = channel === 'master' && this.muted ? 0 : settings.volume[channel] / 100;
      if (initial) gain.value = value;
      else gain.setTargetAtTime(value, this.ctx.currentTime, 0.008);
    }
  }

  private titleStarted = false;
  private resuming?: Promise<void>;

  // Both entry points pass the actual title state to updateSceneAudio, including
  // direct loads into a save. Never queue a separate title track here.
  startTitleAudio(): void {
    if (this.titleStarted) return;
    this.titleStarted = true;
    this.unlock();
    if (this.ctx?.state === 'running') return;
    window.addEventListener('keydown', this.onFirstInput, { capture: true });
    window.addEventListener('pointerdown', this.onFirstInput, { capture: true });
    window.addEventListener('pointerup', this.onFirstInput, { capture: true });
  }

  private clearFirstInput(): void {
    window.removeEventListener('keydown', this.onFirstInput, { capture: true });
    window.removeEventListener('pointerdown', this.onFirstInput, { capture: true });
    window.removeEventListener('pointerup', this.onFirstInput, { capture: true });
  }

  private readonly onFirstInput = (event: Event): void => {
    if ('key' in event && event.key === 'Escape') return;
    // Touch/pen activation is granted on release, mouse activation on press.
    if ('pointerType' in event && (event.pointerType === 'mouse') !== (event.type === 'pointerdown')) return;
    this.clearFirstInput();
    // Autoplay denial can leave resume() pending until an activation.
    this.resuming = undefined;
    this.unlock();
  };

  unlock(): void {
    try {
      this.ensureAudio();
    } catch {
      // Some hosts deny construction or throw synchronously on resume.
    }
  }

  private ensureAudio(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = this.ctx = new AudioCtx();
      const master = ctx.createGain();
      this.mix = { master, effects: ctx.createGain(), music: ctx.createGain() };
      this.mix.music.connect(master);
      this.mix.effects.connect(master);
      master.connect(ctx.destination);
      this.applyMix(true);
      this.startAmbientWind();
      this.initBgmBus();
      void this.preloadAll();
      void this.startScore().catch(() => { this.scoreState = 'classic'; });
    }
    if (this.ctx.state === 'suspended' && !this.resuming) {
      const attempt = this.resuming = this.ctx.resume();
      const settled = () => {
        if (this.resuming !== attempt) return;
        this.resuming = undefined;
        if (this.ctx?.state === 'running') this.clearFirstInput();
      };
      void attempt.then(settled, settled);
    }
  }

  private async preloadAll(): Promise<void> {
    if (this.loading || !this.ctx) return;
    this.loading = true;
    const useV2 = this.pack !== 'v1' && this.pack !== 'legacy';
    await Promise.all(SFX_NAMES.map(async (name) => {
      const v2 = useV2 && FOLEY_V2[name];
      const count = this.pack === 'legacy' ? 0 : v2 || FOLEY_V1[name] || 0;
      const folder = v2 ? 'foley-v2' : 'foley-v1';
      const takes = await Promise.all(Array.from({ length: count }, (_, i) =>
        this.loadSample(`${folder}/${name}${i ? '_' + (i + 1) : ''}`),
      ));
      const ready = takes.filter((buf): buf is AudioBuffer => buf !== null);
      if (!ready.length && (name === 'grenade_bounce' || name === 'breach_break')) return;
      if (!ready.length) {
        const original = await this.loadSample(name);
        if (original) ready.push(original);
      }
      if (ready.length) this.buffers.set(name, ready);
    }));
  }

  private async loadSample(path: string): Promise<AudioBuffer | null> {
    try {
      const resp = await fetch(`./assets/audio/${path}.wav`);
      if (!resp.ok || !this.ctx) return null;
      return await this.ctx.decodeAudioData(await resp.arrayBuffer());
    } catch {
      return null;
    }
  }

  private async startScore(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx || !this.bgmGain || !this.bgmFilter) return;
    if (this.music === 'off' || this.music === 'classic') {
      this.scoreState = this.music;
      return;
    }
    if (this.music === 'scenes') {
      this.bgmFilter.frequency.value = 3600;
      this.scenes = new SceneScore(ctx, this.bgmFilter, () => {
        this.scenes = undefined;
        this.bgmFilter!.frequency.value = 950;
        this.scoreState = 'classic';
      });
      return;
    }
    try {
      const resp = await fetch('./assets/audio/winter-signal.flac');
      if (!resp.ok) throw new Error('Missing score');
      const loop = ctx.createBufferSource();
      loop.buffer = await ctx.decodeAudioData(await resp.arrayBuffer());
      loop.loop = true;
      this.bgmGain.gain.value = 0;
      loop.connect(this.bgmFilter);
      loop.start();
      this.scoreState = 'loop';
    } catch {
      this.scoreState = 'classic';
    }
  }

  private updateLoop(now: number): void {
    if (!this.bgmGain || !this.bgmFilter) return;
    const [level, cutoff] = {
      safe: [0.095, 3800], explore_day: [0.078, 2700],
      explore_night: [0.061, 1450], tension_dark: [0.05, 820],
    }[this.currentMood];
    const target = this.muted ? 0 : level * (now < this.duckUntil ? 0.36 : 1);
    if (target === this.scoreLevel) return;
    this.bgmFilter.frequency.setTargetAtTime(cutoff, now, 0.7);
    this.bgmGain.gain.setTargetAtTime(target, now, target < this.scoreLevel ? 0.045 : 0.85);
    this.scoreLevel = target;
  }

  private initBgmBus(): void {
    if (!this.ctx) return;
    try {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 950;
      filter.Q.value = 0.8;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.85;

      filter.connect(gain);
      gain.connect(this.mix!.music);
      this.bgmFilter = filter;
      this.bgmGain = gain;
    } catch {
      // ignore
    }
  }

  private startAmbientWind(): void {
    if (!this.ctx) return;
    try {
      const sampleRate = this.ctx.sampleRate;
      const length = sampleRate * 3;
      const noiseBuf = this.ctx.createBuffer(1, length, sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2) * 0.5;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 340;
      filter.Q.value = 1.4;

      const gain = this.ctx.createGain();
      gain.gain.value = 0.04;

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.mix!.effects);
      src.start();
      this.windFilter = filter;
      this.windGain = gain;
      // One quiet, filtered early reflection for room acoustics.
      if (this.pack !== 'legacy' && this.pack !== 'v1') {
        const delay = this.ctx.createDelay(0.1);
        delay.delayTime.value = 0.037;
        const wall = this.ctx.createBiquadFilter();
        wall.frequency.value = 2100;
        this.roomSend = this.ctx.createGain();
        this.roomSend.gain.value = 0;
        this.roomSend.connect(delay).connect(wall).connect(this.mix!.effects);
      }
    } catch {
      // ignore
    }
  }

  updateSceneAudio(dt: number, zoneType: ZoneType, biome: BiomeId, isSafe: boolean, isBlizzard: boolean, nightFactor: number, title = false): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // 1. Adaptive wind / room hum
    if (this.windGain && this.windFilter) {
      let targetGain = 0;
      let targetFreq = 260;
      if (!this.muted) {
        if (zoneType === 'outdoor') {
          targetGain = isBlizzard ? 0.075 : 0.038;
          targetFreq = isBlizzard ? 510 : 320;
        } else if (biome === 'bunker' || biome === 'hospital') {
          // Low industrial ventilation / fluorescent hum
          targetGain = 0.022;
          targetFreq = 125;
        } else {
          targetGain = 0.012;
          targetFreq = 180;
        }
      }
      this.windGain.gain.setTargetAtTime(targetGain, now, 0.25);
      this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.3);
    }

    this.roomSend?.gain.setTargetAtTime(zoneType === 'indoor' && !this.muted ? 0.14 : 0, now, 0.08);

    if (this.scenes) {
      if (this.ctx.state !== 'running') return;
      this.scenes.update(title, isSafe, biome, nightFactor, this.muted, now < this.duckUntil);
      return;
    }

    // 2. Adaptive BGM mood & gentle sequencer step
    let mood: BgmMood = 'explore_day';
    if (isSafe) mood = 'safe';
    else if (zoneType === 'indoor') mood = 'tension_dark';
    else if (nightFactor >= 0.45) mood = 'explore_night';

    if (mood !== this.currentMood) {
      this.currentMood = mood;
      this.bgmStep = 0;
      this.bgmAccMs = 0;
      if (this.bgmFilter && this.scoreState === 'classic') {
        const cutoff = mood === 'tension_dark' ? 420 : mood === 'explore_night' ? 680 : 1050;
        this.bgmFilter.frequency.setTargetAtTime(cutoff, now, 0.4);
      }
    }

    if (this.scoreState === 'loop') return this.updateLoop(now);
    if (this.scoreState !== 'classic') return;
    if (this.muted || !this.bgmFilter || !this.bgmGain || this.ctx.state !== 'running') return;

    const cfg = BGM_SCALES[this.currentMood];
    this.bgmAccMs += dt * 1000;
    if (this.bgmAccMs >= cfg.tempoMs) {
      this.bgmAccMs -= cfg.tempoMs;
      const note = cfg.notes[this.bgmStep % cfg.notes.length];
      if (note > 0) {
        this.triggerNote(midiToHz(note), cfg.wave, cfg.vol, (cfg.tempoMs / 1000) * 1.65);
      }
      if (this.bgmStep % 2 === 0) {
        const bassNote = cfg.bass[Math.floor(this.bgmStep / 2) % cfg.bass.length];
        if (bassNote > 0) {
          this.triggerNote(midiToHz(bassNote), 'sine', cfg.vol * 0.9, (cfg.tempoMs / 1000) * 2.4);
        }
      }
      this.bgmStep += 1;
    }
  }

  private triggerNote(freq: number, wave: OscillatorType, peakGain: number, durationSec: number): void {
    if (!this.ctx || !this.bgmFilter) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peakGain, now + 0.06);
      env.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      osc.connect(env);
      env.connect(this.bgmFilter);
      osc.start(now);
      osc.stop(now + durationSec + 0.04);
    } catch {
      // ignore
    }
  }

  async previewPickup(take:PickupTake):Promise<boolean> {
    this.unlock();
    if (!this.ctx || !this.mix) return false;
    return this.pickup.play(this.ctx,this.mix.effects,take,0.65,true,this.resuming);
  }

  stopPickupPreview() { this.pickup.stopPreview(); }

  play(name: string, volume = 0.65): void {
    if (this.muted || !settings.volume.effects || !settings.volume.master || !this.ctx) return;
    if (name === 'weapon_pickup') {
      if (this.mix) void this.pickup.play(this.ctx,this.mix.effects,selectedPickup() ?? 'A',volume);
      return;
    }
    if (name === 'breach_break' && !this.buffers.has(name)) name = 'explosion';
    const minInterval = SoundEngine.MIN_SFX_INTERVAL[name];
    if (minInterval !== undefined) {
      const now = this.ctx.currentTime;
      const last = this.lastPlayedAt.get(name) ?? -Infinity;
      if (now - last < minInterval) return;
      this.lastPlayedAt.set(name, now);
    }
    if ((name === 'works_start' || name === 'works_open') && !this.buffers.has(name)) {
      try {
        const pcm = renderWorksCue(name);
        const buffer = this.ctx.createBuffer(1, pcm.length, WORKS_SAMPLE_RATE);
        buffer.getChannelData(0).set(pcm);
        this.buffers.set(name, [buffer]);
      } catch {
        // Audio may be unavailable. Do not interrupt the world event loop.
        return;
      }
    }
    const takes = this.buffers.get(name);
    if (!takes) return;
    if (/^(monster_|breach_|pistol$|smg$|explosion$|player_)/.test(name)) {
      this.duckUntil = this.ctx.currentTime + 1.1;
    }
    const index = this.nextTake.get(name) ?? 0;
    const buf = takes[index];
    if (takes.length > 1) this.nextTake.set(name, (index + 1) % takes.length);
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = 0.94 + Math.random() * 0.12;
      const gain = this.ctx.createGain();
      gain.gain.value = Math.max(0, Math.min(1, volume));
      src.connect(gain);
      gain.connect(this.mix!.effects);
      if (this.roomSend && name !== 'ui_click' && name !== 'error') gain.connect(this.roomSend);
      src.start();
    } catch {
      // ignore
    }
  }

  toggleMute(): boolean {
    settings.muted = !settings.muted;
    settings.save();
    this.applyMix();
    return this.muted;
  }
}
