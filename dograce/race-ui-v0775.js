(()=>{'use strict';const $=id=>document.getElementById(id);
const steps=$('raceRoundSteps'),phase=$('phase'),race=$('raceNum');if(!steps||!phase||!race)return;
for(let i=0;i<10;i++)steps.append(document.createElement('span'));
function paint(){const m=race.textContent.match(/RACE\s+(\d+)\s*\/\s*10/i);const n=m?Math.max(1,Math.min(10,Number(m[1]))):1;const text=phase.textContent;const ended=/종료|이벤트 종료/.test(text);const settled=ended||/정산 완료/.test(text);const active=/접수 중|진행 중|정산 확인/.test(text);phase.dataset.tone=settled?'complete':active?'active':'wait';for(let i=0;i<10;i++){steps.children[i].classList.toggle('done',i<n-1||(settled&&i===n-1));steps.children[i].classList.toggle('current',!settled&&i===n-1);}}
new MutationObserver(paint).observe(phase,{childList:true,characterData:true,subtree:true});new MutationObserver(paint).observe(race,{childList:true,characterData:true,subtree:true});paint();
const full=$('raceFull'),logout=$('raceLogout');let doc=document;try{if(window.parent!==window)doc=window.parent.document;}catch{}
function fullLabel(){full.textContent=doc.fullscreenElement?'전체 화면 종료':'전체 화면';}doc.addEventListener('fullscreenchange',fullLabel);fullLabel();full.addEventListener('click',async()=>{try{if(doc.fullscreenElement)await doc.exitFullscreen();else if(doc.documentElement.requestFullscreen)await doc.documentElement.requestFullscreen();else alert('브라우저 F11을 사용하세요.');}catch{alert('전체 화면을 열 수 없습니다. 브라우저 F11을 사용하세요.');}});
if(window.parent!==window){logout.hidden=false;logout.addEventListener('click',()=>window.parent.postMessage({type:'carpe-shell-logout-v0775'},location.origin));}
})();
