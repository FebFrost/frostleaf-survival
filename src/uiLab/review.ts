import { DEFAULT_FIELD_PLAN, FIELD_PARTS, fieldReviewKey, type FieldPart, type FieldPlan, type FieldSkin } from '../ui/field/theme';

// Versioned separately from the game's immutable mix1 positions. Only store
// explicit confirmations for revised parts and otherwise ambiguous originals.
export const reviewKey=fieldReviewKey;
export type Reviews=Partial<FieldPlan> & {fromProject?:true};
const storage=()=>globalThis.window?.localStorage??globalThis.localStorage;
const revised:readonly FieldPart[]=['weapon','quests','saves','danger','settings'];
function decodeReviews(raw:string|null):Reviews {
  const result:Reviews={};
  try {
    const stored=JSON.parse(raw??'{}');
    if(stored?.fromProject===true)result.fromProject=true;
    for(const p of FIELD_PARTS){
      const k=stored?.[p];
      if(k==='A'||k==='C'||k==='E'||k==='base')result[p]=k;
    }
  } catch { /* Ignore malformed metadata, leaving the actual plan alone. */ }
  return result;
}
export function readReviews():Reviews {
  try { return decodeReviews(storage().getItem(reviewKey)); }
  catch { return {}; }
}
export function confirmParts(parts:readonly FieldPart[],skin:FieldSkin,fromProject=false):boolean {
  try {
    const existing=decodeReviews(storage().getItem(reviewKey));
    const before=JSON.stringify(existing);
    // A first edit inherits the release's unchanged parts, not old selections.
    const next:Reviews=fromProject?{fromProject:true}:existing;
    for(const p of parts){
      if(skin==='base'||revised.includes(p))next[p]=skin;
      else delete next[p];
    }
    const value=JSON.stringify(next);
    if(before!==value)storage().setItem(reviewKey,value);
    return true;
  } catch { return false; }
}
export function reviewLabel(p:FieldPart,plan:FieldPlan,done:Reviews){
  if(done.fromProject&&plan[p]===DEFAULT_FIELD_PLAN[p])return '';
  if(done[p]===plan[p])return '';
  if(plan[p]==='base')return p==='temperature'||FIELD_PARTS.every(k=>plan[k]==='base')?'':'未选择';
  if(p==='weapon')return '新版重选';
  if(p==='quests'||p==='saves')return '待复核';
  if(p==='danger'||p==='settings')return '核对入口';
  return '';
}
export function reviewOrder(plan:FieldPlan,done:Reviews){
  const rank=(p:FieldPart)=>{
    const label=reviewLabel(p,plan,done);
    return !label?10:label==='未选择'?5:revised.indexOf(p);
  };
  return [...FIELD_PARTS].sort((a,b)=>rank(a)-rank(b));
}
