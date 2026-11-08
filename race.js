(()=>{'use strict';
const $=id=>document.getElementById(id);let loaded=false;
function tab(which){if(which==='race'&&window.carpeRaceAdmin!==true)return;
const race=which==='race';$('raceDashboard').hidden=!race;$('wheelDashboard').hidden=race;
$('raceTab').classList.toggle('active',race);$('wheelTab').classList.toggle('active',!race);
if(race&&!loaded){$('dogRaceFrame').src='dograce/index.html';loaded=true;}}
$('wheelTab').addEventListener('click',()=>tab('wheel'));
$('raceTab').addEventListener('click',()=>tab('race'));
window.addEventListener('carpe-race-permission',e=>{if(!e.detail.admin){tab('wheel');if(loaded){$('dogRaceFrame').removeAttribute('src');loaded=false;}}});
})();
