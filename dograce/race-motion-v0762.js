/* Deterministic visual race, cosmetic only. Final order and virtual-G probabilities are unchanged. */
(function(root){
function createRaceMotion(seed,order){
 let x=(Number(seed)>>>0)||0x9e3779b9;
 const rand=()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296};
 const times=[0,.12,.30,.48,.65,5/6,1], points=[Array(6).fill(0)];let previous=-1;
 for(let k=1;k<times.length-1;k++){
  const shuffled=[0,1,2,3,4,5];for(let j=5;j>0;j--){const a=Math.floor(rand()*(j+1));[shuffled[j],shuffled[a]]=[shuffled[a],shuffled[j]]}
  if(shuffled[0]===previous){const j=1+Math.floor(rand()*5);[shuffled[0],shuffled[j]]=[shuffled[j],shuffled[0]]}
  previous=shuffled[0];const p=Array(6);shuffled.forEach((dog,rank)=>p[dog]=times[k]*.91+(2.5-rank)*.018);points.push(p);
 }
 const end=Array(6);order.forEach((dog,rank)=>end[dog]=rank===0?1:.975-rank*.023);points.push(end);
 return (t)=>{t=Math.max(0,Math.min(1,t));let k=0;while(k<times.length-2&&t>times[k+1])k++;let u=(t-times[k])/(times[k+1]-times[k]);u=.7*u+.3*u*u*(3-2*u);return points[k].map((p,i)=>p+(points[k+1][i]-p)*u)};
}
if(typeof module!=='undefined'&&module.exports)module.exports={createRaceMotion};else root.createRaceMotion=createRaceMotion;
})(globalThis);
