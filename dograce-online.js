import {recentGiftWinners} from './dograce-archive-core.js?v=0800';
import {startingGold,FESTIVAL} from './dograce-awards-core.js?v=0800';
import {initializeApp,getApps,getApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getDatabase,ref,onValue,get,set,onDisconnect,serverTimestamp,runTransaction,push,query,orderByChild,limitToLast,increment,update} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';
import {firebaseConfig} from './config.js';
import {stateOf} from './dograce-v076-core.js?v=0800';
import {resetAllowed} from './dograce-admin-core.js?v=0773';
const app=getApps().length?getApp():initializeApp(firebaseConfig),auth=getAuth(app),db=getDatabase(app),base='dogRaceV071';
let user=null,admin=false,parentIdentity=window.carpeParentIdentity||null,nickname='',event=null,roundClock=null,sharedState={},participants={},presence={},unsubscribe=[],connected=false,authGeneration=0,presenceGeneration=0,serverOffset=0,serverReady=false;
const $=id=>document.getElementById(id);
const box=document.createElement('div');box.className='panel';box.id='onlineLobby';box.style.cssText='margin:8px;border:1px solid #b99555;padding:12px';
box.innerHTML='<div class="row"><h2>🏁 참가 현황</h2><span id="onlineStatus" class="muted">로그인 확인 중…</span></div><div class="controls"><button id="createEvent" hidden>이벤트 방 생성</button><button id="resetOnlineEvent" hidden>이벤트 중단</button><button id="joinEvent" disabled>참가 대기</button></div><div class="notice" id="onlineNotice">첫 경기 전까지 참가 가능</div><div id="onlineCountSummary" aria-label="참가 현황"><div><strong id="lobbyTotal">0</strong>참가자</div><div><strong id="lobbyOnline">0</strong>접속</div><div><strong id="lobbyOffline">0</strong>미접속</div></div><div class="rank-scroll" id="onlinePlayers" style="height:135px;margin-top:8px"></div>';
document.getElementById('sharedMiddle').prepend(box);
const membersDetail=document.createElement('details');membersDetail.className='compact-details';const membersTitle=document.createElement('summary');membersTitle.textContent='참가자 목록';$('onlinePlayers').before(membersDetail);membersDetail.append(membersTitle,$('onlinePlayers'));
const giftHistory=document.createElement('details');
giftHistory.id='recentGiftWinners';
giftHistory.className='compact-details';
const giftTitle=document.createElement('summary');
const giftList=document.createElement('ul');
giftHistory.append(giftTitle,giftList);
membersDetail.after(giftHistory);
let giftSignature;
function renderRecentGifts(){
 const saved=sharedState.recentGifts;
 const items=user&&event&&(!sharedState.lastFinal||saved?.eventAt===sharedState.lastFinal)?Object.values(saved?.items||{}):[];
 const signature=JSON.stringify(items);
 if(signature===giftSignature)return;
 giftSignature=signature;
 giftHistory.hidden=!items.length;
 giftHistory.open=false;
 giftTitle.textContent=`직전 시상식 · 최근 찬조품 당첨 ${items.length}건`;
 giftList.replaceChildren();
 for(const gift of items){
   const li=document.createElement('li');
   li.textContent=`${gift.name} · ${gift.item} ${gift.qty.toLocaleString('ko-KR')}개`;
   giftList.append(li);
 }
}
const lobbyAdmin=document.createElement('details');lobbyAdmin.className='compact-details';lobbyAdmin.hidden=true;const lobbyTitle=document.createElement('summary');lobbyTitle.textContent='이벤트 관리';const lobbyControls=box.querySelector('.controls');lobbyControls.before(lobbyAdmin);const adminRow=document.createElement('div');adminRow.className='controls';adminRow.append($('createEvent'),$('resetOnlineEvent'));lobbyAdmin.append(lobbyTitle,adminRow);
const eventStatus=document.createElement('div');
const backupList=document.createElement('div');
backupList.id='eventBackupList';
lobbyAdmin.prepend(lobbyTitle,eventStatus);
lobbyAdmin.append(backupList);
let ending=false;
const archivePrefix=uid=>`carpe:race:${firebaseConfig.projectId}:${uid}:`;
const eventFields=['event','participantCount','participants','nicknameClaims','roundClock','racePreview','roundResults'];
function eventSnapshot(data){
 return Object.fromEntries(eventFields.map(field=>[field,data[field]??null]));
}
function downloadBackup(key){
 if(!admin||!user||!key.startsWith(archivePrefix(user.uid)))return;
 const json=localStorage.getItem(key);
 if(!json)throw Error('이 브라우저에서 백업을 찾지 못했습니다.');
 const a=document.createElement('a');
 a.download='CARPE_DIEM_event_'+JSON.parse(json).event.at+'.json';
 a.href=URL.createObjectURL(new Blob([json],{type:'application/json'}));
 document.body.append(a);
 a.click();
 a.remove();
 setTimeout(()=>URL.revokeObjectURL(a.href),1500);
}
function listBackups(){
 backupList.replaceChildren();
 if(!admin||!user)return;
 try{
   const prefix=archivePrefix(user.uid);
   for(const key of Object.keys(localStorage).filter(k=>k.startsWith(prefix)).sort().reverse()){
     const at=Number(key.slice(prefix.length).split('-')[0]);
     const button=document.createElement('button');
     button.textContent=`로컬 백업 · ${new Date(at).toLocaleString('ko-KR')} · JSON 저장`;
     button.onclick=()=>{try{downloadBackup(key)}catch(e){alert(e.message)}};
     backupList.append(button);
   }
 }catch{backupList.textContent='브라우저 저장소에 접근할 수 없습니다.'}
}
function saveBackup(snapshot,awards,uid){
 const savedAt=Date.now();
 const key=archivePrefix(uid)+snapshot.event.at+'-'+savedAt;
 const json=JSON.stringify({...snapshot,awards,savedAt,projectId:firebaseConfig.projectId});
 try{
   localStorage.setItem(key,json);
   if(localStorage.getItem(key)!==json)throw Error();
 }catch{throw Error('로컬 백업 검증 실패. 브라우저 저장 권한과 여유 공간을 확인하세요.')}
 listBackups();
 return key;
}
// Local race controls are for authenticated admin rehearsal only.
function applyRole(){
  document.body.classList.toggle('race-parent-admin',admin);lobbyAdmin.hidden=!admin;listBackups();
  const ids=['raceAdminPanel','racePrizePanel','demoBtn'];
  for(const id of ids){const el=$(id);if(el)el.hidden=!admin;}
  for(const id of ['betBtn','amount']){const el=$(id);if(el&&!admin){el.disabled=true;el.title='공용 베팅은 다음 버전에서 제공됩니다';}}
  const note=$('message');if(note&&!admin)note.textContent='공용 경주 진행 상태는 상단 패널에서 확인하세요.';
}
function syncParentRole(identity=parentIdentity){
  parentIdentity=identity||null;
  admin=!!(user&&parentIdentity?.admin===true&&parentIdentity.uid&&parentIdentity.uid===user.uid);
  applyRole();render();
}
window.addEventListener('carpe-race-parent-identity-v0781',e=>syncParentRole(e.detail));
// Existing local race script may re-render buttons; block actions for non-admin users.
for(const id of ['openBtn','startBtn','nextBtn','resetBtn','prizeBtn','demoBtn','betBtn']){
 const el=$(id);if(el)el.addEventListener('click',e=>{if(!admin){e.stopImmediatePropagation();e.preventDefault();}},true);
}
const status=s=>$('onlineStatus').textContent=s;
const safeName=s=>String(s||'길드원').trim().slice(0,16);
function render(){renderRecentGifts();const entries=Object.entries(participants||{}),now=Date.now()+serverOffset;$('joinEvent').disabled=!connected||!serverReady||!user||!event||!!roundClock||!!participants[user.uid];const state=stateOf(sharedState,now);
 $('createEvent').disabled=ending||!connected||!serverReady||!!event;
 $('resetOnlineEvent').disabled=ending||!connected||!serverReady||!event||!resetAllowed(state);
 $('resetOnlineEvent').textContent=state==='finished'?'이벤트 종료':'백업 후 중단';
 eventStatus.textContent=event?`ID ${event.at} · ${Object.keys(sharedState.roundResults||{}).length}/10경기 완료`:'새 이벤트 생성 대기';
 $('joinEvent').textContent=user&&participants[user.uid]?'✓ 참가 완료':!event?'이벤트 대기':roundClock?'참가 신청 마감':`참가 신청 · ${startingGold(event).toLocaleString()}G`;$('onlineNotice').hidden=!!(user&&participants[user.uid]);const onlineCount=entries.filter(([uid])=>presence[uid]&&typeof presence[uid].at==='number'&&now-presence[uid].at<90000).length;$('lobbyTotal').textContent=entries.length;$('lobbyOnline').textContent=onlineCount;$('lobbyOffline').textContent=entries.length-onlineCount;$('onlinePlayers').replaceChildren();for(const [uid,p] of entries.sort((a,b)=>String(a[1].name).localeCompare(String(b[1].name)))){const row=document.createElement('div');row.className='rankrow';const online=presence[uid]&&typeof presence[uid].at==='number'&&now-presence[uid].at<90000;const a=document.createElement('span'),b=document.createElement('span'),c=document.createElement('span');a.textContent=online?'🟢':'⚪';b.textContent=safeName(p.name)+(uid===user?.uid?' (나)':'');c.textContent=Number(p.g||0).toLocaleString('ko-KR')+'G';row.append(a,b,c);$('onlinePlayers').append(row)}status(!connected?'연결 끊김 · 재접속 대기':event?'접속 중':'이벤트 방 개설 대기');}
function stopPresence(){presenceGeneration++;if(window.__racePresenceTimer){clearInterval(window.__racePresenceTimer);window.__racePresenceTimer=null;}}
function cleanup(){stopPresence();chatReady=false;unsubscribe.forEach(fn=>fn());unsubscribe=[];connected=false;serverReady=false;admin=false;event=null;roundClock=null;sharedState={};participants={};presence={};$('createEvent').hidden=true;$('resetOnlineEvent').hidden=true;applyRole();render();}
window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==window.parent||e.data?.type!=='carpe-race-identity-v071')return;nickname=safeName(e.data.name);});
window.parent.postMessage({type:'carpe-race-request-identity-v071'},location.origin);
onAuthStateChanged(auth,async u=>{
 const gen=++authGeneration;cleanup();user=u;
 const current=()=>gen===authGeneration&&auth.currentUser?.uid===u?.uid;
 if(!u){status('홈페이지 로그인 필요');return}
 try{
  if(!current())return;
  admin=!!(parentIdentity?.admin===true&&parentIdentity.uid&&parentIdentity.uid===u.uid);
  $('createEvent').hidden=!admin;$('resetOnlineEvent').hidden=!admin;applyRole();
  const watch=(path,fn)=>onValue(ref(db,path),snap=>{if(current()){fn(snap.val());render()}},e=>{if(current())status('조회 오류: '+e.message)});
  unsubscribe.push(watch(base,v=>{sharedState=v||{};event=sharedState.event||null;roundClock=sharedState.roundClock||null;participants=sharedState.participants||{};presence=sharedState.presence||{}}),watch('.info/serverTimeOffset',v=>{serverOffset=Number(v)||0;serverReady=true}));
  const myPresence=ref(db,base+'/presence/'+u.uid);
  unsubscribe.push(onValue(ref(db,'.info/connected'),async snap=>{
   if(!current())return;stopPresence();const pg=presenceGeneration;connected=snap.val()===true;render();if(!connected)return;
   const valid=()=>current()&&connected&&pg===presenceGeneration;
   try{await onDisconnect(myPresence).remove();if(!valid())return;const heartbeat=()=>{if(valid())set(myPresence,{at:serverTimestamp()}).catch(e=>{if(valid())console.warn('presence',e.code||e.message)})};heartbeat();window.__racePresenceTimer=setInterval(heartbeat,30000)}catch(e){if(valid())status('접속 상태 등록 오류: '+e.message)}
  }));
  connectRaceChat();render();
 }catch(e){if(current())status('연결 오류: '+e.message)}
});
$('resetOnlineEvent').onclick=async()=>{
 if(ending||!admin||!user||!event||!connected||!serverReady)return;
 const uid=user.uid,id=event.at,initial=eventSnapshot(sharedState);
 const state=stateOf(initial,Date.now()+serverOffset);
 if(!resetAllowed(state))return;
 if($('v763auto')?.getAttribute('aria-pressed')==='true'){
   alert('자동 진행을 먼저 꺼 주세요.');
   return;
 }
 const completed=state==='finished';
 const message=completed?'확정된 시상 결과를 유지하고 이벤트를 종료할까요?':
   '최종 정산과 포인트 지급 없이 중단할까요?\n기록은 이 관리자 브라우저에만 백업됩니다. JSON 파일을 별도로 보관하세요.';
 if(!confirm(`이벤트 ${id} · ${Object.keys(initial.roundResults||{}).length}/10경기 완료\n${message}\n현재 참가와 베팅은 종료되며 새 이벤트에 이월되지 않습니다.`))return;
 ending=true;
 render();
 try{
   const awards=(await get(ref(db,'dogRaceAwardsV1/'+id))).val();
   const archive={};
   if(completed){
     if(!awards?.result)throw Error('최종 분배 결과를 먼저 확정하세요.');
     const items=recentGiftWinners(awards.result);
     archive.lastFinal=id;
     archive.recentGifts=items.length?{eventAt:id,items}:null;
   }else if(initial.racePreview?.race>=10||awards?.result){
     throw Error('최종 경기와 분배 결과를 확인하세요.');
   }
   const fresh=eventSnapshot((await get(ref(db,base))).val()||{});
   if(!admin||user?.uid!==uid||!serverReady||!connected||event?.at!==id||
      $('v763auto')?.getAttribute('aria-pressed')==='true'||
      JSON.stringify(initial)!==JSON.stringify(fresh)||stateOf(fresh,Date.now()+serverOffset)!==state){
     throw Error('이벤트 상태 또는 연결이 변경되었습니다. 다시 확인하세요.');
   }
   const key=completed?null:saveBackup(fresh,awards,uid);
   await update(ref(db,base),{...archive,...eventSnapshot({})});
   window.carpeResetLocalPreview?.();
   if(key){
     try{downloadBackup(key)}catch{alert('이벤트 관리에서 백업 JSON을 다시 저장하세요.')}
   }
   alert('이벤트 종료 완료. 새 이벤트 방을 생성해 주세요.');
 }catch(err){alert('이벤트 종료 실패 · '+err.message)}
 finally{ending=false;render()}
};
$('createEvent').onclick=async()=>{
 if(ending||!admin||!user||event||!connected||!serverReady)return;
 try{
   const uid=user.uid;
   const current=(await get(ref(db,base))).val()||{};
   if(eventFields.some(k=>current[k]!=null))throw Error('이전 이벤트 상태가 남아 있습니다. 재접속 후 확인하세요.');
   const at=Math.floor(Date.now()+serverOffset);
   if((await get(ref(db,'dogRaceAwardsV1/'+at))).exists())throw Error('이미 사용된 이벤트 ID입니다. 다시 시도하세요.');
   if(!admin||user?.uid!==uid||!connected||ending||event)return;
   const result=await runTransaction(ref(db,base+'/event'),old=>old?undefined:{policy:FESTIVAL,createdBy:uid,at,status:'lobby'},{applyLocally:false});
   if(!result.committed)alert('이미 이벤트 방이 생성되어 있습니다.');
 }catch(err){alert('이벤트 생성 실패: '+err.message)}
};

$('joinEvent').onclick=async()=>{if(!user||!event||roundClock||!connected||!serverReady)return;if(!nickname){alert('길드 닉네임 확인 중입니다. 다시 시도하세요.');return;}const name=safeName(nickname);const key=name.trim().normalize('NFKC').replace(/\s+/g,'').toLocaleLowerCase();if(!key){alert('닉네임을 확인해 주세요.');return;}const claimKey=Array.from(new TextEncoder().encode(key),b=>b.toString(16).padStart(2,'0')).join('');const claimRef=ref(db,base+'/nicknameClaims/'+claimKey);let claimed=false;try{
 if(participants[user.uid]){alert('이미 참가한 계정입니다.');return;}
 const existing=(await get(claimRef)).val();const claim=existing===user.uid?{snapshot:{val:()=>existing}}:await runTransaction(claimRef,old=>old===null?user.uid:undefined,{applyLocally:false});if(claim.snapshot.val()!==user.uid){alert('이미 사용 중인 닉네임입니다.');return;}claimed=true;
 if(event.policy===FESTIVAL){
   const participant={name,g:startingGold(event),at:Math.floor(Date.now()+serverOffset),claimKey,eventAt:event.at};
   await update(ref(db,base),{['participants/'+user.uid]:participant,participantCount:increment(1)});
   return;
 }
 const result=await runTransaction(ref(db,base+'/participants/'+user.uid),old=>old?undefined:{name,g:startingGold(event),at:Math.floor(Date.now()+serverOffset),claimKey},{applyLocally:false});if(!result.committed)alert('이미 참가한 계정입니다.');
 }catch(err){alert('참가 실패: '+err.message)}
 // Nickname reservation persists for this event, even if participation write fails. Admin reset clears it.
};
// V0.7.1 lobby-only: prevent local controls from being mistaken for synchronized multiplayer.
applyRole();const warning=document.createElement('div');warning.className='notice warning';warning.textContent='무료 참가 · 가상 G 경기 점수';document.querySelector('.wrap>section')?.prepend(warning);

// V0.7.3: share the existing guild chat (same RTDB path as the wheel).
const chatRef=ref(db,'webWheel/1004/chat');
let chatReady=false;
function showRaceChatError(message){
  const chat=$('chat');if(!chat)return;
  const row=document.createElement('div');row.className='msg';row.textContent=message;chat.append(row);
}
function connectRaceChat(){
  if(chatReady)return;chatReady=true;
  unsubscribe.push(onValue(query(chatRef,orderByChild('at'),limitToLast(120)),snapshot=>{
    const chat=$('chat');if(!chat)return;
    const nearBottom=chat.scrollHeight-chat.scrollTop-chat.clientHeight<65;
    chat.replaceChildren();const now=Date.now()+serverOffset;
    for(const message of Object.values(snapshot.val()||{})){
      if(!message||!Number.isFinite(message.at)||Math.abs(message.at)>8640000000000000||now-message.at>86400000)continue;
      const row=document.createElement('div');row.className='msg';
      const name=document.createElement('b');name.textContent='['+safeName(message.name)+'] ';
      const time=document.createElement('time');time.className='chatTime';time.dateTime=new Date(message.at).toISOString();time.textContent=new Date(message.at).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit',hour12:false});
      row.append(time,name,document.createTextNode(String(message.text||'')));
      chat.append(row);
    }
    if(nearBottom)chat.scrollTop=chat.scrollHeight;
  },error=>showRaceChatError('채팅 읽기 오류: '+error.message)));
}
// Capture before the old local-only handler; keep the old race simulation unchanged.
$('chatForm')?.addEventListener('submit',async e=>{
  e.preventDefault();e.stopImmediatePropagation();
  const input=$('chatInput'),message=input.value.trim();if(!message)return;
  if(!auth.currentUser){showRaceChatError('로그인이 필요합니다.');return;}
  try{
    await set(push(chatRef),{uid:auth.currentUser.uid,name:safeName(nickname||'길드원'),text:message,at:serverTimestamp()});
    input.value='';
  }catch(error){showRaceChatError('채팅 전송 실패: '+error.message);}
},true);
// Authentication is already established by the parent page on the same origin.
// Chat subscription is owned by the main authentication lifecycle above.

