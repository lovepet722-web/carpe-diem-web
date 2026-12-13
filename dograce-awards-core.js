// Free-entry guild event: records allocations only; no transfer or payment API.
const list=x=>Object.values(x||{});
const integer=(v,min=0,max=1e12)=>{const n=Number(v);if(!Number.isSafeInteger(n)||n<min||n>max)throw Error('정수 범위를 확인하세요.');return n};
const label=x=>{const s=String(x||'').trim();if(!s||s.length>60)throw Error('찬조자 및 품목명은 1~60자입니다.');return s};
export function normalizeConfig(x={}){const base=integer(x.base??0);const cash=list(x.cash).map(c=>({name:label(c.name),amount:integer(c.amount,1)}));const gifts=list(x.gifts).map(g=>({name:label(g.name),item:label(g.item),qty:integer(g.qty,1,1000000),count:integer(g.count,1,100)}));if(cash.length>100||gifts.length>100||gifts.reduce((s,g)=>s+g.count,0)>1000)throw Error('찬조 등록 한도 초과');const total=integer(base+cash.reduce((s,c)=>s+c.amount,0));return {base,cash,gifts,total}}
export const FESTIVAL = 'festival080';
export const BASE_POINTS = 2000;
export function startingGold(event) {
  return event?.policy === FESTIVAL ? 100000 : 10000;
}

export function allocate(config, participants, rng, policy) {
  const c = normalizeConfig(config);
  const festival = policy === FESTIVAL;
  const rows = Object.entries(participants || {}).map(([uid,p]) => ({
    uid, name: String(p.name), g: integer(p.g, 0, Number.MAX_SAFE_INTEGER)
  })).sort((a,b) => b.g - a.g || (festival ? (a.uid < b.uid ? -1 : 1) : a.uid.localeCompare(b.uid)));
  if (!rows.length) throw Error('참가자가 없습니다.');
  const base = festival ? BASE_POINTS : 0;
  const pool = BigInt(c.total - base * rows.length);
  if (pool < 0n) throw Error('기본 참가 보상 재원이 부족합니다.');
  const totalG = rows.reduce((sum,p) => sum + BigInt(p.g), 0n);
  const equal = festival && totalG === 0n;
  const denominator = equal ? BigInt(rows.length) : totalG;
  let remaining = c.total;
  for (const [i,p] of rows.entries()) {
    const numerator = pool * (equal ? 1n : BigInt(p.g));
    p.rank = i && rows[i-1].g === p.g ? rows[i-1].rank : i+1;
    p.points = base + (denominator ? Number(numerator / denominator) : 0);
    p.rem = denominator ? numerator % denominator : 0n;
    remaining -= p.points;
  }
  if (denominator) {
    const order = [...rows].sort((a,b) => a.rem > b.rem ? -1 : a.rem < b.rem ? 1 : festival ? (a.uid < b.uid ? -1 : 1) : a.uid.localeCompare(b.uid));
    for (const p of order.slice(0, remaining)) p.points++;
    remaining = 0;
  }
  for (const p of rows) {
    delete p.rem;
    if (festival) Object.assign(p, {basePoints:base, sharePoints:p.points-base});
  }
  let available=[],draws=[];for(const gift of c.gifts){for(let i=0;i<gift.count;i++){if(!available.length)available=rows.map(p=>p.uid);const idx=rng(available.length);if(!Number.isInteger(idx)||idx<0||idx>=available.length)throw Error('추첨 오류');const [uid]=available.splice(idx,1);draws.push({uid,donor:gift.name,item:gift.item,qty:gift.qty})}}return {...(festival ? {policy,baseTotal:base*rows.length,shareTotal:Number(pool)} : {}),total:c.total,totalG:String(totalG),unallocated:remaining,rows,draws}}
export function randomIndex(n){const bound=4294967296-4294967296%n;let x;do{x=crypto.getRandomValues(new Uint32Array(1))[0]}while(x>=bound);return x%n}
export function share(g,total){const t=BigInt(total||'0');return t? (Number(BigInt(g)*1000000n/t)/10000).toFixed(4)+'%':'—'}
