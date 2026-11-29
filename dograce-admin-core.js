// Conservative reset gate; admin must explicitly confirm.
export function resetAllowed(state){return ['none','ready','next','finished','invalid'].includes(state)}
// Prevent an empty event or an unsaved initial configuration from opening.
export function canOpenRound(state,count,awardReady){return Number.isSafeInteger(count)&&count>0&&(state==='next'||(state==='ready'&&awardReady===true))}
