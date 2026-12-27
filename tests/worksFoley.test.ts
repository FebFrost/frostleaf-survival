import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWorksCue, WORKS_SAMPLE_RATE } from '../src/engine/worksFoley';
import { SoundEngine } from '../src/engine/audio';
import { settings } from '../src/engine/settings';

function rms(pcm:Float32Array, from=0, until=1) {
  const part = pcm.subarray(from*WORKS_SAMPLE_RATE,until*WORKS_SAMPLE_RATE);
  return Math.sqrt(part.reduce((sum,x)=>sum+x*x,0)/part.length);
}

describe('industrial shutter foley', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(['works_start', 'works_open'] as const)('%s is finite, short and leaves headroom', cue => {
    const pcm = renderWorksCue(cue);
    expect(pcm.length).toBeLessThan(WORKS_SAMPLE_RATE);
    expect(pcm.every(x => Number.isFinite(x) && Math.abs(x)<0.55)).toBe(true);
    expect(pcm[0]).toBe(0);
    expect(Math.abs(pcm[pcm.length-1])).toBe(0);
    expect(rms(pcm)).toBeGreaterThan(.02);
    expect(rms(pcm)).toBeLessThan(.05);
  });

  it('distinguishes the rolling drive from the heavier, fast-decaying stop', () => {
    const start = renderWorksCue('works_start'), open = renderWorksCue('works_open');
    expect(rms(open,0,.1)).toBeGreaterThan(rms(start,0,.1)*1.5);
    expect(rms(start,.35,.55)).toBeGreaterThan(.012);
    expect(rms(open,.35,.55)).toBeLessThan(.004);
  });

  it('skips before unlock, retries after allocation failure and obeys all mix gates', () => {
    vi.stubGlobal('window',{location:{search:''}});
    const engine = new SoundEngine();
    engine.play('works_start');
    const start = vi.fn(), connect = vi.fn();
    const createBuffer = vi.fn().mockImplementationOnce(()=>{ throw new Error('allocation failed'); })
      .mockImplementation((_:number,n:number)=>({getChannelData:()=>new Float32Array(n)}));
    const effects = {}, gain = {gain:{value:0},connect};
    Object.assign(engine,{ctx:{createBuffer,createGain:()=>gain,
      createBufferSource:()=>({playbackRate:{},connect:vi.fn(),start})},mix:{effects}});
    const original = {...settings.volume}, muted = settings.muted;
    try {
      settings.muted = false;
      settings.volume = {master:100,effects:100,music:0};
      engine.play('works_open');
      expect(start).not.toHaveBeenCalled();
      engine.play('works_open',.4);
      engine.play('works_open',.4);
      expect(createBuffer).toHaveBeenCalledTimes(2);
      expect(gain.gain.value).toBe(.4);
      expect(connect).toHaveBeenCalledWith(effects);
      settings.muted = true;
      engine.play('works_start');
      settings.muted = false;
      settings.volume.master = 0;
      engine.play('works_start');
      settings.volume.master = 100;
      settings.volume.effects = 0;
      engine.play('works_start');
      expect(createBuffer).toHaveBeenCalledTimes(2);
      expect(start).toHaveBeenCalledTimes(2);
    } finally {
      settings.volume = original;
      settings.muted = muted;
    }
  });
});
