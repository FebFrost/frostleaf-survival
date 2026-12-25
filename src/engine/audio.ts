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
  'monster_zombie',
  'monster_hound',
  'monster_raider',
  'ui_click',
] as const;

export type SfxName = (typeof SFX_NAMES)[number];
// Number of takes for each replacement. Unlisted events retain the original WAV.
const FOLEY_V1: Partial<Record<SfxName, number>> = {
  step_snow: 3, step_concrete: 3, land_snow: 1, land_concrete: 1, jump: 1,
  swing: 1, melee_hit: 1, bullet_hit: 1, pistol: 1, smg: 1, gun_empty: 1,
  reload_start: 1, reload_end: 1, weapon_switch: 1, aim_enter: 1,
  grenade_throw: 1, explosion: 1, monster_hound: 1, flashlight_click: 1,
  loot_open: 1, pickup: 1,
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
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer[]>();
  private nextTake = new Map<string, number>();
  private loading = false;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private currentMood: BgmMood = 'safe';
  private bgmStep = 0;
  private bgmAccMs = 0;
  muted = false;

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.startAmbientWind();
      this.initBgmBus();
      void this.preloadAll();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private async preloadAll(): Promise<void> {
    if (this.loading || !this.ctx) return;
    this.loading = true;
    const legacy = new URLSearchParams(window.location.search).get('sfx') === 'legacy';
    await Promise.all(SFX_NAMES.map(async (name) => {
      const count = legacy ? 0 : FOLEY_V1[name] ?? 0;
      const takes = await Promise.all(Array.from({ length: count }, (_, i) =>
        this.loadSample(`foley-v1/${name}${i ? '_' + (i + 1) : ''}`),
      ));
      const ready = takes.filter((buf): buf is AudioBuffer => buf !== null);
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
      gain.connect(this.ctx.destination);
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
      gain.connect(this.ctx.destination);
      src.start();
      this.windFilter = filter;
      this.windGain = gain;
    } catch {
      // ignore
    }
  }

  updateSceneAudio(dt: number, zoneType: ZoneType, biome: BiomeId, isSafe: boolean, isBlizzard: boolean, nightFactor: number): void {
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

    // 2. Adaptive BGM mood & gentle sequencer step
    let mood: BgmMood = 'explore_day';
    if (isSafe) mood = 'safe';
    else if (zoneType === 'indoor') mood = 'tension_dark';
    else if (nightFactor >= 0.45) mood = 'explore_night';

    if (mood !== this.currentMood) {
      this.currentMood = mood;
      this.bgmStep = 0;
      this.bgmAccMs = 0;
      if (this.bgmFilter) {
        const cutoff = mood === 'tension_dark' ? 420 : mood === 'explore_night' ? 680 : 1050;
        this.bgmFilter.frequency.setTargetAtTime(cutoff, now, 0.4);
      }
    }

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

  play(name: string, volume = 0.65): void {
    if (this.muted || !this.ctx) return;
    const takes = this.buffers.get(name);
    if (!takes) return;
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
      gain.connect(this.ctx.destination);
      src.start();
    } catch {
      // ignore
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }
}
