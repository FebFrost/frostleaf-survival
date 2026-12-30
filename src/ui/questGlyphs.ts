// Hand-drawn route pictograms. All strokes take the surrounding record ink.
const drawings = {
  boards:'M5 27V6h4v4M23 11V6h4v21M3 11h10l-3 4 4 2H3zM29 11H19l3 3-4 3h11zM3 21h26v4H3zM16 3v4M11 5l2 2m8-2-2 2',
  jump:'M2 29v-6h8v6m12 0v-6h8v6M16 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M6 11l5-3 6 2 5 1 5-5M17 10l-4 6-6 2-4-3m10 1 7-2 4 6',
  medicine:'M5 10h22q2 0 2 3v12H3V13q0-3 2-3ZM11 10V6h10v4M13 17h6m-3-3v6M7 10v15m18-15v15',
  food:'M9 3h14l-2 5 5 5v12l-2 4H8l-2-4V13l5-5ZM11 8h10M16 24V13m0 5-4-3m4 7-4-3m4-1 4-3m-4 7 4-3',
  pistol:'M3 6h25v7H13l-3 12H3l3-12H3zM13 13v5h5q3 0 3-5M8 9v1m4-1v1M24 28V18l2-3 2 3v10zM24 24h4',
  near:'M4 14a12 12 0 1 0 24 0 12 12 0 1 0-24 0M9 14a7 7 0 1 0 14 0 7 7 0 1 0-14 0M15 14h2M12 26l-2 4m10-4 2 4',
  far:'M15 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M21 10h2M2 28l12-12m-6 0h6v6M4 18v-7m-3 4 3-4 3 4M21 27h8m-4-3 4 3-4 3',
  ordnance:'M3 27V11l2-6 2 6v16ZM3 22h4M15 11V7h8v4M12 15l4-4h6l4 4v9l-4 4h-6l-4-4zM12 19h14m-7-7v15M16 4h9l5 11',
  switch:'M12 5H5v23h22V13M12 20a4 4 0 1 0 8 0 4 4 0 1 0-8 0M18 16l5-8M21 6a3 3 0 1 0 6 0 3 3 0 1 0-6 0M9 12V7',
  coat:'M11 5l5 6 5-6 5 3 4 13-5 2-3-8v13H10V15l-3 8-5-2L6 8zM11 5l5-2 5 2m-5 6v17m-6-5 3-3m9 3-3-3',
  fire:'M3 28V8h26v20ZM2 4h28M8 28V16q8-7 16 0v12M16 27q-6-2-2-6l2-5 2 6 2-1q1 5-4 6',
  home:'M2 15 16 3l14 12M6 12v16h20V12M12 28V18h8v10M22 8V4h4v7',
  bed:'M3 10v18m0-5h26v5m0-5v-5q0-4-4-4H14v5H3m3-4a2 2 0 1 0 4 0 2 2 0 1 0-4 0M18 3H24L18 10H24',
  axe:'M4 27 20 6l3 2L7 29zM14 6l3-4 13 9q-1 6-7 9l-5-7 5-5',
  chop:'M4 29l2-13h7l3 7 3-7h7l2 13ZM9 23v3m14-6v5M4 4l12 9M12 5l4-3 5 6-5 5-6-5zM24 12l4-4m-4 0V5',
  wood:'M3 21a4 4 0 1 0 8 0 4 4 0 1 0-8 0M11 21a4 4 0 1 0 8 0 4 4 0 1 0-8 0M7 14a4 4 0 1 0 8 0 4 4 0 1 0-8 0M9 10l10-6q6-2 7 6l-11 6M26 10q6 2 2 8l-10 6M14 8l6 5 4 7',
  power:'M5 3h22v26H5ZM17 7l-7 11h6l-1 7 7-11h-6z',
  gate:'M4 29V4h24v25M4 9h24M4 14h24M16 29V18m-5 5 5-5 5 5',
  pass:'M5 25V5h15v7m0 13v3H5M12 19h17m-6-6 6 6-6 6',
};
export type QuestGlyph = keyof typeof drawings;

export function questGlyph(name:QuestGlyph) {
  return `<svg data-glyph="${name}" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${drawings[name]}"/></svg>`;
}
