import './titleGlyph.css';

type Study = 'ink' | 'signal';

// Distort the original lettering and lift flecks of pigment from the same
// texture. SourceGraphic includes the game's existing coloured edge.
function ink(seed: number, strength: number) {
  return `
    <feTurbulence type="fractalNoise" baseFrequency=".17 .21" numOctaves="2" seed="${seed}" result="paper"/>
    <feComponentTransfer in="paper" result="fibres">
      <feFuncR type="linear" slope="2.8" intercept="-.9"/>
      <feFuncG type="linear" slope="2.3" intercept="-.65"/>
    </feComponentTransfer>
    <feDisplacementMap in="SourceGraphic" in2="fibres" xChannelSelector="R" yChannelSelector="G"
                       scale="${strength}" result="wet"/>
    <feColorMatrix in="paper" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 6 0 ${-.94 - strength*.12}" result="grain"/>
    <feComposite in="wet" in2="grain" operator="in" result="worn"/>
    <feTurbulence type="fractalNoise" baseFrequency=".033 .056" seed="5" result="patches"/>
    <feColorMatrix in="patches" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  6 0 0 0 -2.55" result="damp"/>
    <feComposite in="worn" in2="damp" operator="in" result="bleed"/>
    <feComposite in="SourceGraphic" in2="damp" operator="out" result="dry"/>
    <feComposite in="bleed" in2="dry" operator="arithmetic" k2="1" k3="1"/>`;
}

// Red and green encode the optical offset, blue the amount of ink retained.
// Neutral outside the short, staggered faults. No part of the DOM moves.
function signal(y: number, strength: number) {
  const bands = [
    [0, y, 57, 8, '#ff80ff'],
    [52, y+3, 43, 6, '#0080ff'],
    [12, y+7, 69, 4, '#808018'],
    [20, y+11, 50, 5, '#1678ff'],
    [66, y+19, 34, 4, '#ff80b8'],
  ];
  return `
    <feFlood flood-color="#8080ff" result="neutral"/>
    ${bands.map(([x,top,w,h,color],i) =>
      `<feFlood x="${x}%" y="${top}%" width="${w}%" height="${h}%" flood-color="${color}" result="band${i}"/>`
    ).join('')}
    <feMerge result="faults">
      <feMergeNode in="neutral"/>
      ${bands.map((_,i)=>`<feMergeNode in="band${i}"/>`).join('')}
    </feMerge>
    <feDisplacementMap in="SourceGraphic" in2="faults" xChannelSelector="R" yChannelSelector="G"
                       scale="${strength}" result="split"/>
    <feColorMatrix in="faults" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0" result="breaks"/>
    <feComposite in="split" in2="breaks" operator="in"/>`;
}

export function mountTitleGlyph(root: HTMLElement, mode: Study): void {
  const menu = root.querySelector<HTMLElement>('.title-menu-list');
  if (!menu || menu.dataset.glyphStudy) return;
  const states = mode === 'ink'
    ? [ink(10,.9), ink(10,1.88), ink(23,1.25)]
    : [signal(23,3), signal(34,6), signal(48,4)];
  // Keep the small chapter labels out of the filter surface.
  for (const label of menu.querySelectorAll('.title-nav-item > span:not(.nav-arrow)')) {
    const text = label.firstChild;
    if (!(text instanceof Text)) continue;
    const body = document.createElement('span');
    body.className = 'title-glyph-body';
    body.textContent = text.data.trimEnd();
    text.replaceWith(body, text.data.slice(body.textContent.length));
  }
  // These resources share the title's lifetime, including a return from settings.
  menu.insertAdjacentHTML('beforeend', `<svg width="0" height="0" aria-hidden="true" style="position:absolute;pointer-events:none">
    <defs>${states.map((body,i)=>
      `<filter id="title-glyph-${i}" x="-40%" y="-150%" width="180%" height="400%" color-interpolation-filters="sRGB">${body}</filter>`
    ).join('')}</defs>
  </svg>`);
  menu.dataset.glyphStudy = mode;
}
