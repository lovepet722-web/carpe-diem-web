(()=>{'use strict';
const $=id=>document.getElementById(id);let loaded=false;
function tab(which){if(which==='race'&&!window.carpeRaceIdentity)return;
const race=which==='race';document.body.classList.toggle('race-shell',race);$('raceDashboard').hidden=!race;$('wheelDashboard').hidden=race;
$('raceTab').classList.toggle('active',race);$('wheelTab').classList.toggle('active',!race);
if(race&&!loaded){$('dogRaceFrame').src='dograce/index.html?v=0820-desk';loaded=true;}}
$('wheelTab').addEventListener('click',()=>tab('wheel'));
$('raceTab').addEventListener('click',()=>tab('race'));
window.addEventListener('carpe-race-permission',e=>{if(!window.carpeRaceIdentity){tab('wheel');if(loaded){$('dogRaceFrame').removeAttribute('src');loaded=false;}}});
})();

// V0774: the child owns scrolling, and returns via an authenticated same-origin frame message.
window.addEventListener('message',e=>{
 const frame=document.getElementById('dogRaceFrame');
 if(e.origin!==location.origin||e.source!==frame?.contentWindow||e.data?.type!=='carpe-race-back-v0774')return;
 document.getElementById('wheelTab')?.click();
});

window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==document.getElementById('dogRaceFrame')?.contentWindow||e.data?.type!=='carpe-race-request-identity-v071')return;const v=window.carpeRaceIdentity;if(v)e.source.postMessage({type:'carpe-race-identity-v071',name:v.name},location.origin)});

// V0.7.2.2: Send the verified parent login role to the same-origin race frame.
(function(){
 const frame=document.getElementById('dogRaceFrame');
 function sendRole(){
  const identity=window.carpeRaceIdentity;
  if(!identity||!frame?.contentWindow)return;
  frame.contentWindow.postMessage({type:'carpe-race-parent-role-v0722',admin:identity.admin===true,uid:identity.uid||''},location.origin);
 }
 frame?.addEventListener('load',sendRole);
 window.addEventListener('carpe-race-permission',sendRole);
 window.addEventListener('message',e=>{
  if(e.origin===location.origin&&e.source===frame?.contentWindow&&e.data?.type==='carpe-race-parent-role-request-v0722')sendRole();
 });
})();
