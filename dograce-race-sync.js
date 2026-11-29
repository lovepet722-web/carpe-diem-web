// V0.7.5 synchronized shared race. No real G betting or payouts.
import {initializeApp,getApps,getApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getDatabase,ref,onValue,set,get} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';
import {firebaseConfig} from './config.js';
const app=getApps().length?getApp():initializeApp(firebaseConfig);
const auth=getAuth(app),db=getDatabase(app),base='dogRaceV071';
const start=document.getElementById('startBtn'),raceRef=ref(db,base+'/racePreview');
const status=document.createElement('div');status.className='notice';status.id='raceSyncStatus';
status.textContent='공용 경주 연결 확인 중 · 35초 · 실제 베팅/정산 없음';
document.getElementById('raceAdminPanel')?.after(status);
let admin=false,seen='',pending=false,off=null;
function valid(v){return v&&typeof v.id==='string'&&Number.isFinite(v.startedAt)&&Number.isInteger(v.winner)&&v.winner>=0&&v.winner<6&&Array.isArray(v.order)&&v.order.length===6&&new Set(v.order).size===6&&v.order.every(i=>Number.isInteger(i)&&i>=0&&i<6)&&v.order[0]===v.winner&&Number.isInteger(v.seed)}
function receive(v){if(!valid(v)||v.id===seen)return;seen=v.id;status.textContent=`공용 ${v.race}Race · 35초 경주 동기화 (시연)`;window.carpeStartSharedPreview?.(v)}
function order(w){const a=[0,1,2,3,4,5].filter(i=>i!==w);for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return[w,...a]}
async function publish(){if(pending)return;if(!admin){status.textContent='관리자 인증 대기 또는 권한 없음';return;}if(!auth.currentUser){status.textContent='로그인 필요';return;}pending=true;try{
 const clock=(await get(ref(db,base+'/roundClock'))).val();if(!clock||Date.now()<clock.closesAt)throw Error('공용 30초 베팅 시간이 종료된 후 시작할 수 있습니다.');
 if(Date.now()-clock.closesAt>300000)throw Error('베팅 마감 후 5분이 지났습니다. 새 라운드를 열어 주세요.');const prev=(await get(raceRef)).val();if(prev&&prev.startedAt>=clock.openedAt)throw Error('이미 이 베팅 라운드의 경주가 시작됐습니다.');let pick=Math.random()*100,w=5;for(let i=0;i<6;i++){pick-=[35,25,18,12,7,3][i];if(pick<0){w=i;break;}}
 const now=Date.now();const v={id:auth.currentUser.uid+'-'+now,createdBy:auth.currentUser.uid,startedAt:now,race:Math.min(10,Math.max(1,(prev?.race||0)+1)),winner:w,order:order(w),seed:Math.floor(Math.random()*1000000)};
 status.textContent='Firebase 공용 경주 기록 중…';await set(raceRef,v);status.textContent='Firebase 공용 경주 저장 완료 · 양쪽 화면 동기화';
 }catch(e){status.textContent='공용 START 실패: '+(e.message||e);alert(status.textContent)}finally{pending=false;}}
// Capture phase: ALWAYS block legacy local START, including while auth loads.
start?.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();publish()},true);
onAuthStateChanged(auth,async u=>{off?.();off=null;admin=false;if(!u){status.textContent='Firebase 로그인 대기';return;}try{admin=(await get(ref(db,'admins/'+u.uid))).val()===true;}catch(e){status.textContent='권한 확인 실패: '+e.message;}
 off=onValue(raceRef,snap=>receive(snap.val()),e=>status.textContent='경주 읽기 실패: '+e.message);
});
