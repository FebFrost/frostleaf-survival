// Read the rendered rows so card width, UI skin and stage scaling can vary.
export function recordKey(shell:HTMLElement, saves:boolean, code:string, repeat:boolean) {
  const pane=shell.querySelector<HTMLElement>('.modal-body');
  if(!pane)return false;
  const current=document.activeElement as HTMLButtonElement|null;
  const click=(button?:HTMLButtonElement|null)=>{
    if(button&&!repeat)button.click();
    return !!button;
  };
  if(saves&&code==='Escape')return click(pane.querySelector<HTMLButtonElement>('[data-cancel-night]'));
  if(saves&&(code==='PageUp'||code==='PageDown')){
    click(pane.querySelector<HTMLButtonElement>('[data-save-page="'+(code==='PageUp'?'prev':'next')+'"]:enabled'));
    return true;
  }
  if(['Enter','NumpadEnter','Space'].includes(code)){
    if(current?.matches('button:enabled')&&pane.contains(current))return click(current);
    return false;
  }
  const horizontal=code==='ArrowRight'||code==='ArrowLeft';
  const vertical=code==='ArrowUp'||code==='ArrowDown';
  const action=code==='KeyQ'||code==='KeyE'||code==='Home'||code==='End';
  if(!horizontal&&!vertical&&!action)return false;
  const step=code==='ArrowLeft'||code==='ArrowUp'||code==='KeyQ'?-1:1;
  if(!saves){
    const list=[...pane.querySelectorAll<HTMLButtonElement>('button[data-quest-tab]:enabled,button[data-quest-id]:enabled,.quest-log article button:enabled')];
    if(!list.length)return false;
    const i=current?list.indexOf(current):-1;
    const next=code==='Home'||i<0?0:code==='End'?list.length-1:i+step;
    list[next]?.focus();
    return true;
  }
  const cards=[...pane.querySelectorAll<HTMLElement>('.save-card')];
  if(!cards.length)return false;
  const rows=cards.map(card=>[...card.querySelectorAll<HTMLButtonElement>('button:enabled')]);
  const index=rows.findIndex(row=>!!current&&row.includes(current));
  if(index<0){
    rows.find(row=>row.length)?.[0].focus();
    return true;
  }
  const row=rows[index], at=row.indexOf(current!);
  const columns=cards.findIndex(card=>card.offsetTop!==cards[0].offsetTop);
  const count=columns<0?cards.length:columns;
  if(action||(horizontal&&(count===1||row.some(b=>b.hasAttribute('data-cancel-night'))))){
    row[code==='Home'?0:code==='End'?row.length-1:at+step]?.focus();
    return true;
  }
  const stride=vertical?count:1;
  for(let i=index+step*stride;i>=0&&i<rows.length;i+=step*stride){
    if(horizontal&&Math.floor(i/count)!==Math.floor(index/count))break;
    if(!rows[i].length)continue;
    rows[i][Math.min(at,rows[i].length-1)].focus();
    break;
  }
  return true;
}
