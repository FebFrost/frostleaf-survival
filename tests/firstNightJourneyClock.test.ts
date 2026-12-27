import { describe, expect, it } from 'vitest';
import {
  advanceMinutes, clockView, FIRST_DAWN, nextDawn, restoreMinutes, shouldComplete, START_MINUTES,
} from '../src/firstNight/journeyClock';

const homeless = { home:null, completed:false };
const settled = { home:{ zoneId:'house', x:0, z:0 }, completed:false };

describe('first night continuous time', () => {
  it('carries the partial minute between indoor and outdoor scenes', () => {
    expect(clockView(START_MINUTES)).toEqual({dayCount:1, dayNightCycle:.375, time:'15:00', untilDawn:900});
    const partial = advanceMinutes(START_MINUTES, 6, true);
    expect(clockView(partial).time).toBe('15:00');
    expect(clockView(advanceMinutes(partial, 8, false)).time).toBe('15:01');
    expect(advanceMinutes(START_MINUTES, 180, false)).toBe(549);
    expect(advanceMinutes(START_MINUTES, 180, true)).toBe(558);
  });

  it('does not count blocked time or invalid deltas', () => {
    expect(advanceMinutes(700.5, 86400, true, true)).toBe(700.5);
    for (const dt of [0,-1,NaN,Infinity]) expect(advanceMinutes(700.5, dt, false)).toBe(700.5);
  });

  it.each([20, 60, 144])('reaches dawn exactly once during continuous play at %i fps', fps => {
    let minutes = START_MINUTES;
    const night = { ...settled };
    let wins = 0;
    for (let i = 1; i <= 9000 * fps; i++) {
      minutes = advanceMinutes(minutes, 1 / fps, true);
      if (shouldComplete(night, minutes)) {
        expect(i).toBe(9000 * fps);
        night.completed = true;
        wins++;
      }
    }
    expect(wins).toBe(1);
    expect(minutes).toBe(FIRST_DAWN);
    expect(clockView(minutes)).toEqual({dayCount:2,dayNightCycle:0,time:'06:00',untilDawn:1440});
    const later = advanceMinutes(minutes, 20, false);
    expect(clockView(later).time).toBe('06:01');
    expect(shouldComplete(night, nextDawn(later))).toBe(false);
  });

  it('rolls days at 06:00, not midnight, and preserves excess time', () => {
    expect(clockView(1079.999).time).toBe('23:59');
    expect(clockView(1080)).toMatchObject({time:'00:00',dayCount:1,untilDawn:360});
    expect(clockView(1439.999).time).toBe('05:59');
    expect(advanceMinutes(1439.999, .02, true)).toBeCloseTo(1440.001, 8);
    expect(shouldComplete(homeless, 1450)).toBe(false);
    expect(shouldComplete(settled, 1450)).toBe(true);
  });

  it('sleeps to the next dawn from either side of midnight, including later days', () => {
    for (const minutes of [540,1079.9,1080,1439.999]) expect(nextDawn(minutes)).toBe(1440);
    expect(nextDawn(1440)).toBe(2880);
    expect(clockView(nextDawn(2880.5))).toMatchObject({dayCount:4,time:'06:00'});
    expect(shouldComplete(settled, nextDawn(540))).toBe(true);
  });

  it('preserves the prior tutorial, snowfield, survival and victory clocks', () => {
    expect(clockView(restoreMinutes(homeless,true)).time).toBe('15:00');
    expect(clockView(restoreMinutes(homeless,false)).time).toBe('16:33');
    for (const [elapsed,time] of [[0,'18:00'],[45,'21:00'],[90,'00:00'],[179.9,'05:59']] as const) {
      expect(clockView(restoreMinutes({...settled,elapsed}, false)).time).toBe(time);
    }
    expect(restoreMinutes({...settled,completed:true},true)).toBe(1440);
    expect(restoreMinutes({...settled,clockMinutes:NaN,elapsed:90},false)).toBe(1080);
  });

  it('retains the v1 displayed minute and sub-minute progress across a second save', () => {
    for (const [elapsed,time] of [
      [2.499999999999996,'18:09'], [4.249999999999996,'18:17'],
      [90.125,'00:00'], [90.24999999999999,'00:00'],
    ] as const) {
      const minutes = restoreMinutes({...settled,elapsed}, false);
      expect(clockView(minutes).time).toBe(time);
      expect(minutes).toBeCloseTo(720 + 4 * elapsed, 10);
      expect(restoreMinutes({...settled,clockMinutes:minutes}, false)).toBe(minutes);
    }
  });

  it('prefers the persisted fractional minute in every stage', () => {
    for (const state of [homeless,settled,{...settled,completed:true}]) {
      for (const clockMinutes of [0,541.2345,4500.75]) {
        expect(restoreMinutes({...state,elapsed:42,clockMinutes},true)).toBe(clockMinutes);
      }
    }
  });
});
