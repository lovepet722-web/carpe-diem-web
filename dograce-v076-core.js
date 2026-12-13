export const NAMES=['PSYCHO','ALL SATURDAYS','THE NORMAN','T-REX','NICE TUFT','BALOO'];
export const PROB=[35,25,18,12,7,3];
export function credit(amount,dog,winner){if(!Number.isSafeInteger(amount)||amount<1||!Number.isInteger(dog)||dog<0||dog>5||!Number.isInteger(winner)||winner<0||winner>5)throw Error('Invalid bet');return dog===winner?Math.round(amount*100/PROB[winner]):0}
export const RACE_DURATION_MS=25000;
export function raceDurationMs(r){return r?.durationMs===25000?25000:r?.durationMs===30000?30000:35000}

// Defensive validation for data received from Firebase. Legacy 30s/35s records remain readable.
export function isValidRacePreview(r){
 if(!r||typeof r.id!=='string'||!r.id||r.id.length>100||typeof r.createdBy!=='string'||!r.createdBy)return false;
 if(!Number.isSafeInteger(r.startedAt)||r.startedAt<0||!Number.isSafeInteger(r.roundId)||r.roundId<0)return false;
 if(!Number.isInteger(r.race)||r.race<1||r.race>10||!Number.isInteger(r.winner)||r.winner<0||r.winner>5)return false;
 if(!Number.isSafeInteger(r.seed)||r.seed<0)return false;
 if(!Array.isArray(r.order)||r.order.length!==6||r.order.some(x=>!Number.isInteger(x)||x<0||x>5))return false;
 if(new Set(r.order).size!==6||r.order[0]!==r.winner)return false;
 if(r.durationMs!==undefined&&![25000,30000,35000].includes(r.durationMs))return false;
 return true;
}

export function stateOf(d,t){
 if(!d.event)return 'none';
 const c=d.roundClock,r=d.racePreview;
 if(!c)return r?'invalid':'ready';
 if(!Number.isSafeInteger(c.openedAt)||c.openedAt<0||!Number.isSafeInteger(c.closesAt)||c.closesAt!==c.openedAt+30000)return 'invalid';
 if(r&&(!isValidRacePreview(r)||r.roundId>c.openedAt))return 'invalid';
 if(!r||r.roundId<c.openedAt)return r?.race>=10?'invalid':t<c.closesAt?'betting':'waiting';
 if(r.startedAt<c.closesAt)return 'invalid';
 if(t<r.startedAt+raceDurationMs(r))return 'racing';
 const result=d.roundResults?.[String(c.openedAt)];
 if(!result||result.roundId!==c.openedAt||result.race!==r.race||result.winner!==r.winner||Object.values(d.participants||{}).some(p=>p.betRound===c.openedAt&&p.paidRound!==c.openedAt))return 'settling';
 return r.race>=10?'finished':'next';
}
export function makeRace(uid,t,roundId,race,rng){if(!Number.isInteger(race)||race<1||race>10)throw Error('Race limit');let pick=rng()*100,w=5;for(let i=0;i<6;i++){pick-=PROB[i];if(pick<0){w=i;break}}const rest=[0,1,2,3,4,5].filter(i=>i!==w);for(let i=rest.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[rest[i],rest[j]]=[rest[j],rest[i]]}return {id:uid+'-'+t,createdBy:uid,startedAt:t,durationMs:RACE_DURATION_MS,roundId,race,winner:w,order:[w,...rest],seed:Math.floor(rng()*1000000)}}

// Derived solely from committed result records; no extra database writes.
export function summarizeEvent(data){
 const participants=Object.values(data.participants||{}).filter(p=>p&&typeof p.name==='string'&&Number.isSafeInteger(p.g)&&p.g>=0).sort((a,b)=>b.g-a.g||a.name.localeCompare(b.name,'ko'));
 const results=Object.values(data.roundResults||{}).filter(r=>r&&Number.isInteger(r.race)&&r.race>=1&&r.race<=10&&Number.isInteger(r.winner)&&r.winner>=0&&r.winner<6).sort((a,b)=>a.race-b.race);
 const wins=Array(6).fill(0);for(const r of results)wins[r.winner]++;
 return {ranks:participants.map(p=>({rank:1+participants.filter(x=>x.g>p.g).length,name:p.name,g:p.g})),results,wins};
}
export function csvCell(value){let s=String(value??'');if(/^[\s]*[=+@-]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}
export function eventCsv(data){const {ranks,results}=summarizeEvent(data);return '\uFEFF'+[['종류','순위 또는 경기','닉네임 또는 우승 강아지','잔액 G 또는 정산 건수'],...ranks.map(p=>['참가자',p.rank,p.name,p.g]),...results.map(r=>['경기',r.race,NAMES[r.winner],r.count])].map(row=>row.map(csvCell).join(',')).join('\r\n')}

// Format only committed round data. Older results may omit individual bets.
export function roundHistoryText(round, uid, tracksBets) {
 const title = `${round.race}경기 · ${NAMES[round.winner]} 우승`;
 if (!uid) return title;
 const bet = round.bets?.[uid];
 if (!bet) {
   const complete=tracksBets && round.count===Object.keys(round.bets||{}).length;
   return title + (complete ? ' · 미베팅' : ' · 개인 기록 없음');
 }
 const fmt = value => value.toLocaleString('ko-KR');
 const net = bet.gain - bet.amount;
 const change = (net > 0 ? '+' : '') + fmt(net);
 return `${title} · 내 선택 ${NAMES[bet.dog]} · 베팅 ${fmt(bet.amount)}G · 환급 ${fmt(bet.gain)}G · 순증감 ${change}G · 잔액 ${fmt(bet.balance)}G`;
}

// Read-only score summary. No reconstruction of unavailable past individual bets.
export function finalScoreView(data,uid){
 const players=Object.entries(data.participants||{}).filter(([,p])=>p&&typeof p.name==='string'&&Number.isSafeInteger(p.g)&&p.g>=0).sort((a,b)=>b[1].g-a[1].g||a[0].localeCompare(b[0]));
 let rank=0,prev=null;
 const rows=players.map(([id,p],i)=>{if(i===0||p.g!==prev)rank=i+1;prev=p.g;return {id,name:p.name,g:p.g,rank,self:id===uid,delta:p.g-(data.event?.policy==='festival080'?100000:10000)}});
 const groups=Array.from(new Set(rows.filter(r=>r.rank<=3).map(r=>r.rank))).map(rank=>({rank,rows:rows.filter(r=>r.rank===rank)}));
 return {rows,groups,self:rows.find(r=>r.self)||null,rounds:new Set(summarizeEvent(data).results.map(r=>r.race)).size};
}
