"use client";
import {isNativeApp} from './native';
import {useNativePlayer} from './use-native-player';
import {useEffect,useRef,useState} from 'react';
import {BrowserAudio} from './browser-audio';
import type {Track} from './sanyu';
import type {PlaybackStatus} from './playback-state';
export type {PlaybackStatus} from './playback-state';
function useBrowserPlayer(){
 const engine=useRef<BrowserAudio|null>(null);const [state,setState]=useState<{track:Track|null;status:PlaybackStatus;time:number;duration:number;error:string}>({track:null,status:'idle',time:0,duration:0,error:''});
 useEffect(()=>{const player=new BrowserAudio(setState);engine.current=player;return()=>{player.destroy();engine.current=null;};},[]);
 return {...state,toggle:(track:Track)=>engine.current?.toggle(track),pause:()=>engine.current?.pause(),seek:(time:number)=>engine.current?.seek(time),stop:()=>engine.current?.stop()};
}
export const usePlayer=isNativeApp()?useNativePlayer:useBrowserPlayer;
