// V0.7.5: Firebase-backed TEST G only. No real-money or redeemable points.
import {initializeApp,getApps,getApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getDatabase,ref,get,onValue,runTransaction} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';
import {firebaseConfig} from './config.js';
const app=getApps().length?getApp():initializeApp(firebaseConfig),auth=getAuth(app),db=getDatabase(app),base='dogRaceV071';
const names=['PSYCHO','ALL SATURDAYS','THE NORMAN','T-REX','NICE TUFT','BALOO'],prob=[35,25,18,12,7,3];
const panel=document.createElement('div');panel.className='panel';panel.id='liveBetPanel';panel.style.cssText='margin:8px;border:1px solid #cda962;padding:14px';
panel.innerHTML=`<h2>🏁 공용 베팅 · 가상 G 테스트</h2><div id="liveBetStatus" class="notice">Firebase 연결 중…</div><div class="controls"><label>강아지 <select id="liveBetDog">${names.map((n,i)=>`<option value="${i}">${i+1}. ${n} (${(100/prob[i]).toFixed(2)}배)</option>`).join('')}</select></label><label>베팅 G <input id="liveBetAmount" type="number" min="1" step="1" value="1000"/></label><button id="liveBetConfirm" disabled>베팅 확정</button></div><div id="liveBetSelf" class="notice">참가 후 베팅 가능</div><div id="liveBetRanks" class="rank-scroll" style="max-height:210px"></div><div class="notice">한 경기 1마리 · 1회 확정 · 변경 불가 · 테스트 G만 사용. 실제 상품·포인트 지급 기능 아님.</div>`;
document.getElementById('sharedRoundPanel')?.after(panel);
const $=id=>document.getElementById(id);let user=null,admin=false,people={},presence={},clock=null,race=null,event=null,off=[],busy=false,lastSettled='';let serverOffset=0;
const now=()=>Date.now()+serverOffset, fmt=n=>Number(n||0).toLocaleString('ko-KR');
function show(s){$('liveBetStatus').textContent=s}
function draw(){const me=user&&people[user.uid],open=!!(clock&&event&&now()>=clock.openedAt&&now()<clock.closesAt&&!race?.startedAt||clock&&event&&now()<clock.closesAt&&race?.startedAt<clock.openedAt);
 const time=clock?Math.max(0,Math.ceil((clock.closesAt-now())/1000)):0;const betDone=me&&clock&&me.betRound===clock.openedAt;
 $('liveBetConfirm').disabled=!open||!me||betDone||busy;
 $('liveBetDog').disabled=!open||!me||betDone||busy;$('liveBetAmount').disabled=!open||!me||betDone||busy;
 show(!event?'관리자가 이벤트 방을 생성해야 합니다':!me?'참가 신청 후 베팅할 수 있습니다':open?`베팅 접수 중 · ${time}초 남음`:race&&race.startedAt>= (clock?.openedAt||0)?'경주 진행/결과 · 베팅 마감':'베팅 마감 · 관리자 오픈 대기');
 $('liveBetSelf').textContent=me?`내 보유 ${fmt(me.g)}G · ${betDone?`${names[me.betDog]} ${fmt(me.betAmount)}G 베팅 완료`:'이번 라운드 미베팅'}${me.paidRound===me.betRound&&me.betRound?' · 정산 완료':''}`:'참가하지 않았습니다';
 const rows=Object.entries(people).sort((a,b)=>(b[1].g||0)-(a[1].g||0));$('liveBetRanks').replaceChildren();for(let i=0;i<rows.length;i++){const [uid,p]=rows[i],r=document.createElement('div');r.className='rankrow';const online=presence[uid]&&now()-presence[uid].at<90000;r.textContent=`${i+1}위 · ${online?'🟢':'⚪'} ${p.name} · ${fmt(p.g)}G`; $('liveBetRanks').append(r)}
 // Keep original local preview widgets visibly separate from real shared test G.
 const legacy=$('balance');if(legacy)legacy.title='로컬 시연 표시입니다. 실제 테스트 G는 상단 공용 베팅 패널에서 확인하세요.';
}
async function submit(){const me=user&&people[user.uid],dog=Number($('liveBetDog').value),amount=Number($('liveBetAmount').value),c=clock;
 if(!me||!c||!event||!Number.isSafeInteger(amount)||amount<1||amount>me.g||!Number.isInteger(dog)||dog<0||dog>5){alert('참가 여부, 선택 강아지, 잔액을 확인하세요.');return}
 if(now()<c.openedAt||now()>=c.closesAt||race?.startedAt>=c.openedAt){alert('베팅 시간이 종료됐습니다.');return}
 if(me.betRound===c.openedAt){alert('이번 경기에는 이미 베팅했습니다.');return}
 busy=true;draw();try{const tx=await runTransaction(ref(db,base+'/participants/'+user.uid),p=>{if(!p||p.betRound===c.openedAt||!Number.isFinite(p.g)||p.g<amount)return;return {...p,g:p.g-amount,betRound:c.openedAt,betDog:dog,betAmount:amount}},{applyLocally:false});if(!tx.committed)throw Error('중복 베팅 또는 잔액 부족');alert(`${names[dog]}에 ${fmt(amount)}G 베팅 확정!`)}catch(e){alert('베팅 실패: '+e.message)}finally{busy=false;draw()}}
$('liveBetConfirm').onclick=submit;
async function settle(){if(!admin||!user||!race||!clock||race.startedAt<clock.openedAt||now()<race.startedAt+35000)return;
 const key=race.id;if(lastSettled===key)return;lastSettled=key;
 // Each participant settlement is idempotent; retries after interruption are safe.
 for(const [uid,p] of Object.entries(people)){if(p.betRound!==clock.openedAt||p.paidRound===p.betRound)continue;
 try{await runTransaction(ref(db,base+'/participants/'+uid),old=>{if(!old||old.betRound!==clock.openedAt||old.paidRound===old.betRound)return;const prize=old.betDog===race.winner?Math.round(old.betAmount*100/prob[race.winner]):0;return {...old,g:old.g+prize,paidRound:old.betRound}},{applyLocally:false})}catch(e){console.error('[V075] 정산 실패',uid,e);show('일부 정산 실패 · 관리자 재접속 후 재시도');lastSettled='';return}}
}
function connect(u){off.forEach(f=>f());off=[];user=u;admin=false;people={};clock=null;race=null;event=null;lastSettled='';if(!u){draw();return}
 const listen=(path,cb)=>off.push(onValue(ref(db,path),snap=>{cb(snap.val());draw()},e=>show(`${path} 조회 실패: ${e.message}`)));
 listen(base+'/event',v=>event=v);listen(base+'/participants',v=>{people=v||{};settle()});listen(base+'/presence',v=>presence=v||{});
 listen(base+'/roundClock',v=>{clock=v;settle()});listen(base+'/racePreview',v=>{race=v;settle()});
 listen('.info/serverTimeOffset',v=>{serverOffset=Number(v)||0});
 get(ref(db,'admins/'+u.uid)).then(s=>{admin=s.val()===true;settle()}).catch(e=>console.warn('admin check',e));draw()}
onAuthStateChanged(auth,connect);setInterval(()=>{draw();settle()},1000);
