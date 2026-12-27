const paths: Record<string,string> = {
  all:'M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z',
  weapon:'M3 5h18v5h-6l-2 5H9l-1 5H2l3-10H3zm7 5-1 3h3l1-3zM18 3h2v2h-2z',
  armor:'M5 2h4q3 6 6 0h4q-2 7 3 8l-2 11H4L2 10q5-1 3-8zM7 12v2h10v-2z',
  supply:'M9 3h6l2 4h4v14H3V7h4zm1 4h4l-1-2h-2zm1 3v3H8v2h3v3h2v-3h3v-2h-3v-3z',
  ammo:'M4 17V8l3-6 3 6v9zm0 1h6v3H4zm9-1V8l3-6 3 6v9zm0 1h6v3h-6z',
  material:'M2 7l10-5 10 5-10 5zm0 2 9 5v8l-9-5zm20 0-9 5v8l9-5z',
  heart:'M12 22 3 13C-4 5 6-2 12 6 18-2 28 5 21 13z',
  shield:'M12 2 3 5v6q1 7 9 11 8-4 9-11V5zm0 4v12q-5-3-6-8V8z',
  food:'M12 8C2 2-2 16 8 22l4-1 4 1C26 16 22 2 12 8zm0-1q0-6 7-6-1 6-7 6z'
};
export const glyph = (id:string) => `<svg aria-hidden="true" viewBox="0 0 24 24"><path fill="currentColor" fill-rule="evenodd" d="${paths[id]}"/></svg>`;
export const supplyArt = (id:string) => `<img alt="" src="./assets/firstNight/${id==='food'?'ration':id==='coat'?'coat_field':id}.png">`;
