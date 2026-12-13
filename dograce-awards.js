import {getApps,getApp,initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getDatabase,ref,get,onValue,runTransaction,set} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';
import {firebaseConfig} from './config.js';
import {stateOf,csvCell,roundHistoryText} from './dograce-v076-core.js?v=0800';
import {archiveList,deliverySummary,giftEntries,archiveCsvRows} from './dograce-archive-core.js?v=0800';
import {FESTIVAL,BASE_POINTS,startingGold,normalizeConfig,allocate,randomIndex,share} from './dograce-awards-core.js?v=0800';
const app=getApps().length?getApp():initializeApp(firebaseConfig),db=getDatabase(app),auth=getAuth(app),$=id=>document.getElementById(id),fmt=n=>Number(n).toLocaleString('ko-KR'),R=p=>ref(db,'dogRaceAwardsV1/'+p),raceRef=ref(db,'dogRaceV071');
const panel=document.createElement('section');panel.className='panel awardPanel';panel.innerHTML='<h2>금일 길드 분배 내역</h2><div id="awardSummary"></div><p id="awardBudgetWarning" role="status" hidden></p><details id="awardEditor" hidden><summary>관리자 분배 설정</summary><label>기본 분배 포인트<input id="awardBase" type="number" min="0" step="1" value="0"></label><h3>찬조금</h3><div id="awardCash"></div><button id="awardAddCash" type="button">+ 찬조금</button><h3>찬조품</h3><div id="awardGifts"></div><button id="awardAddGift" type="button">+ 찬조품</button><div id="awardDraft" role="status" class="awardDraft"></div><button id="awardSave" type="button">분배 설정 저장</button></details><p id="awardStatus" class="muted" role="status"></p><button id="awardFinalize" hidden>최종 결과 확정</button><div id="awardFinal"></div><button id="awardCSV" hidden>분배표 CSV 저장</button>';$('sharedMiddle').prepend(panel);
const notice=document.createElement('details');notice.id='awardNotice';notice.className='awardNotice';notice.hidden=true;
const noticeTitle=document.createElement('summary'),noticeBody=document.createElement('div');noticeBody.className='systemNoticeBody';notice.append(noticeTitle,noticeBody);$('sharedMiddle').append(notice);
const roundNotice=document.createElement('details');roundNotice.className='awardNotice roundNotice';roundNotice.hidden=true;
const roundTitle=document.createElement('summary'),roundBody=document.createElement('div');roundBody.className='systemNoticeBody';roundNotice.append(roundTitle,roundBody);notice.after(roundNotice);
const resultNotice=document.createElement('details');resultNotice.className='awardNotice';resultNotice.id='awardResultNotice';resultNotice.hidden=true;const resultTitle=document.createElement('summary'),resultBody=document.createElement('div');resultBody.className='systemNoticeBody';resultNotice.append(resultTitle,resultBody);roundNotice.after(resultNotice);let resultNoticeSig='',roundSig='',noticeEvent='',seenStart='';
const raceNames=['PSYCHO','ALL SATURDAYS','THE NORMAN','T-REX','NICE TUFT','BALOO'];
function showRoundNotice(){const rows=Object.values(data.roundResults||{}).filter(r=>Number.isInteger(r.race)&&r.race>=1&&r.race<=10&&raceNames[r.winner]).sort((a,b)=>b.race-a.race);const sig=JSON.stringify([key,rows]);if(sig===roundSig)return;roundSig=sig;roundNotice.hidden=!key||!rows.length;roundBody.replaceChildren();if(roundNotice.hidden){roundNotice.open=false;return}roundTitle.textContent=`🏁 ${rows[0].race}회차 · ${raceNames[rows[0].winner]} 우승`;for(const r of rows)line(roundBody,`${r.race}회차 · ${raceNames[r.winner]} 우승 · 정산 완료`);}
function showResultNotice(final){const sig=final&&key?key+':'+String(final.at):'';if(sig===resultNoticeSig)return;resultNoticeSig=sig;resultBody.replaceChildren();resultNotice.hidden=!sig;resultNotice.open=false;if(!sig)return;resultTitle.textContent='♛ SYSTEM · 최종 시상 결과 확정';line(resultBody,`10경기 종료 · 참가 ${Object.keys(final.rows||{}).length}명 · 찬조품 ${Object.keys(final.draws||{}).length}건`);if(final.unallocated)line(resultBody,'미분배 금액 확인 필요');line(resultBody,'금일 길드 분배 내역의 최종 결과표를 확인해 주세요.');}
let user=null,admin=false,parentIdentity=window.carpeParentIdentity||null,data={},record={},key='',off=[],offAward=null,generation=0,saving=false,dirty=false,lastSig='',lastFinal='',lastNotice='';
let online=false,clockReady=false,archiveOff=null,archiveRecord={},archiveKey='',archiveGeneration=0;
function line(parent,txt,tag='div'){const el=document.createElement(tag);el.textContent=txt;parent.append(el);return el}
function row(kind,v={}){const div=document.createElement('div');div.className='awardRow';const fields=kind==='cash'?[['name','찬조자','text'],['amount','포인트','number']]:[['name','찬조자','text'],['item','품목','text'],['qty','1회 수량','number'],['count','추첨 횟수','number']];for(const [k,p,type] of fields){const e=document.createElement('input');e.name=k;e.placeholder=p;e.setAttribute('aria-label',p);e.type=type;e.value=v[k]??(type==='number'?'1':'');if(type==='number'){e.min='1';e.step='1'}div.append(e)}const b=line(div,'삭제','button');b.type='button';b.onclick=()=>{div.remove();markDirty()};$(kind==='cash'?'awardCash':'awardGifts').append(div)}
function formList(id){return Array.from($(id).children,e=>Object.fromEntries(Array.from(e.querySelectorAll('input'),i=>[i.name,i.value])))}
function fill(c){$('awardBase').value=c?.base??0;$('awardCash').replaceChildren();$('awardGifts').replaceChildren();Object.values(c?.cash||{}).forEach(x=>row('cash',x));Object.values(c?.gifts||{}).forEach(x=>row('gift',x));dirty=false}
function status(s){const el=$('awardStatus');el.title=String(s||'');el.textContent=/permission.denied/i.test(String(s))?'분배 데이터 접근 권한을 확인해 주세요. (관리자: Firebase 규칙 및 현재 이벤트 확인)':s}
function readDraft(){return normalizeConfig({base:$('awardBase').value,cash:formList('awardCash'),gifts:formList('awardGifts')})}
function updateDraft(){const box=$('awardDraft');box.replaceChildren();let valid=false;try{const c=readDraft();valid=true;line(box,`합계 ${fmt(c.total)}P · 찬조품 ${c.gifts.reduce((n,g)=>n+g.count,0)}건`,'strong');line(box,dirty?'변경 사항 저장 후 첫 경기 시작 가능':record.config?'저장된 분배 설정':'분배 설정을 저장하세요.')}catch(e){line(box,e.message)}$('awardSave').disabled=!valid||saving||!online||!admin||!key||!!data.roundClock;for(const e of $('awardEditor').querySelectorAll('input,button:not(#awardSave)'))e.disabled=saving||!!data.roundClock;let storedValid=false;try{if(record.config){const required=Object.keys(data.participants||{}).length*BASE_POINTS;storedValid=data.event?.policy!==FESTIVAL||normalizeConfig(record.config).total>=required;if(!storedValid)line(box,`기본 보상 재원 부족 · 최소 ${fmt(required)}P 필요`)}}catch{}window.carpeAwardReady=storedValid&&!!key&&!dirty&&!saving&&online;}
function markDirty(){dirty=true;updateDraft()}
$('awardEditor').addEventListener('input',markDirty);$('awardAddCash').onclick=()=>{row('cash');markDirty()};$('awardAddGift').onclick=()=>{row('gift');markDirty()};
$('awardSave').onclick=async()=>{if(!admin||!online||!key||data.roundClock||saving)return;const id=key,gen=generation;saving=true;updateDraft();try{const c=readDraft();await set(R(id+'/config'),{base:c.base,cash:c.cash,gifts:c.gifts,...(data.event?.policy===FESTIVAL?{total:c.total}:{})});if(key===id&&gen===generation){record={...record,config:c};dirty=false;lastSig='';status('분배 설정 저장 완료')}}catch(e){if(gen===generation&&id===key)status(e.message)}finally{saving=false;render()}};
function showNotice(c){const started=!!data.roundClock;const sig=JSON.stringify([user?.uid,key,started,c]);if(sig===lastNotice)return;lastNotice=sig;noticeBody.replaceChildren();notice.hidden=!user;const eventToken=user?.uid+':'+key;if(eventToken!==noticeEvent){noticeEvent=eventToken;notice.open=true;roundNotice.open=false;seenStart=''}if(!user)return;noticeTitle.textContent=started?'📢 경기 규칙 · 시작 안내':'📢 경기 규칙';if(started&&key&&seenStart!==eventToken){seenStart=eventToken;try{const storageKey='carpe-notice-start:'+eventToken;if(!sessionStorage.getItem(storageKey)){notice.open=true;sessionStorage.setItem(storageKey,'1')}}catch{notice.open=true}}
const metrics=line(noticeBody,'','div');metrics.className='ruleMetrics';
 for(const [label,value] of [['경기 수','10경기'],['베팅','30초'],['경주','25초']]){
   const stat=line(metrics,'','div');line(stat,label,'small');line(stat,value,'strong');
 }
 line(noticeBody,'첫 경기 전 참가 신청 → 강아지 선택 → 금액 확정');
 const more=line(noticeBody,'','details');line(more,'보상·배당 규칙','summary');
 line(more,`참가 시 ${fmt(startingGold(data.event||{policy:FESTIVAL}))}G · 경기당 베팅 1회. 카드에서 배당률을 확인하세요.`);
 line(more,(!data.event||data.event.policy===FESTIVAL?'전원 기본 2,000P + 잔여 포인트의 최종 골드 비율 배분. 전원 0G이면 균등 분배.':'최종 골드 비율로 포인트 분배.')+' 찬조품은 전원 추첨하며 한 순환 내 중복을 제외합니다.');
 if(c){
   line(more,`기본 ${fmt(c.base)}P · 찬조 ${fmt(c.total-c.base)}P`);
   c.cash.forEach(x=>line(more,`${x.name} · ${fmt(x.amount)}P`));
   c.gifts.forEach(x=>line(more,`${x.name} · ${x.item} ${fmt(x.qty)}개 × ${x.count}회`));
 }
 line(more,'무료 참가 · 경기 점수 G는 별도 지급 수단이 아닙니다.');}
let boardSignature='',lastCeremony='';
function render(){let c=null;try{if(record.config)c=normalizeConfig(record.config)}catch(e){status(e.message)}const locked=!!data.roundClock; archivePanel.hidden=!admin;$('awardEditor').hidden=!admin||!data.event||locked;const summary=$('awardSummary'),sig=JSON.stringify([key,c,locked]);if(sig!==lastSig){lastSig=sig;summary.replaceChildren();line(summary,c?`총 ${fmt(c.total)}P`:'분배 설정 대기','strong');if(c){const detail=document.createElement('details');detail.className='compact-details';line(detail,`찬조품 ${c.gifts.reduce((n,g)=>n+g.count,0)}건 · 상세 보기`,'summary');summary.append(detail);line(detail,`기본 ${fmt(c.base)}P · 찬조 ${fmt(c.total-c.base)}P`);c.cash.forEach(x=>line(detail,`${x.name} · ${fmt(x.amount)}P`));c.gifts.forEach(x=>line(detail,`${x.name} · ${x.item} ${fmt(x.qty)}개 × ${x.count}회`));if(locked)line(detail,'경기 시작 · 분배 설정 잠금')}if(!dirty)fill(c)}updateDraft();showNotice(c);showRoundNotice();const final=record.result;
 panel.hidden=!admin&&!final;
 const required=Object.keys(data.participants||{}).length*BASE_POINTS;
 const shortfall=data.event?.policy===FESTIVAL && required>(c?.total||0);
 $('awardBudgetWarning').hidden=!admin||!shortfall||locked;
 if(shortfall)$('awardBudgetWarning').textContent=`첫 경기 시작에 ${fmt(required)}P가 필요합니다. 분배 설정에서 ${fmt(required-(c?.total||0))}P를 추가하세요.`;

 document.body.classList.toggle('ceremony',!!final);
 if(sig!==boardSignature){
   boardSignature=sig;
   if($('ledTotal').dataset.value!==String(c?.total??''))festivalNumber($('ledTotal'),c?.total);
   const gifts=c?.gifts.map(g=>g.item+' × '+fmt(g.qty*g.count)+' · '+g.name).join('　')||'등록된 찬조품 없음';
   if($('ledGifts').textContent!==gifts){$('ledGifts').textContent=gifts;festivalPulse($('ledGifts'))}
 }
 showResultNotice(final);const finished=stateOf(data,Date.now()+offset)==='finished';$('awardFinalize').hidden=!admin||!finished||!!final;$('awardFinalize').disabled=!online||saving;$('awardCSV').hidden=!admin||!final;const fs=JSON.stringify([key,user?.uid,final,record.paid,record.giftPaid,admin,online]);if(fs===lastFinal)return;lastFinal=fs;const box=$('awardFinal');
 const historyOwner=JSON.stringify([key,user?.uid]);
 const keepHistoryOpen=box.dataset.historyOwner===historyOwner&&box.querySelector('.personalHistory')?.open;
 box.dataset.historyOwner=historyOwner;
 box.replaceChildren();if(!final)return;line(box,'CARPE DIEM 최종 시상식','h2');
 const total=line(box,'','strong');total.className='ceremonyTotal';if(lastCeremony===key)total.textContent=fmt(final.total)+' P';else festivalNumber(total,final.total);lastCeremony=key;
 line(box,`참가 ${Object.keys(final.rows||{}).length}명`+(final.policy===FESTIVAL?` · 기본 보상 ${fmt(final.baseTotal)}P · 잔여 분배 ${fmt(final.shareTotal)}P`:''));
 const podium=line(box,'','div');podium.className='festivalPodium';
 for(const row of Object.values(final.rows||{}).filter(p=>p.rank<=3)){
   const medal=line(podium,'','div');line(medal,`${row.rank}위`,'small');line(medal,row.name,'strong');line(medal,fmt(row.points)+' P');
 }
 if(final.unallocated)line(box,`미분배 ${fmt(final.unallocated)}P · 전체 G가 0이므로 관리자 확인 필요`);const table=document.createElement('table');table.className='awardTable';const header=document.createElement('tr');['순위','닉네임','최종 G','골드 비율',...(final.policy===FESTIVAL?['기본 P','잔여 P']:[]),'지급 P','지급 상태'].forEach(x=>line(header,x,'th'));table.append(header);Object.values(final.rows||{}).forEach(p=>{const tr=document.createElement('tr');[p.rank,p.name,fmt(p.g),share(p.g,final.totalG),...(final.policy===FESTIVAL?[fmt(p.basePoints),fmt(p.sharePoints)]:[]),fmt(p.points)].forEach(x=>line(tr,String(x),'td'));if(p.uid===user?.uid)tr.className='myAward';const td=document.createElement('td');if(p.points>0)deliveryCheck(td,key,'paid/'+p.uid,record.paid?.[p.uid]===true);else td.textContent='—';tr.append(td);table.append(tr)});box.append(table);
 const self=Object.values(final.rows||{}).find(p=>p.uid===user?.uid);
 if(self){
   line(box,`내 최종 결과 · ${self.rank}위 · ${fmt(self.g)}G · ${fmt(self.points)}P`,'strong');
   const history=line(box,'','details');
   history.className='personalHistory';
   history.open=!!keepHistoryOpen;
   line(history,'내 골드·포인트 내역','summary');
   const initial=startingGold(final),delta=self.g-initial;
   line(history,`시작 ${fmt(initial)}G → 최종 ${fmt(self.g)}G · 순증감 ${delta>0?'+':''}${fmt(delta)}G`);
   if(final.policy===FESTIVAL){
     line(history,`기본 보상 ${fmt(self.basePoints)}P + 잔여 배분 ${fmt(self.sharePoints)}P = 배정 ${fmt(self.points)}P`);
   }
   const paid=record.paid?.[self.uid]===true;
   line(history,`지급 완료 ${fmt(paid?self.points:0)}P · 지급 대기 ${fmt(paid?0:self.points)}P`);
   for(const round of Object.values(final.rounds||data.roundResults||{}).sort((a,b)=>a.race-b.race)){
     line(history,roundHistoryText(round,self.uid,final.policy===FESTIVAL),'p');
   }
 }
 line(box,'🎁 찬조품 추첨 결과','h3');renderGiftChecks(box,key,record);renderDelivery(box,record);festivalCelebrate(box,'ceremony:'+key)}
let offset=0;
async function finalize(){if(!admin||!online||!clockReady||!key||saving||record.result||stateOf(data,Date.now()+offset)!=='finished')return;const k=key,gen=generation;saving=true;try{const fresh=(await get(raceRef)).val()||{};if(String(fresh.event?.at)!==k||stateOf(fresh,Date.now()+offset)!=='finished'||new Set(Object.values(fresh.roundResults||{}).map(x=>x.race)).size!==10)throw Error('10경기 정산 완료 확인 필요');const cfg=(await get(R(k+'/config'))).val();if(!cfg)throw Error('분배 설정 없음');if(gen!==generation||key!==k||!online||!admin)throw Error('연결 또는 이벤트 변경 · 다시 확인하세요.');const result=allocate(cfg,fresh.participants,randomIndex,fresh.event.policy);
 if(fresh.event.policy===FESTIVAL)result.rounds=fresh.roundResults;
 const tx=await runTransaction(R(k+'/result'),old=>old?undefined:{...result,at:Math.floor(Date.now()+offset)},{applyLocally:false});if(!tx.committed&&!tx.snapshot.exists())throw Error('최종 결과 저장 실패');if(gen===generation&&key===k)status(tx.committed?'최종 결과 저장 완료':'이미 확정된 결과를 유지합니다.')}catch(e){status(e.message)}finally{saving=false;render()}}
$('awardFinalize').onclick=finalize;$('awardCSV').onclick=()=>{if(admin)exportArchive(record,key)};

const archivePanel=document.createElement('section');archivePanel.className='panel awardPanel';archivePanel.hidden=true;archivePanel.innerHTML='<h2>지난 시상 결과 · 관리자</h2><button type="button" id="archiveLoad">지난 이벤트 목록 불러오기</button><select id="archiveSelect" aria-label="지난 이벤트 선택" hidden></select><p id="archiveStatus" role="status" class="muted"></p><div id="archiveBody"></div><button type="button" id="archiveCSV" hidden>과거 결과 CSV 저장</button>';$('sharedMiddle').append(archivePanel);const archiveDetail=document.createElement('details');archiveDetail.className='compact-details';const archiveTitle=document.createElement('summary');archiveTitle.textContent='지난 시상 결과';archiveDetail.append(archiveTitle);while(archivePanel.firstChild)archiveDetail.append(archivePanel.firstChild);archivePanel.append(archiveDetail);
function renderDelivery(parent,rec){const s=deliverySummary(rec);line(parent,`포인트 지급 ${s.pointsDone}/${s.pointsDue} · 찬조품 지급 ${s.giftsDone}/${s.giftsDue}`,'strong')}
function deliveryCheck(parent,event,path,checked,disabled=false){if(!admin){line(parent,checked?'완료':'대기');return}const check=document.createElement('input');check.type='checkbox';check.setAttribute('aria-label','지급 완료');check.checked=checked;check.disabled=!admin||!online||disabled;check.onchange=async()=>{const previous=!check.checked;check.disabled=true;try{if(!admin||!online)throw Error('관리자 연결 필요');await set(R(event+'/'+path),check.checked)}catch(e){check.checked=previous;status(e.message);$('archiveStatus').textContent=e.message}finally{check.disabled=!admin||!online||disabled}};parent.append(check)}
function renderGiftChecks(parent,event,rec){for(const g of giftEntries(rec)){const row=line(parent,`${g.item} ${fmt(g.qty)}개 · ${g.name} (찬조: ${g.donor}) `);deliveryCheck(row,event,'giftPaid/'+g.id,g.paid)}}
function closeArchive(){archiveGeneration++;archiveOff?.();archiveOff=null;archiveRecord={};archiveKey='';$('archiveSelect').replaceChildren();$('archiveSelect').hidden=true;$('archiveStatus').textContent='';$('archiveBody').replaceChildren();$('archiveCSV').hidden=true}
function renderArchive(){const parent=$('archiveBody');parent.replaceChildren();const f=archiveRecord.result;$('archiveCSV').hidden=!admin||!f;if(!admin||!f)return;line(parent,`총 ${fmt(f.total)}P · ${new Date(f.at||Number(archiveKey)).toLocaleString('ko-KR')}`,'strong');if(f.unallocated)line(parent,`미분배 ${fmt(f.unallocated)}P`);const table=document.createElement('table');table.className='awardTable';const header=document.createElement('tr');['순위','닉네임','G','분배 P','지급'].forEach(x=>line(header,x,'th'));table.append(header);for(const p of Object.values(f.rows||{})){const tr=document.createElement('tr');[p.rank,p.name,fmt(p.g),fmt(p.points)].forEach(x=>line(tr,String(x),'td'));const td=document.createElement('td');if(p.points>0)deliveryCheck(td,archiveKey,'paid/'+p.uid,archiveRecord.paid?.[p.uid]===true);else td.textContent='—';tr.append(td);table.append(tr)}parent.append(table);line(parent,'찬조품 지급 내역','h3');renderGiftChecks(parent,archiveKey,archiveRecord);renderDelivery(parent,archiveRecord)}
$('archiveLoad').onclick=async()=>{if(!admin||!online)return;closeArchive();const gen=archiveGeneration,authGen=generation;$('archiveStatus').textContent='목록 확인 중';try{const snap=await get(R(''));if(gen!==archiveGeneration||authGen!==generation||!admin)return;const list=archiveList(snap.val(),key),select=$('archiveSelect');if(!list.length){$('archiveStatus').textContent='지난 확정 이벤트 없음';return}for(const a of list){const opt=document.createElement('option');opt.value=a.id;opt.textContent=`${new Date(a.at).toLocaleString('ko-KR')} · ${fmt(a.total)}P · ${a.count}명`;select.append(opt)}select.hidden=false;$('archiveStatus').textContent=`${list.length}개 이벤트`;select.onchange=()=>openArchive(select.value);openArchive(select.value)}catch(e){if(gen===archiveGeneration)$('archiveStatus').textContent=e.message}};
function openArchive(id){archiveOff?.();archiveKey=id;archiveRecord={};renderArchive();archiveOff=onValue(R(id),snap=>{if(!admin||archiveKey!==id)return;archiveRecord=snap.val()||{};renderArchive()},e=>$('archiveStatus').textContent=e.message)}
function exportArchive(rec,id){const rows=archiveCsvRows(rec);if(!rows.length)return;const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='CARPE_DIEM_AWARDS_'+id+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
$('archiveCSV').onclick=()=>{if(admin)exportArchive(archiveRecord,archiveKey)};

function syncParentRole(identity=parentIdentity){parentIdentity=identity||null;admin=!!(user&&parentIdentity?.admin===true&&parentIdentity.uid&&parentIdentity.uid===user.uid);render()}
window.addEventListener('carpe-race-parent-identity-v0781',e=>syncParentRole(e.detail));
onValue(ref(db,'.info/serverTimeOffset'),s=>{offset=Number(s.val())||0;clockReady=true});onValue(ref(db,'.info/connected'),s=>{online=s.val()===true;render();renderArchive()});
onAuthStateChanged(auth,async u=>{const gen=++generation;off.forEach(f=>f());off=[];offAward?.();offAward=null;closeArchive();user=u;admin=false;key='';record={};data={};dirty=false;render();if(!u)return;admin=!!(parentIdentity?.admin===true&&parentIdentity.uid&&parentIdentity.uid===u.uid);off.push(onValue(raceRef,s=>{data=s.val()||{};const k=data.event?String(data.event.at):String(data.lastFinal||'');if(k!==key){offAward?.();key=k;record={};dirty=false;lastSig='';lastFinal='';if(k)offAward=onValue(R(k),v=>{if(key!==k||gen!==generation)return;record=v.val()||{};render()},e=>status(e.message))}render()},e=>status(e.message)));render()});

// Only the authenticated admin finalizes, with a retry interval; result is write-once.
let lastFinalize=0;setInterval(()=>{if(admin&&online&&clockReady&&key&&record.config&&!record.result&&!saving&&stateOf(data,Date.now()+offset)==='finished'&&Date.now()-lastFinalize>5000){lastFinalize=Date.now();finalize()}},1000);
