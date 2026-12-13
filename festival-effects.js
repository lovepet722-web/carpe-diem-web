// Cosmetic state is local. Firebase owns the results.
function festivalPulse(element) {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    element.animate([{filter:'brightness(1.7)'},{filter:'brightness(1)'}], {duration:650});
}
function festivalNumber(element, value) {
  const previous=Number(element.dataset.value)||0;
  cancelAnimationFrame(Number(element.dataset.frame));
  element.dataset.value=value??'';
  if(value==null){element.textContent='설정 대기';return}
  const start=performance.now(), reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function step(time){
    const t=reduced?1:Math.min(1,(time-start)/600);
    element.textContent=Math.round(previous+(value-previous)*t).toLocaleString('ko-KR')+' P';
    if(t<1)element.dataset.frame=requestAnimationFrame(step);
  }
  step(start);
}
function festivalCelebrate(element, key) {
  try {
    if(sessionStorage.getItem(key))return;
    sessionStorage.setItem(key,'1');
  }catch{}
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  festivalPulse(element);
  for(let i=0;i<32;i++){
    const flake=document.createElement('i');
    flake.setAttribute('aria-hidden','true');
    flake.style.cssText='position:absolute;top:0;pointer-events:none;z-index:8;width:5px;height:10px;left:'+Math.random()*100+'%;background:'+['#ffe298','#aa8aff','#81d8ff','#ff964c'][i%4];
    element.append(flake);
    const motion=flake.animate([{transform:'translateY(-12px)'},{transform:'translateY('+element.clientHeight+'px) rotate(320deg)',opacity:0}],{duration:750+Math.random()*650});
    motion.onfinish=()=>flake.remove();
  }
}
