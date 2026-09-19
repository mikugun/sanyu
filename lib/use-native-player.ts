"use client";
import {useEffect,useRef,useState} from 'react';
import {type Track} from './sanyu';
import {nativeRequest} from './native';
import {isPlayingIntent,type PlaybackStatus} from './playback-state';
export type NativeAudioState={track:Track|null;status:PlaybackStatus;time:number;duration:number;error:string;command?:number;sequence?:number;metrics?:{resolutionMs:number;startupMs:number;bufferedMs:number;recoveryCount:number;errorStage:string}};
export function useNativePlayer(){
 const [state,setState]=useState<NativeAudioState>({track:null,status:'idle',time:0,duration:0,error:''});
 const current=useRef(state);current.current=state;const expected=useRef<string|null>(null),request=useRef(0),command=useRef(0);
 useEffect(()=>{let alive=true;const receive=(next:NativeAudioState)=>{if(!alive||(next.command??0)<command.current)return;if(expected.current&&next.track&&expected.current!==next.track.id)return;if(!next.track&&expected.current)return;command.current=next.command??command.current;setState(next);};const changed=(e:Event)=>receive((e as CustomEvent<NativeAudioState>).detail);addEventListener('sanyu-audio',changed);void nativeRequest<NativeAudioState>('audioState').then(receive).catch(()=>{});return()=>{alive=false;removeEventListener('sanyu-audio',changed);};},[]);
 const pause=()=>{request.current++;setState(s=>({...s,status:s.status==='error'?'error':'paused'}));void nativeRequest('pause').catch(()=>setState(s=>({...s,status:'error',error:'暂停失败，请重试。'})));};
 const stop=async()=>{request.current++;expected.current=null;await nativeRequest('stop');setState({track:null,status:'idle',time:0,duration:0,error:''});};
 const toggle=async(track:Track)=>{const s=current.current;if(s.track?.id===track.id&&isPlayingIntent(s.status)){pause();return;}
  const id=++request.current;expected.current=track.id;setState(s=>({...s,track,status:'connecting',time:s.track?.id===track.id&&s.status!=='ended'?s.time:0,duration:track.duration,error:''}));
  try{const value=await nativeRequest<number>('play',{track});if(id===request.current)command.current=Math.max(command.current,value);}
  catch{if(id===request.current)setState(s=>({...s,status:'error',error:'无法启动播放器，请重试。'}));}
 };
 const seek=(time:number)=>{setState(s=>({...s,time}));void nativeRequest('seek',{time}).catch(()=>setState(s=>({...s,error:'暂时无法跳转进度，请重试。'})));};
 return {...state,toggle,pause,seek,stop};
}
