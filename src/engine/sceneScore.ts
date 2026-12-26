import type { BiomeId } from '../core/types';

const levels = {
  title: 0.102, base: 0.09, day: 0.057, night: 0.064, hospital: 0.056, bunker: 0.038,
};
export type Scene = keyof typeof levels;

export function selectScene(title: boolean, safe: boolean, biome: BiomeId, night: number, previous?: Scene): Scene {
  if (title) return 'title';
  if (safe) return 'base';
  if (biome === 'hospital' || biome === 'bunker') return biome;
  // Keep twilight stable when the clock hovers around the threshold.
  return night >= (previous === 'night' ? 0.42 : previous === 'day' ? 0.52 : 0.47) ? 'night' : 'day';
}

type Voice = { source: AudioBufferSourceNode; gain: GainNode };

export class SceneScore {
  private target?: Scene;
  private current?: Scene;
  private voices = new Set<Voice>();
  private cache = new Map<Scene, Promise<AudioBuffer>>();
  private duckLevel = -1;
  private bus: GainNode;

  constructor(private ctx: AudioContext, output: AudioNode, private fallback: () => void) {
    this.bus = ctx.createGain();
    this.bus.connect(output);
  }

  update(title: boolean, safe: boolean, biome: BiomeId, night: number, muted: boolean, duck: boolean): void {
    const level = muted ? 0 : duck ? 0.36 : 1;
    if (level !== this.duckLevel) {
      this.bus.gain.setTargetAtTime(level, this.ctx.currentTime, level < this.duckLevel ? 0.04 : 0.8);
      this.duckLevel = level;
    }
    const next = selectScene(title, safe, biome, night, this.target);
    if (next === this.target) return;
    this.target = next;
    if (next !== this.current) void this.transition(next);
  }

  private async load(key: Scene): Promise<AudioBuffer> {
    const url = './assets/audio/';
    const decode = async (path: string) => {
      const res = await fetch(url + path);
      if (!res.ok) throw new Error('Score unavailable');
      return this.ctx.decodeAudioData(await res.arrayBuffer());
    };
    try {
      return await decode('score/' + key + '.flac');
    } catch {
      return decode('winter-signal.flac');
    }
  }

  private async transition(next: Scene): Promise<void> {
    let pending = this.cache.get(next);
    if (!pending) pending = this.load(next);
    this.cache.delete(next);
    this.cache.set(next, pending);
    if (this.cache.size > 3) this.cache.delete(this.cache.keys().next().value!);

    let buffer: AudioBuffer;
    try {
      buffer = await pending;
    } catch {
      this.cache.delete(next);
      if (next === this.target && !this.current) this.fallback();
      return;
    }
    // Leave the previous scene audible during I/O. Ignore obsolete loads after rapid travel.
    if (next !== this.target || next === this.current) return;
    const daylight = (this.current === 'day' && next === 'night') || (this.current === 'night' && next === 'day');
    const seconds = !this.current ? 2 : daylight ? 9 : 4;
    const now = this.ctx.currentTime;
    for (const voice of this.voices) {
      const param = voice.gain.gain;
      const held = param.value;
      param.cancelScheduledValues(now);
      param.setValueAtTime(held, now);
      this.fade(param, held, now, seconds, false);
      voice.source.stop(now + seconds + 0.05);
    }
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain).connect(this.bus);
    const voice = { source, gain };
    this.voices.add(voice);
    source.onended = () => {
      this.voices.delete(voice);
      source.disconnect();
      gain.disconnect();
    };
    gain.gain.setValueAtTime(0, now);
    this.fade(gain.gain, levels[next], now, seconds, true);
    source.start(now);
    this.current = next;
  }

  private fade(param: AudioParam, amplitude: number, start: number, duration: number, rising: boolean): void {
    for (let i = 1; i <= 32; i++) {
      const t = i / 32;
      const factor = Math.sin((rising ? t : 1 - t) * Math.PI / 2);
      param.linearRampToValueAtTime(amplitude * factor, start + t * duration);
    }
  }
}
