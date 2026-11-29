// Navigation only. Firebase event data and scoring are not modified.
import {getApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,signOut} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
const $=id=>document.getElementById(id);
const frame=$('dogRaceFrame');let exiting=false;
function updateFull(){if($('shellFull'))$('shellFull').textContent=document.fullscreenElement?'전체 화면 종료':'전체 화면';}
async function full(){try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else alert('이 브라우저는 전체 화면 기능을 지원하지 않습니다.');}catch{alert('전체 화면을 열 수 없습니다. 브라우저 F11을 사용하세요.');}}
async function logout(){if(exiting||!window.carpeRaceIdentity)return;const auth=getAuth(getApp());const anonymous=auth.currentUser?.isAnonymous;const warning=anonymous?'로그아웃하면 익명 계정의 참가 기록과 연결이 끊겨 재입장이 어려울 수 있습니다. 이벤트 종료 후 로그아웃을 권장합니다.\n\n로그아웃할까요?':'현재 계정에서 로그아웃할까요? 관리자 자동 진행이 중단될 수 있습니다.';if(!confirm(warning))return;exiting=true;try{await signOut(auth);window.location.reload();}catch(e){exiting=false;alert('로그아웃 실패: '+(e?.message||'다시 시도하세요.'));}}
$('shellFull')?.addEventListener('click',full);$('shellLogout')?.addEventListener('click',logout);document.addEventListener('fullscreenchange',updateFull);updateFull();
window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==frame?.contentWindow||!window.carpeRaceIdentity)return;if(e.data?.type==='carpe-shell-logout-v0775')logout();});
for(const [field,button] of [['nickname','enter'],['code','enter'],['email','adminLogin'],['password','adminLogin']])$(field)?.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$(button)?.click();}});
