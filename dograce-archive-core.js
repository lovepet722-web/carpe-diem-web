// Read-only archive views and manual delivery audit, independent of race scoring.
export function archiveList(records,active=''){return Object.entries(records||{}).filter(([k,v])=>k!==active&&/^\d+$/.test(k)&&v?.result?.rows).map(([id,v])=>({id,at:Number(v.result.at||id),total:v.result.total,count:Object.keys(v.result.rows).length})).sort((a,b)=>b.at-a.at||b.id.localeCompare(a.id))}
export function deliverySummary(record={}){const rows=Object.values(record.result?.rows||{}),gifts=Object.entries(record.result?.draws||{});return {pointsDue:rows.filter(p=>p.points>0).length,pointsDone:rows.filter(p=>p.points>0&&record.paid?.[p.uid]===true).length,giftsDue:gifts.length,giftsDone:gifts.filter(([k])=>record.giftPaid?.[k]===true).length}}
export function giftEntries(record={}){const names=new Map(Object.values(record.result?.rows||{}).map(p=>[p.uid,p.name]));return Object.entries(record.result?.draws||{}).map(([id,g])=>({id,...g,name:names.get(g.uid)||g.uid,paid:record.giftPaid?.[id]===true}))}
export function recentGiftWinners(result){
 const validLabel=(value,max)=>typeof value==='string'&&value.length>0&&value.length<=max;
 const names=new Map(Object.values(result.rows||{}).filter(row=>row?.uid&&validLabel(row.name,16)).map(row=>[row.uid,row.name]));
 return Object.values(result.draws||{}).filter(gift=>gift&&names.has(gift.uid)&&validLabel(gift.item,60)&&Number.isSafeInteger(gift.qty)&&gift.qty>0&&gift.qty<=1000000
 ).slice(-10).reverse().map(gift=>({name:names.get(gift.uid),item:gift.item,qty:gift.qty}));
}
export function archiveCsvRows(record={}){const f=record.result;if(!f)return [];const festival=f.policy==='festival080';const extra=festival?['기본 P','잔여 P']:[];return [['종류','순위','닉네임','최종 G','포인트','찬조품','수량','찬조자','지급',...extra],...Object.values(f.rows||{}).map(p=>['포인트',p.rank,p.name,p.g,p.points,'','','',p.points===0?'해당 없음':record.paid?.[p.uid]?'완료':'대기',...(festival?[p.basePoints,p.sharePoints]:[])]),...giftEntries(record).map(g=>['찬조품','',g.name,'','',g.item,g.qty,g.donor,g.paid?'완료':'대기',...(festival?['','']:[])]),['미분배','','','',''+(f.unallocated||0),'','','','',...(festival?['','']:[])]]}
