// Local opt-in sound only. No database access or gameplay writes.
export function cueFor(s,c,r,t){
 if(s==='betting'&&c){const n=Math.ceil((c.closesAt-t)/1000);return n>=1&&n<=5?{key:`bet:${c.openedAt}:${n}`,kind:'count',n}:null}
 if(!r||!Number.isFinite(r.startedAt))return null;
 const elapsed=t-r.startedAt,d=r.durationMs===25000?25000:r.durationMs===30000?30000:35000;
 if(s==='racing'&&elapsed>=0&&elapsed<1200)return {key:`start:${r.id}`,kind:'start'};
 if(s==='racing'&&d-elapsed>0&&d-elapsed<=5000)return {key:`sprint:${r.id}`,kind:'sprint'};
 if(['settling','next','finished'].includes(s)&&elapsed>=d&&elapsed<d+2500)return {key:`finish:${r.id}`,kind:'finish'};
 return null;
}
export function makeCueGate(){const played=new Set();let event='';return (id,cue)=>{if(event!==id){event=id;played.clear()}if(!id||!cue||played.has(cue.key))return false;played.add(cue.key);return true}}
export function cueNotes(cue){if(!cue)return [];switch(cue.kind){case 'count':return [[cue.n<=2?880:620,0,.075]];case 'start':return [[440,0,.08],[660,.1,.08],[880,.2,.18]];case 'sprint':return [[440,0,.08],[550,.12,.08],[660,.24,.14]];case 'finish':return [[523,0,.12],[659,.13,.12],[784,.26,.25]];default:return []}}
