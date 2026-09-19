"use client";
import {useEffect,useRef,useState} from 'react';
import {ChevronRight,Loader2} from 'lucide-react';
import type {Track} from '../lib/sanyu';
import {nativeRequest} from '../lib/native';

/** A small connectivity check; never starts or interrupts the player. */
export function AudioDiagnostics({track,onResult}:{track:Track;onResult:(message:string)=>void}){
 const [running,setRunning]=useState(false);
 const busy=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const check=async()=>{
  if(busy.current)return;
  busy.current=true;setRunning(true);
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
   await Promise.race([
    nativeRequest('resolveAudio',{track}),
    new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('timeout')),22000);}),
   ]);
   if(mounted.current)onResult('当前歌曲音源连接正常');
  }catch{
   if(mounted.current)onResult('暂时无法连接当前歌曲音源，请稍后重试');
  }finally{
   clearTimeout(timer);busy.current=false;
   if(mounted.current)setRunning(false);
  }
 };
 return <button disabled={running} aria-busy={running} onClick={()=>void check()}><span>{running?'正在检测…':'音源检测'}</span>{running?<Loader2 size={17} className="spin"/>:<ChevronRight size={17}/>}</button>;
}
