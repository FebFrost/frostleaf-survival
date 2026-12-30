export interface MenuChoice {
  label:string;
  key?:string;
  run:()=>void;
}

// The overlay belongs to the dialog. Convert viewport coordinates back into
// its local space, including when the stage is scaled by a parent.
export function bagMenu(shell:HTMLElement){
  let layer:HTMLElement|undefined;
  let choices:MenuChoice[]=[];
  let shortcuts:ReadonlyMap<string,()=>void>|undefined;
  let buttons:HTMLButtonElement[]=[];
  function dismiss(){
    if(!layer)return;
    layer.remove();
    layer=undefined;
    choices=[];buttons=[];shortcuts=undefined;
    window.removeEventListener('blur',dismiss);
    window.removeEventListener('resize',dismiss);
    document.removeEventListener('visibilitychange',dismiss);
    if(shell.isConnected)shell.focus({preventScroll:true});
  }
  function choose(i:number){
    const choice=choices[i];
    if(!choice||!shell.isConnected)return;
    dismiss();
    choice.run();
  }
  function open(anchor:HTMLElement,name:string,options:MenuChoice[],keys?:ReadonlyMap<string,()=>void>){
    dismiss();
    if(!options.length)return;
    choices=options;
    shortcuts=keys;
    layer=document.createElement('div');
    layer.className='bag-context-layer';
    const menu=document.createElement('div');
    menu.className='bag-context';
    menu.setAttribute('role','menu');
    menu.setAttribute('aria-label',name);
    buttons=choices.map(({label},i)=>{
      const b=document.createElement('button');
      b.type='button';
      b.setAttribute('role','menuitem');
      b.textContent=label;
      b.onclick=e=>{e.stopPropagation();choose(i);};
      menu.append(b);
      return b;
    });
    layer.onclick=e=>{e.stopPropagation();if(e.target===layer)dismiss();};
    layer.append(menu);
    shell.append(layer);
    const bounds=layer.getBoundingClientRect(), cell=anchor.getBoundingClientRect();
    const sx=bounds.width/layer.clientWidth, sy=bounds.height/layer.clientHeight;
    const right=(cell.right-bounds.left)/sx+5;
    const left=right+menu.offsetWidth+4<=layer.clientWidth?right:(cell.left-bounds.left)/sx-menu.offsetWidth-5;
    const top=(cell.top-bounds.top)/sy;
    menu.style.left=Math.max(4,Math.min(left,layer.clientWidth-menu.offsetWidth-4))+'px';
    menu.style.top=Math.max(4,Math.min(top,layer.clientHeight-menu.offsetHeight-4))+'px';
    buttons[0].focus({preventScroll:true});
    window.addEventListener('blur',dismiss);
    window.addEventListener('resize',dismiss);
    document.addEventListener('visibilitychange',dismiss);
  }
  function key(code:string,repeat:boolean){
    if(!layer)return false;
    if(['Tab','KeyI','KeyM','F1','F2','F3','F4','KeyQ','KeyE'].includes(code)){
      dismiss();return false;
    }
    const i=Math.max(0,buttons.findIndex(b=>b===document.activeElement));
    if(code==='Escape')dismiss();
    else if(code.startsWith('Arrow')){
      const delta=code==='ArrowDown'||code==='ArrowRight'?1:-1;
      buttons[(i+delta+buttons.length)%buttons.length].focus();
    }else if(!repeat){
      const shortcut=shortcuts?.get(code);
      if(shortcut&&shell.isConnected){dismiss();shortcut();}
      else if(['Enter','NumpadEnter','Space'].includes(code))choose(i);
      else choose(choices.findIndex(c=>!!c.key&&c.key===code));
    }
    return true;
  }
  return {open,dismiss,key};
}
