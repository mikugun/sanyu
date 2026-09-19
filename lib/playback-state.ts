export type PlaybackStatus='idle'|'loading'|'connecting'|'buffering'|'reconnecting'|'playing'|'paused'|'ended'|'error';
export const isWaiting=(s:PlaybackStatus)=>['loading','connecting','buffering','reconnecting'].includes(s);
export const isPlayingIntent=(s:PlaybackStatus)=>s==='playing'||isWaiting(s);
export function playbackHint(status:PlaybackStatus,error:string){return status==='error'?error:status==='buffering'?'正在缓冲…':status==='reconnecting'?'正在重连…':status==='connecting'||status==='loading'?'正在连接音源…':status==='ended'?'这一曲，听完了。':'';}
