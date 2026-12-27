import { Assets } from 'pixi.js';
import { expect, it, vi } from 'vitest';
import { createSnow } from '../src/firstNight/snow';
import { forestFraming, sceneArt } from '../src/firstNight/sceneArt';
import { backgroundTravel } from '../src/firstNight/roomView';

const { zones } = createSnow(22);

it.each([1, 1.45, 1.55])('fits forest roots, winch, mill and crane at zoom %s', zoom => {
  for (const [id, width] of [['fn_woods', 1923], ['fn_timber', 1922]] as const) {
    const zone = zones[id];
    const view = 1280 / zoom;
    const { inset, scale, top } = forestFraming(zone, view, width);
    const right = (inset + view + (zone.width - view) * backgroundTravel(zone, true)) / scale;
    expect(zone.groundPlane).toContain('ground_forest');
    expect(inset / scale).toBeLessThan(45);
    expect(right).toBeGreaterThan(1630);
    expect(right).toBeLessThan(width);
    expect(top).toBeLessThan(0);
    expect((zone.zMin - 6 - top) / scale).toBeGreaterThan(570);
    expect((zone.floorY - .73 * 720 / zoom - top) / scale).toBeLessThan(290);
  }
});

it('requests each new forest only on demand and keeps the existing forest when loading fails', async () => {
  vi.stubGlobal('document', { baseURI: 'https://game.invalid/' });
  const texture = { source: {} };
  const load = vi.spyOn(Assets, 'load').mockResolvedValue(texture);
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const refresh = vi.fn();
  try {
    sceneArt(zones, zones.fn_snow_start, () => {});
    const requests = () => load.mock.calls.filter(([url]) => /\/(woods|lumberyard)\.png$/.test(String(url)));
    expect(requests()).toHaveLength(0);
    const woods = () => sceneArt(zones, zones.fn_woods, refresh);
    expect(woods().forestView).toBe(false);
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect(woods()).toMatchObject({ forestView: true, background: texture });
    expect(requests()).toHaveLength(1);
    load.mockRejectedValueOnce(new Error('missing'));
    const mill = () => sceneArt(zones, zones.fn_timber, refresh);
    expect(mill().background).toBeUndefined();
    await vi.waitFor(() => expect(warning).toHaveBeenCalledOnce());
    expect(mill().forestView).toBe(false);
    expect(requests()).toHaveLength(2);
    expect(refresh).toHaveBeenCalledOnce();
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
