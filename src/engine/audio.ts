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
] as const;

export type SfxName = (typeof SFX_NAMES)[number];

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loading = false;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  muted = false;

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.startAmbientWind();
      void this.preloadAll();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private async preloadAll(): Promise<void> {
    if (this.loading || !this.ctx) return;
    this.loading = true;
    await Promise.all(
      SFX_NAMES.map(async (name) => {
        try {
          const resp = await fetch(`./assets/audio/${name}.wav`);
          if (!resp.ok || !this.ctx) return;
          const ab = await resp.arrayBuffer();
          const buf = await this.ctx.decodeAudioData(ab);
          this.buffers.set(name, buf);
        } catch {
          // Ignore missing/unplayable audio in headless environments
        }
      }),
    );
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
      // Ignore audio synth error in restricted environments
    }
  }

  updateAmbient(isOutdoor: boolean, isBlizzard: boolean): void {
    if (!this.ctx || !this.windGain || !this.windFilter) return;
    const targetGain = this.muted ? 0 : isOutdoor ? (isBlizzard ? 0.085 : 0.045) : 0.015;
    const targetFreq = isOutdoor ? (isBlizzard ? 520 : 340) : 160;
    const now = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(targetGain, now, 0.25);
    this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.3);
  }

  play(name: string, volume = 0.65): void {
    if (this.muted || !this.ctx) return;
    const buf = this.buffers.get(name);
    if (!buf) return;
    try {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = 0.95 + Math.random() * 0.1;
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
