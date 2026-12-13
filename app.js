import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {getAuth,signInAnonymously,signInWithEmailAndPassword} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {getDatabase,ref,onValue,set,onDisconnect,serverTimestamp,get,remove,push,query,orderByChild,limitToLast,runTransaction} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';
import {firebaseConfig} from './config.js';
const $=id=>document.getElementById(id), app=initializeApp(firebaseConfig), auth=getAuth(app), db=getDatabase(app);
const base='webWheel/1004', wheelRef=ref(db,base+'/lootWheel');let state={},me='',admin=false,onlineOff=null;
const rotor=$('wheelRotor');
let displayedDrawId='', spinAnimation=null;
let wheelBusy=false, wheelReady=false, wheelConnected=false, clockReady=false, serverOffset=0, revealTimer=null, editDirty=false;
const wheelNow=()=>Math.round(Date.now()+serverOffset);
const drawPending=s=>!!s?.draw?.id && wheelNow()<Number(s.draw.at)+SPIN_MS+REVEAL_MS;
const nameKey=n=>String(n).normalize('NFKC').trim().toLocaleLowerCase('ko-KR');
const canChange=s=>!drawPending(s);
const resultAngle=d=>-((Number(d.winner_index)+.5)*2*Math.PI/d.names.length);
function wheelGuard(){return admin&&wheelReady&&wheelConnected&&clockReady&&!wheelBusy&&!spinAnimation&&!drawPending(state)}
function setWheelBusy(v){wheelBusy=v;render()}
function scheduleReveal(){clearTimeout(revealTimer);if(drawPending(state))revealTimer=setTimeout(()=>render(),Math.max(10,Number(state.draw.at)+SPIN_MS+REVEAL_MS-wheelNow()+20))}

const wheelMotion=matchMedia('(prefers-reduced-motion: reduce)');
const rotationKey='carpe-wheel-rotation-opt-in';
const rotationButton=$('wheelRotation');
let rotationOptIn=false;
try{
 rotationOptIn=wheelMotion.matches&&localStorage.getItem(rotationKey)==='on';
}catch{ /* Storage can be unavailable in private browsing. */ }

function shouldSpin(){
 return !wheelMotion.matches||rotationOptIn;
}

function updateRotationControl(){
 rotationButton.hidden=!wheelMotion.matches;
 rotationButton.setAttribute('aria-pressed',String(rotationOptIn));
 rotationButton.querySelector('strong').textContent=rotationOptIn?'회전 끄기':'회전 켜기';
 $('spin').textContent=shouldSpin()?'🎡 추첨 시작':'회전 없이 추첨';
}

function setRotationOptIn(enabled){
 rotationOptIn=enabled;
 try{
   if(enabled)localStorage.setItem(rotationKey,'on');
   else localStorage.removeItem(rotationKey);
 }catch{ /* The choice still applies to this page. */ }
 updateRotationControl();
 if(wheelReady&&clockReady)syncDraw();
}
rotationButton.onclick=()=>setRotationOptIn(!rotationOptIn);
wheelMotion.addEventListener('change',()=>setRotationOptIn(false));
updateRotationControl();
const SPIN_MS=11000;const REVEAL_MS=1100;const CODE='1001';const PRESENCE_TTL=90000;let presenceTimer=null;
const enc=new TextEncoder();async function hashCode(s){const bytes=await crypto.subtle.digest('SHA-256',enc.encode('carpe-diem-entry-v1:'+s));return [...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,'0')).join('')}
async function join(isAdmin){try{$('loginStatus').textContent='접속 중...';let user;if(isAdmin){user=(await signInWithEmailAndPassword(auth,$('email').value.trim(),$('password').value)).user;admin=(await get(ref(db,'admins/'+user.uid))).val()===true;if(!admin)throw Error('관리자 권한이 없습니다.')}else{const code=$('code').value.trim(),name=$('nickname').value.trim();if(!name||!code)throw Error('닉네임과 접속 코드를 입력해 주세요.');user=(await signInAnonymously(auth)).user;if(code!==CODE)throw Error('접속 코드가 올바르지 않습니다.');me=name;localStorage.setItem('carpe-wheel-name',name)}me=me||'바이나';$('login').hidden=true;$('room').hidden=false;$('profileName').textContent=me;$('profileRole').textContent=admin?'[관리자]':'[길드원]';$('controls').hidden=!admin;$('raceTab').hidden=false;window.carpeRaceAdmin=admin;window.carpeRaceIdentity={name:me,admin,uid:user.uid};window.dispatchEvent(new CustomEvent('carpe-race-permission',{detail:{admin}}));subscribe();subscribeChat();const myPresence=ref(db,base+'/webPresence/'+user.uid);await onDisconnect(myPresence).remove();await set(myPresence,{name:me,at:serverTimestamp()});
if(presenceTimer)clearInterval(presenceTimer);
presenceTimer=setInterval(()=>set(myPresence,{name:me,at:serverTimestamp()}).catch(console.warn),30000);
onValue(ref(db,base+'/webPresence'),snap=>{const now=Date.now();const entries=Object.entries(snap.val()||{});const active=entries.filter(([uid,v])=>v&&typeof v.at==='number'&&v.at>now-PRESENCE_TTL&&v.at<now+15000);$('online').textContent='🟢 접속 '+active.length+'명';/* 접속 목록 읽기에서 타인 presence 자동 삭제 금지: 권한 오류 반복 방지 */},err=>{$('online').textContent='접속자 조회 오류'});}catch(e){$('loginStatus').textContent=e.message}}
$('nickname').value=localStorage.getItem('carpe-wheel-name')||'';$('enter').onclick=()=>join(false);$('adminLogin').onclick=()=>join(true);
function subscribe(){
 onValue(ref(db,'.info/serverTimeOffset'),snap=>{serverOffset=Number(snap.val())||0;clockReady=true;if(wheelReady)syncDraw()});
 onValue(ref(db,'.info/connected'),snap=>{wheelConnected=snap.val()===true;if(wheelReady&&clockReady)render()});
 onValue(wheelRef,snap=>{state=snap.val()||{};wheelReady=true;if(clockReady)syncDraw()},err=>{wheelReady=false;render();$('status').textContent='Firebase 읽기 오류: '+err.message})
}
function eligibleNames(s=state){const excluded=new Set((s.winnerHistory||[]).map(nameKey));const seen=new Set();return (s.names||[]).filter(n=>{const k=nameKey(n);if(!k||excluded.has(k)||seen.has(k))return false;seen.add(k);return true})}
function resultLine(result){
 const row=line('');
 const prize=document.createElement('span');
 const winner=document.createElement('strong');
 prize.textContent=result.prize;
 winner.textContent=result.winner;
 row.append(prize,winner);
 return row;
}

function render(){
 const d=state.draw;
 const spinning=!!spinAnimation;
 const names=eligibleNames();
 const prizes=state.prizes||[],results=state.results||[],i=Number(state.index||0);
 const hasDraw=!!d?.id&&Array.isArray(d.names)&&d.names.length>0;
 const shownNames=spinning?d.names:names;
 const visibleResults=spinning?results.slice(0,-1):results;
 const result=hasDraw&&!spinning?visibleResults.at(-1):null;
 $('ncount').textContent=shownNames.length;
 $('names').replaceChildren(...shownNames.map((name,index)=>line((index+1)+'. '+name)));
 $('prizes').replaceChildren(...prizes.map((prize,index)=>{
   const mark=index<visibleResults.length?' ✓ 완료':index===i?' ● 현재':'';
   return line((index+1)+'. '+prize+mark);
 }));
 $('currentPrize').textContent=prizes[i]||'등록 대기';
 $('prize').hidden=!!result||spinning||!prizes[i];
 $('prize').textContent=$('prize').hidden?'':'🎁 '+prizes[i];
 $('winner').hidden=!result;
 $('winnerName').textContent=result?.winner||'';
 $('wonPrize').textContent=result?.prize||'';
 const recent=visibleResults.filter(r=>r&&wheelNow()-Number(r.at)<86400000).slice(-20);
 $('history').replaceChildren(...recent.reverse().map(resultLine));
 $('allDraws').replaceChildren(...visibleResults.slice().reverse().map(resultLine));
 rotor.parentElement.classList.toggle('drawPending',spinning);
 if(!spinning){
   rotor.style.transform=hasDraw?'rotate('+resultAngle(d)+'rad)':'none';
   drawWheel(hasDraw?d.names:names,hasDraw?d.winner_index:-1);
 }
 let status='추첨 대기 중';
 if(!wheelConnected)status='연결 확인 중…';
 else if(spinning)status='추첨 진행 중…';
 else if(result)status=results.length===prizes.length?'모든 추첨 완료':'추첨 완료';
 else if(!names.length)status='참가자 등록 대기 중';
 else if(!prizes[i])status='상품 등록 대기 중';
 $('status').textContent=status;
 if(admin){const blocked=!wheelGuard();$('save').disabled=blocked;$('reset').disabled=blocked;$('spin').disabled=blocked||editDirty||!names.length||results.length!==i||i>=prizes.length;$('next').disabled=blocked||editDirty||results.length<=i||i+1>=prizes.length;$('namesEdit').disabled=blocked;$('prizesEdit').disabled=blocked;
 if(!editDirty){$('namesEdit').value=(state.names||[]).join('\n');$('prizesEdit').value=prizes.join('\n')}}
}
for(const id of ['namesEdit','prizesEdit'])$(id).addEventListener('input',()=>{editDirty=true;render()});
$('showHistory').onclick=()=>$('drawHistory').showModal();
function line(s){let div=document.createElement('div');div.className='item';div.textContent=s;return div}
function drawWheel(names,highlight=-1){const c=$('wheel'),ctx=c.getContext('2d'),cx=350,cy=350,r=295;ctx.clearRect(0,0,700,700);ctx.beginPath();ctx.arc(cx,cy,r+14,0,Math.PI*2);let rim=ctx.createRadialGradient(cx,cy,r-28,cx,cy,r+16);rim.addColorStop(0,'#544c3d');rim.addColorStop(.48,'#b6a27b');rim.addColorStop(.7,'#71634c');rim.addColorStop(1,'#a4916e');ctx.fillStyle=rim;ctx.fill();ctx.beginPath();ctx.arc(cx,cy,r+6,0,Math.PI*2);ctx.fillStyle='#30343b';ctx.fill();if(!names.length){ctx.fillStyle='#d6c7a7';ctx.font='bold 26px sans-serif';ctx.textAlign='center';ctx.fillText('참가자 등록 대기 중',cx,cy);return}const n=names.length,step=2*Math.PI/n;names.forEach((name,i)=>{let start=-Math.PI/2+i*step;ctx.beginPath();ctx.moveTo(cx,cy);ctx.arc(cx,cy,r,start,start+step);ctx.closePath();let seg=ctx.createRadialGradient(cx,cy,40,cx,cy,r);const colors=['#554775','#32556f','#3b6262','#593c61','#393e65','#46506f'];seg.addColorStop(0,i===highlight?'#84532e':'#24233b');seg.addColorStop(.76,i===highlight?'#c28538':colors[i%colors.length]);seg.addColorStop(1,i===highlight?'#e6bd68':'#31354d');ctx.fillStyle=seg;ctx.fill();ctx.strokeStyle='#77828b';ctx.lineWidth=1;ctx.stroke();ctx.save();ctx.translate(cx,cy);ctx.rotate(start+step/2);
 // Keep the label between the fixed hub and the tip at twelve o'clock.
 ctx.fillStyle=i===highlight?'#281709':'#f3f2ed';
 ctx.font='bold '+(n>24?13:n>12?17:22)+'px sans-serif';
 ctx.textAlign='right';
 ctx.fillText(String(name).slice(0,16),r-30,7,r-125);
 ctx.restore()});ctx.beginPath();ctx.arc(cx,cy,30,0,2*Math.PI);let hub=ctx.createRadialGradient(cx-8,cy-12,3,cx,cy,34);hub.addColorStop(0,'#c6b694');hub.addColorStop(.5,'#9c8967');hub.addColorStop(1,'#675b49');ctx.fillStyle=hub;ctx.fill();ctx.strokeStyle='#b6a27b';ctx.lineWidth=5;ctx.stroke();ctx.fillStyle='#24282d';ctx.font='bold 12px Georgia';ctx.textAlign='center';ctx.fillText('CARPE',cx,cy-3);ctx.fillText('DIEM',cx,cy+11)}
function stopSpin(){
 spinAnimation?.cancel();
 spinAnimation=null;
}

function syncDraw(){
 const draw=state.draw;
 const id=draw?.id||'';
 if(id!==displayedDrawId){
   stopSpin();
   displayedDrawId=id;
   if(id&&Array.isArray(draw.names)&&draw.names.length&&shouldSpin()){
     const remaining=SPIN_MS-Math.max(0,wheelNow()-Number(draw.at));
     if(remaining>0)startSpin(draw,remaining);
   }
 }
 if(!shouldSpin())stopSpin();
 render();
 scheduleReveal();
}

function startSpin(draw,remaining){
 // The transaction timestamps the draw before it reaches this browser.
 // Fit complete turns into the time left instead of starting in the slow tail.
 const duration=Math.max(REVEAL_MS,remaining);
 const turns=Math.max(2,Math.round(6*duration/SPIN_MS));
 const turn=2*Math.PI;
 const target=turns*turn+(turn+resultAngle(draw));
 // Rotate the painted face and rim together. The pointer stays on the fixed frame.
 drawWheel(draw.names);
 rotor.style.transform='none';
 const motion=rotor.animate([
   {transform:'rotate(0rad)'},
   {transform:'rotate('+target+'rad)'}
 ],{duration,easing:'cubic-bezier(.33,.76,.67,1)',fill:'forwards'});
 spinAnimation=motion;
 motion.onfinish=()=>{
   if(spinAnimation!==motion||state.draw?.id!==draw.id)return;
   stopSpin();
   render();
   scheduleReveal();
   festivalCelebrate(document.querySelector('.wheelFrame'),'wheel-win:'+draw.id);
   festivalPulse($('winner'));
   wheelChime();
 };
}
// The transaction is the source of truth, including concurrent administrator actions.
async function wheelAction(fn){if(!wheelGuard())return;setWheelBusy(true);try{const tx=await runTransaction(wheelRef,old=>{if(!canChange(old))return;return fn(old)},{applyLocally:false});if(!tx.committed)alert('다른 관리자가 변경했거나 추첨이 진행 중입니다. 현재 상태를 확인해 주세요.');return tx.committed}catch(e){alert('추첨 작업 실패: '+e.message);return false}finally{setWheelBusy(false)}}
$('save').onclick=async()=>{if(!wheelGuard())return;const names=$('namesEdit').value.split(/[\n,]+/).map(x=>x.trim()).filter(Boolean),prizes=$('prizesEdit').value.split('\n').map(x=>x.trim()).filter(Boolean);if(!names.length||!prizes.length)return alert('참가자와 전리품을 입력해 주세요.');if(new Set(names.map(nameKey)).size!==names.length)return alert('중복 닉네임이 있습니다.');const remaining=eligibleNames({...state,names}).length;if(prizes.length>remaining)return alert('추첨 가능한 인원('+remaining+'명)보다 전리품('+prizes.length+'개)이 많습니다. 누적 당첨자를 확인해 주세요.');if((state.results||[]).length&&!confirm('현재 회차 결과를 초기화할까요? 누적 당첨자 제외 기록은 유지됩니다.'))return;const revision=state.updated??null;const ok=await wheelAction(old=>{if((old?.updated??null)!==revision)return;if(prizes.length>eligibleNames({...old,names}).length)return;return {...old,names,prizes,index:0,results:[],draw:null,updated:wheelNow(),winnerHistory:old?.winnerHistory||[]}});if(ok){editDirty=false;render()}};
// Rejection sampling avoids modulo bias, while keeping the chosen draw stable across retries.
function randomIndex(n){const a=new Uint32Array(1),limit=4294967296-(4294967296%n);do{crypto.getRandomValues(a)}while(a[0]>=limit);return a[0]%n}
$('spin').onclick=async()=>{if(!wheelGuard()||editDirty)return;const names=eligibleNames(),i=Number(state.index||0),prizes=state.prizes||[],revision=state.updated??null;if(!names.length||i>=prizes.length||(state.results||[]).length!==i)return;const wi=randomIndex(names.length),winner=names[wi],nonce=crypto.randomUUID?.()||String(crypto.getRandomValues(new Uint32Array(2)));await wheelAction(old=>{if(!old||(old.updated??null)!==revision)return;const eligible=eligibleNames(old),p=old.prizes||[],j=Number(old.index||0),results=old.results||[];if(j!==i||results.length!==j||p[j]!==prizes[i]||JSON.stringify(eligible)!==JSON.stringify(names))return;const at=wheelNow();return {...old,results:[...results,{prize:p[j],winner,at}],winnerHistory:[...(old.winnerHistory||[]),winner],draw:{id:at+'-'+nonce,names,winner_index:wi,at},updated:at}})};
$('next').onclick=async()=>{if(!wheelGuard()||editDirty)return;const revision=state.updated??null;await wheelAction(old=>{if(!old||(old.updated??null)!==revision)return;const i=Number(old.index||0);if((old.results||[]).length<=i||i+1>=(old.prizes||[]).length)return;return {...old,index:i+1,draw:null,updated:wheelNow()}})};
$('reset').onclick=async()=>{if(!wheelGuard())return;if(!confirm('모든 추첨 결과와 누적 당첨자 제외 기록을 초기화할까요? 초기화 후 기존 당첨자도 다시 당첨될 수 있습니다.'))return;const revision=state.updated??null;const ok=await wheelAction(old=>{if(!old||(old.updated??null)!==revision)return;return {...old,index:0,results:[],winnerHistory:[],draw:null,updated:wheelNow()}});if(ok){editDirty=false;render()}};

// V6 web-only guild chat. Requires the accompanying Firebase rules.
const chatRef=ref(db,base+'/chat');let chatSubscribed=false;
function subscribeChat(){
 if(chatSubscribed)return;chatSubscribed=true;
 onValue(query(chatRef,orderByChild('at'),limitToLast(120)),snap=>{
  const box=$('chatMessages');const wasBottom=box.scrollHeight-box.scrollTop-box.clientHeight<65;
  box.replaceChildren();const now=Date.now();
  for(const [key,msg] of Object.entries(snap.val()||{})){
   if(!msg||typeof msg.at!=='number'||now-msg.at>86400000)continue;
   const line=document.createElement('div');line.className='chat-line';
   const content=document.createElement('div');const name=document.createElement('span');name.className='chat-name';name.textContent='['+String(msg.name||'길드원')+'] ';
   const body=document.createElement('span');body.className='chat-text';body.textContent=String(msg.text||'');content.append(name,body);
   const meta=document.createElement('div');const time=document.createElement('span');time.className='chat-time';time.textContent=new Date(msg.at).toLocaleTimeString('ko-KR',{hour:'2-digit',minute:'2-digit'});meta.append(time);
   if(admin){const del=document.createElement('button');del.className='chat-delete';del.type='button';del.textContent='×';del.title='메시지 삭제';del.onclick=()=>remove(ref(db,base+'/chat/'+key)).catch(e=>showChatError(e.message));meta.append(del)}
   line.append(content,meta);box.append(line);
  }
  if(wasBottom||box.scrollTop===0)box.scrollTop=box.scrollHeight;
 },e=>showChatError('채팅 읽기 오류: '+e.message));
}
function showChatError(s){$('chatError').hidden=false;$('chatError').textContent=s}
$('chatForm').addEventListener('submit',async e=>{
 e.preventDefault();const input=$('chatInput'),msg=input.value.trim();if(!msg)return;
 if(!auth.currentUser){showChatError('로그인이 필요합니다.');return}
 try{await set(push(chatRef),{uid:auth.currentUser.uid,name:me,text:msg,at:serverTimestamp()});input.value='';$('chatError').hidden=true}
 catch(err){showChatError('전송 실패: '+err.message)}
});

let wheelAudio;
$('wheelSound').onclick=async()=>{
 try{
   wheelAudio??=new AudioContext();
   if($('wheelSound').getAttribute('aria-pressed')==='true')await wheelAudio.suspend();else await wheelAudio.resume();
   const enabled=wheelAudio.state==='running';
   $('wheelSound').setAttribute('aria-pressed',String(enabled));$('wheelSound').textContent=enabled?'효과음 ON':'효과음 OFF';
 }catch{$('wheelSound').textContent='효과음 사용 불가'}
};
function wheelChime(){
 if(wheelAudio?.state!=='running')return;
 for(const [i,hz] of [523,659,784].entries()){
  const note=wheelAudio.createOscillator(),gain=wheelAudio.createGain(),at=wheelAudio.currentTime+i*.1;
  note.frequency.value=hz;gain.gain.setValueAtTime(.035,at);gain.gain.exponentialRampToValueAtTime(.001,at+.2);
  note.connect(gain);gain.connect(wheelAudio.destination);note.start(at);note.stop(at+.2);note.onended=()=>gain.disconnect();
 }
}
