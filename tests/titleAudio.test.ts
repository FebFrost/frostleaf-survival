import { afterEach, describe, expect, it, vi } from 'vitest';
import { SoundEngine } from '../src/engine/audio';
import { settings } from '../src/engine/settings';

const saved = { muted: settings.muted, volume: { ...settings.volume } };
afterEach(() => {
  vi.unstubAllGlobals();
  settings.muted = saved.muted;
  Object.assign(settings.volume, saved.volume);
});

function setup(state = 'running', search = '') {
  const win = new EventTarget();
  const param = () => ({ value: 1, setTargetAtTime: vi.fn(), setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() });
  const gains: ReturnType<typeof param>[] = [];
  const start = vi.fn();
  const ctx = {
    state, currentTime: 0, destination: {}, sampleRate: 100,
    resume: vi.fn(async () => { ctx.state = 'running'; }),
    createGain() {
      const gain = param();
      gains.push(gain);
      return { gain, connect: vi.fn() };
    },
    createBiquadFilter: () => ({ frequency: param(), Q: param(), connect: vi.fn() }),
    createBuffer: () => ({ getChannelData: () => new Float32Array(300) }),
    createBufferSource: () => ({ connect: (node: unknown) => node, start }),
    createDelay: () => ({ delayTime: param(), connect: (node: unknown) => node }),
    decodeAudioData: async () => ({}),
  };
  const construct = vi.fn();
  Object.assign(win, { location: { search }, AudioContext: class {
    constructor() { construct(); return ctx; }
  } });
  vi.stubGlobal('window', win);
  const tracks: string[] = [];
  vi.stubGlobal('fetch', async (url: string) => {
    if (url.endsWith('.flac')) tracks.push(url.split('/').pop()!);
    return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) };
  });
  const sound = new SoundEngine();
  const tick = (title = true) => sound.updateSceneAudio(1 / 60, 'outdoor', 'outpost', true, false, 0, title);
  return { sound, ctx, win, tick, construct, tracks, gains, start };
}

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

describe('title audio startup without a browser', () => {
  it('starts once on the title tick and tolerates repeated startup and unlock', async () => {
    const { sound, ctx, tick, construct, tracks, start } = setup();
    sound.startTitleAudio();
    tick();
    sound.startTitleAudio();
    sound.unlock();
    tick();
    await flush();
    expect(construct).toHaveBeenCalledTimes(1);
    expect(ctx.resume).not.toHaveBeenCalled();
    expect(tracks).toEqual(['title.flac']);
    expect(start).toHaveBeenCalledTimes(2); // wind and score
  });

  it.each(['keydown', 'pointerdown'])('recovers denied autoplay on %s without stale title audio', async event => {
    const { sound, ctx, tick, win, tracks, construct } = setup('suspended');
    ctx.resume.mockRejectedValueOnce(new Error('NotAllowedError'));
    sound.startTitleAudio();
    await flush();
    for (let i = 0; i < 60; i++) tick();
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    win.dispatchEvent(new Event(event));
    sound.unlock();
    tick(false);
    await flush();
    expect(construct).toHaveBeenCalledTimes(1);
    expect(ctx.resume).toHaveBeenCalledTimes(2);
    expect(tracks).toEqual(['base.flac']);
  });

  it('retries even if the first resume never settles and stops after a denied gesture', async () => {
    const { sound, ctx, tick, win } = setup('suspended');
    ctx.resume.mockReturnValueOnce(new Promise<void>(() => {})).mockRejectedValueOnce(new Error('denied'));
    sound.startTitleAudio();
    sound.unlock();
    win.dispatchEvent(new Event('keydown'));
    await flush();
    win.dispatchEvent(new Event('pointerdown'));
    tick();
    expect(ctx.resume).toHaveBeenCalledTimes(2);
  });

  it('waits for touch release and handles a synchronous denial', async () => {
    const { sound, ctx, win, tick, tracks } = setup('suspended');
    ctx.resume.mockImplementationOnce(() => { throw new Error('blocked'); });
    sound.startTitleAudio();
    win.dispatchEvent(Object.assign(new Event('pointerdown'), { pointerType: 'touch' }));
    expect(ctx.resume).toHaveBeenCalledTimes(1);
    win.dispatchEvent(Object.assign(new Event('pointerup'), { pointerType: 'touch' }));
    tick();
    await flush();
    expect(tracks).toEqual(['title.flac']);
  });

  it('preserves saved mute and channel gains, including zero music', () => {
    settings.muted = true;
    Object.assign(settings.volume, { master: 67, music: 0, effects: 28 });
    const { sound, gains, tick } = setup();
    sound.startTitleAudio();
    tick();
    expect(gains.slice(0, 3).map(g => g.value)).toEqual([0, 0.28, 0]);
    expect(settings.volume.master).toBe(67);
    expect(sound.muted).toBe(true);
  });

  it('does not load a track with music disabled', () => {
    const { sound, tracks, tick } = setup('running', '?music=off');
    sound.startTitleAudio();
    tick();
    tick(false);
    expect(tracks).toEqual([]);
  });
});
