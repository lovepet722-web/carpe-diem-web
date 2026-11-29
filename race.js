(()=>{'use strict';
const $=id=>document.getElementById(id);let loaded=false;
function tab(which){if(which==='race'&&!window.carpeRaceIdentity)return;
const race=which==='race';$('raceDashboard').hidden=!race;$('wheelDashboard').hidden=race;
$('raceTab').classList.toggle('active',race);$('wheelTab').classList.toggle('active',!race);
if(race&&!loaded){$('dogRaceFrame').src='dograce/index.html?v=0773';loaded=true;}}
$('wheelTab').addEventListener('click',()=>tab('wheel'));
$('raceTab').addEventListener('click',()=>tab('race'));
window.addEventListener('carpe-race-permission',e=>{if(!window.carpeRaceIdentity){tab('wheel');if(loaded){$('dogRaceFrame').removeAttribute('src');loaded=false;}}});
})();

// V0.6.1: resize same-origin race iframe to content height (no nested page scrollbar).
window.addEventListener('message',function(event){
  if(event.origin!==location.origin || event.source!==document.getElementById('dogRaceFrame')?.contentWindow)return;
  const data=event.data;
  if(!data||data.type!=='carpe-dog-race-height-v061')return;
  const height=Number(data.height);
  if(Number.isFinite(height)&&height>=500&&height<=10000){
    document.getElementById('dogRaceFrame').style.height=Math.ceil(height+8)+'px';
  }
});

window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==document.getElementById('dogRaceFrame')?.contentWindow||e.data?.type!=='carpe-race-request-identity-v071')return;const v=window.carpeRaceIdentity;if(v)e.source.postMessage({type:'carpe-race-identity-v071',name:v.name},location.origin)});

// V0.7.2.2: Send the verified parent login role to the same-origin race frame.
(function(){
 const frame=document.getElementById('dogRaceFrame');
 function sendRole(){
  const identity=window.carpeRaceIdentity;
  if(!identity||!frame?.contentWindow)return;
  frame.contentWindow.postMessage({type:'carpe-race-parent-role-v0722',admin:identity.admin===true},location.origin);
 }
 frame?.addEventListener('load',sendRole);
 window.addEventListener('carpe-race-permission',sendRole);
 window.addEventListener('message',e=>{
  if(e.origin===location.origin&&e.source===frame?.contentWindow&&e.data?.type==='carpe-race-parent-role-request-v0722')sendRole();
 });
})();
