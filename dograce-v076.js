// CARPE DIEM: virtual score only; no purchase, redemption, or prize conversion.
import {getApps,getApp,initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getDatabase,ref,get,onValue,runTransaction} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';
import {firebaseConfig} from './config.js';
import {NAMES,PROB,stateOf,isValidRacePreview,credit,makeRace,summarizeEvent,eventCsv,finalScoreView,roundHistoryText} from './dograce-v076-core.js?v=0800';
import {cueFor,makeCueGate,cueNotes} from './dograce-audio-v0771.js?v=07781';
import {canOpenRound} from './dograce-admin-core.js?v=0773';
const app=getApps().length?getApp():initializeApp(firebaseConfig),auth=getAuth(app),db=getDatabase(app),base='dogRaceV071';
const R=p=>ref(db,base+(p?'/'+p:'')),$=id=>document.getElementById(id),fmt=n=>Number(n||0).toLocaleString('ko-KR');
const panel=document.createElement('div');panel.className='panel';panel.id='sharedBet';panel.style.cssText='margin:8px;border:1px solid #cda962;padding:14px';panel.innerHTML=`<div class="deskHead"><h2>베팅 데스크</h2><div id="deskSound" role="group" aria-label="경주 효과음"></div></div>
<div id="v76status" class="notice">연결 중</div><div class="controls"><button id="v76open" hidden>30초 베팅 열기</button><button id="v76start" hidden>경주 START</button><button id="v76retry" hidden>정산 재시도</button></div><div id="v763cards" class="v763cards" aria-label="강아지 선택"></div><div class="controls stakeEntry"><label>강아지 <select id="v76dog">${NAMES.map((n,i)=>`<option value="${i}">${i+1}. ${n} (${(100/PROB[i]).toFixed(2)}배)</option>`).join('')}</select></label>
 <div id="v763quick" class="v763quick"></div>
 <label class="stakeBox"><input aria-label="베팅 금액 (G)" id="v76amount" type="number" min="1" step="1" value="0"><span>G</span></label>
 <button id="v76bet" disabled>베팅 확정</button>
</div>
<div class="v763progress" role="progressbar" aria-label="베팅 남은 시간"><div id="v763bar"></div></div>
<div class="betSummary">
 <div id="v76self"></div><div id="betChoice"></div><div id="v76expected"></div>
 <div id="v763selfresult" role="status" hidden></div>
</div>
<div id="v76ranks" class="rank-scroll" style="max-height:220px"></div><h3>경주 기록</h3><div id="v76history" class="history" style="max-height:180px;overflow:auto"></div><div id="v76error" class="notice" role="status"></div><div class="muted">무료 경기 점수 · 실제 지급은 관리자 별도 처리</div>`;document.querySelector('.wrap>section').append(panel);
const middle=document.getElementById('sharedMiddle');
const ranksPanel=document.createElement('div');ranksPanel.className='panel';ranksPanel.id='sharedRanks';ranksPanel.innerHTML='<h2>🏆 실시간 순위</h2><div class="rankrow"><b>순위</b><b>닉네임</b><b style="text-align:right">보유 G</b></div>';ranksPanel.append($('v76ranks'));middle.append(ranksPanel);
panel.querySelector('h3').remove();
const historyDetail=document.createElement('details');
historyDetail.id='sharedHistory';
historyDetail.hidden=true;
const historyLabel=document.createElement('summary');
historyLabel.textContent='우승 및 내 베팅 내역';
historyDetail.append(historyLabel,$('v76history'));
middle.append(historyDetail);
let auto=false,autoEvent='',autoKey='',autoSince=0,rankSig='',historySig='';let user=null,admin=false,parentIdentity=window.carpeParentIdentity||null,data={},offset=0,connected=false,offsetReady=false,off=[],busy=false,settling=false,seen='',seenClock=null,err='',authGen=0,lastTry=0;
const now=()=>Date.now()+offset;window.carpeServerNow=now;
function statusError(e){auto=false;autoKey='';err=e?.message||String(e);$('v76error').textContent=err;console.error('[V076]',e)}
const state=()=>stateOf(data,now());
const eventKey=()=>data.event?`${data.event.createdBy}:${data.event.at}`:'';
const autoBtn=document.createElement('button');autoBtn.id='v763auto';autoBtn.hidden=true;autoBtn.textContent='자동 진행 OFF';$('v76retry').after(autoBtn);
const autoNote=document.createElement('div');autoNote.className='muted';autoBtn.parentElement.after(autoNote);
const adminActions=document.createElement('div');
adminActions.id='compactRaceAdmin';
adminActions.hidden=true;
const adminTitle=document.createElement('strong');
adminTitle.textContent='경기 관리';
const adminControls=autoBtn.parentElement;
adminActions.append(adminTitle,adminControls,autoNote);
panel.prepend(adminActions);
autoBtn.onclick=()=>{if(!admin||!connected||!data.event)return;auto=!auto;autoEvent=auto?eventKey():'';autoKey='';draw()};
const cardButtons=NAMES.map((n,i)=>{const b=document.createElement('button');b.type='button';b.className='v763dog';const art=document.createElement('span');art.className='v763art';art.style.backgroundImage=`url(game/sprites/greyhound_${i+1}.png)`;const label=document.createElement('strong');b.dataset.lane=String(i+1);label.textContent=n;const info=document.createElement('small');info.textContent=`${PROB[i]}% · ${(100/PROB[i]).toFixed(2)}배`;b.append(art,label,info);b.onclick=()=>{$('v76dog').value=String(i);draw()};$('v763cards').append(b);return b});
const amountInput=$('v76amount');
const quickButtons=[1000,5000,10000,50000,0].map(value=>{
 const button=document.createElement('button');
 button.type='button';
 button.textContent=value?'+'+fmt(value)+'G':'초기화';
 button.onclick=()=>{amountInput.value=String(value?Number(amountInput.value)+value:0);draw()};
 $('v763quick').append(button);
 return [button,value];
});
const finalPanel=document.createElement('div');finalPanel.className='panel';finalPanel.id='v763final';finalPanel.hidden=true;middle.append(finalPanel);
const statsPanel=document.createElement('div');statsPanel.className='panel';statsPanel.id='v764stats';middle.append(statsPanel);
statsPanel.hidden=true;
const saveResult=document.createElement('button');saveResult.type='button';saveResult.textContent='최종 결과 CSV 저장';saveResult.hidden=true;statsPanel.append(saveResult);
saveResult.onclick=()=>{if(!admin||state()!=='finished'||!connected||!offsetReady)return;const url=URL.createObjectURL(new Blob([eventCsv(data)],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='CARPE_DIEM_'+String(data.event.at)+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)};
let seenEvent='';
function updateStats(s){statsPanel.hidden=s!=='finished';saveResult.hidden=!admin||s!=='finished';saveResult.disabled=!connected||!offsetReady}
const sound=document.createElement('button');sound.type='button';sound.id='v763sound';sound.textContent='효과음 OFF';sound.setAttribute('aria-pressed','false');$('deskSound').append(sound);
let audio=null,soundOn=false,soundBusy=false;const takeCue=makeCueGate();
const volume=document.createElement('input');volume.type='range';volume.min='0';volume.max='100';volume.value='35';volume.setAttribute('aria-label','경주 효과음 볼륨');volume.title='효과음 볼륨';volume.style.width='76px';$('deskSound').append(volume);
sound.onclick=async()=>{if(soundBusy)return;if(soundOn){soundOn=false;sound.textContent='효과음 OFF';sound.setAttribute('aria-pressed','false');try{await audio?.suspend()}catch{}return}soundBusy=true;try{const A=window.AudioContext||window.webkitAudioContext;if(!A)throw Error('no audio');audio=audio||new A();await audio.resume();soundOn=audio.state==='running';sound.textContent=soundOn?'효과음 ON':'효과음 OFF';sound.setAttribute('aria-pressed',String(soundOn))}catch{sound.textContent='효과음 사용 불가'}finally{soundBusy=false}};
function playCue(cue){if(!soundOn||!audio||audio.state!=='running'||document.hidden)return;try{const level=Number(volume.value)/100*.075;if(!level)return;for(const [freq,delay,duration] of cueNotes(cue)){const o=audio.createOscillator(),g=audio.createGain(),at=audio.currentTime+delay;o.type='sine';o.frequency.value=freq;g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(level,at+.012);g.gain.exponentialRampToValueAtTime(.0001,at+duration);o.connect(g);g.connect(audio.destination);o.onended=()=>{o.disconnect();g.disconnect()};o.start(at);o.stop(at+duration+.01)}}catch{}}
function updateAuto(s){if(!admin||!connected||!offsetReady||!user||!eventKey()||eventKey()!==autoEvent||s==='finished'||s==='invalid'||s==='none'){auto=false;autoKey=''}autoBtn.hidden=!admin;autoBtn.disabled=!connected||!data.event||s==='finished'||s==='invalid';autoBtn.textContent=auto?'자동 진행 ON · 중지':'자동 진행 OFF';autoBtn.setAttribute('aria-pressed',String(auto));autoNote.textContent=auto?'관리자 화면 연결 유지 필요 · 정산 후 5초 뒤 다음 경기':'';if(!auto)return;const k=`${eventKey()}:${data.roundClock?.openedAt||0}:${s}`;if(k!==autoKey){autoKey=k;autoSince=Date.now()}if(busy||settling)return;const delay=s==='next'?5000:1500;if(Date.now()-autoSince<delay)return;if(s==='ready'||s==='next'||s==='waiting'){if(!Object.keys(data.participants||{}).length)return;autoSince=Date.now()+3500;$(s==='waiting'?'v76start':'v76open').click()}}

function renderFinalScore(view){
 finalPanel.replaceChildren();
 const add=(parent,tag,txt,cls)=>{const e=document.createElement(tag);e.textContent=txt;if(cls)e.className=cls;parent.append(e);return e};
 add(finalPanel,'h2','🏆 최종 경기 결과');add(finalPanel,'p',`${view.rounds}/10경기 · 참가 ${view.rows.length}명 · 가상 G 점수`,'muted');
 const podium=add(finalPanel,'div','','v769podium');
 for(const group of view.groups){const item=add(podium,'div','',`v769medal rank${group.rank}`);add(item,'strong',`${['','🥇','🥈','🥉'][group.rank]||''} ${group.rank}위${group.rows.length>1?' (공동)':''}`);for(const p of group.rows){add(item,'div',p.name);add(item,'small',fmt(p.g)+'G')}}
 if(view.self){const p=view.self;add(finalPanel,'p',`내 결과: ${p.rank}위 · ${fmt(p.g)}G · 시작 대비 ${p.delta>=0?'+':''}${fmt(p.delta)}G`,'v769self')}
 const details=add(finalPanel,'details','');add(details,'summary',`전체 순위 (${view.rows.length}명)`);details.open=view.rows.length<=10;
 const wrap=add(details,'div','','v769tablewrap');const table=add(wrap,'table','','v769table');const thead=add(table,'thead','');const header=add(thead,'tr','');for(const label of ['순위','닉네임','최종 G','증감 G'])add(header,'th',label).scope='col';const body=add(table,'tbody','');
 for(const p of view.rows){const tr=add(body,'tr','',p.self?'v769me':'');add(tr,'td',p.rank+'위');add(tr,'td',p.name+(p.self?' (나)':''));add(tr,'td',fmt(p.g));add(tr,'td',(p.delta>=0?'+':'')+fmt(p.delta))}
}

function metric(id,label,value){
 const tile=$(id);
 if(!tile.firstChild)tile.append(document.createElement('small'),document.createElement('strong'));
 if(tile.firstChild.textContent!==label)tile.firstChild.textContent=label;
 if(tile.lastChild.textContent!==value)tile.lastChild.textContent=value;
}
function renderRanks(rows){
 const list=$('v76ranks'),sig=JSON.stringify([eventKey(),user?.uid,rows.map(([id,p])=>[id,p.name,p.g])]);
 if(sig===rankSig)return;
 rankSig=sig;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const previous=new Map(Array.from(list.children,row=>[row.dataset.uid,{top:row.offsetTop,rank:row.dataset.rank}]));
 let place=0;
 const items=rows.map(([uid,p],i)=>{
   if(!i||rows[i-1][1].g!==p.g)place=i+1;
   const el=document.createElement('div');
   el.className='rankrow';
   el.dataset.uid=uid;
   el.dataset.rank=String(place);
   if(uid===user?.uid)el.classList.add('self');
   for(const v of [place+'위',p.name+(uid===user?.uid?' (나)':''),fmt(p.g)+'G']){
     const span=document.createElement('span');
     span.textContent=v;
     el.append(span);
   }
   return el;
 });
 list.replaceChildren(...items);
 if(reduced)return;
 for(const el of items){
   const old=previous.get(el.dataset.uid);
   if(!old||old.rank===el.dataset.rank)continue;
   const shift=Math.max(-64,Math.min(64,old.top-el.offsetTop));
   el.animate([{transform:`translateY(${shift}px)`,backgroundColor:'#89653b'},{}],{duration:350,easing:'ease-out'});
 }
}

function draw(){const s=state(),me=user&&data.participants?.[user.uid],c=data.roundClock,r=data.racePreview,done=!!me&&!!c&&me.betRound===c.openedAt,ready=connected&&offsetReady&&!!user;
 const names={none:'이벤트 방 생성 대기',ready:'첫 경기 베팅 대기',betting:`베팅 접수 중 · ${Math.max(0,Math.ceil((c?.closesAt-now())/1000))}초`,waiting:'베팅 마감 · START 대기',racing:`${r?.race}Race 진행 중`,settling:'정산 확인 중',next:'정산 완료 · 다음 Race 대기',finished:'10Race 종료 · 최종 순위',invalid:'이전 버전 데이터 · 관리자 공용 이벤트 초기화 필요'};
 $('v76status').textContent=ready?names[s]:'연결 확인 중 · 재접속 후 공용 상태 복구';$('v76status').classList.toggle('connection-warning',!ready||s==='invalid');adminActions.hidden=!admin;
 for(const id of ['v76open','v76start','v76retry'])$(id).hidden=!admin;
 $('v76open').textContent=s==='next'?'다음 Race · 30초 베팅 열기':'30초 베팅 열기';$('v76open').disabled=!ready||busy||!canOpenRound(s,Object.keys(data.participants||{}).length,window.carpeAwardReady);$('v76start').disabled=!ready||busy||s!=='waiting';$('v76retry').disabled=!ready||settling||s!=='settling';
 for(const id of ['v76dog','v76amount','v76bet'])$(id).disabled=!ready||busy||s!=='betting'||!me||done||me.g<1;
 if(done){
   $('v76dog').value=String(me.betDog);
   amountInput.value=String(me.betAmount);
 }
 const canBet=!$('v76bet').disabled,selected=Number($('v76dog').value);
 cardButtons.forEach((b,i)=>{b.disabled=!canBet;b.classList.toggle('selected',i===selected);b.setAttribute('aria-pressed',String(i===selected))});quickButtons.forEach(([b,v])=>b.disabled=!canBet||(v>0&&(!Number.isSafeInteger(Number(amountInput.value))||Number(amountInput.value)<0||Number(amountInput.value)+v>(me?.g||0))));
 amountInput.max=String(done?me.betAmount:me?.g||0);
 const remaining=s==='betting'?Math.max(0,c.closesAt-now()):0,sec=Math.ceil(remaining/1000);$('v763bar').style.width=(remaining/30000*100)+'%';$('v763bar').classList.toggle('urgent',sec>0&&sec<=5);$('v76status').classList.toggle('v763urgent',s==='betting'&&sec<=5);$('v76status').classList.toggle('v763ready',s==='betting');
 const headRace=s==='betting'||s==='waiting'?Math.min(10,(r?.race||0)+1):r?.race||1;$('raceNum').textContent=`RACE ${headRace} / 10`;$('phase').textContent=names[s];
 const settled=done&&me.paidRound===me.betRound&&!!data.roundResults?.[String(c.openedAt)]&&r?.roundId===c.openedAt;
 const cue=ready?cueFor(s,c,r,now()):null;if(takeCue(eventKey(),cue))playCue(cue);
 const rows=Object.entries(data.participants||{}).sort((a,b)=>b[1].g-a[1].g||a[0].localeCompare(b[0]));const rank=me?1+rows.filter(([,p])=>p.g>me.g).length:0;
 const stake=done?me.betAmount:Number(amountInput.value);
 const valid=done||(Number.isSafeInteger(stake)&&stake>0&&stake<=me?.g);
 const buttonLabel=settled?'정산 완료':done?'베팅 확정됨':'베팅 확정';
 if($('v76bet').textContent!==buttonLabel)$('v76bet').textContent=buttonLabel;
 metric('v76self',me?`${done&&!settled?'잔여':'보유'} 골드 · ${rank}위`:'참가 전',me?fmt(me.g)+'G':'—');
 metric('betChoice',done?'확정 베팅':'선택 · 베팅액',`${NAMES[selected]} · ${fmt(stake)}G`);
 $('v763selfresult').hidden=!settled;
 $('v76expected').hidden=settled;
 if(settled){
   const paid=credit(stake,selected,r.winner),net=paid-stake;
   metric('v763selfresult',`${paid?'당첨':'미당첨'} · 지급 ${fmt(paid)}G`,`순증감 ${net>0?'+':''}${fmt(net)}G`);
   $('v763selfresult').classList.toggle('won',paid>0);
 }else{
   metric('v76expected','예상 당첨금 (원금 포함)',valid?fmt(credit(stake,selected,selected))+'G':stake?'금액 확인':'—');
 }
 renderRanks(rows);
 finalPanel.hidden=s!=='finished';if(s==='finished'){const finalSig=JSON.stringify([eventKey(),user?.uid,rows.map(([id,p])=>[id,p.name,p.g]),data.roundResults]);if(finalPanel.dataset.sig!==finalSig){finalPanel.dataset.sig=finalSig;renderFinalScore(finalScoreView(data,user?.uid))}}else{finalPanel.dataset.sig='';finalPanel.replaceChildren()}

 historyDetail.hidden=s!=='finished';
 const h=$('v76history');
 const historyUid=me?user.uid:null;
 const hs=JSON.stringify([eventKey(),historyUid,data.roundResults]);
 if(hs!==historySig){
   historySig=hs;
   h.replaceChildren();
   for(const round of Object.values(data.roundResults||{}).sort((a,b)=>b.race-a.race)){
     const el=document.createElement('div');
     el.className='history-row';
     el.textContent=roundHistoryText(round,historyUid,data.event?.policy==='festival080');
     h.append(el);
   }
   if(!h.children.length)h.textContent='정산 완료된 경기가 없습니다.';
 }
 updateStats(s);$('v76error').textContent=err;
}
async function guarded(fn){if(busy||!connected||!offsetReady||!user)return;busy=true;err='';draw();try{await fn()}catch(e){statusError(e)}finally{busy=false;draw()}}
$('v76open').onclick=()=>guarded(async()=>{if(!admin)throw Error('관리자 권한 필요');const fresh=(await get(R())).val()||{},s=stateOf(fresh,now());if(!['ready','next'].includes(s))throw Error('이전 경기 정산 완료 후 가능합니다.');if(!Object.keys(fresh.participants||{}).length)throw Error('참가자가 없습니다.');if(s==='ready'&&!window.carpeAwardReady)throw Error('금일 분배 설정을 먼저 저장하세요.');const prev=fresh.roundClock?.openedAt??null,t=Math.floor(now());const tx=await runTransaction(R('roundClock'),old=>(old?.openedAt??null)===prev?{openedBy:user.uid,openedAt:t,closesAt:t+30000}:undefined,{applyLocally:false});if(!tx.committed)throw Error('다른 관리자가 이미 베팅창을 열었습니다.');});
$('v76start').onclick=()=>guarded(async()=>{if(!admin)throw Error('관리자 권한 필요');const fresh=(await get(R())).val()||{};if(stateOf(fresh,now())!=='waiting')throw Error('베팅 마감 후 시작할 수 있습니다.');const prev=fresh.racePreview?.id??null,c=fresh.roundClock,t=Math.floor(now()),v=makeRace(user.uid,t,c.openedAt,(fresh.racePreview?.race||0)+1,()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296);const tx=await runTransaction(R('racePreview'),old=>(old?.id??null)===prev?v:undefined,{applyLocally:false});if(!tx.committed)throw Error('이미 시작된 경기입니다.');});
$('v76bet').onclick=()=>guarded(async()=>{const c=data.roundClock,uid=user.uid,dog=Number($('v76dog').value),amount=Number($('v76amount').value);if(state()!=='betting'||!Number.isSafeInteger(amount)||amount<1||!Number.isInteger(dog)||dog<0||dog>5)throw Error('베팅 시간 및 금액을 확인하세요.');if(amount>(data.participants?.[uid]?.g??0))throw Error('잔액이 부족합니다.');
 if(!confirm(`${NAMES[dog]} · ${fmt(amount)}G 베팅을 확정할까요?`))return;
 if(state()!=='betting'||data.roundClock?.openedAt!==c.openedAt)throw Error('베팅이 마감되었습니다.');
 const tx=await runTransaction(R('participants/'+uid),p=>!p||p.betRound===c.openedAt||!Number.isSafeInteger(p.g)||p.g<amount?undefined:{...p,g:p.g-amount,betRound:c.openedAt,betDog:dog,betAmount:amount},{applyLocally:false});if(!tx.committed)throw Error('이미 베팅했거나 잔액이 부족합니다.');});
$('v76amount').oninput=draw;$('v76dog').onchange=draw;$('v76retry').onclick=()=>{lastTry=0;settle()};
async function settle(){if(!admin||!connected||!offsetReady||settling||state()!=='settling'||Date.now()-lastTry<3000)return;lastTry=Date.now();settling=true;draw();try{const fresh=(await get(R())).val()||{};if(stateOf(fresh,now())!=='settling')return;const r=fresh.racePreview,c=fresh.roundClock,round=c.openedAt,key=String(round),entries=Object.entries(fresh.participants||{}).filter(([,p])=>p.betRound===round);for(const [uid] of entries){const tx=await runTransaction(R('participants/'+uid),p=>{if(!p||p.betRound!==round||p.paidRound===round)return;const add=credit(p.betAmount,p.betDog,r.winner);if(!Number.isSafeInteger(p.g+add))throw Error('G 범위 초과');return {...p,g:p.g+add,paidRound:round}},{applyLocally:false});if(!tx.committed&&tx.snapshot.val()?.paidRound!==round)throw Error('참가자 정산 실패: '+uid);}
 const check=(await get(R())).val()||{};if(check.roundClock?.openedAt!==round||check.racePreview?.id!==r.id||!check.event)throw Error('이벤트가 변경되었습니다.');if(Object.values(check.participants||{}).some(p=>p.betRound===round&&p.paidRound!==round))throw Error('미정산 참가자가 있습니다.');const bets={};
 for(const [uid,p] of Object.entries(check.participants||{})){
   if(p.betRound===round)bets[uid]={dog:p.betDog,amount:p.betAmount,gain:credit(p.betAmount,p.betDog,r.winner),balance:p.g};
 }
 const count=Object.keys(bets).length;const tx=await runTransaction(R('roundResults/'+key),old=>old?undefined:{roundId:round,race:r.race,winner:r.winner,count,...(fresh.event.policy==='festival080'&&count?{bets}:{}),at:Math.floor(now())},{applyLocally:false});if(!tx.committed&&tx.snapshot.val()?.roundId!==round)throw Error('정산 기록 저장 실패');err='';}catch(e){statusError(e)}finally{settling=false;draw()}}
function receive(v){
 data=v||{};const ek=eventKey();
 if(ek!==seenEvent){amountInput.value='0';$('v76dog').value='0';seenEvent=ek;seen='';seenClock=null;auto=false;autoKey='';window.carpeResetLocalPreview?.()}
 const r=data.racePreview,c=data.roundClock;
 if((c?.openedAt??null)!==seenClock){seenClock=c?.openedAt??null;if(!r||r.roundId!==seenClock){window.carpeResetLocalPreview?.();seen='';}}
 const valid=!!data.event&&!!c&&!!r&&isValidRacePreview(r)&&r.roundId===c.openedAt&&r.startedAt>=c.closesAt;
 if(!valid){if(seen)window.carpeResetLocalPreview?.();seen='';}
 else if(r.id!==seen&&offsetReady){seen=r.id;window.carpeStartSharedPreview?.(r);}
 draw();settle();
}
function syncParentRole(identity=parentIdentity){parentIdentity=identity||null;admin=!!(user&&parentIdentity?.admin===true&&parentIdentity.uid&&parentIdentity.uid===user.uid);draw();settle()}
window.addEventListener('carpe-race-parent-identity-v0781',e=>syncParentRole(e.detail));
onAuthStateChanged(auth,async u=>{const generation=++authGen;off.forEach(f=>f());off=[];user=u;admin=false;auto=false;autoKey='';data={};connected=false;offsetReady=false;seen='';seenClock=null;seenEvent='';err='';window.carpeResetLocalPreview?.();draw();if(!u)return;off.push(onValue(ref(db,'.info/connected'),s=>{connected=s.val()===true;if(!connected){auto=false;autoKey=''}draw()}),onValue(ref(db,'.info/serverTimeOffset'),s=>{offset=Number(s.val())||0;offsetReady=true;receive(data)}),onValue(R(),s=>receive(s.val()),statusError));if(generation===authGen){admin=!!(parentIdentity?.admin===true&&parentIdentity.uid&&parentIdentity.uid===u.uid);draw();settle()}});setInterval(()=>{draw();settle();updateAuto(state())},500);
