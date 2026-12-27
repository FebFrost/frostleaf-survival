import { WEAPON_DEFS } from '../data/items';
import type { WeaponId } from '../core/types';

// Start all four requests on the title screen, including slots outside the carousel.
export function preloadWeaponIcons() {
  const images = new Map(Object.values(WEAPON_DEFS).map(({ id, name, icon }) => {
    const image = new Image();
    image.alt = name;
    image.src = icon;
    return [id, image] as const;
  }));

  // Retry a failed preload once when it is needed. Never retry on every HUD tick.
  const retried = new Set<WeaponId>();
  return (id: WeaponId) => {
    const image = images.get(id)!;
    if (image.complete && image.naturalWidth === 0 && !retried.has(id)) {
      retried.add(id);
      image.src = WEAPON_DEFS[id].icon;
    }
    return image;
  };
}
