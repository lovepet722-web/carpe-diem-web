// Run against a disposable local RTDB emulator. The namespace is unique to this run.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const ns='demo-festival-'+Date.now();
const endpoint='http://127.0.0.1:'+Number(process.env.CARPE_DB_PORT||19180);
const now=Date.now();
const encode=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
function token(uid){
 return encode({alg:'none',typ:'JWT'})+'.'+encode({aud:ns,iss:'https://securetoken.google.com/'+ns,sub:uid,user_id:uid,iat:Math.floor(now/1000),exp:Math.floor(now/1000)+3600,firebase:{sign_in_provider:'custom'}})+'.';
}
async function request(path,method,body,user='owner',allowed=true){
 const url=new URL('/'+path+'.json',endpoint);url.searchParams.set('ns',ns);
 if(user!=='owner')url.searchParams.set('auth',token(user));
 const response=await fetch(url,{method,headers:user==='owner'?{Authorization:'Bearer owner'}:{},body:body===undefined?undefined:JSON.stringify(body)});
 const result=await response.text();
 assert.equal(response.ok,allowed,method+' '+path+' '+user+' '+response.status+' '+result);
 return JSON.parse(result);
}
await request('.settings/rules','PUT',JSON.parse(await readFile(new URL('../FIREBASE_RULES_V0800.json',import.meta.url))));
const race='dogRaceV071/', awards='dogRaceAwardsV1/'+now+'/';
await request('admins/a','PUT',true);
const event={createdBy:'a',at:now,status:'lobby',policy:'festival080'};
await request(race+'event','PUT',event,'m',false);
await request(race+'event','PUT',event,'a');
for(const uid of ['m','n'])await request(race+'nicknameClaims/'+uid,'PUT',uid,uid);
const join=(uid,g)=>({['participants/'+uid]:{name:uid,claimKey:uid,at:now,g,eventAt:now},participantCount:{'.sv':{increment:1}}});
await request(race.slice(0,-1),'PATCH',join('m',10000),'m',false);
await Promise.all(['m','n'].map(uid=>request(race.slice(0,-1),'PATCH',join(uid,100000),uid)));
await request(race.slice(0,-1),'PATCH',join('m',100000),'m',false);
assert.equal(await request(race+'participantCount','GET',undefined,'m'),2);
await request(awards+'config','PUT',{base:3000,total:3000},'a');
const clock={openedBy:'a',openedAt:now,closesAt:now+30000};
await request(race+'roundClock','PUT',clock,'a',false);
await request(awards+'config','PUT',{base:4001,total:4001},'m',false);
await request(awards+'config','PUT',{base:4001,total:4001},'a');
await request(race+'roundClock','PUT',clock,'a');
const bet={g:99000,betAmount:1000,betDog:0,betRound:now};
await request(race+'participants/m','PATCH',bet,'m');
await request(race+'participants/m','PATCH',bet,'m',false);
await request(race+'roundClock/closesAt','PUT',now-1);
await request(race+'participants/n','PATCH',bet,'n',false);
await request(awards+'result','PUT',{total:4001},'a',false);
await request(race+'racePreview','PUT',{race:10});
await request(race+'roundResults/'+now,'PUT',{race:10,roundId:now});
const result={total:4001,totalG:'199000',at:now,unallocated:0,policy:'festival080',baseTotal:4000,shareTotal:1,rows:[{uid:'m',g:99000,basePoints:2000,sharePoints:0,points:2000},{uid:'n',g:100000,basePoints:2000,sharePoints:1,points:2001}]};
await request(awards+'result','PUT',result,'m',false);
await request(awards+'result','PUT',{...result,baseTotal:0},'a',false);
await request(awards+'result','PUT',result,'a');
await request(awards+'result','PUT',result,'a',false);
await request(awards+'paid/m','PUT',true,'m',false);
await request(awards+'paid/m','PUT',true,'a');
const recentGifts={eventAt:now,items:[{name:'길드원',item:'기념품',qty:1}]};
const closeEvent={event:null,lastFinal:now,recentGifts};
await request(race+'recentGifts','PUT',recentGifts,'a',false);
await request(race.slice(0,-1),'PATCH',closeEvent,'m',false);
await request(race.slice(0,-1),'PATCH',{...closeEvent,recentGifts:{...recentGifts,items:[{...recentGifts.items[0],points:100}]}},'a',false);
await request(race.slice(0,-1),'PATCH',closeEvent,'a');
assert.deepEqual(await request(race+'recentGifts/items','GET',undefined,'m'),recentGifts.items);

assert.equal((await request(awards+'result','GET',undefined,'m')).total,4001);
console.log('PASS rules compilation, roles, concurrent enrollment, budget, betting, immutable result and delivery');
