/** Frozen world layers for the sample viewer. No game state, clock or RNG. */
function art(asset: string, x: number, y: number, w: number, h: number) {
  const url = './assets/' + asset + '.png';
  return `<image href="${url}" xlink:href="${url}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none"/>`;
}

function wash(id: string) {
  return `<rect width="1280" height="720" fill="url(#${id})"/>`;
}

function falloff(id: string, color: string, opacity: number) {
  return `<radialGradient id="${id}"><stop stop-color="${color}" stop-opacity="${opacity}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
}

function pool(id: string, x: number, y: number, rx: number, ry: number) {
  return `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#${id})"/>`;
}

// Keep the event band (x=380..900) clear, including the cast shadow.
function player(p: string, coat: boolean, id: number) {
  const x = id === 10 ? 320 : 640;
  // Match the 256px player frames in HD2DRenderer. Both boots stay on the same mark.
  const skin = coat ? 'coat' : 'base';
  return pool(p + 'shade', x - 5, 516, 55, 10) + pool(p + 'shade', x + 4, 515, 20, 4) +
    `<g transform="translate(${x} 515) scale(${coat ? .8 : .84})">${art('characters/frostleaf_v2/' + skin + '/idle/idle_0', -124, -242, 256, 256)}</g>`;
}

// The event bubble sits above the object. Project the original feet onto
// y=515 rather than fitting every silhouette into an identical rectangle.
function interaction(p: string, state: number, indoors = false) {
  if (indoors && state === 1) return ''; // The door is painted into the wall.
  const targets = [
    ['firstNight/firewood', 96, 72, 139 / 144],
    ['firstNight/shelter_woods', 324, 216, 996 / 1024],
    ['props/scavenge_crate', 153, 85.5, 74 / 76],
    ['props/workbench', 167, 117.35, .987],
  ] as const;
  const [asset, w, h, base] = targets[state] ?? targets[0];
  // Match fn_woods_room's painted threshold, with room for the player's ears.
  const x = state === 1 ? 852 : 805;
  const anchorX = state === 1 ? 765 / 1536 : .5;
  return pool(p+'shade', x, 515, w * .55, 11) +
    art(asset, x - w * anchorX, 515 - h * base, w, h);
}

function snow() {
  // Two fixed depth bands, with irregular spacing even in small HUD crops.
  let flakes = '';
  for (let i = 1; i <= 102; i++) {
    const x = (i * 277 + i * i * 13) % 1283;
    const y = (i * 131 + i * i * 37) % 719;
    const r = i % 7 ? 1 : 2.2;
    flakes += `<circle cx="${x}" cy="${y}" r="${r}" opacity="${i % 3 ? .52 : .85}"/>`;
  }
  return `<g fill="#f4fcff">${flakes}</g>`;
}

function clearing(p: string, id: number, state: number) {
  const woodX = id === 10 ? 1004 : 829;
  const bushX = id === 10 ? 127 : 323;
  // The lower snowfield is already painted into the woods panorama.
  return `<defs>
    <linearGradient id="${p}mist" x2="0" y2="1">
      <stop stop-color="#daedff" stop-opacity=".17"/><stop offset=".57" stop-color="#f5fbff" stop-opacity=".32"/>
      <stop offset=".74" stop-color="#eefaff" stop-opacity=".07"/><stop offset="1" stop-color="#95b3d1" stop-opacity=".19"/>
    </linearGradient>
    ${falloff(p+'sun', '#fffde8', .39)}
  </defs>` +
    art('firstNight/woods', -620, -180, 2116, 900) + wash(p+'mist') + pool(p+'sun', 530, 102, 513, 399) +
    pool(p+'shade', 988, 473, 115, 12) + art('props/rock', 892, 384, 181, 92) +
    (id === 11 ? interaction(p, state) : id === 12 ? '' :
      pool(p+'shade', woodX, 510, 47, 9) + art('firstNight/firewood', woodX - 40, 455, 80, 60)) +
    player(p, true, id) +
    pool(p+'shade', bushX, 561, 79, 12) + art('props/bush', bushX - 71, 464, 140, 100) +
    pool(p+'shade', 1160, 621, 96, 16) + art('props/bush', 1071, 500, 176, 126) + snow();
}

function room(p: string, id: number, state: number) {
  const door = id === 11 && state === 1;
  const wallWidth = door ? 1610 : 1280;
  const floorY = door ? 515 : 448;
  const wallTop = door ? floorY - 700 * wallWidth / 1672 : -88;
  const stoveX = id === 11 ? 1090 : 948;
  // Match the painted wall at source row 700. Stretch only the empty floor
  // below it to leave space for the character and lower HUD samples.
  return `<defs>
    <clipPath id="${p}floor"><rect y="${floorY}" width="1280" height="${720-floorY}"/></clipPath>
    <g id="${p}cabin">${art('firstNight/cabin_room_v2', 0, 0, 1672, 941)}</g>
    ${falloff(p+'amber', '#ff8733', .35)}
    <radialGradient id="${p}dark" cx=".56" cy=".52" r=".7">
      <stop stop-color="#100f22" stop-opacity=".22"/><stop offset="1" stop-color="#050919" stop-opacity=".79"/>
    </radialGradient>
  </defs>
  <use href="#${p}cabin" xlink:href="#${p}cabin" transform="translate(0 ${wallTop}) scale(${wallWidth/1672})"/>
  <g clip-path="url(#${p}floor)"><use href="#${p}cabin" xlink:href="#${p}cabin" transform="translate(0 ${floorY}) scale(${wallWidth/1672} ${(720-floorY)/241}) translate(0 -700)"/></g>` +
    (door ? '' : pool(p+'shade', 211, 504, 178, 17) + art('props/bed', 56, 412, 312, 96)) +
    (door ? wash(p+'dark') :
      pool(p+'shade', stoveX+2, 487, 76, 11) + wash(p+'dark') +
      pool(p+'amber', stoveX, 427, 239, 175) + pool(p+'amber', stoveX-12, 492, 158, 33) +
      art('firstNight/hearth_on', stoveX-70, 353, 140, 136)) +
    (id === 11 ? interaction(p, state, true) :
      pool(p+'shade', 1088, 516, 52, 10) + art('firstNight/firewood', 1045, 456, 86, 64.5)) +
    player(p, false, id);
}

function siding(p: string, id: number, state: number) {
  const lampX = id === 11 ? 1040 : 885;
  return `<defs>
    <linearGradient id="${p}dusk" x2="0" y2="1">
      <stop stop-color="#302749" stop-opacity=".72"/><stop offset=".27" stop-color="#fa9761" stop-opacity=".37"/>
      <stop offset=".52" stop-color="#643548" stop-opacity=".12"/><stop offset="1" stop-color="#10142f" stop-opacity=".61"/>
    </linearGradient>
    ${falloff(p+'haze', '#ffbf7b', .55)}
    ${falloff(p+'lamp', '#ffc764', .54)}
  </defs>` +
    art('backgrounds/bg_white_yard', -64, 0, 1408, 596.35) +
    art('grounds/ground_white_yard', -57, 487, 1398, 233) +
    pool(p+'shade', 214, 487, 59, 10) + art('props/barrel', 168, 382, 92, 111) +
    pool(p+'shade', lampX, 490, 51, 9) + art('props/street_lamp', lampX - 41, 143, 142, 353) +
    wash(p+'dusk') + pool(p+'haze', 438, 182, 459, 217) +
    pool(p+'lamp', lampX + 36, 230, 131, 131) + pool(p+'lamp', lampX + 20, 504, 143, 26) +
    (id === 11 ? interaction(p, state) : '') +
    player(p, true, id) + snow();
}

// src/ui/styles.css: title-backdrop, title-vignette and title-scanlines.
function title(p: string) {
  return `<defs>
    <filter id="${p}grade" color-interpolation-filters="sRGB">
      <feColorMatrix type="saturate" values=".28"/>
      <feComponentTransfer>
        <feFuncR type="linear" slope=".7888" intercept="-.0544"/>
        <feFuncG type="linear" slope=".7888" intercept="-.0544"/>
        <feFuncB type="linear" slope=".7888" intercept="-.0544"/>
      </feComponentTransfer>
    </filter>
    <radialGradient id="${p}edge" cx=".72" cy=".45" r="1" gradientTransform="translate(.72 .45) scale(1.018 .778) translate(-.72 -.45)">
      <stop offset=".32" stop-color="#05070a" stop-opacity="0"/><stop offset="1" stop-color="#05070a" stop-opacity=".78"/>
    </radialGradient>
    <linearGradient id="${p}veil">
      <stop stop-color="#06080b" stop-opacity=".94"/><stop offset=".44" stop-color="#080a0e" stop-opacity=".74"/>
      <stop offset="1" stop-color="#0a0c10" stop-opacity=".22"/>
    </linearGradient>
    <pattern id="${p}lines" width="3" height="3" patternUnits="userSpaceOnUse"><path fill="#fff" opacity=".01125" d="M0 0h3v1H0z"/></pattern>
  </defs><g filter="url(#${p}grade)">${art('backgrounds/bg_outpost', -19.2, -10.8, 1318.4, 741.6)}</g>` +
    wash(p+'edge') + wash(p+'veil') + wash(p+'lines');
}

export function renderScene(scene: number, prefix: string, id = 0, state = 0): string {
  if (scene === 3) return title(prefix);
  const render = scene === 1 ? room : scene === 2 ? siding : clearing;
  return `<defs>${falloff(prefix+'shade', '#090f1f', .65)}</defs>` + render(prefix, id, state);
}
