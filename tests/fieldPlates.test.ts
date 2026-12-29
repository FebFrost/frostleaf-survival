import { Assets, Graphics, Texture, type Text } from 'pixi.js';
import { afterEach, expect, it, vi } from 'vitest';
import { FieldPlate } from '../src/engine/fieldPlates';
import { HD2DRenderer } from '../src/engine/renderer';
import { MemoryStorage } from '../src/core/save';
import { FirstNightWorld } from '../src/firstNight/world';
import type { FieldSkin } from '../src/ui/field/theme';

let skin: FieldSkin = 'base';
vi.mock('../src/ui/field/theme', () => ({ getActiveFieldSkin: () => skin }));

afterEach(() => {
  skin = 'base';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const label = (fill: number) => ({
  text: '', width: 86, position: { set() {} },
  style: { fontFamily: 'original', fontSize: 13, fill },
}) as unknown as Text;

it('keeps prompt, elevated stair and pit anchors fixed across live switches and restores original inks', () => {
  const w = new FirstNightWorld(new MemoryStorage());
  const r = new HD2DRenderer();
  const title = label(0xf8fbff), sub = label(0xff5a66), cause = label(0xfff3f1);
  Object.assign(r, { promptTitle: title, promptSub: sub, causeText: cause });
  const draw = () => r['renderScreenOverlay'](w, w.cameraX, w.cameraY);
  const prompt = r['promptContainer'], death = r['causePlate'];
  w.enterZoneImmediate('fn_village_house', 780, 522, 148);
  draw();
  const stairs = [prompt.x, prompt.y, title.text, sub.text];
  expect(prompt.visible).toBe(true);
  const colors = new Set();
  for (skin of ['A','C','E','base'] as const) {
    draw();
    expect([prompt.x, prompt.y, title.text, sub.text]).toEqual(stairs);
    expect(title.style.fontFamily).toBe('original');
    colors.add(title.style.fill);
  }
  expect(colors.size).toBe(4);
  expect([title.style.fill, sub.style.fill]).toEqual([0xf8fbff, 0xff5a66]);
  Object.assign(w, { fallPit: { x: 720, width: 100, zMin: 500 }, deathReason: '坠入断桥' });
  w.player.dead = true;
  draw();
  const pit = [death.x, death.y];
  for (skin of ['C','E','A','base'] as const) {
    draw();
    expect(prompt.visible).toBe(false);
    expect(death.visible).toBe(true);
    expect([death.x, death.y]).toEqual(pit);
    expect(cause.text).toBe('坠入断桥');
    expect(cause.style.fontSize).toBe(13);
  }
  expect(cause.style.fill).toBe(0xfff3f1);
  w.player.dead = false;
  draw();
  expect(death.visible).toBe(false);
  expect(prompt.visible).toBe(false);
});

it('shares material requests, ignores late completions and caches the painted fallback after failure', async () => {
  vi.stubGlobal('document', { baseURI: 'https://game.invalid/' });
  let finish!: (texture: Texture) => void;
  const loading = new Promise<Texture>(resolve => { finish = resolve; });
  const load = vi.spyOn(Assets as { load(url: string): Promise<Texture> }, 'load')
    .mockReturnValueOnce(loading).mockRejectedValueOnce(Error('missing'));
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const g = new Graphics(), frame = new FieldPlate(g), other = new FieldPlate(new Graphics());
  const a = label(0), b = label(0), cause = label(0);
  const paint = vi.spyOn(g, 'clear');
  skin = 'A';
  for (let i = 0; i < 120; i++) {
    frame.draw(100, a, b);
    other.draw(130, cause);
  }
  expect(paint).toHaveBeenCalledTimes(1);
  expect(load).toHaveBeenCalledTimes(1);
  skin = 'E';
  frame.draw(100, a, b);
  finish(Texture.WHITE);
  await loading;
  frame.draw(100, a, b);
  expect(paint).toHaveBeenCalledTimes(2);
  expect(a.style.fill).toBe(0x102c36);
  skin = 'A';
  const fill = vi.spyOn(g, 'fill');
  frame.draw(100, a, b);
  expect(fill).toHaveBeenCalledWith({ texture: Texture.WHITE, textureSpace: 'local' });
  skin = 'C';
  frame.draw(100, a, b);
  await vi.waitFor(() => expect(warn).toHaveBeenCalledOnce());
  frame.draw(100, a, b);
  expect(paint).toHaveBeenCalledTimes(4);
  expect(fill).toHaveBeenCalledWith(0x393f2c);
  expect(load).toHaveBeenCalledTimes(2);
  frame.draw(110, a, b);
  expect(paint).toHaveBeenCalledTimes(5);
});
